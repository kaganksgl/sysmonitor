use serde::Serialize;
use std::{collections::HashMap, fmt, io, ptr, slice, time::Instant};
use windows_sys::Win32::NetworkManagement::{
    IpHelper::{
        FreeMibTable, GetBestInterface, GetIfTable2, IF_TYPE_ETHERNET_CSMACD, IF_TYPE_IEEE80211,
        IF_TYPE_PPP, IF_TYPE_PROP_VIRTUAL, IF_TYPE_SOFTWARE_LOOPBACK, IF_TYPE_TUNNEL,
        IF_TYPE_WWANPP, IF_TYPE_WWANPP2, MIB_IF_ROW2,
    },
    Ndis::{IfOperStatusUp, NdisPhysicalMediumBluetooth},
};

use super::per_second;

/// Ağ arayüzünün türü (Windows'un bildirdiği donanım bilgisine göre)
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum InterfaceType {
    Wireless,
    Wired,
    Cellular,
    /// VPN, sanal makine ağı gibi gerçek donanımı olmayan arayüzler
    Virtual,
    Bluetooth,
    Unknown,
}

impl fmt::Display for InterfaceType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Debug::fmt(self, f)
    }
}

/// Bağlı bir ağ arayüzünün tek bir yenilemedeki ölçümü.
/// Miktarlar bayt, hızlar bayt/saniye cinsindendir.
#[derive(Debug, Clone, Serialize)]
pub struct InterfaceStats {
    pub name: String,
    pub interface_type: InterfaceType,
    /// İnternet trafiğinin geçtiği arayüz
    pub is_default: bool,
    pub download_speed: f64,
    pub upload_speed: f64,
    pub total_received: u64,
    pub total_transmitted: u64,
}

struct Reading {
    index: u32,
    name: String,
    interface_type: InterfaceType,
    received: u64,
    transmitted: u64,
}

pub struct NetworkMonitor {
    /// Arayüz numarası → son okunan (alınan, gönderilen) bayt sayaçları
    previous: HashMap<u32, (u64, u64)>,
    last_refresh: Instant,
}

impl Default for NetworkMonitor {
    fn default() -> Self {
        Self::new()
    }
}

impl NetworkMonitor {
    pub fn new() -> Self {
        let mut monitor = Self {
            previous: HashMap::new(),
            last_refresh: Instant::now(),
        };
        monitor.refresh();
        monitor
    }

    /// Bağlı arayüzleri döndürür: internete çıkan arayüz önce, diğerleri ada göre.
    /// Hızlar, sayaçların son yenilemeden bu yana artışından hesaplanır.
    pub fn refresh(&mut self) -> Vec<InterfaceStats> {
        let readings = read_interfaces().unwrap_or_else(|err| {
            log::warn!("ağ arayüzleri okunamadı: {err}");
            Vec::new()
        });
        let elapsed = self.last_refresh.elapsed().as_secs_f64();
        self.last_refresh = Instant::now();
        let default = default_interface();

        let counters = readings
            .iter()
            .map(|r| (r.index, (r.received, r.transmitted)))
            .collect();
        let previous = std::mem::replace(&mut self.previous, counters);

        let mut interfaces: Vec<InterfaceStats> = readings
            .into_iter()
            .map(|r| {
                // Yeni bağlanan arayüzün eski trafiği anlık hız sanılmamalı
                let (received, transmitted) = previous
                    .get(&r.index)
                    .copied()
                    .unwrap_or((r.received, r.transmitted));
                InterfaceStats {
                    is_default: Some(r.index) == default,
                    name: r.name,
                    interface_type: r.interface_type,
                    download_speed: per_second(r.received.saturating_sub(received), elapsed),
                    upload_speed: per_second(r.transmitted.saturating_sub(transmitted), elapsed),
                    total_received: r.received,
                    total_transmitted: r.transmitted,
                }
            })
            .collect();
        interfaces.sort_by(|a, b| {
            b.is_default
                .cmp(&a.is_default)
                .then_with(|| a.name.cmp(&b.name))
        });
        interfaces
    }
}

fn read_interfaces() -> io::Result<Vec<Reading>> {
    let mut table = ptr::null_mut();
    let status = unsafe { GetIfTable2(&mut table) };
    if status != 0 {
        return Err(io::Error::from_raw_os_error(status as i32));
    }
    let readings = unsafe {
        let rows = slice::from_raw_parts((*table).Table.as_ptr(), (*table).NumEntries as usize);
        rows.iter()
            .filter(|row| is_listed(row))
            .map(to_reading)
            .collect()
    };
    unsafe { FreeMibTable(table.cast()) };
    Ok(readings)
}

// MIB_IF_ROW2.InterfaceAndOperStatusFlags bitleri
const FILTER_INTERFACE: u8 = 1 << 1;
const CONNECTOR_PRESENT: u8 = 1 << 2;

/// Yalnızca bağlı arayüzler listelenir. Ağ kartlarına takılan filtre sürücüleri
/// gerçek kartın trafiğini tekrar gösterdiği için, loopback ise bilgisayarın
/// kendi içindeki trafik olduğu için atlanır.
fn is_listed(row: &MIB_IF_ROW2) -> bool {
    let flags = row.InterfaceAndOperStatusFlags._bitfield;
    row.OperStatus == IfOperStatusUp
        && flags & FILTER_INTERFACE == 0
        && row.Type != IF_TYPE_SOFTWARE_LOOPBACK
        && !(is_system_tunnel(row))
}

/// Windows'un içeride kullandığı, hiç trafiği olmayan arayüzler (Teredo, WAN Miniport...)
fn is_system_tunnel(row: &MIB_IF_ROW2) -> bool {
    row.InterfaceAndOperStatusFlags._bitfield & CONNECTOR_PRESENT == 0
        && row.InOctets == 0
        && row.OutOctets == 0
}

fn to_reading(row: &MIB_IF_ROW2) -> Reading {
    Reading {
        index: row.InterfaceIndex,
        name: utf16_text(&row.Alias),
        interface_type: classify(
            row.Type,
            row.PhysicalMediumType == NdisPhysicalMediumBluetooth,
            row.InterfaceAndOperStatusFlags._bitfield & CONNECTOR_PRESENT != 0,
        ),
        received: row.InOctets,
        transmitted: row.OutOctets,
    }
}

fn classify(kind: u32, bluetooth: bool, has_connector: bool) -> InterfaceType {
    if bluetooth {
        return InterfaceType::Bluetooth;
    }
    match kind {
        IF_TYPE_IEEE80211 => InterfaceType::Wireless,
        IF_TYPE_WWANPP | IF_TYPE_WWANPP2 => InterfaceType::Cellular,
        IF_TYPE_ETHERNET_CSMACD if has_connector => InterfaceType::Wired,
        IF_TYPE_ETHERNET_CSMACD | IF_TYPE_PPP | IF_TYPE_TUNNEL | IF_TYPE_PROP_VIRTUAL => {
            InterfaceType::Virtual
        }
        _ => InterfaceType::Unknown,
    }
}

/// İnternete çıkan arayüzün numarası. Yalnızca yönlendirme tablosuna bakar, ağa istek göndermez.
fn default_interface() -> Option<u32> {
    let any_public_address = u32::from_ne_bytes([1, 1, 1, 1]);
    let mut index = 0;
    let status = unsafe { GetBestInterface(any_public_address, &mut index) };
    (status == 0).then_some(index)
}

fn utf16_text(buffer: &[u16]) -> String {
    let end = buffer.iter().position(|&u| u == 0).unwrap_or(buffer.len());
    String::from_utf16_lossy(&buffer[..end])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn type_comes_from_the_hardware_description() {
        assert_eq!(
            classify(IF_TYPE_IEEE80211, false, true),
            InterfaceType::Wireless
        );
        assert_eq!(
            classify(IF_TYPE_ETHERNET_CSMACD, false, true),
            InterfaceType::Wired
        );
        assert_eq!(
            classify(IF_TYPE_ETHERNET_CSMACD, false, false),
            InterfaceType::Virtual
        );
        assert_eq!(
            classify(IF_TYPE_ETHERNET_CSMACD, true, true),
            InterfaceType::Bluetooth
        );
        assert_eq!(
            classify(IF_TYPE_WWANPP, false, true),
            InterfaceType::Cellular
        );
    }

    #[test]
    fn names_stop_at_the_terminator() {
        let buffer: Vec<u16> = "Wi-Fi\0çöp".encode_utf16().collect();
        assert_eq!(utf16_text(&buffer), "Wi-Fi");
    }

    #[test]
    fn reading_the_real_table_works() {
        read_interfaces().unwrap();
    }
}
