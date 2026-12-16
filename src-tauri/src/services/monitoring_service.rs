use std::{sync::Mutex, thread, time::Duration};

use tauri::{AppHandle, Emitter, Manager};

use crate::{
    models::system_stats::SystemStats,
    monitoring::{
        cpu::{CpuInfo, CpuMonitor},
        disk::DiskMonitor,
        memory::MemoryMonitor,
        network::NetworkMonitor,
    },
};

/// Frontend'in dinlediği olayın adı.
pub const STATS_EVENT: &str = "system-stats";

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);

/// Son ölçüm. Frontend açılır açılmaz bir sonraki saniyeyi beklemeden
/// veri alabilsin diye saklanır.
#[derive(Default)]
pub struct LatestStats(pub Mutex<Option<SystemStats>>);

/// Tüm izleyicileri bir arada tutar ve tek seferde ölçüm alır.
pub struct MonitoringService {
    cpu_info: CpuInfo,
    cpu: CpuMonitor,
    memory: MemoryMonitor,
    disk: DiskMonitor,
    network: NetworkMonitor,
}

impl MonitoringService {
    pub fn new() -> Result<Self, sysinfo::Error> {
        let cpu = CpuMonitor::new()?;
        Ok(Self {
            cpu_info: cpu.info(),
            cpu,
            memory: MemoryMonitor::new()?,
            disk: DiskMonitor::new()?,
            network: NetworkMonitor::new()?,
        })
    }

    pub fn snapshot(&mut self) -> SystemStats {
        SystemStats {
            cpu_info: self.cpu_info.clone(),
            cpu: self.cpu.refresh(),
            memory: self.memory.refresh(),
            disks: self.disk.refresh(),
            networks: self.network.refresh(),
        }
    }
}

/// Arka planda her saniye ölçüm alıp `STATS_EVENT` olayıyla frontend'e gönderen
/// iş parçacığını başlatır.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut service = match MonitoringService::new() {
            Ok(service) => service,
            Err(err) => {
                eprintln!("sistem izleme başlatılamadı: {err}");
                return;
            }
        };

        loop {
            let stats = service.snapshot();

            if let Some(latest) = app.try_state::<LatestStats>() {
                if let Ok(mut slot) = latest.0.lock() {
                    *slot = Some(stats.clone());
                }
            }
            // Pencere henüz hazır değilse olay kaybolur; bir sonraki saniye tekrar gönderilir
            let _ = app.emit(STATS_EVENT, &stats);

            thread::sleep(REFRESH_INTERVAL);
        }
    });
}
