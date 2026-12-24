use serde::Serialize;

use crate::monitoring::{
    cpu::{CpuInfo, CpuStats},
    disk::DiskStats,
    memory::MemoryStats,
    network::InterfaceStats,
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
    pub networks: Vec<InterfaceStats>,
    /// Yalnızca arayüz istediğinde (CPU ve RAM sayfaları açıkken) doludur
    pub processes: Option<TopProcesses>,
}
