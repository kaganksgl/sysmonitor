use serde::Serialize;

use crate::monitoring::{
    cpu::{CpuInfo, CpuStats},
    disk::DiskStats,
    gpu::GpuStats,
    memory::MemoryStats,
    network::InterfaceStats,
    power::BatteryStats,
    process::TopProcesses,
};

/// Frontend'e her saniye gönderilen tam sistem ölçümü.
#[derive(Debug, Clone, Serialize)]
pub struct SystemStats {
    /// İşlemcinin değişmeyen bilgileri (marka, mimari, çekirdek sayısı)
    pub cpu_info: CpuInfo,
    pub cpu: CpuStats,
    pub memory: MemoryStats,
    pub disks: Vec<DiskStats>,
    pub gpus: Vec<GpuStats>,
    /// Pili olmayan bilgisayarlarda boştur
    pub battery: Option<BatteryStats>,
    /// Bilgisayarın açık kaldığı süre (saniye)
    pub uptime_secs: u64,
    pub networks: Vec<InterfaceStats>,
    /// Yalnızca arayüz istediğinde (CPU ve RAM sayfaları açıkken) doludur
    pub processes: Option<TopProcesses>,
}
