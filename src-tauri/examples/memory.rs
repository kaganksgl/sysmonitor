use std::{thread, time::Duration};
use sysinfo::{MemoryRefreshKind, RefreshKind, System};

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);
const MB: u64 = 1_048_576;

fn percent(used: u64, total: u64) -> f64 {
    if total == 0 {
        0.0
    } else {
        used as f64 / total as f64 * 100.0
    }
}

fn main() {
    let mut sys = System::new_with_specifics(
        RefreshKind::nothing().with_memory(MemoryRefreshKind::everything()),
    )
    .expect("sistem bilgisi alınamadı");

    loop {
        sys.refresh_memory();

        print!("\x1B[2J\x1B[H");

        let total_ram = sys.total_memory();
        let used_ram = sys.used_memory();
        let total_swap = sys.total_swap();
        let used_swap = sys.used_swap();

        println!("RAM");
        println!("  Total:     {:>8} MB", total_ram / MB);
        println!("  Used:      {:>8} MB ({:>6.2}%)", used_ram / MB, percent(used_ram, total_ram));
        println!("  Available: {:>8} MB", sys.available_memory() / MB);

        println!();
        println!("Swap");
        println!("  Total:     {:>8} MB", total_swap / MB);
        println!("  Used:      {:>8} MB ({:>6.2}%)", used_swap / MB, percent(used_swap, total_swap));
        println!("  Free:      {:>8} MB", sys.free_swap() / MB);

        println!();
        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}

