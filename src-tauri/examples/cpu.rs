use std::{thread, time::Duration};
use sysmonitor_lib::monitoring::cpu::CpuMonitor;

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);

fn main() {
    let mut monitor = CpuMonitor::new().expect("sistem bilgisi alınamadı");
    let info = monitor.info();

    loop {
        let stats = monitor.refresh();

        print!("\x1B[2J\x1B[H");

        println!("Çekirdek Sayısı: {}", info.core_count);
        println!("Marka: {}", info.brand);
        println!("Üretici ID: {}", info.vendor_id);
        println!("Mimari: {}", info.architecture);

        println!();
        println!("Genel CPU Kullanımı: {:.2}%", stats.global_usage);
        println!("Ortalama Frekans: {} MHz", stats.average_frequency);
        println!();

        for core in &stats.cores {
            println!(
                "CPU {:02} | Usage: {:>6.2}% | Freq: {:>5} MHz",
                core.index, core.usage, core.frequency
            );
        }

        println!();
        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}
