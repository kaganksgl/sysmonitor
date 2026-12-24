use serde_json::Value;
use tauri::{AppHandle, Manager, State};

use crate::{
    models::settings::Settings,
    services::{
        monitoring_service::RefreshInterval, settings_service::SettingsStore, window_service,
    },
    utils::window_effects,
};

#[tauri::command]
pub fn get_settings(store: State<'_, SettingsStore>) -> Settings {
    store.settings()
}

/// Ayarları denetler, uygular ve kaydeder. Gerçekte uygulanan ayarları döndürür.
#[tauri::command]
pub fn save_settings(app: AppHandle, settings: Value) -> Result<Settings, String> {
    let settings = Settings::from_json(&settings);
    let store = app.state::<SettingsStore>();
    let previous = store.settings();
    store
        .set_settings(settings.clone())
        .map_err(|err| err.to_string())?;
    if settings.blur != previous.blur {
        apply_blur(&app, &settings)?;
    }
    app.state::<RefreshInterval>().set(settings.refresh_interval);
    Ok(settings)
}

/// Pencerenin arkasındaki blur efektini ayarlara göre uygular.
pub fn apply_blur(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let Some(window) = window_service::main_window(app) else {
        return Ok(());
    };
    let hwnd = window.hwnd().map_err(|err| err.to_string())?;
    window_effects::apply_blur(hwnd.0, settings.blur)
}
