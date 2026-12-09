use serde::Serialize;
use std::thread;
use sysinfo::{CpuRefreshKind, MINIMUM_CPU_UPDATE_INTERVAL, RefreshKind, System};

/// İşlemcinin değişmeyen bilgileri.
#[derive(Debug, Clone, Serialize)]
pub struct CpuInfo {
    pub brand: String,
    pub vendor_id: String,
    pub architecture: String,
    pub core_count: usize,
}

/// Tek bir mantıksal çekirdeğin anlık değerleri.
#[derive(Debug, Clone, Serialize)]
pub struct CoreStats {
    /// 1'den başlayan çekirdek numarası
    pub index: usize,
    /// Kullanım yüzdesi (0–100)
    pub usage: f32,
    /// Frekans (MHz)
    pub frequency: u64,
}

/// Bir yenilemedeki CPU ölçümü.
#[derive(Debug, Clone, Serialize)]
pub struct CpuStats {
    /// Genel kullanım yüzdesi (0–100)
    pub global_usage: f32,
    /// Tüm çekirdeklerin ortalama frekansı (MHz)
    pub average_frequency: u64,
    pub cores: Vec<CoreStats>,
}

pub struct CpuMonitor {
    sys: System,
}

impl CpuMonitor {
    /// İzleyiciyi oluşturur ve ilk referans ölçümünü alır.
    ///
    /// CPU kullanımı iki ölçüm arasındaki farktan hesaplandığı için
    /// bu fonksiyon `MINIMUM_CPU_UPDATE_INTERVAL` kadar bekler.
    pub fn new() -> Result<Self, sysinfo::Error> {
        let mut sys = System::new_with_specifics(
            RefreshKind::nothing().with_cpu(CpuRefreshKind::everything()),
        )?;
        sys.refresh_cpu_all();
        thread::sleep(MINIMUM_CPU_UPDATE_INTERVAL);
        Ok(Self { sys })
    }

    pub fn info(&self) -> CpuInfo {
        let cpus = self.sys.cpus();
        let first = cpus.first();
        CpuInfo {
            brand: first.map(|c| c.brand().to_string()).unwrap_or_default(),
            vendor_id: first.map(|c| c.vendor_id().to_string()).unwrap_or_default(),
            architecture: System::cpu_arch(),
            core_count: cpus.len(),
        }
    }

    /// Değerleri yeniler ve son yenilemeden bu yana geçen süredeki ölçümü döndürür.
    pub fn refresh(&mut self) -> CpuStats {
        self.sys.refresh_cpu_all();
        let cpus = self.sys.cpus();

        let average_frequency = if cpus.is_empty() {
            0
        } else {
            cpus.iter().map(|c| c.frequency()).sum::<u64>() / cpus.len() as u64
        };

        CpuStats {
            global_usage: self.sys.global_cpu_usage(),
            average_frequency,
            cores: cpus
                .iter()
                .enumerate()
                .map(|(i, c)| CoreStats {
                    index: i + 1,
                    usage: c.usage(),
                    frequency: c.frequency(),
                })
                .collect(),
        }
    }
}
