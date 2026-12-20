pub mod commands;
pub mod models;
pub mod monitoring;
pub mod services;
pub mod utils;

use tauri::Manager;

use services::{
    monitoring_service::{self, LatestStats, RefreshInterval},
    tray_service,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // İkinci kez açılmaya çalışılırsa yeni kopya başlamaz, mevcut widget gösterilir.
        // Diğer eklentilerden önce kaydedilmesi gerekir.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray_service::show_window(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_opener::init())
        .manage(LatestStats::default())
        .manage(RefreshInterval::default())
        .invoke_handler(tauri::generate_handler![
            commands::system::get_system_stats,
            commands::system::set_blur,
            commands::system::set_refresh_interval,
            commands::app::get_autostart,
            commands::app::set_autostart,
            commands::app::quit_app,
        ])
        .setup(|app| {
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(hwnd) = window.hwnd() {
                    utils::window_effects::round_corners(hwnd.0);
                }
            }

            tray_service::create(app.handle())?;
            monitoring_service::start(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
