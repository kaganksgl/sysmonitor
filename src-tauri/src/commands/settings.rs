use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Manager, State};

use crate::{
    models::settings::Settings,
    services::{
        monitoring_service::RefreshInterval, settings_service::SettingsStore, tray_service,
        window_service,
    },
    utils::{locale::Locale, window_effects},
};

/// Ayarlar ve "otomatik" seçeneğinin çözülmüş hali
#[derive(Serialize)]
pub struct AppliedSettings {
    settings: Settings,
    locale: Locale,
}

impl From<Settings> for AppliedSettings {
    fn from(settings: Settings) -> Self {
        Self {
            locale: settings.language.locale(),
            settings,
        }
    }
}

#[tauri::command]
pub fn get_settings(store: State<'_, SettingsStore>) -> AppliedSettings {
    store.settings().into()
}

/// Ayarları denetler, uygular ve kaydeder. Gerçekte uygulanan ayarları döndürür.
#[tauri::command]
pub fn save_settings(app: AppHandle, settings: Value) -> Result<AppliedSettings, String> {
    let settings = Settings::from_json(&settings);
    let store = app.state::<SettingsStore>();
    let previous = store.settings();
    store
        .set_settings(settings.clone())
        .map_err(|err| err.to_string())?;
    if settings.blur != previous.blur {
        apply_blur(&app, &settings)?;
    }
    app.state::<RefreshInterval>()
        .set(settings.refresh_interval);
    if settings.language != previous.language {
        tray_service::set_locale(&app, settings.language.locale());
    }
    Ok(settings.into())
}

/// Pencerenin arkasındaki blur efektini ayarlara göre uygular.
pub fn apply_blur(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let Some(window) = window_service::main_window(app) else {
        return Ok(());
    };
    window_effects::apply_blur(&window, settings.blur)
}
