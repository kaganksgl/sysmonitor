use std::{thread, time::Duration};
use sysmonitor_lib::monitoring::network::NetworkMonitor;

const REFRESH_INTERVAL: Duration = Duration::from_secs(1);

/// Bayt miktarını okunabilir birime çevirir (B, KB, MB, GB, TB).
fn format_bytes(bytes: f64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut value = bytes;
    let mut unit = 0;
    while value >= 1024.0 && unit < UNITS.len() - 1 {
        value /= 1024.0;
        unit += 1;
    }
    format!("{:>8.2} {}", value, UNITS[unit])
}

fn main() {
    let mut monitor = NetworkMonitor::new().expect("ağ bilgisi alınamadı");

    // Anlık hız iki ölçüm arasındaki farktan hesaplanır:
    // ilk ekrandan önce bir süre bekliyoruz.
    thread::sleep(REFRESH_INTERVAL);

    loop {
        let interfaces = monitor.refresh();

        print!("\x1B[2J\x1B[H");

        for iface in &interfaces {
            println!("Interface Name:    {}", iface.name);
            println!("Interface Type:    {}", iface.interface_type);
            println!(
                "Download Speed:    {}/s",
                format_bytes(iface.download_speed)
            );
            println!("Upload Speed:      {}/s", format_bytes(iface.upload_speed));
            println!(
                "Total Received:    {}",
                format_bytes(iface.total_received as f64)
            );
            println!(
                "Total Transmitted: {}",
                format_bytes(iface.total_transmitted as f64)
            );
            println!();
        }

        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}
