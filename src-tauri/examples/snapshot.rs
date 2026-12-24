//! Widget'ın kullandığı bütün ölçümleri JSON olarak yazar ve ne kadar sürdüklerini gösterir.

use std::{
    sync::atomic::Ordering,
    thread,
    time::{Duration, Instant},
};
use sysmonitor_lib::services::monitoring_service::{MonitoringService, Wanted};

fn main() {
    let mut service = MonitoringService::new().expect("ölçüm başlatılamadı");
    let wanted = Wanted::default();
    wanted.processes.store(true, Ordering::Relaxed);
    wanted.gpu.store(true, Ordering::Relaxed);
    service.snapshot(&wanted);
    for _ in 0..3 {
        thread::sleep(Duration::from_secs(1));
        let started = Instant::now();
        let stats = service.snapshot(&wanted);
        let elapsed = started.elapsed();
        println!("{}", serde_json::to_string_pretty(&stats).unwrap());
        println!("Ölçüm süresi: {elapsed:?}");
    }
}
