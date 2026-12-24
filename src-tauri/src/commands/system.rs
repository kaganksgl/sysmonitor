use tauri::State;

use crate::{
    models::system_stats::SystemStats,
    services::monitoring_service::{LatestStats, ProcessesWanted},
};

/// Son alınan ölçümü döndürür. Henüz ölçüm yoksa `null` döner.
#[tauri::command]
pub fn get_system_stats(latest: State<'_, LatestStats>) -> Option<SystemStats> {
    latest.0.lock().ok().and_then(|slot| slot.clone())
}

/// Süreç listesi yalnızca gösterildiği sırada ölçülür.
#[tauri::command]
pub fn watch_processes(wanted: State<'_, ProcessesWanted>, enabled: bool) {
    wanted.set(enabled);
}
