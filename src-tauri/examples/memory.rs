use std::{thread, time::Duration};
use sysmonitor_lib::monitoring::memory::MemoryMonitor;

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);
const MB: u64 = 1_048_576;

fn main() {
    let mut monitor = MemoryMonitor::new().expect("sistem bilgisi alınamadı");

    loop {
        let stats = monitor.refresh();

        print!("\x1B[2J\x1B[H");

        println!("RAM");
        println!("  Total:     {:>8} MB", stats.total_ram / MB);
        println!(
            "  Used:      {:>8} MB ({:>6.2}%)",
            stats.used_ram / MB,
            stats.ram_usage
        );
        println!("  Available: {:>8} MB", stats.available_ram / MB);

        println!();
        println!("Swap");
        println!("  Total:     {:>8} MB", stats.total_swap / MB);
        println!(
            "  Used:      {:>8} MB ({:>6.2}%)",
            stats.used_swap / MB,
            stats.swap_usage
        );
        println!("  Free:      {:>8} MB", stats.free_swap / MB);

        println!();
        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}
