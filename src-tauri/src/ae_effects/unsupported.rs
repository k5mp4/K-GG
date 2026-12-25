//! Commands and state for platforms K-GG does not host plugins on.

const MESSAGE: &str = "After Effects plugins are available in the Windows desktop app.";

pub struct AeEffectsState;

impl AeEffectsState {
    pub fn new() -> Self {
        Self
    }

    pub fn shutdown(&self) {}
}

#[tauri::command]
pub fn get_ae_effects_catalog() -> serde_json::Value {
    serde_json::json!({ "supported": false, "sharedFolder": null, "folders": [], "plugins": [] })
}

#[tauri::command]
pub fn add_ae_plugin_folder() -> Result<(), String> {
    Err(MESSAGE.to_owned())
}

#[tauri::command]
pub fn remove_ae_plugin_folder() -> Result<(), String> {
    Err(MESSAGE.to_owned())
}

#[tauri::command]
pub fn describe_ae_plugin() -> Result<(), String> {
    Err(MESSAGE.to_owned())
}

#[tauri::command]
pub fn create_ae_frame_buffer() -> Result<(), String> {
    Err(MESSAGE.to_owned())
}

#[tauri::command]
pub fn release_ae_frame_buffer() {}

#[tauri::command]
pub fn render_ae_shared_frame() -> Result<(), String> {
    Err(MESSAGE.to_owned())
}

#[tauri::command]
pub fn render_ae_effects() -> Result<(), String> {
    Err(MESSAGE.to_owned())
}

#[tauri::command]
pub fn retry_ae_effects() -> Result<(), String> {
    Err(MESSAGE.to_owned())
}
