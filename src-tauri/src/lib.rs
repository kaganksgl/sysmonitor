pub mod commands;
pub mod models;
pub mod monitoring;
pub mod services;
pub mod utils;

use tauri::Manager;

use services::monitoring_service::{self, LatestStats};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(LatestStats::default())
        .invoke_handler(tauri::generate_handler![
            commands::system::get_system_stats,
            commands::system::set_blur,
        ])
        .setup(|app| {
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(hwnd) = window.hwnd() {
                    utils::window_effects::round_corners(hwnd.0);
                }
            }

            monitoring_service::start(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
