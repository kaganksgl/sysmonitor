pub mod cpu;
pub mod disk;
pub mod memory;
pub mod network;

/// `used / total` oranını yüzde olarak verir. `total` 0 ise 0 döner.
pub(crate) fn percent(used: u64, total: u64) -> f64 {
    if total == 0 {
        0.0
    } else {
        used as f64 / total as f64 * 100.0
    }
}
