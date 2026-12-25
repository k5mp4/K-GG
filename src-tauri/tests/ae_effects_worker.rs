//! The whole native After Effects path against a plugin installed on this
//! machine: catalogue, worker process, parameters, pixels.
//!
//! No plugin ships with K-GG, so each test skips itself when Adobe's
//! `SDK_Noise` sample is not in the shared plug-in folder.
#![cfg(windows)]

use kagaribi_grad_lib::ae_effects::AeEffectsProbe;
use serde_json::json;
use std::path::PathBuf;

const NOISE: &str = "ADBE SDK_Noise";

fn media_core() -> PathBuf {
    PathBuf::from(std::env::var_os("ProgramFiles").unwrap_or_default()).join(r"Adobe\Common\Plug-ins\7.0\MediaCore")
}

fn worker() -> PathBuf {
    env!("CARGO_BIN_EXE_kagaribi_grad").into()
}

fn noise_probe() -> Option<AeEffectsProbe> {
    // A folder of its own, so other installed plugins do not take part.
    let folder = std::env::temp_dir().join(format!("kgg-ae-worker-{}-{:?}", std::process::id(), std::thread::current().id()));
    std::fs::create_dir_all(&folder).ok()?;
    if std::fs::copy(media_core().join("SDK_Noise.aex"), folder.join("SDK_Noise.aex")).is_err() {
        eprintln!("skipped: SDK_Noise.aex is not installed");
        return None;
    }
    Some(AeEffectsProbe::new(worker(), &[folder]))
}

fn frame() -> Vec<u8> {
    // Bottom row first, as WebGL reads it: the bottom half is orange, the top white.
    (0..64 * 32).flat_map(|pixel| if pixel < 64 * 16 { [160, 96, 32, 255] } else { [255, 255, 255, 255] }).collect()
}

fn request(effects: serde_json::Value) -> serde_json::Value {
    json!({ "width": 64, "height": 32, "frame": 1, "fps": 30, "effects": effects })
}

#[test]
fn an_installed_plugin_renders_with_its_parameters() {
    let Some(probe) = noise_probe() else { return };
    assert_eq!(probe.plugins(), [(NOISE.to_owned(), "SDK_Noise".to_owned())]);
    let params = probe.describe(NOISE).unwrap();
    assert_eq!((&params[0]["kind"], &params[0]["default"]), (&json!("float"), &json!(10.0)));

    let render = |amount: f64| {
        let effects = json!([{ "id": "a", "plugin": NOISE, "params": { "1": amount } }]);
        let (statuses, pixels) = probe.render(&request(effects), &frame()).unwrap();
        assert_eq!(statuses[0]["state"], "ok", "{statuses}");
        pixels
    };
    // No noise leaves the frame as it was, which also checks channel and row order.
    assert_eq!(render(0.0), frame());
    let noisy = render(100.0);
    assert_ne!(noisy, frame());
    assert!(noisy.chunks(4).all(|pixel| pixel[3] == 255));
    // The value set before does not stick to the instance.
    assert_eq!(render(0.0), frame());
}

#[test]
fn an_effect_that_cannot_run_leaves_the_others_alone() {
    let Some(probe) = noise_probe() else { return };
    let effects = json!([
        { "id": "gone", "plugin": "NOT INSTALLED" },
        { "id": "noise", "plugin": NOISE, "params": { "1": 100, "99": 5 } },
    ]);
    let (statuses, pixels) = probe.render(&request(effects), &frame()).unwrap();
    assert_eq!((&statuses[0]["state"], &statuses[1]["state"]), (&json!("missing"), &json!("ok")));
    assert_ne!(pixels, frame());
}

/// Renders every plugin installed on this machine once and prints the result:
/// `cargo test --test ae_effects_worker -- --ignored --nocapture`.
#[test]
#[ignore = "loads every installed third-party plugin"]
fn survey_installed_plugins() {
    let probe = AeEffectsProbe::new(worker(), &[media_core()]);
    let mut counts = std::collections::BTreeMap::<String, usize>::new();
    for (key, name) in probe.plugins() {
        let started = std::time::Instant::now();
        let effects = json!([{ "id": key, "plugin": key }]);
        let (state, message) = match probe.render(&request(effects), &frame()) {
            Ok((statuses, _)) => (statuses[0]["state"].as_str().unwrap_or("?").to_owned(), statuses[0]["message"].clone()),
            Err(error) => ("error".to_owned(), json!(error)),
        };
        println!("{state:8} {:>6} ms  {name} [{key}] {message}", started.elapsed().as_millis());
        *counts.entry(state).or_default() += 1;
    }
    println!("{counts:?}");
}
