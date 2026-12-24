use tauri::AppHandle;

use crate::services::{tray_service, window_service};

/// Pencere yüksekliğini içeriğe (mantıksal piksel) uydurur.
#[tauri::command]
pub fn fit_window(app: AppHandle, height: f64) {
    window_service::fit(&app, height);
}

/// Arayüz çizilmeye hazır olduğunda pencereyi ilk kez gösterir.
#[tauri::command]
pub fn show_widget(app: AppHandle) {
    tray_service::show_window(&app);
}
