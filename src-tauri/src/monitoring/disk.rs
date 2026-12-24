use serde::Serialize;
use std::time::Instant;
use sysinfo::Disks;

use super::{per_second, percent};

/// Bir diskin tek bir yenilemedeki ölçümü. Miktarlar bayt, hızlar bayt/saniye cinsindendir.
#[derive(Debug, Clone, Serialize)]
pub struct DiskStats {
    /// Sürücü etiketi; etiket yoksa boş
    pub name: String,
    /// Bağlama noktası (C:\ gibi)
    pub mount_point: String,
    /// Windows'un kurulu olduğu sürücü
    pub is_system: bool,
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
    /// "C:" gibi
    system_drive: Option<String>,
}

impl DiskMonitor {
    pub fn new() -> Result<Self, sysinfo::Error> {
        Ok(Self {
            disks: Disks::new_with_refreshed_list()?,
            last_refresh: Instant::now(),
            system_drive: std::env::var("SystemDrive").ok(),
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

                let mount_point = disk.mount_point().display().to_string();
                DiskStats {
                    is_system: self
                        .system_drive
                        .as_deref()
                        .is_some_and(|drive| same_drive(&mount_point, drive)),
                    name: disk.name().to_string_lossy().into_owned(),
                    mount_point,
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

fn same_drive(mount_point: &str, drive: &str) -> bool {
    mount_point
        .trim_end_matches('\\')
        .eq_ignore_ascii_case(drive)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drive_letters_match_with_or_without_a_slash() {
        assert!(same_drive("C:\\", "C:"));
        assert!(same_drive("d:\\", "D:"));
        assert!(!same_drive("C:\\mount\\", "C:"));
    }
}
