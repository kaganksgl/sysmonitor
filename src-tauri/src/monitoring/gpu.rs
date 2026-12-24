//! Ekran kartı kullanımı ve belleği.
//!
//! Kullanım, Görev Yöneticisi'nin de okuduğu Windows performans sayaçlarından (PDH),
//! kart adları ve toplam bellek DXGI'dan gelir. İkisi kartın LUID'siyle eşleştirilir.

use serde::Serialize;
use std::{collections::HashMap, mem::size_of, ptr};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE, IDXGIFactory1,
};
use windows_sys::{
    Win32::System::Performance::{
        PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY, PDH_MORE_DATA,
        PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW,
        PdhOpenQueryW,
    },
    core::PCWSTR,
    w,
};

#[derive(Debug, Clone, Serialize)]
pub struct GpuStats {
    pub name: String,
    /// En yoğun birimin (3B, video, kopyalama...) kullanım yüzdesi (0–100)
    pub usage: f64,
    /// Kartın kendi belleği (bayt)
    pub dedicated_used: u64,
    pub dedicated_total: u64,
    /// Sistem RAM'inden kullandığı (bayt)
    pub shared_used: u64,
    pub shared_total: u64,
}

struct Adapter {
    luid: Luid,
    name: String,
    dedicated_total: u64,
    shared_total: u64,
}

/// Kartın bu açılıştaki kimliği (üst, alt)
type Luid = (u32, u32);

pub struct GpuMonitor {
    query: PDH_HQUERY,
    engines: PDH_HCOUNTER,
    dedicated: PDH_HCOUNTER,
    shared: PDH_HCOUNTER,
    factory: Option<IDXGIFactory1>,
    adapters: Vec<Adapter>,
    buffer: Vec<PDH_FMT_COUNTERVALUE_ITEM_W>,
}

impl Default for GpuMonitor {
    fn default() -> Self {
        Self::new()
    }
}

impl GpuMonitor {
    /// Sayaçlar açılamazsa (ör. uzak masaüstü, eski sürücü) boş liste üreten bir izleyici döner.
    pub fn new() -> Self {
        let mut monitor = Self {
            query: ptr::null_mut(),
            engines: ptr::null_mut(),
            dedicated: ptr::null_mut(),
            shared: ptr::null_mut(),
            factory: None,
            adapters: Vec::new(),
            buffer: Vec::new(),
        };
        unsafe {
            let status = PdhOpenQueryW(ptr::null(), 0, &mut monitor.query);
            if status != 0 {
                log::warn!("GPU sayaçları açılamadı: {status:#x}");
                monitor.query = ptr::null_mut();
                return monitor;
            }
            monitor.engines = monitor.add(w!("\\GPU Engine(*)\\Utilization Percentage"));
            monitor.dedicated = monitor.add(w!("\\GPU Adapter Memory(*)\\Dedicated Usage"));
            monitor.shared = monitor.add(w!("\\GPU Adapter Memory(*)\\Shared Usage"));
            // Kullanım iki okuma arasındaki farktan hesaplanır
            PdhCollectQueryData(monitor.query);
        }
        monitor
    }

    unsafe fn add(&self, path: PCWSTR) -> PDH_HCOUNTER {
        let mut counter = ptr::null_mut();
        let status = unsafe { PdhAddEnglishCounterW(self.query, path, 0, &mut counter) };
        if status != 0 {
            log::warn!("GPU sayacı eklenemedi: {status:#x}");
            return ptr::null_mut();
        }
        counter
    }

    pub fn refresh(&mut self) -> Vec<GpuStats> {
        if self.query.is_null() || self.engines.is_null() {
            return Vec::new();
        }
        self.update_adapters();
        unsafe { PdhCollectQueryData(self.query) };

        let usage = busiest_engine(&self.read(self.engines));
        let dedicated = sum_by_adapter(&self.read(self.dedicated));
        let shared = sum_by_adapter(&self.read(self.shared));
        let of = |map: &HashMap<Luid, f64>, luid| map.get(luid).copied().unwrap_or(0.0);
        self.adapters
            .iter()
            .map(|adapter| GpuStats {
                name: adapter.name.clone(),
                usage: of(&usage, &adapter.luid).clamp(0.0, 100.0),
                dedicated_used: of(&dedicated, &adapter.luid) as u64,
                dedicated_total: adapter.dedicated_total,
                shared_used: of(&shared, &adapter.luid) as u64,
                shared_total: adapter.shared_total,
            })
            .collect()
    }

    /// Kart listesini ilk kullanımda ve bir kart takılıp çıkarıldığında okur.
    fn update_adapters(&mut self) {
        if let Some(factory) = &self.factory
            && unsafe { factory.IsCurrent() }.as_bool()
        {
            return;
        }
        match unsafe { CreateDXGIFactory1::<IDXGIFactory1>() } {
            Ok(factory) => {
                self.adapters = read_adapters(&factory);
                self.factory = Some(factory);
            }
            Err(err) => log::warn!("ekran kartları okunamadı: {err}"),
        }
    }

    /// Sayacın bütün örneklerini (ad, değer) olarak okur.
    fn read(&mut self, counter: PDH_HCOUNTER) -> Vec<(String, f64)> {
        if counter.is_null() {
            return Vec::new();
        }
        loop {
            let mut bytes = (self.buffer.len() * size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>()) as u32;
            let mut count = 0;
            let status = unsafe {
                PdhGetFormattedCounterArrayW(
                    counter,
                    PDH_FMT_DOUBLE,
                    &mut bytes,
                    &mut count,
                    if self.buffer.is_empty() {
                        ptr::null_mut()
                    } else {
                        self.buffer.as_mut_ptr()
                    },
                )
            };
            if status == PDH_MORE_DATA {
                let items = (bytes as usize).div_ceil(size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>());
                self.buffer.resize(items + 64, Default::default());
                continue;
            }
            if status != 0 {
                return Vec::new();
            }
            return self.buffer[..count as usize]
                .iter()
                // Bu arada biten süreçlerin değeri geçersiz işaretlenir
                .filter(|item| item.FmtValue.CStatus <= 1)
                .map(|item| unsafe {
                    (
                        windows::core::PCWSTR(item.szName)
                            .to_string()
                            .unwrap_or_default(),
                        item.FmtValue.Anonymous.doubleValue,
                    )
                })
                .collect();
        }
    }
}

impl Drop for GpuMonitor {
    fn drop(&mut self) {
        if !self.query.is_null() {
            unsafe { PdhCloseQuery(self.query) };
        }
    }
}

fn read_adapters(factory: &IDXGIFactory1) -> Vec<Adapter> {
    (0..)
        .map_while(|index| unsafe { factory.EnumAdapters1(index) }.ok())
        .filter_map(|adapter| unsafe { adapter.GetDesc1() }.ok())
        .filter(|desc| desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 == 0)
        .map(|desc| {
            let end = desc.Description.iter().position(|&u| u == 0);
            Adapter {
                luid: (desc.AdapterLuid.HighPart as u32, desc.AdapterLuid.LowPart),
                name: String::from_utf16_lossy(&desc.Description[..end.unwrap_or(128)])
                    .trim()
                    .to_string(),
                dedicated_total: desc.DedicatedVideoMemory as u64,
                shared_total: desc.SharedSystemMemory as u64,
            }
        })
        .collect()
}

/// Örnek adları şöyledir:
/// `pid_4_luid_0x00000000_0x0000D1C5_phys_0_eng_3_engtype_3D`
///
/// Her birimin bütün süreçlerdeki kullanımı toplanır; kartın kullanımı en yoğun birimdir.
fn busiest_engine(samples: &[(String, f64)]) -> HashMap<Luid, f64> {
    let mut engines: HashMap<(Luid, &str), f64> = HashMap::new();
    for (name, value) in samples {
        let engine = name
            .split_once("_eng_")
            .and_then(|(_, rest)| rest.split('_').next());
        if let (Some(luid), Some(engine)) = (parse_luid(name), engine) {
            *engines.entry((luid, engine)).or_default() += value;
        }
    }
    let mut adapters: HashMap<Luid, f64> = HashMap::new();
    for ((luid, _), value) in engines {
        let busiest = adapters.entry(luid).or_default();
        *busiest = busiest.max(value);
    }
    adapters
}

fn sum_by_adapter(samples: &[(String, f64)]) -> HashMap<Luid, f64> {
    let mut adapters = HashMap::new();
    for (name, value) in samples {
        if let Some(luid) = parse_luid(name) {
            *adapters.entry(luid).or_default() += value;
        }
    }
    adapters
}

fn parse_luid(name: &str) -> Option<Luid> {
    let (_, rest) = name.split_once("luid_")?;
    let mut parts = rest.split('_');
    let mut hex = || u32::from_str_radix(parts.next()?.strip_prefix("0x")?, 16).ok();
    Some((hex()?, hex()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(name: &str, value: f64) -> (String, f64) {
        (name.into(), value)
    }

    #[test]
    fn usage_is_the_busiest_engine_of_each_adapter() {
        let usage = busiest_engine(&[
            sample(
                "pid_1_luid_0x00000000_0x0000000A_phys_0_eng_0_engtype_3D",
                20.0,
            ),
            sample(
                "pid_2_luid_0x00000000_0x0000000A_phys_0_eng_0_engtype_3D",
                15.0,
            ),
            sample(
                "pid_2_luid_0x00000000_0x0000000A_phys_0_eng_4_engtype_VideoDecode",
                30.0,
            ),
            sample(
                "pid_1_luid_0x00000000_0x0000000B_phys_0_eng_0_engtype_3D",
                5.0,
            ),
            sample("something else", 99.0),
        ]);
        assert_eq!(usage, HashMap::from([((0, 10), 35.0), ((0, 11), 5.0)]));
    }

    #[test]
    fn memory_is_added_up_per_adapter() {
        let memory = sum_by_adapter(&[
            sample("luid_0x00000001_0x0000000A_phys_0", 100.0),
            sample("luid_0x00000001_0x0000000A_phys_1", 50.0),
        ]);
        assert_eq!(memory, HashMap::from([((1, 10), 150.0)]));
    }

    #[test]
    fn refreshing_real_counters_works() {
        let mut monitor = GpuMonitor::new();
        for gpu in monitor.refresh() {
            assert!((0.0..=100.0).contains(&gpu.usage));
            assert!(!gpu.name.is_empty());
        }
    }
}
