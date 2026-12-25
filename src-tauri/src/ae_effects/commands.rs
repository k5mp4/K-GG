//! Tauri commands for After Effects effects, and the checks on what the
//! renderer sends.

use super::catalog::{scan, shared_plugin_folder, AePlugin};
use super::client::{AeEffectRequest, AeEffectStatus, AeWorkerClient, WorkerProcess, MAX_EFFECTS};
use super::protocol::{frame_len, AeParamDescription};
use super::WORKER_ARG;
use crate::spout_shared_frames::native::{close_on_ui_thread, create_and_post, UiThreadBuffer};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

const FOLDERS_FILE: &str = "ae-plugin-folders.json";
/// Property of the message the shared frame buffer arrives with in the page.
const SHARED_FRAME_MESSAGE: &str = "kggAeFrame";

/// The memory the page and K-GG exchange frames through: the page writes the
/// input, [`render_ae_shared_frame`] replaces it with the result. A frame as an
/// IPC body takes seconds on WebView2 (see `spout_shared_frames`).
struct SharedFrame {
    generation: u64,
    buffers: Vec<UiThreadBuffer>,
}

#[derive(Clone)]
pub struct AeEffectsState {
    plugins: Arc<Mutex<Option<Vec<AePlugin>>>>,
    client: Arc<Mutex<AeWorkerClient>>,
    /// Reachable without `client`'s lock, which a render holds while it waits.
    process: WorkerProcess,
    shared: Arc<Mutex<Option<SharedFrame>>>,
}

impl AeEffectsState {
    pub fn new() -> Self {
        Self::with_program(std::env::current_exe().unwrap_or_default())
    }

    fn with_program(program: PathBuf) -> Self {
        let client = AeWorkerClient::new(program, vec![WORKER_ARG.to_owned()]);
        let process = client.process();
        Self { plugins: Arc::default(), client: Arc::new(Mutex::new(client)), process, shared: Arc::default() }
    }

    pub fn shutdown(&self) {
        self.process.kill();
    }

    fn path_of(&self, key: &str) -> Option<String> {
        let plugins = lock(&self.plugins);
        let plugin = plugins.as_ref()?.iter().find(|plugin| plugin.key == key)?;
        Some(plugin.path.to_string_lossy().into_owned())
    }

    fn render(&self, request: &RenderRequest, rgba: &[u8]) -> Result<(Vec<u8>, Vec<AeEffectStatus>), String> {
        lock(&self.client).render(
            (request.width, request.height),
            (request.frame, request.fps),
            &request.effects,
            |key| self.path_of(key),
            rgba,
        )
    }

    fn render_body(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        let (request, rgba) = parse_render_body(body)?;
        let (pixels, statuses) = self.render(&request, rgba)?;
        encode_render_answer(&statuses, &pixels)
    }

    /// Runs `access` on the shared frame, which stays mapped while the lock is held.
    fn with_shared_frame<T>(&self, generation: u64, access: impl FnOnce(&mut [u8]) -> T) -> Result<T, String> {
        let shared = lock(&self.shared);
        let buffer = shared
            .as_ref()
            .filter(|frame| frame.generation == generation)
            .and_then(|frame| frame.buffers.first())
            .ok_or("The shared frame was replaced.")?;
        // SAFETY: the address comes from ICoreWebView2SharedBuffer::Buffer and
        // stays mapped until the buffer is closed, which happens only after it
        // was taken out of `shared` under this lock. The page leaves the memory
        // alone while its render call is pending; any byte is a valid u8.
        Ok(access(unsafe { std::slice::from_raw_parts_mut(buffer.mapped.address as *mut u8, buffer.mapped.length) }))
    }

    fn release_shared_frame(&self, window: &WebviewWindow) {
        let frame = lock(&self.shared).take();
        if let Some(frame) = frame {
            close_on_ui_thread(window, frame.buffers);
        }
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

#[derive(Debug, Deserialize)]
pub struct RenderRequest {
    width: u32,
    height: u32,
    frame: i32,
    fps: u32,
    effects: Vec<AeEffectRequest>,
}

/// The body is a little-endian `u32` JSON length, the JSON and the pixels, so
/// frames never pass through JSON.
fn parse_render_body(body: &[u8]) -> Result<(RenderRequest, &[u8]), String> {
    let too_short = || "The render request is too short.".to_owned();
    let (len, rest) = body.split_first_chunk::<4>().ok_or_else(too_short)?;
    let (json, rgba) = rest.split_at_checked(u32::from_le_bytes(*len) as usize).ok_or_else(too_short)?;
    let request: RenderRequest =
        serde_json::from_slice(json).map_err(|error| format!("Invalid render request: {error}"))?;
    check_render_request(&request, rgba.len())?;
    Ok((request, rgba))
}

fn check_render_request(request: &RenderRequest, pixels: usize) -> Result<(), String> {
    if pixels != frame_len(request.width, request.height)? {
        return Err("The frame does not match its size.".to_owned());
    }
    if request.effects.len() > MAX_EFFECTS {
        return Err(format!("At most {MAX_EFFECTS} After Effects effects can run."));
    }
    if !(1..=240).contains(&request.fps) || request.frame < 0 {
        return Err("Invalid frame time.".to_owned());
    }
    Ok(())
}

fn encode_render_answer(statuses: &[AeEffectStatus], pixels: &[u8]) -> Result<Vec<u8>, String> {
    let json = serde_json::to_vec(statuses).map_err(|error| error.to_string())?;
    let mut answer = Vec::with_capacity(4 + json.len() + pixels.len());
    answer.extend_from_slice(&(json.len() as u32).to_le_bytes());
    answer.extend_from_slice(&json);
    answer.extend_from_slice(pixels);
    Ok(answer)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AeEffectsCatalog {
    supported: bool,
    shared_folder: Option<String>,
    folders: Vec<String>,
    plugins: Vec<AePlugin>,
}

fn folders_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_config_dir().map_err(|error| error.to_string())?.join(FOLDERS_FILE))
}

fn load_folders(file: &Path) -> Vec<PathBuf> {
    std::fs::read(file).ok().and_then(|json| serde_json::from_slice(&json).ok()).unwrap_or_default()
}

fn save_folders(file: &Path, folders: &[PathBuf]) -> Result<(), String> {
    let write = || -> std::io::Result<()> {
        if let Some(parent) = file.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(file, serde_json::to_vec_pretty(folders)?)
    };
    write().map_err(|error| format!("The plug-in folder list could not be saved: {error}"))
}

fn read_catalog(app: &AppHandle, state: &AeEffectsState, rescan: bool) -> Result<AeEffectsCatalog, String> {
    let shared = shared_plugin_folder();
    let folders = load_folders(&folders_file(app)?);
    let mut plugins = lock(&state.plugins);
    if rescan || plugins.is_none() {
        let roots: Vec<PathBuf> = shared.iter().chain(&folders).cloned().collect();
        *plugins = Some(scan(&roots));
    }
    let text = |path: &PathBuf| path.to_string_lossy().into_owned();
    Ok(AeEffectsCatalog {
        supported: true,
        shared_folder: shared.as_ref().map(text),
        folders: folders.iter().map(text).collect(),
        plugins: plugins.clone().unwrap_or_default(),
    })
}

/// Scanning, plugin calls and dialogs block, so none run on an async worker.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn get_ae_effects_catalog(
    app: AppHandle,
    state: State<'_, AeEffectsState>,
    rescan: bool,
) -> Result<AeEffectsCatalog, String> {
    let state = state.inner().clone();
    blocking(move || read_catalog(&app, &state, rescan)).await
}

/// The folder comes from the native dialog and never from the renderer.
#[tauri::command]
pub async fn add_ae_plugin_folder(
    app: AppHandle,
    state: State<'_, AeEffectsState>,
) -> Result<AeEffectsCatalog, String> {
    let state = state.inner().clone();
    blocking(move || {
        let Some(folder) = app.dialog().file().blocking_pick_folder() else {
            return read_catalog(&app, &state, false);
        };
        let folder = folder.into_path().map_err(|error| error.to_string())?;
        let file = folders_file(&app)?;
        let mut folders = load_folders(&file);
        if !folders.contains(&folder) {
            folders.push(folder);
            save_folders(&file, &folders)?;
        }
        read_catalog(&app, &state, true)
    })
    .await
}

#[tauri::command]
pub async fn remove_ae_plugin_folder(
    app: AppHandle,
    state: State<'_, AeEffectsState>,
    folder: String,
) -> Result<AeEffectsCatalog, String> {
    let state = state.inner().clone();
    blocking(move || {
        let file = folders_file(&app)?;
        let mut folders = load_folders(&file);
        folders.retain(|known| known.to_string_lossy() != folder);
        save_folders(&file, &folders)?;
        read_catalog(&app, &state, true)
    })
    .await
}

#[tauri::command]
pub async fn describe_ae_plugin(
    app: AppHandle,
    state: State<'_, AeEffectsState>,
    plugin: String,
) -> Result<Vec<AeParamDescription>, String> {
    let state = state.inner().clone();
    blocking(move || {
        read_catalog(&app, &state, false)?;
        let path = state.path_of(&plugin).ok_or("The plugin is not installed.")?;
        lock(&state.client).describe(&plugin, &path)
    })
    .await
}

/// Creates the shared frame for `width`x`height` and posts it to the page as
/// `{ "kggAeFrame": { generation, slot, width, height } }`. Fails when WebView2
/// has no SharedBuffer; the page then uses [`render_ae_effects`].
#[tauri::command]
pub async fn create_ae_frame_buffer(
    window: WebviewWindow,
    state: State<'_, AeEffectsState>,
    generation: u64,
    width: u32,
    height: u32,
) -> Result<(), String> {
    let size = frame_len(width, height)? as u64;
    let state = state.inner().clone();
    blocking(move || {
        state.release_shared_frame(&window);
        let buffers = create_and_post(&window, SHARED_FRAME_MESSAGE, size, 1, generation, width, height)?;
        *lock(&state.shared) = Some(SharedFrame { generation, buffers });
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn release_ae_frame_buffer(window: WebviewWindow, state: State<'_, AeEffectsState>) -> Result<(), String> {
    state.release_shared_frame(&window);
    Ok(())
}

#[tauri::command]
pub async fn render_ae_shared_frame(
    app: AppHandle,
    state: State<'_, AeEffectsState>,
    generation: u64,
    request: RenderRequest,
) -> Result<Vec<AeEffectStatus>, String> {
    let state = state.inner().clone();
    blocking(move || {
        read_catalog(&app, &state, false)?;
        // The lock is not held while plugins run, so a resize never waits for them.
        let rgba = state.with_shared_frame(generation, |frame| frame.to_vec())?;
        check_render_request(&request, rgba.len())?;
        let (pixels, statuses) = state.render(&request, &rgba)?;
        state.with_shared_frame(generation, |frame| frame.copy_from_slice(&pixels))?;
        Ok(statuses)
    })
    .await
}

/// Fallback without shared memory: the frame is the raw IPC body.
#[tauri::command]
pub async fn render_ae_effects(
    app: AppHandle,
    state: State<'_, AeEffectsState>,
    request: Request<'_>,
) -> Result<Response, String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("Frames must be sent as a raw binary body.".to_owned());
    };
    let (body, state) = (body.clone(), state.inner().clone());
    blocking(move || {
        read_catalog(&app, &state, false)?;
        state.render_body(&body).map(Response::new)
    })
    .await
}

#[tauri::command]
pub async fn retry_ae_effects(state: State<'_, AeEffectsState>) -> Result<(), String> {
    let state = state.inner().clone();
    blocking(move || {
        lock(&state.client).retry();
        Ok(())
    })
    .await
}

/// Test access to the whole native path without a Tauri app.
#[doc(hidden)]
pub struct AeEffectsProbe(AeEffectsState);

#[doc(hidden)]
impl AeEffectsProbe {
    pub fn new(program: PathBuf, folders: &[PathBuf]) -> Self {
        let state = AeEffectsState::with_program(program);
        *lock(&state.plugins) = Some(scan(folders));
        Self(state)
    }

    /// `(key, name)` of every plugin found.
    pub fn plugins(&self) -> Vec<(String, String)> {
        let plugins = lock(&self.0.plugins);
        plugins.iter().flatten().map(|plugin| (plugin.key.clone(), plugin.name.clone())).collect()
    }

    pub fn describe(&self, key: &str) -> Result<serde_json::Value, String> {
        let path = self.0.path_of(key).ok_or("not installed")?;
        let params = lock(&self.0.client).describe(key, &path)?;
        serde_json::to_value(params).map_err(|error| error.to_string())
    }

    /// `request` is the JSON part of a render body. Returns the statuses and pixels.
    pub fn render(&self, request: &serde_json::Value, rgba: &[u8]) -> Result<(serde_json::Value, Vec<u8>), String> {
        let json = request.to_string();
        let mut body = (json.len() as u32).to_le_bytes().to_vec();
        body.extend_from_slice(json.as_bytes());
        body.extend_from_slice(rgba);
        let answer = self.0.render_body(&body)?;
        let (len, rest) = answer.split_first_chunk::<4>().ok_or("short answer")?;
        let (json, pixels) = rest.split_at(u32::from_le_bytes(*len) as usize);
        Ok((serde_json::from_slice(json).map_err(|error| error.to_string())?, pixels.to_vec()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn body(json: &str, pixels: usize) -> Vec<u8> {
        let mut body = (json.len() as u32).to_le_bytes().to_vec();
        body.extend_from_slice(json.as_bytes());
        body.resize(body.len() + pixels, 0);
        body
    }

    #[test]
    fn render_bodies_are_checked_before_they_reach_the_worker() {
        let valid = r#"{"width":2,"height":2,"frame":0,"fps":30,"effects":[]}"#;
        assert!(parse_render_body(&body(valid, 16)).is_ok());
        assert!(parse_render_body(&body(valid, 15)).is_err());
        assert!(parse_render_body(&[1, 2]).is_err());
        assert!(parse_render_body(&u32::MAX.to_le_bytes()).is_err());
        assert!(parse_render_body(&body(&valid.replace(":30", ":0"), 16)).is_err());
        assert!(parse_render_body(&body(&valid.replace("\"frame\":0", "\"frame\":-1"), 16)).is_err());
        let many = format!("[{}]", vec![r#"{"id":"a","plugin":"b"}"#; MAX_EFFECTS + 1].join(","));
        assert!(parse_render_body(&body(&valid.replace("[]", &many), 16)).is_err());
    }

    #[test]
    fn the_folder_list_survives_a_restart() {
        let file = std::env::temp_dir().join(format!("kgg-ae-folders-{}", uuid::Uuid::new_v4())).join(FOLDERS_FILE);
        assert!(load_folders(&file).is_empty());
        let folders = vec![PathBuf::from("D:\\プラグイン")];
        save_folders(&file, &folders).unwrap();
        assert_eq!(load_folders(&file), folders);
        std::fs::remove_dir_all(file.parent().unwrap()).unwrap();
    }
}
