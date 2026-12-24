use std::{thread, time::Duration};
use sysmonitor_lib::monitoring::disk::DiskMonitor;

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);
const MB: f64 = 1_048_576.0;
const GB: f64 = 1_073_741_824.0;

fn main() {
    let mut monitor = DiskMonitor::new().expect("disk bilgisi alınamadı");

    // Okuma/yazma hızı iki ölçüm arasındaki farktan hesaplanır:
    // ilk ekrandan önce bir süre bekliyoruz.
    thread::sleep(REFRESH_INTERVAL);

    loop {
        let disks = monitor.refresh();

        print!("\x1B[2J\x1B[H");

        for disk in &disks {
            let name = if disk.name.is_empty() {
                "Local Disk"
            } else {
                &disk.name
            };
            println!("Disk Name:       {name}");
            println!("Mount Point:     {}", disk.mount_point);
            println!("File System:     {}", disk.file_system);
            println!("Total Capacity:  {:>10.2} GB", disk.total_space as f64 / GB);
            println!("Used Space:      {:>10.2} GB", disk.used_space as f64 / GB);
            println!(
                "Available Space: {:>10.2} GB",
                disk.available_space as f64 / GB
            );
            println!("Usage:           {:>10.2} %", disk.usage);
            println!("Read Speed:      {:>10.2} MB/s", disk.read_speed / MB);
            println!("Write Speed:     {:>10.2} MB/s", disk.write_speed / MB);
            println!();
        }

        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}
