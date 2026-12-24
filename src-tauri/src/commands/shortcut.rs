use serde::Serialize;
use tauri::{AppHandle, State};

use crate::services::{
    settings_service::SettingsStore,
    shortcut_service::{self, ShortcutError},
};

#[derive(Serialize)]
pub struct ShortcutState {
    /// "Ctrl+Alt+M" biçiminde
    shortcut: Option<String>,
    /// Başka bir program aynı kısayolu aldıysa kayıtlı olduğu halde çalışmaz
    active: bool,
}

#[tauri::command]
pub fn get_shortcut(store: State<'_, SettingsStore>) -> ShortcutState {
    ShortcutState {
        shortcut: store.shortcut().map(|shortcut| shortcut.to_string()),
        active: shortcut_service::is_active(),
    }
}

#[tauri::command]
pub fn set_shortcut(app: AppHandle, shortcut: Option<String>) -> Result<(), ShortcutError> {
    let shortcut = shortcut
        .map(|text| text.parse())
        .transpose()
        .map_err(|()| ShortcutError::Invalid);
    match shortcut {
        Ok(shortcut) => shortcut_service::change(&app, shortcut),
        Err(err) => {
            shortcut_service::pause(&app, false);
            Err(err)
        }
    }
}

#[tauri::command]
pub fn pause_shortcut(app: AppHandle, paused: bool) {
    shortcut_service::pause(&app, paused);
}
