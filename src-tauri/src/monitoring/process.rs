//! En çok kaynak kullanan programlar.
//!
//! Bütün süreçler tek bir `NtQuerySystemInformation` çağrısıyla okunur. Süreçleri tek
//! tek açmak gerekmediği için hızlıdır ve yönetici izni isteyen süreçleri de kapsar.
//! Bellek değeri Görev Yöneticisi'ndeki "özel çalışma kümesi" ile aynıdır.

use serde::Serialize;
use std::{collections::HashMap, io, mem::offset_of, slice, time::Instant};
use windows_sys::{
    Wdk::System::SystemInformation::{NtQuerySystemInformation, SystemProcessInformation},
    Win32::Foundation::{STATUS_INFO_LENGTH_MISMATCH, UNICODE_STRING},
};

const LISTED: usize = 5;

/// Aynı ada sahip süreçlerin (ör. bütün Chrome sekmeleri) toplamı
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ProcessStats {
    pub name: String,
    /// Bu ada sahip süreç sayısı
    pub count: usize,
    /// Bütün işlemciye göre kullanım yüzdesi (0–100)
    pub cpu: f64,
    /// Bayt
    pub memory: u64,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct TopProcesses {
    pub by_cpu: Vec<ProcessStats>,
    pub by_memory: Vec<ProcessStats>,
}

#[derive(Debug, Clone)]
struct Reading {
    pid: usize,
    /// Süreç numaraları yeniden kullanılır; başlangıç zamanıyla birlikte benzersizdir
    created: i64,
    name: String,
    /// Harcanan toplam işlemci süresi (100 ns)
    cpu_time: i64,
    memory: u64,
}

pub struct ProcessMonitor {
    core_count: usize,
    previous: HashMap<(usize, i64), i64>,
    last_refresh: Option<Instant>,
    buffer: Vec<u64>,
}

impl ProcessMonitor {
    pub fn new(core_count: usize) -> Self {
        Self {
            core_count: core_count.max(1),
            previous: HashMap::new(),
            last_refresh: None,
            buffer: vec![0; 64 * 1024],
        }
    }

    /// Bir süre kullanılmayacaksa eski ölçümü unutur; sonraki ilk hız yanlış çıkmaz.
    pub fn reset(&mut self) {
        self.previous.clear();
        self.last_refresh = None;
    }

    /// İlk çağrıda karşılaştıracak ölçüm olmadığı için `None` döner.
    pub fn refresh(&mut self) -> Option<TopProcesses> {
        let readings = match read_processes(&mut self.buffer) {
            Ok(readings) => readings,
            Err(err) => {
                log::warn!("süreçler okunamadı: {err}");
                return None;
            }
        };
        let now = Instant::now();
        let elapsed = self
            .last_refresh
            .replace(now)
            .map(|last| now.duration_since(last).as_secs_f64());

        let counters = readings
            .iter()
            .map(|r| ((r.pid, r.created), r.cpu_time))
            .collect();
        let previous = std::mem::replace(&mut self.previous, counters);
        Some(summarize(&readings, &previous, elapsed?, self.core_count))
    }
}

fn summarize(
    readings: &[Reading],
    previous: &HashMap<(usize, i64), i64>,
    elapsed_secs: f64,
    core_count: usize,
) -> TopProcesses {
    let available = elapsed_secs * 1e7 * core_count as f64;
    let mut groups: HashMap<&str, ProcessStats> = HashMap::new();
    for reading in readings {
        // Yeni başlayan sürecin bütün süresi bu aralıkta harcanmıştır
        let before = previous
            .get(&(reading.pid, reading.created))
            .copied()
            .unwrap_or(0);
        let group = groups.entry(&reading.name).or_insert_with(|| ProcessStats {
            name: reading.name.clone(),
            count: 0,
            cpu: 0.0,
            memory: 0,
        });
        group.count += 1;
        group.memory += reading.memory;
        if available > 0.0 {
            group.cpu += (reading.cpu_time - before).max(0) as f64 / available * 100.0;
        }
    }

    let mut all: Vec<ProcessStats> = groups.into_values().collect();
    for group in &mut all {
        group.cpu = group.cpu.min(100.0);
    }
    let mut top = |compare: fn(&ProcessStats, &ProcessStats) -> std::cmp::Ordering| {
        all.sort_by(|a, b| compare(b, a).then_with(|| a.name.cmp(&b.name)));
        all.iter().take(LISTED).cloned().collect()
    };
    TopProcesses {
        by_cpu: top(|a, b| a.cpu.total_cmp(&b.cpu)),
        by_memory: top(|a, b| a.memory.cmp(&b.memory)),
    }
}

/// `SYSTEM_PROCESS_INFORMATION` yapısının ihtiyaç duyulan baş kısmı
#[repr(C)]
struct ProcessEntry {
    next_entry_offset: u32,
    thread_count: u32,
    private_working_set: i64,
    hard_fault_count: u32,
    thread_high_watermark: u32,
    cycle_time: u64,
    create_time: i64,
    user_time: i64,
    kernel_time: i64,
    image_name: UNICODE_STRING,
    base_priority: i32,
    process_id: usize,
}

fn read_processes(buffer: &mut Vec<u64>) -> io::Result<Vec<Reading>> {
    loop {
        let size = size_of_val(buffer.as_slice());
        let mut needed = 0;
        let status = unsafe {
            NtQuerySystemInformation(
                SystemProcessInformation,
                buffer.as_mut_ptr().cast(),
                size as u32,
                &mut needed,
            )
        };
        if status == STATUS_INFO_LENGTH_MISMATCH {
            // Arada yeni süreçler başlayabileceği için biraz pay bırakılır
            buffer.resize((needed as usize + 64 * 1024).div_ceil(8), 0);
            continue;
        }
        if status < 0 {
            return Err(io::Error::other(format!("NTSTATUS {status:#x}")));
        }
        return Ok(unsafe { parse(buffer.as_ptr().cast()) });
    }
}

/// # Safety
/// `entry`, başarılı bir `NtQuerySystemInformation` çağrısının doldurduğu belleği göstermelidir.
unsafe fn parse(mut entry: *const u8) -> Vec<Reading> {
    let mut readings = Vec::new();
    loop {
        let info = unsafe { &*entry.cast::<ProcessEntry>() };
        // 0 numaralı süreç, işlemcinin boşta geçen süresidir
        if info.process_id != 0 {
            readings.push(Reading {
                pid: info.process_id,
                created: info.create_time,
                name: unsafe { display_name(&info.image_name) },
                cpu_time: info.user_time + info.kernel_time,
                memory: info.private_working_set.max(0) as u64,
            });
        }
        if info.next_entry_offset == 0 {
            return readings;
        }
        entry = unsafe { entry.add(info.next_entry_offset as usize) };
    }
}

unsafe fn display_name(name: &UNICODE_STRING) -> String {
    if name.Buffer.is_null() {
        return "System".into();
    }
    let text = unsafe { slice::from_raw_parts(name.Buffer, name.Length as usize / 2) };
    let text = String::from_utf16_lossy(text);
    match text
        .len()
        .checked_sub(4)
        .and_then(|i| text.split_at_checked(i))
    {
        Some((stem, extension)) if extension.eq_ignore_ascii_case(".exe") => stem.to_string(),
        _ => text,
    }
}

// Yapının yerleşimi Windows'unkiyle aynı olmalı (64 bit)
const _: () = assert!(offset_of!(ProcessEntry, process_id) == 80);

#[cfg(test)]
mod tests {
    use super::*;

    fn reading(pid: usize, name: &str, cpu_time: i64, memory: u64) -> Reading {
        Reading {
            pid,
            created: 1,
            name: name.into(),
            cpu_time,
            memory,
        }
    }

    #[test]
    fn processes_with_the_same_name_are_added_up() {
        let readings = [
            reading(1, "browser", 30_000_000, 100),
            reading(2, "browser", 10_000_000, 50),
            reading(3, "editor", 5_000_000, 400),
        ];
        let previous = HashMap::from([((1, 1), 20_000_000), ((3, 1), 5_000_000)]);
        // 1 saniye, 4 çekirdek → toplam 40.000.000 birim
        let top = summarize(&readings, &previous, 1.0, 4);
        assert_eq!(
            top.by_cpu[0],
            ProcessStats {
                name: "browser".into(),
                count: 2,
                cpu: 50.0,
                memory: 150
            }
        );
        assert_eq!(top.by_memory[0].name, "editor");
        assert_eq!(top.by_memory[0].cpu, 0.0);
    }

    #[test]
    fn this_process_is_found_with_a_plausible_size() {
        let readings = read_processes(&mut vec![0; 16]).unwrap();
        let own = readings
            .iter()
            .find(|r| r.pid == std::process::id() as usize)
            .unwrap();
        assert!(own.name.starts_with("sysmonitor"), "{}", own.name);
        assert!(
            (100_000..1_000_000_000).contains(&own.memory),
            "{}",
            own.memory
        );
    }

    #[test]
    fn the_first_refresh_has_nothing_to_compare_with() {
        let mut monitor = ProcessMonitor::new(4);
        assert!(monitor.refresh().is_none());
        assert_eq!(monitor.refresh().unwrap().by_memory.len(), LISTED);
        monitor.reset();
        assert!(monitor.refresh().is_none());
    }
}
