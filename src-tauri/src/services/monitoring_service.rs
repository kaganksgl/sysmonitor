use std::{
    sync::{
        Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering},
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
        gpu::GpuMonitor,
        memory::MemoryMonitor,
        network::NetworkMonitor,
        power,
        process::ProcessMonitor,
    },
    services::{alert_service::Alerts, settings_service::SettingsStore, window_service},
};

/// Frontend'in dinlediği olayın adı.
pub const STATS_EVENT: &str = "system-stats";
/// Ölçüm başlatılamadığında gönderilir.
pub const ERROR_EVENT: &str = "monitor-error";

const DEFAULT_INTERVAL_MS: u64 = 1_000;

/// Bekleme bu adımlarla yapılır; aralık değiştirilince en geç bu kadar sürede uygulanır.
const SLEEP_STEP: Duration = Duration::from_millis(100);

/// Başarısız bir başlangıçtan sonra yeniden denemeden önceki bekleme
const RETRY_DELAY: Duration = Duration::from_secs(5);

/// Ölçümler arası süre (milisaniye). Ayarlar panelinden değiştirilebilir.
pub struct RefreshInterval(pub AtomicU64);

impl Default for RefreshInterval {
    fn default() -> Self {
        Self(AtomicU64::new(DEFAULT_INTERVAL_MS))
    }
}

impl RefreshInterval {
    pub fn set(&self, ms: u64) {
        self.0.store(ms, Ordering::Relaxed);
    }

    fn get(&self) -> Duration {
        Duration::from_millis(self.0.load(Ordering::Relaxed))
    }
}

/// Yalnızca arayüz gösterdiği sırada yapılan ölçümler
#[derive(Default)]
pub struct Wanted {
    pub processes: AtomicBool,
    pub gpu: AtomicBool,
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
    process: ProcessMonitor,
    /// GPU kartı kapalıyken sayaçlar hiç açılmaz
    gpu: Option<GpuMonitor>,
}

impl MonitoringService {
    pub fn new() -> Result<Self, sysinfo::Error> {
        let cpu = CpuMonitor::new()?;
        let cpu_info = cpu.info();
        Ok(Self {
            process: ProcessMonitor::new(cpu_info.core_count),
            cpu_info,
            cpu,
            memory: MemoryMonitor::new()?,
            disk: DiskMonitor::new()?,
            network: NetworkMonitor::new(),
            gpu: None,
        })
    }

    pub fn snapshot(&mut self, wanted: &Wanted) -> SystemStats {
        let processes = if wanted.processes.load(Ordering::Relaxed) {
            self.process.refresh()
        } else {
            self.process.reset();
            None
        };
        let gpus = if wanted.gpu.load(Ordering::Relaxed) {
            self.gpu.get_or_insert_with(GpuMonitor::new).refresh()
        } else {
            self.gpu = None;
            Vec::new()
        };
        SystemStats {
            processes,
            gpus,
            battery: power::read_battery(),
            uptime_secs: sysinfo::System::uptime().unwrap_or_default(),
            cpu_info: self.cpu_info.clone(),
            cpu: self.cpu.refresh(),
            memory: self.memory.refresh(),
            disks: self.disk.refresh(),
            networks: self.network.refresh(),
        }
    }
}

/// Arka planda `RefreshInterval` aralıklarla ölçüm alıp `STATS_EVENT` olayıyla
/// frontend'e gönderen iş parçacığını başlatır. Widget gizliyken yalnızca
/// bildirimler açıksa ölçüm yapılır.
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let mut service = create_service(&app);
        let mut alerts = Alerts::default();
        let wanted = app.state::<Wanted>();
        let settings = app.state::<SettingsStore>();
        let is_needed = || window_service::is_visible() || settings.settings().alerts;
        loop {
            if !is_needed() {
                while !is_needed() {
                    thread::sleep(SLEEP_STEP);
                }
                // Gizli geçen süre hız hesabına karışmasın diye yeni bir başlangıç ölçümü alınır
                service.snapshot(&wanted);
                alerts = Alerts::default();
                thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
            }

            let started = Instant::now();
            let stats = service.snapshot(&wanted);
            let current = settings.settings();
            if current.alerts {
                alerts.check(&app, &stats, current.language.locale());
            }
            if window_service::is_visible() {
                // Pencere henüz hazır değilse olay kaybolur; bir sonraki ölçümde tekrar gönderilir
                let _ = app.emit(STATS_EVENT, &stats);
            }
            if let Ok(mut slot) = app.state::<LatestStats>().0.lock() {
                *slot = Some(stats);
            }

            wait_for_next_refresh(&app, started);
        }
    });
}

/// Ölçüm başlatılamazsa arayüze haber verip bir süre sonra yeniden dener.
fn create_service(app: &AppHandle) -> MonitoringService {
    loop {
        match MonitoringService::new() {
            Ok(service) => return service,
            Err(err) => {
                log::error!("sistem izleme başlatılamadı: {err}");
                let _ = app.emit(ERROR_EVENT, ());
                thread::sleep(RETRY_DELAY);
            }
        }
    }
}

/// Bir sonraki ölçüme kadar bekler. Aralık bekleme sırasında kısaltılırsa
/// (ör. 5 sn → 1 sn) hemen uyulur.
fn wait_for_next_refresh(app: &AppHandle, started: Instant) {
    loop {
        let interval = app.state::<RefreshInterval>().get();
        let elapsed = started.elapsed();
        if elapsed >= interval {
            return;
        }
        thread::sleep((interval - elapsed).min(SLEEP_STEP));
    }
}
