use std::{thread, time::Duration};
use sysinfo::{CpuRefreshKind, MINIMUM_CPU_UPDATE_INTERVAL, RefreshKind, System};

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);

fn main() {
    let mut sys = System::new_with_specifics(
        RefreshKind::nothing().with_cpu(CpuRefreshKind::everything()),
    )
    .expect("sistem bilgisi alınamadı");

    sys.refresh_cpu_all();
    thread::sleep(MINIMUM_CPU_UPDATE_INTERVAL);

    loop {
        sys.refresh_cpu_all();

        print!("\x1B[2J\x1B[H");

        println!("Çekirdek Sayısı: {}", sys.cpus().len());
        if let Some(first_cpu) = sys.cpus().first() {
            println!("Marka: {}", first_cpu.brand());
            println!("Üretici ID: {}", first_cpu.vendor_id());
            println!("Mimari: {}", System::cpu_arch());
        }

        println!();
        println!("Genel CPU Kullanımı: {:.2}%", sys.global_cpu_usage());
        let cpus = sys.cpus();
        if !cpus.is_empty() {
            let total_freq: u64 = cpus.iter().map(|cpu| cpu.frequency()).sum();
            let avg_freq = total_freq / cpus.len() as u64;
            println!("Ortalama Frekans: {} MHz", avg_freq);
        }
        println!();

        for (i, cpu) in sys.cpus().iter().enumerate() {
            println!(
                "CPU {:02} | Usage: {:>6.2}% | Freq: {:>5} MHz",
                i + 1,
                cpu.usage(),
                cpu.frequency()
            );
        }

        println!();
        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}
