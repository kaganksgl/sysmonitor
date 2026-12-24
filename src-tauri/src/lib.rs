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
    monitoring_service::{self, LatestStats, RefreshInterval, Wanted},
    settings_service::SettingsStore,
    shortcut_service, tray_service,
    update_service::{self, AvailableUpdate},
    window_service::{self, ContentSize},
};

const MAX_LOG_BYTES: u128 = 512 * 1024;

pub fn run() {
    tauri::Builder::default()
        // İkinci kez açılmaya çalışılırsa yeni kopya başlamaz, mevcut widget gösterilir.
        // Diğer eklentilerden önce kaydedilmesi gerekir.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray_service::show_window(app);
        }))
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .max_file_size(MAX_LOG_BYTES)
                .rotation_strategy(tauri_plugin_log::RotationStrategy::KeepOne)
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .manage(LatestStats::default())
        .manage(RefreshInterval::default())
        .manage(Wanted::default())
        .manage(AvailableUpdate::default())
        .manage(ContentSize::default())
        .invoke_handler(tauri::generate_handler![
            commands::system::get_system_stats,
            commands::system::watch_processes,
            commands::settings::get_settings,
            commands::settings::save_settings,
            commands::shortcut::get_shortcut,
            commands::shortcut::set_shortcut,
            commands::shortcut::pause_shortcut,
            commands::window::fit_window,
            commands::window::show_widget,
            commands::app::get_autostart,
            commands::app::set_autostart,
            commands::app::quit_app,
            commands::app::get_version,
            commands::app::get_update,
            commands::app::install_update,
            commands::app::open_link,
        ])
        .setup(|app| {
            log_panics();
            log::info!("sysmonitor {} başladı", app.package_info().version);

            let store = SettingsStore::load(app.path().app_config_dir()?.join("settings.json"));
            let settings = store.settings();
            commands::settings::apply_measuring(app.handle(), &settings);
            app.manage(store);

            window_service::init(app.handle())?;
            window_service::apply_size(app.handle())?;
            desktop_service::init();
            desktop_service::set_always_on_top(settings.always_on_top);
            shortcut_service::init(app.handle());
            if let Err(err) = commands::settings::apply_blur(app.handle(), &settings) {
                log::error!("{err}");
            }

            tray_service::create(app.handle(), settings.language.locale())?;
            monitoring_service::start(app.handle().clone());
            update_service::start(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Yayın sürümünde konsol yoktur; çökme nedeni günlük dosyasına yazılır.
fn log_panics() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        log::error!("{info}");
        log::logger().flush();
        default_hook(info);
    }));
}
