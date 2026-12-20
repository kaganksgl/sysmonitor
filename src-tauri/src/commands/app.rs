use tauri::AppHandle;

use crate::services::tray_service;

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
