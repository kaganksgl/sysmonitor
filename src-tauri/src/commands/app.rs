use serde::Deserialize;
use tauri::{AppHandle, Manager, State};

use crate::services::{
    tray_service,
    update_service::{self, AvailableUpdate},
};

/// Widget Windows açılışında başlıyor mu?
#[tauri::command]
pub fn get_autostart(app: AppHandle) -> bool {
    tray_service::is_autostart_enabled(&app)
}

/// Windows açılışında başlatmayı açar/kapatır. Gerçekte uygulanan durumu döndürür.
#[tauri::command]
pub fn set_autostart(app: AppHandle, enabled: bool) -> Result<bool, String> {
    tray_service::set_autostart(&app, enabled)
}

/// Uygulamadan tamamen çıkar (tepsi simgesi dahil).
#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
pub fn get_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

/// Bulunmuş yeni sürüm varsa numarası
#[tauri::command]
pub fn get_update(update: State<'_, AvailableUpdate>) -> Option<String> {
    update.0.lock().ok().and_then(|slot| slot.clone())
}

/// Yeni sürümü indirip kurar; başarılı olursa uygulama yeniden başlar.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    update_service::install(&app).await
}

/// "Hakkında" bölümünden açılabilen yerler. Arayüz adres gönderemez, yalnızca bunları seçebilir.
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Link {
    Project,
    Releases,
    Logs,
}

const PROJECT_URL: &str = env!("CARGO_PKG_REPOSITORY");

#[tauri::command]
pub fn open_link(app: AppHandle, link: Link) -> Result<(), String> {
    let no_app = None::<&str>;
    match link {
        Link::Project => tauri_plugin_opener::open_url(PROJECT_URL, no_app),
        Link::Releases => tauri_plugin_opener::open_url(format!("{PROJECT_URL}/releases"), no_app),
        Link::Logs => {
            let folder = app.path().app_log_dir().map_err(|err| err.to_string())?;
            tauri_plugin_opener::open_path(folder, no_app)
        }
    }
    .map_err(|err| {
        log::error!("bağlantı açılamadı: {err}");
        err.to_string()
    })
}
