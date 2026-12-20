use std::{
    sync::{
        Mutex,
        atomic::{AtomicU64, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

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

/// Yenileme aralığının sınırları (milisaniye)
pub const MIN_INTERVAL_MS: u64 = 500;
pub const MAX_INTERVAL_MS: u64 = 10_000;
const DEFAULT_INTERVAL_MS: u64 = 1_000;

/// Bekleme bu adımlarla yapılır; aralık değiştirilince en geç bu kadar sürede uygulanır.
const SLEEP_STEP: Duration = Duration::from_millis(100);

/// Ölçümler arası süre (milisaniye). Ayarlar panelinden değiştirilebilir.
pub struct RefreshInterval(pub AtomicU64);

impl Default for RefreshInterval {
    fn default() -> Self {
        Self(AtomicU64::new(DEFAULT_INTERVAL_MS))
    }
}

impl RefreshInterval {
    pub fn set(&self, ms: u64) -> u64 {
        let ms = ms.clamp(MIN_INTERVAL_MS, MAX_INTERVAL_MS);
        self.0.store(ms, Ordering::Relaxed);
        ms
    }

    fn get(&self) -> Duration {
        Duration::from_millis(self.0.load(Ordering::Relaxed))
    }
}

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

/// Arka planda `RefreshInterval` aralıklarla ölçüm alıp `STATS_EVENT` olayıyla
/// frontend'e gönderen iş parçacığını başlatır.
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
            let started = Instant::now();
            let stats = service.snapshot();

            if let Some(latest) = app.try_state::<LatestStats>() {
                if let Ok(mut slot) = latest.0.lock() {
                    *slot = Some(stats.clone());
                }
            }
            // Pencere henüz hazır değilse olay kaybolur; bir sonraki ölçümde tekrar gönderilir
            let _ = app.emit(STATS_EVENT, &stats);

            wait_for_next_refresh(&app, started);
        }
    });
}

/// Bir sonraki ölçüme kadar bekler. Aralık bekleme sırasında kısaltılırsa
/// (ör. 5 sn → 1 sn) hemen uyulur.
fn wait_for_next_refresh(app: &AppHandle, started: Instant) {
    loop {
        let interval = app
            .try_state::<RefreshInterval>()
            .map(|state| state.get())
            .unwrap_or(Duration::from_millis(DEFAULT_INTERVAL_MS));
        let elapsed = started.elapsed();
        if elapsed >= interval {
            return;
        }
        thread::sleep((interval - elapsed).min(SLEEP_STEP));
    }
}
