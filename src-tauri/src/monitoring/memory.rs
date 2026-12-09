use serde::Serialize;
use sysinfo::{MemoryRefreshKind, RefreshKind, System};

use super::percent;

/// Bir yenilemedeki RAM ve swap ölçümü. Tüm miktarlar bayt cinsindendir.
#[derive(Debug, Clone, Serialize)]
pub struct MemoryStats {
    pub total_ram: u64,
    pub used_ram: u64,
    pub available_ram: u64,
    /// Kullanılan RAM yüzdesi (0–100)
    pub ram_usage: f64,

    pub total_swap: u64,
    pub used_swap: u64,
    pub free_swap: u64,
    /// Kullanılan swap yüzdesi (0–100)
    pub swap_usage: f64,
}

pub struct MemoryMonitor {
    sys: System,
}

impl MemoryMonitor {
    pub fn new() -> Result<Self, sysinfo::Error> {
        let sys = System::new_with_specifics(
            RefreshKind::nothing().with_memory(MemoryRefreshKind::everything()),
        )?;
        Ok(Self { sys })
    }

    pub fn refresh(&mut self) -> MemoryStats {
        self.sys.refresh_memory();

        let total_ram = self.sys.total_memory();
        let used_ram = self.sys.used_memory();
        let total_swap = self.sys.total_swap();
        let used_swap = self.sys.used_swap();

        MemoryStats {
            total_ram,
            used_ram,
            available_ram: self.sys.available_memory(),
            ram_usage: percent(used_ram, total_ram),
            total_swap,
            used_swap,
            free_swap: self.sys.free_swap(),
            swap_usage: percent(used_swap, total_swap),
        }
    }
}
