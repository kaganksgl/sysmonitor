#[cfg(not(windows))]
compile_error!("sysmonitor yalnızca Windows için yazılmıştır");

pub mod commands;
pub mod models;
pub mod monitoring;
pub mod services;
pub mod utils;

use tauri::Manager;

use services::{
    desktop_service,
    monitoring_service::{self, LatestStats, RefreshInterval},
    settings_service::SettingsStore,
    tray_service,
    window_service::{self, ContentHeight},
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
        .manage(LatestStats::default())
        .manage(RefreshInterval::default())
        .manage(ContentHeight::default())
        .invoke_handler(tauri::generate_handler![
            commands::system::get_system_stats,
            commands::settings::get_settings,
            commands::settings::save_settings,
            commands::window::fit_window,
            commands::window::show_widget,
            commands::app::get_autostart,
            commands::app::set_autostart,
            commands::app::quit_app,
        ])
        .setup(|app| {
            let store = SettingsStore::load(app.path().app_config_dir()?.join("settings.json"));
            let settings = store.settings();
            app.state::<RefreshInterval>()
                .set(settings.refresh_interval);
            app.manage(store);

            window_service::init(app.handle())?;
            desktop_service::init(app.handle());
            if let Err(err) = commands::settings::apply_blur(app.handle(), &settings) {
                eprintln!("{err}");
            }

            tray_service::create(app.handle())?;
            monitoring_service::start(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
