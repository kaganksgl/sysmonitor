//! Pil durumu.

use serde::Serialize;
use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

const FLAG_CHARGING: u8 = 8;
const FLAG_NO_BATTERY: u8 = 128;
const UNKNOWN_BYTE: u8 = 255;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BatteryStats {
    /// 0–100
    pub percent: u8,
    pub charging: bool,
    /// Prize takılı mı
    pub plugged_in: bool,
    /// Windows'un tahmini kalan süresi (saniye); prizdeyken ya da henüz hesaplanmadıysa yok
    pub remaining_secs: Option<u32>,
}

/// Bilgisayarda pil yoksa `None` döner.
pub fn read_battery() -> Option<BatteryStats> {
    let mut status = SYSTEM_POWER_STATUS::default();
    if unsafe { GetSystemPowerStatus(&mut status) } == 0 {
        return None;
    }
    interpret(&status)
}

fn interpret(status: &SYSTEM_POWER_STATUS) -> Option<BatteryStats> {
    if status.BatteryFlag == UNKNOWN_BYTE
        || status.BatteryFlag & FLAG_NO_BATTERY != 0
        || status.BatteryLifePercent == UNKNOWN_BYTE
    {
        return None;
    }
    let plugged_in = status.ACLineStatus == 1;
    Some(BatteryStats {
        percent: status.BatteryLifePercent.min(100),
        charging: status.BatteryFlag & FLAG_CHARGING != 0,
        plugged_in,
        remaining_secs: (!plugged_in && status.BatteryLifeTime != u32::MAX)
            .then_some(status.BatteryLifeTime),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn status(line: u8, flag: u8, percent: u8, seconds: u32) -> SYSTEM_POWER_STATUS {
        SYSTEM_POWER_STATUS {
            ACLineStatus: line,
            BatteryFlag: flag,
            BatteryLifePercent: percent,
            BatteryLifeTime: seconds,
            ..Default::default()
        }
    }

    #[test]
    fn desktops_have_no_battery() {
        assert_eq!(interpret(&status(1, 128, 255, u32::MAX)), None);
        assert_eq!(interpret(&status(1, 255, 255, u32::MAX)), None);
    }

    #[test]
    fn running_on_battery_reports_the_remaining_time() {
        let battery = interpret(&status(0, 1, 63, 5400)).unwrap();
        assert_eq!(battery.percent, 63);
        assert_eq!(battery.remaining_secs, Some(5400));
        assert!(!battery.charging && !battery.plugged_in);
    }

    #[test]
    fn charging_and_unknown_time() {
        let charging = interpret(&status(1, 8, 40, u32::MAX)).unwrap();
        assert!(charging.charging && charging.plugged_in);
        assert_eq!(charging.remaining_secs, None);
        assert_eq!(
            interpret(&status(0, 0, 40, u32::MAX))
                .unwrap()
                .remaining_secs,
            None
        );
    }
}
