use tauri::{State, WebviewWindow};

use crate::{
    models::system_stats::SystemStats,
    services::monitoring_service::{LatestStats, RefreshInterval},
    utils::window_effects::BlurLevel,
};

/// Son alınan ölçümü döndürür. Henüz ölçüm yoksa `null` döner.
#[tauri::command]
pub fn get_system_stats(latest: State<'_, LatestStats>) -> Option<SystemStats> {
    latest.0.lock().ok().and_then(|slot| slot.clone())
}

/// Ölçümler arası süreyi (milisaniye) değiştirir. 500–10000 aralığına sıkıştırılır;
/// uygulanan değeri döndürür.
#[tauri::command]
pub fn set_refresh_interval(interval: State<'_, RefreshInterval>, ms: u64) -> u64 {
    interval.set(ms)
}

/// Widget penceresinin blur seviyesini değiştirir.
#[tauri::command]
pub fn set_blur(window: WebviewWindow, level: BlurLevel) -> Result<(), String> {
    #[cfg(windows)]
    {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        crate::utils::window_effects::apply_blur(hwnd.0, level)?;
    }
    #[cfg(not(windows))]
    let _ = (window, level);

    Ok(())
}
