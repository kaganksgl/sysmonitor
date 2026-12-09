use serde::Serialize;
use std::time::Instant;
use sysinfo::Disks;

use super::percent;

/// Bir diskin tek bir yenilemedeki ölçümü. Miktarlar bayt, hızlar bayt/saniye cinsindendir.
#[derive(Debug, Clone, Serialize)]
pub struct DiskStats {
    /// Sürücü etiketi; etiket yoksa "Local Disk"
    pub name: String,
    /// Bağlama noktası (C:\ gibi)
    pub mount_point: String,
    /// Dosya sistemi (NTFS, FAT32, exFAT...)
    pub file_system: String,
    pub total_space: u64,
    pub used_space: u64,
    pub available_space: u64,
    /// Doluluk yüzdesi (0–100)
    pub usage: f64,
    pub read_speed: f64,
    pub write_speed: f64,
}

pub struct DiskMonitor {
    disks: Disks,
    last_refresh: Instant,
}

impl DiskMonitor {
    pub fn new() -> Result<Self, sysinfo::Error> {
        Ok(Self {
            disks: Disks::new_with_refreshed_list()?,
            last_refresh: Instant::now(),
        })
    }

    /// Değerleri yeniler. Hızlar son yenilemeden bu yana okunan/yazılan
    /// bayt miktarının geçen süreye bölünmesiyle hesaplanır.
    pub fn refresh(&mut self) -> Vec<DiskStats> {
        self.disks.refresh(true);
        let elapsed = self.last_refresh.elapsed().as_secs_f64();
        self.last_refresh = Instant::now();

        self.disks
            .iter()
            .map(|disk| {
                let total = disk.total_space();
                let available = disk.available_space();
                let used = total.saturating_sub(available);
                let io = disk.usage();

                // Windows'ta name() sürücü etiketidir; etiket yoksa boş gelir
                let name = disk.name().to_string_lossy();
                let name = if name.is_empty() {
                    "Local Disk".to_string()
                } else {
                    name.into_owned()
                };

                DiskStats {
                    name,
                    mount_point: disk.mount_point().display().to_string(),
                    file_system: disk.file_system().to_string_lossy().into_owned(),
                    total_space: total,
                    used_space: used,
                    available_space: available,
                    usage: percent(used, total),
                    read_speed: per_second(io.read_bytes, elapsed),
                    write_speed: per_second(io.written_bytes, elapsed),
                }
            })
            .collect()
    }
}

fn per_second(bytes: u64, elapsed_secs: f64) -> f64 {
    if elapsed_secs > 0.0 {
        bytes as f64 / elapsed_secs
    } else {
        0.0
    }
}
