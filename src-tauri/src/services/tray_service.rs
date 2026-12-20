//! Sistem tepsisi (saatin yanındaki simge) ve otomatik başlatma.
//!
//! Widget görev çubuğunda görünmediği için tepsi simgesi; göster/gizle,
//! konumu sıfırlama, Windows ile başlatma ve çıkış için tek erişim noktasıdır.

use tauri::{
    AppHandle, Emitter, Manager, Wry,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tauri_plugin_autostart::ManagerExt;

/// Frontend'e "konumu varsayılana al" der (src/services/window.ts).
pub const RESET_POSITION_EVENT: &str = "reset-position";
/// Otomatik başlatma tepsiden değiştiğinde ayarlar panelini günceller.
pub const AUTOSTART_EVENT: &str = "autostart-changed";

/// Tepsi menüsündeki "Windows ile başlat" öğesi. Ayarlar panelinden yapılan
/// değişiklikte işaretini güncellemek için saklanır.
struct AutostartMenuItem(CheckMenuItem<Wry>);

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Göster / Gizle", true, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset_position", "Konumu sıfırla", true, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(
        app,
        "autostart",
        "Windows ile başlat",
        true,
        is_autostart_enabled(app),
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "Çıkış", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle,
            &reset,
            &PredefinedMenuItem::separator(app)?,
            &autostart,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    app.manage(AutostartMenuItem(autostart));

    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("sysmonitor")
        .menu(&menu)
        // Sol tık widget'ı gösterir/gizler, menü sağ tıkla açılır
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => toggle_window(app),
            "reset_position" => {
                show_window(app);
                let _ = app.emit(RESET_POSITION_EVENT, ());
            }
            "autostart" => {
                // Menü öğesinin işareti tıklanınca kendiliğinden değişir; yeni durumu uygula
                let wanted = app
                    .try_state::<AutostartMenuItem>()
                    .and_then(|item| item.0.is_checked().ok())
                    .unwrap_or(false);
                if let Err(err) = set_autostart(app, wanted) {
                    eprintln!("otomatik başlatma değiştirilemedi: {err}");
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

pub fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
    }
}

fn toggle_window(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let visible = window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false);
    if visible {
        let _ = window.hide();
    } else {
        show_window(app);
    }
}

pub fn is_autostart_enabled(app: &AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

/// Otomatik başlatmayı açar/kapatır; tepsi menüsünü ve ayarlar panelini
/// gerçek duruma göre günceller. Gerçekte uygulanan durumu döndürür.
pub fn set_autostart(app: &AppHandle, enabled: bool) -> Result<bool, String> {
    let launcher = app.autolaunch();
    let result = if enabled { launcher.enable() } else { launcher.disable() };

    let actual = is_autostart_enabled(app);
    if let Some(item) = app.try_state::<AutostartMenuItem>() {
        let _ = item.0.set_checked(actual);
    }
    let _ = app.emit(AUTOSTART_EVENT, actual);

    result.map_err(|e| e.to_string())?;
    Ok(actual)
}
