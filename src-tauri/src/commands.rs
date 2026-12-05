use crate::models::AppState;
use crate::persistence::{self, PersistenceError};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

pub struct AppStore(pub Mutex<AppState>);

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandError {
    pub message: String,
}

impl From<PersistenceError> for CommandError {
    fn from(value: PersistenceError) -> Self {
        Self {
            message: value.to_string(),
        }
    }
}

impl From<String> for CommandError {
    fn from(message: String) -> Self {
        Self { message }
    }
}

fn app_data_dir(app: &AppHandle) -> Result<std::path::PathBuf, CommandError> {
    app.path()
        .app_data_dir()
        .map_err(|err| CommandError::from(err.to_string()))
}

#[tauri::command]
pub fn load_state(store: State<'_, AppStore>) -> Result<AppState, CommandError> {
    let state = store
        .0
        .lock()
        .map_err(|_| CommandError::from("state lock poisoned".to_string()))?;
    Ok(state.clone())
}

#[tauri::command]
pub fn save_state(
    app: AppHandle,
    store: State<'_, AppStore>,
    next: AppState,
) -> Result<(), CommandError> {
    let dir = app_data_dir(&app)?;
    let path = persistence::state_path(&dir);
    persistence::save_atomic(&path, &next)?;

    let mut state = store
        .0
        .lock()
        .map_err(|_| CommandError::from("state lock poisoned".to_string()))?;
    *state = next;
    Ok(())
}

#[tauri::command]
pub fn hide_to_tray(app: AppHandle) -> Result<(), CommandError> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .hide()
            .map_err(|err| CommandError::from(err.to_string()))?;
    }
    Ok(())
}

/// Ensures the sticky note stays above other normal windows while visible.
pub fn ensure_always_on_top(window: &tauri::WebviewWindow) -> Result<(), CommandError> {
    window
        .set_always_on_top(true)
        .map_err(|err| CommandError::from(err.to_string()))
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> Result<(), CommandError> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .show()
            .map_err(|err| CommandError::from(err.to_string()))?;
        ensure_always_on_top(&window)?;
        window
            .set_focus()
            .map_err(|err| CommandError::from(err.to_string()))?;
    }
    Ok(())
}
