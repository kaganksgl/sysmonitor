use std::{
    thread,
    time::{Duration, Instant},
};
use sysinfo::Disks;

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);
const MB: u64 = 1_048_576;
const GB: f64 = 1_073_741_824.0;

fn percent(used: u64, total: u64) -> f64 {
    if total == 0 {
        0.0
    } else {
        used as f64 / total as f64 * 100.0
    }
}

fn main() {
    let mut disks = Disks::new_with_refreshed_list().expect("disk bilgisi alınamadı");

    // Okuma hızı iki ölçüm arasındaki farktan hesaplanır:
    // ilk ölçümü alıp bir süre bekliyoruz.
    let mut last_refresh = Instant::now();
    thread::sleep(REFRESH_INTERVAL);

    loop {
        disks.refresh(true);
        let elapsed = last_refresh.elapsed().as_secs_f64();
        last_refresh = Instant::now();

        print!("\x1B[2J\x1B[H");

        for disk in disks.iter() {
            let total = disk.total_space();
            let available = disk.available_space();
            let used = total.saturating_sub(available);

            // read_bytes / written_bytes: son yenilemeden bu yana okunan / yazılan bayt sayısı
            let usage = disk.usage();
            let read_speed = usage.read_bytes as f64 / MB as f64 / elapsed;
            let write_speed = usage.written_bytes as f64 / MB as f64 / elapsed;

            // Windows'ta name() sürücü etiketidir; etiket yoksa boş gelir
            let name = disk.name().to_string_lossy();
            let name = if name.is_empty() { "Local Disk".into() } else { name };

            println!("Disk Name:       {}", name);
            println!("Mount Point:     {}", disk.mount_point().display());
            println!("File System:     {}", disk.file_system().to_string_lossy());
            println!("Total Capacity:  {:>10.2} GB", total as f64 / GB);
            println!("Used Space:      {:>10.2} GB", used as f64 / GB);
            println!("Available Space: {:>10.2} GB", available as f64 / GB);
            println!("Usage:           {:>10.2} %", percent(used, total));
            println!("Read Speed:      {:>10.2} MB/s", read_speed);
            println!("Write Speed:     {:>10.2} MB/s", write_speed);
            println!();
        }

        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}
