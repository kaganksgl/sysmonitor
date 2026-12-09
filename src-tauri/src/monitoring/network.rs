use serde::Serialize;
use std::{fmt, time::Instant};
use sysinfo::Networks;

/// Ağ arayüzünün türü. sysinfo bunu vermediği için arayüz adından tahmin edilir.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum InterfaceType {
    Wireless,
    Wired,
    Virtual,
    Loopback,
    Bluetooth,
    Unknown,
}

impl InterfaceType {
    pub fn from_name(name: &str) -> Self {
        let name = name.to_lowercase();
        if name.contains("loopback") {
            Self::Loopback
        } else if name.starts_with("vethernet") || name.contains("virtual") || name.contains("vpn")
        {
            Self::Virtual
        } else if name.contains("wi-fi") || name.contains("wlan") || name.contains("wireless") {
            Self::Wireless
        } else if name.contains("bluetooth") {
            Self::Bluetooth
        } else if name.contains("ethernet") || name.starts_with("eth") {
            Self::Wired
        } else {
            Self::Unknown
        }
    }
}

impl fmt::Display for InterfaceType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let text = match self {
            Self::Wireless => "Wireless",
            Self::Wired => "Wired",
            Self::Virtual => "Virtual",
            Self::Loopback => "Loopback",
            Self::Bluetooth => "Bluetooth",
            Self::Unknown => "Unknown",
        };
        f.write_str(text)
    }
}

/// Bir ağ arayüzünün tek bir yenilemedeki ölçümü.
/// Miktarlar bayt, hızlar bayt/saniye cinsindendir.
#[derive(Debug, Clone, Serialize)]
pub struct InterfaceStats {
    pub name: String,
    pub interface_type: InterfaceType,
    pub download_speed: f64,
    pub upload_speed: f64,
    pub total_received: u64,
    pub total_transmitted: u64,
}

pub struct NetworkMonitor {
    networks: Networks,
    last_refresh: Instant,
}

impl NetworkMonitor {
    pub fn new() -> Result<Self, sysinfo::Error> {
        Ok(Self {
            networks: Networks::new_with_refreshed_list()?,
            last_refresh: Instant::now(),
        })
    }

    /// Değerleri yeniler. Hızlar son yenilemeden bu yana alınan/gönderilen
    /// bayt miktarının geçen süreye bölünmesiyle hesaplanır.
    /// Windows filtre sürücüleri listede yer almaz.
    pub fn refresh(&mut self) -> Vec<InterfaceStats> {
        self.networks.refresh(true);
        let elapsed = self.last_refresh.elapsed().as_secs_f64();
        self.last_refresh = Instant::now();

        let mut interfaces: Vec<InterfaceStats> = self
            .networks
            .iter()
            .filter_map(|(name, data)| {
                let name = name.to_string_lossy().into_owned();
                if is_filter_interface(&name) {
                    return None;
                }
                Some(InterfaceStats {
                    interface_type: InterfaceType::from_name(&name),
                    download_speed: per_second(data.received(), elapsed),
                    upload_speed: per_second(data.transmitted(), elapsed),
                    total_received: data.total_received(),
                    total_transmitted: data.total_transmitted(),
                    name,
                })
            })
            .collect();

        // sysinfo arayüzleri sırasız döndürür; ekranda yer değiştirmesinler diye ada göre sırala
        interfaces.sort_by(|a, b| a.name.cmp(&b.name));
        interfaces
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

fn per_second(bytes: u64, elapsed_secs: f64) -> f64 {
    if elapsed_secs > 0.0 {
        bytes as f64 / elapsed_secs
    } else {
        0.0
    }
}
