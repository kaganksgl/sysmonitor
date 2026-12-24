//! CPU ya da RAM uzun süre dolu kaldığında, sistem diski dolmak üzereyken bildirim gösterir.

use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};

use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

use crate::{models::system_stats::SystemStats, utils::locale::Locale};

/// Kısa süreli yoğunluklar (program açılışı gibi) bildirilmez
const SUSTAINED: Duration = Duration::from_secs(30);
/// Aynı konuda iki bildirim arasındaki en kısa süre
const COOLDOWN: Duration = Duration::from_secs(15 * 60);

/// Düşük güçlü çekirdekleri olan işlemcilerde (ör. Intel Core Ultra) Windows bu çekirdekleri
/// uyutabilir; tam yükte bile toplam %87 civarında kalır. Sınır bu yüzden %90 değildir.
const CPU_HIGH_PERCENT: f64 = 85.0;
const MEMORY_HIGH_PERCENT: f64 = 90.0;
const DISK_FULL_PERCENT: f64 = 95.0;
/// Değer sınırın bu kadar altına inmeden aynı durum yeniden bildirilmez
const HYSTERESIS: f64 = 10.0;
/// Disk doluluğu yavaş değişir; %95 → %94 yeterlidir
const DISK_HYSTERESIS: f64 = 1.0;

/// Tek bir değerin son `SUSTAINED` süresindeki ortalamasını izler ve ne zaman
/// bildirim gösterileceğine karar verir. Tek bir ölçümün düşmesi sonucu değiştirmez.
struct Watch {
    limit: f64,
    hysteresis: f64,
    samples: VecDeque<(Instant, f64)>,
    /// Bu yükseliş zaten bildirildi mi
    notified: bool,
    last_alert: Option<Instant>,
}

impl Watch {
    fn new(limit: f64, hysteresis: f64) -> Self {
        Self {
            limit,
            hysteresis,
            samples: VecDeque::new(),
            notified: false,
            last_alert: None,
        }
    }

    /// Bildirim gösterilmesi gerekiyorsa ortalamayı döndürür.
    fn update(&mut self, value: f64, now: Instant) -> Option<f64> {
        self.samples.push_back((now, value));
        // Sürenin tamamını kapsamak için başındaki en son ölçüm de tutulur
        while self
            .samples
            .get(1)
            .is_some_and(|(time, _)| now.duration_since(*time) >= SUSTAINED)
        {
            self.samples.pop_front();
        }
        let (first, _) = self.samples[0];
        let average =
            self.samples.iter().map(|(_, value)| value).sum::<f64>() / self.samples.len() as f64;

        if average < self.limit - self.hysteresis {
            self.notified = false;
        }
        let cooling_down = self
            .last_alert
            .is_some_and(|last| now.duration_since(last) < COOLDOWN);
        if average < self.limit
            || self.notified
            || cooling_down
            || now.duration_since(first) < SUSTAINED
        {
            return None;
        }
        self.notified = true;
        self.last_alert = Some(now);
        Some(average)
    }
}

pub struct Alerts {
    cpu: Watch,
    memory: Watch,
    disk: Watch,
}

impl Default for Alerts {
    fn default() -> Self {
        Self {
            cpu: Watch::new(CPU_HIGH_PERCENT, HYSTERESIS),
            memory: Watch::new(MEMORY_HIGH_PERCENT, HYSTERESIS),
            disk: Watch::new(DISK_FULL_PERCENT, DISK_HYSTERESIS),
        }
    }
}

impl Alerts {
    pub fn check(&mut self, app: &AppHandle, stats: &SystemStats, locale: Locale) {
        for text in self.messages(stats, locale, Instant::now()) {
            log::info!("bildirim: {text}");
            let result = app
                .notification()
                .builder()
                .title("sysmonitor")
                .body(text)
                .show();
            if let Err(err) = result {
                log::warn!("bildirim gösterilemedi: {err}");
            }
        }
    }

    fn messages(&mut self, stats: &SystemStats, locale: Locale, now: Instant) -> Vec<String> {
        let texts = locale.texts();
        let mut messages = Vec::new();
        if let Some(cpu) = self.cpu.update(stats.cpu.global_usage.into(), now) {
            messages.push((texts.cpu_alert)(&locale.percent(cpu)));
        }
        if let Some(memory) = self.memory.update(stats.memory.ram_usage, now) {
            messages.push((texts.memory_alert)(&locale.percent(memory)));
        }
        if let Some(disk) = stats.disks.iter().find(|disk| disk.is_system)
            && let Some(usage) = self.disk.update(disk.usage, now)
        {
            let drive = disk.mount_point.trim_end_matches('\\');
            messages.push((texts.disk_alert)(drive, &locale.percent(usage)));
        }
        messages
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seconds(start: Instant, value: u64) -> Instant {
        start + Duration::from_secs(value)
    }

    #[test]
    fn a_short_spike_is_ignored() {
        let start = Instant::now();
        let mut watch = Watch::new(90.0, 10.0);
        assert_eq!(watch.update(99.0, start), None);
        assert_eq!(watch.update(99.0, seconds(start, 29)), None);
        assert_eq!(watch.update(50.0, seconds(start, 30)), None);
        assert_eq!(watch.update(99.0, seconds(start, 31)), None);
    }

    #[test]
    fn one_lower_measurement_does_not_hide_a_busy_period() {
        let start = Instant::now();
        let mut watch = Watch::new(90.0, 10.0);
        let alerts: Vec<u64> = (0..=40)
            .filter(|&second| {
                let value = if second == 15 { 80.0 } else { 97.0 };
                watch.update(value, seconds(start, second)).is_some()
            })
            .collect();
        assert_eq!(alerts, [30]);
    }

    #[test]
    fn a_sustained_high_value_is_reported_once() {
        let start = Instant::now();
        let mut watch = Watch::new(90.0, 10.0);
        watch.update(95.0, start);
        assert_eq!(watch.update(95.0, seconds(start, 30)), Some(95.0));
        assert_eq!(watch.update(95.0, seconds(start, 31)), None);
        // Sınırın hemen altına inip çıkmak yeni bir bildirim değildir
        watch.update(88.0, seconds(start, 2000));
        watch.update(95.0, seconds(start, 2001));
        assert_eq!(watch.update(95.0, seconds(start, 2100)), None);
    }

    #[test]
    fn it_can_be_reported_again_after_recovery_and_a_pause() {
        let start = Instant::now();
        let mut watch = Watch::new(90.0, 10.0);
        watch.update(95.0, start);
        assert!(watch.update(95.0, seconds(start, 30)).is_some());
        watch.update(40.0, seconds(start, 60));
        watch.update(95.0, seconds(start, 61));
        assert_eq!(watch.update(95.0, seconds(start, 120)), None, "çok erken");
        assert!(watch.update(95.0, seconds(start, 30 + 15 * 60)).is_some());
    }
}
