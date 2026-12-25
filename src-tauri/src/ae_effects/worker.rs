//! The worker process: hosts After Effects plugins with aexlo.
//!
//! Plugins are native code. K-GG starts its own executable again with
//! [`super::WORKER_ARG`] and loads them only there, so a crashing plugin ends
//! this process and not the app.

use super::protocol::{
    flip_rows, frame_len, read_message, write_message, AeParamDescription, AeParamValue, WorkerRequest, WorkerResponse,
};
use aexlo::{Depth8, HeadlessAppHost, Host, Layer, ParamKind, ParamValue, PluginInstance, Time};
use std::collections::{BTreeMap, HashMap};
use std::fs::File;
use std::io::{self, BufReader, BufWriter};
use std::panic::{catch_unwind, AssertUnwindSafe};

/// Frame size used to describe a plugin; point defaults are stored relative to it.
const DESCRIBE_SIZE: (u32, u32) = (1920, 1080);

pub fn run() -> i32 {
    // Effects may use far more stack than the default main thread has.
    let served = std::thread::Builder::new()
        .stack_size(32 << 20)
        .spawn(serve)
        .map(|thread| thread.join());
    match served {
        Ok(Ok(Ok(()))) => 0,
        Ok(Ok(Err(error))) => {
            eprintln!("AE plugin worker: {error}");
            1
        }
        _ => 1,
    }
}

fn serve() -> io::Result<()> {
    suppress_crash_dialogs();
    let mut output = BufWriter::new(take_protocol_stdout()?);
    let mut input = BufReader::new(io::stdin().lock());
    let host = Host::install(HeadlessAppHost).map_err(|error| io::Error::other(error.to_string()))?;
    let mut worker = Worker { host, instances: HashMap::new(), frame: None };
    while let Some((request, payload)) = read_message::<WorkerRequest>(&mut input)? {
        let result = catch_unwind(AssertUnwindSafe(|| worker.handle(request, payload)))
            .unwrap_or_else(|_| Err("The plugin host panicked.".to_owned()));
        match result {
            Ok((params, pixels)) => write_message(&mut output, &WorkerResponse { error: None, params }, &pixels)?,
            Err(error) => write_message(&mut output, &WorkerResponse { error: Some(error), params: None }, &[])?,
        }
    }
    Ok(())
}

type Answer = (Option<Vec<AeParamDescription>>, Vec<u8>);

struct Frame {
    width: u32,
    height: u32,
    time: Time,
    /// Top-down RGBA.
    rgba: Vec<u8>,
}

struct Loaded {
    path: String,
    fx: PluginInstance,
    /// The values the plugin declared, restored when a Preset stops overriding one.
    defaults: BTreeMap<usize, AeParamValue>,
}

struct Worker {
    host: Host,
    instances: HashMap<String, Loaded>,
    frame: Option<Frame>,
}

impl Worker {
    fn handle(&mut self, request: WorkerRequest, payload: Vec<u8>) -> Result<Answer, String> {
        match request {
            WorkerRequest::Describe { path } => {
                let loaded = self.load(&path, DESCRIBE_SIZE)?;
                Ok((Some(describe(&loaded)), Vec::new()))
            }
            WorkerRequest::Begin { width, height, frame, fps, keep } => {
                if payload.len() != frame_len(width, height)? {
                    return Err("The frame does not match its size.".to_owned());
                }
                let time = Time::new(frame, 1, fps).ok_or("Invalid frame rate.")?;
                let mut rgba = payload;
                flip_rows(&mut rgba, width);
                self.instances.retain(|id, _| keep.contains(id));
                self.frame = Some(Frame { width, height, time, rgba });
                Ok((None, Vec::new()))
            }
            WorkerRequest::Apply { instance, path, params } => {
                self.apply(instance, &path, &params)?;
                Ok((None, Vec::new()))
            }
            WorkerRequest::Finish => {
                let mut frame = self.frame.take().ok_or("No frame was started.")?;
                flip_rows(&mut frame.rgba, frame.width);
                Ok((None, frame.rgba))
            }
        }
    }

    fn load(&self, path: &str, size: (u32, u32)) -> Result<Loaded, String> {
        let fx = self
            .host
            .loader(path)
            // Threads a plugin leaves behind must not run unloaded code.
            .keep_loaded(true)
            .size(size.0, size.1)
            .load()
            .map_err(|error| error.to_string())?;
        let defaults = fx
            .param_values()
            .into_iter()
            .filter_map(|(index, value)| Some((index, to_wire(&value, size)?)))
            .collect();
        Ok(Loaded { path: path.to_owned(), fx, defaults })
    }

    fn apply(&mut self, id: String, path: &str, params: &BTreeMap<usize, AeParamValue>) -> Result<(), String> {
        let frame = self.frame.as_mut().ok_or("No frame was started.")?;
        let size = (frame.width, frame.height);
        if self.instances.get(&id).is_none_or(|loaded| loaded.path != path) {
            self.instances.remove(&id);
            let frame = self.frame.take();
            let loaded = self.load(path, size);
            self.frame = frame;
            self.instances.insert(id.clone(), loaded?);
        }
        let frame = self.frame.as_mut().ok_or("No frame was started.")?;
        let loaded = self.instances.get_mut(&id).ok_or("The plugin is not loaded.")?;
        let fx = &mut loaded.fx;

        let input = Layer::<Depth8>::from_rgba8(frame.rgba.clone(), size.0, size.1).map_err(|error| error.to_string())?;
        fx.set_input_layer(input);
        // Also clears the previous output, which an effect may leave untouched.
        fx.set_render_size(size.0, size.1);
        for (index, default) in &loaded.defaults {
            let Some(current) = fx.get_param(*index) else { continue };
            // A value of the wrong type (the plugin changed its parameters since
            // the Preset was saved) falls back to the default.
            let target = params
                .get(index)
                .and_then(|value| from_wire(value, &current, size))
                .or_else(|| from_wire(default, &current, size));
            if let Some(target) = target.filter(|target| *target != current) {
                fx.set_param(*index, target).map_err(|error| error.to_string())?;
            }
        }
        fx.set_time(frame.time);
        fx.render_frame().map_err(|error| error.to_string())?;
        let mut rgba = vec![0u8; frame.rgba.len()];
        fx.write_output_rgba8(&mut rgba).map_err(|error| error.to_string())?;
        frame.rgba = rgba;
        Ok(())
    }
}

fn describe(loaded: &Loaded) -> Vec<AeParamDescription> {
    let fx = &loaded.fx;
    (1..fx.param_count())
        .map(|index| {
            let range = fx.param_slider_range(index);
            let kind = match fx.param_kind(index) {
                Some(ParamKind::FloatSlider | ParamKind::FixedSlider) => "float",
                Some(ParamKind::Slider) => "integer",
                Some(ParamKind::Angle) => "angle",
                Some(ParamKind::Checkbox) => "checkbox",
                Some(ParamKind::Color) => "color",
                Some(ParamKind::Popup) => "popup",
                Some(ParamKind::Point) => "point",
                Some(ParamKind::Point3D) => "point3d",
                Some(ParamKind::GroupStart) => "groupStart",
                Some(ParamKind::GroupEnd) => "groupEnd",
                _ => "unsupported",
            };
            AeParamDescription {
                index,
                name: fx.param_name(index).unwrap_or_default().trim().to_owned(),
                kind: kind.to_owned(),
                min: range.map(|range| range.0),
                max: range.map(|range| range.1),
                choices: fx.param_choices(index),
                default: loaded.defaults.get(&index).cloned(),
                hidden: fx.param_hidden(index),
            }
        })
        .collect()
}

fn to_wire(value: &ParamValue, (width, height): (u32, u32)) -> Option<AeParamValue> {
    let (width, height) = (f64::from(width), f64::from(height));
    Some(match value {
        ParamValue::Float(value) => AeParamValue::Number(*value),
        ParamValue::Fixed(value) | ParamValue::Angle(value) => AeParamValue::Number(f64::from(*value)),
        ParamValue::Slider(value) | ParamValue::Popup(value) => AeParamValue::Number(f64::from(*value)),
        ParamValue::Checkbox(value) => AeParamValue::Bool(*value),
        ParamValue::Point { x, y } => AeParamValue::Vector(vec![f64::from(*x) / width, f64::from(*y) / height]),
        ParamValue::Point3D { x, y, z } => AeParamValue::Vector(vec![x / width, y / height, z / height]),
        ParamValue::Color { red, green, blue, .. } => AeParamValue::Color(format!("#{red:02x}{green:02x}{blue:02x}")),
        _ => return None,
    })
}

/// Reads `value` as the type `current` has, or `None` when it does not fit.
fn from_wire(value: &AeParamValue, current: &ParamValue, (width, height): (u32, u32)) -> Option<ParamValue> {
    let (width, height) = (f64::from(width), f64::from(height));
    Some(match (current, value) {
        (ParamValue::Float(_), AeParamValue::Number(value)) => ParamValue::Float(*value),
        (ParamValue::Fixed(_), AeParamValue::Number(value)) => ParamValue::Fixed(*value as f32),
        (ParamValue::Angle(_), AeParamValue::Number(value)) => ParamValue::Angle(*value as f32),
        (ParamValue::Slider(_), AeParamValue::Number(value)) => ParamValue::Slider(value.round() as i32),
        (ParamValue::Popup(_), AeParamValue::Number(value)) => ParamValue::Popup(value.round() as i32),
        (ParamValue::Checkbox(_), AeParamValue::Bool(value)) => ParamValue::Checkbox(*value),
        (ParamValue::Point { .. }, AeParamValue::Vector(value)) if value.len() == 2 => {
            ParamValue::Point { x: (value[0] * width) as f32, y: (value[1] * height) as f32 }
        }
        (ParamValue::Point3D { .. }, AeParamValue::Vector(value)) if value.len() == 3 => {
            ParamValue::Point3D { x: value[0] * width, y: value[1] * height, z: value[2] * height }
        }
        (ParamValue::Color { alpha, .. }, AeParamValue::Color(value)) => {
            let hex = value.strip_prefix('#').filter(|hex| hex.len() == 6)?;
            let rgb = u32::from_str_radix(hex, 16).ok()?;
            ParamValue::Color { red: (rgb >> 16) as u8, green: (rgb >> 8) as u8, blue: rgb as u8, alpha: *alpha }
        }
        _ => return None,
    })
}

/// A plugin crash must end this process at once instead of waiting behind a dialog.
fn suppress_crash_dialogs() {
    const SEM_FAILCRITICALERRORS: u32 = 0x0001;
    const SEM_NOGPFAULTERRORBOX: u32 = 0x0002;
    #[link(name = "kernel32")]
    extern "system" {
        fn SetErrorMode(mode: u32) -> u32;
    }
    // SAFETY: only changes this process's error mode.
    unsafe { SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX) };
}

/// Keeps stdout for the protocol and points everything a plugin prints
/// (`printf`, `std::cout`, `WriteFile`) at stderr instead.
fn take_protocol_stdout() -> io::Result<File> {
    use std::os::windows::io::{AsHandle, AsRawHandle, OwnedHandle};
    const STD_OUTPUT_HANDLE: u32 = -11i32 as u32;
    #[link(name = "kernel32")]
    extern "system" {
        fn SetStdHandle(which: u32, handle: *mut std::ffi::c_void) -> i32;
    }
    extern "C" {
        fn _dup2(from: i32, to: i32) -> i32;
    }
    let protocol: OwnedHandle = io::stdout().as_handle().try_clone_to_owned()?;
    // SAFETY: both only redirect this process's own standard streams. fd 1 may
    // not be open in a GUI-subsystem process; then there is nothing to redirect.
    unsafe {
        SetStdHandle(STD_OUTPUT_HANDLE, io::stderr().as_raw_handle().cast());
        _dup2(2, 1);
    }
    Ok(File::from(protocol))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn values_convert_to_the_type_the_plugin_declared() {
        let size = (200, 100);
        let point = ParamValue::Point { x: 100.0, y: 25.0 };
        assert_eq!(to_wire(&point, size), Some(AeParamValue::Vector(vec![0.5, 0.25])));
        // The same stored value lands on the same place of a larger frame.
        assert_eq!(
            from_wire(&AeParamValue::Vector(vec![0.5, 0.25]), &point, (400, 200)),
            Some(ParamValue::Point { x: 200.0, y: 50.0 })
        );
        let color = ParamValue::Color { red: 0, green: 0, blue: 0, alpha: 7 };
        assert_eq!(
            from_wire(&AeParamValue::Color("#ff8001".into()), &color, size),
            Some(ParamValue::Color { red: 255, green: 128, blue: 1, alpha: 7 })
        );
        assert_eq!(from_wire(&AeParamValue::Number(2.6), &ParamValue::Popup(1), size), Some(ParamValue::Popup(3)));
    }

    #[test]
    fn values_of_another_type_are_rejected() {
        let size = (10, 10);
        assert_eq!(from_wire(&AeParamValue::Bool(true), &ParamValue::Float(0.0), size), None);
        assert_eq!(from_wire(&AeParamValue::Vector(vec![1.0]), &ParamValue::Point { x: 0.0, y: 0.0 }, size), None);
        let color = ParamValue::Color { red: 0, green: 0, blue: 0, alpha: 0 };
        for bad in ["ff8001", "#ff80", "#gggggg", "#日本"] {
            assert_eq!(from_wire(&AeParamValue::Color(bad.into()), &color, size), None);
        }
    }
}
