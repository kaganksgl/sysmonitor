use tauri::AppHandle;

use crate::services::{tray_service, window_service};

/// Pencereyi içeriğin boyutuna (sayfa pikseli) uydurur.
#[tauri::command]
pub fn fit_window(app: AppHandle, width: f64, height: f64) {
    window_service::fit(&app, width, height);
}

/// Arayüz çizilmeye hazır olduğunda pencereyi ilk kez gösterir.
#[tauri::command]
pub fn show_widget(app: AppHandle) {
    tray_service::show_window(&app);
}
