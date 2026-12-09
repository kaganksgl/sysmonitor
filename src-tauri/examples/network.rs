use std::{
    thread,
    time::{Duration, Instant},
};
use sysinfo::Networks;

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

/// sysinfo arayüz türünü vermediği için türü arayüz adından tahmin eder.
fn interface_type(name: &str) -> &'static str {
    let name = name.to_lowercase();
    if name.contains("loopback") {
        "Loopback"
    } else if name.starts_with("vethernet") || name.contains("virtual") || name.contains("vpn") {
        "Virtual"
    } else if name.contains("wi-fi") || name.contains("wlan") || name.contains("wireless") {
        "Wireless"
    } else if name.contains("bluetooth") {
        "Bluetooth"
    } else if name.contains("ethernet") || name.starts_with("eth") {
        "Wired"
    } else {
        "Unknown"
    }
}

/// Windows, ağ kartlarına takılan filtre sürücülerini de ("Wi-Fi-QoS Packet Scheduler-0000",
/// "...-VirtualBox NDIS Light-Weight Filter-0000" gibi) ayrı arayüz olarak listeler.
/// Bunlar gerçek kartın trafiğini tekrar gösterdiği için atlanır.
fn is_filter_interface(name: &str) -> bool {
    match name.rsplit_once('-') {
        Some((_, suffix)) => suffix.len() == 4 && suffix.chars().all(|c| c.is_ascii_digit()),
        None => false,
    }
}

fn main() {
    let mut networks = Networks::new_with_refreshed_list().expect("ağ bilgisi alınamadı");

    // Anlık hız iki ölçüm arasındaki farktan hesaplanır:
    // ilk ölçümü alıp bir süre bekliyoruz.
    let mut last_refresh = Instant::now();
    thread::sleep(REFRESH_INTERVAL);

    loop {
        networks.refresh(true);
        let elapsed = last_refresh.elapsed().as_secs_f64();
        last_refresh = Instant::now();

        print!("\x1B[2J\x1B[H");

        for (name, data) in &networks {
            let name = name.to_string_lossy();
            if is_filter_interface(&name) {
                continue;
            }

            // received / transmitted: son yenilemeden bu yana alınan / gönderilen bayt
            let download = data.received() as f64 / elapsed;
            let upload = data.transmitted() as f64 / elapsed;

            println!("Interface Name:    {}", name);
            println!("Interface Type:    {}", interface_type(&name));
            println!("Download Speed:    {}/s", format_bytes(download));
            println!("Upload Speed:      {}/s", format_bytes(upload));
            println!("Total Received:    {}", format_bytes(data.total_received() as f64));
            println!("Total Transmitted: {}", format_bytes(data.total_transmitted() as f64));
            println!();
        }

        println!("Çıkmak için Ctrl+C'ye basınız.");

        thread::sleep(REFRESH_INTERVAL);
    }
}
