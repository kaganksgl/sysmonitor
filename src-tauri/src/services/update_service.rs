//! GitHub'da yayınlanmış daha yeni bir sürüm var mı diye günde bir bakar.
//!
//! Yalnızca en son sürümün numarası okunur; bilgisayar ya da kullanıcı hakkında bir şey
//! gönderilmez ve hiçbir şey indirilmez. Ayarlardan kapatılabilir.

use std::{
    io,
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};

use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

use crate::{services::settings_service::SettingsStore, utils::http};

/// Yeni sürüm bulununca arayüze gönderilir.
pub const UPDATE_EVENT: &str = "update-available";

/// Açılışta başka işlere öncelik verilir, ağ bağlantısının kurulması beklenir
const FIRST_CHECK: Duration = Duration::from_secs(20);
const CHECK_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);
/// Ayar değişikliği ve uykudan uyanma bu aralıkla fark edilir
const POLL: Duration = Duration::from_secs(5);

/// Bulunan yeni sürümün numarası
#[derive(Default)]
pub struct AvailableUpdate(pub Mutex<Option<String>>);

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        thread::sleep(FIRST_CHECK);
        let mut last_check: Option<Instant> = None;
        loop {
            let enabled = app.state::<SettingsStore>().settings().check_updates;
            let due = last_check.is_none_or(|last| last.elapsed() >= CHECK_INTERVAL);
            if enabled && due {
                last_check = Some(Instant::now());
                check(&app);
            }
            thread::sleep(POLL);
        }
    });
}

fn check(app: &AppHandle) {
    let current = app.package_info().version.to_string();
    match latest_version(&repository()) {
        Ok(Some(latest)) if is_newer(&latest, &current) => {
            log::info!("yeni sürüm var: {latest}");
            if let Ok(mut slot) = app.state::<AvailableUpdate>().0.lock() {
                *slot = Some(latest.clone());
            }
            let _ = app.emit(UPDATE_EVENT, latest);
        }
        Ok(_) => log::info!("sürüm güncel"),
        // Çevrimdışı olmak bir hata değildir; ertesi gün yeniden denenir
        Err(err) => log::info!("sürüm denetlenemedi: {err}"),
    }
}

/// "kaganksgl/sysmonitor"
fn repository() -> String {
    // Geliştirme sırasında yayınlanmış sürümü olan başka bir depoyla denenebilir
    #[cfg(debug_assertions)]
    if let Ok(repository) = std::env::var("SYSMONITOR_UPDATE_REPO") {
        return repository;
    }
    env!("CARGO_PKG_REPOSITORY")
        .trim_start_matches("https://github.com/")
        .to_string()
}

/// Yayınlanmış son sürüm; henüz hiç yayınlanmadıysa `None`.
fn latest_version(repository: &str) -> io::Result<Option<String>> {
    let path = format!("/repos/{repository}/releases/latest");
    let response = http::get("api.github.com", &path)?;
    match response.status {
        200 => Ok(read_version(&response.body)),
        404 => Ok(None),
        status => Err(io::Error::other(format!("HTTP {status}"))),
    }
}

/// Etiket yalnızca sayılardan oluşan bir sürümse kabul edilir; metin arayüzde gösterilir.
fn read_version(body: &[u8]) -> Option<String> {
    let release: Value = serde_json::from_slice(body).ok()?;
    let version = release["tag_name"].as_str()?.trim_start_matches('v');
    parse(version).map(|(major, minor, patch)| format!("{major}.{minor}.{patch}"))
}

fn parse(version: &str) -> Option<(u32, u32, u32)> {
    let mut parts = version.split('.').map(|part| part.parse().ok());
    let parsed = (parts.next()??, parts.next()??, parts.next()??);
    parts.next().is_none().then_some(parsed)
}

fn is_newer(candidate: &str, current: &str) -> bool {
    match (parse(candidate), parse(current)) {
        (Some(candidate), Some(current)) => candidate > current,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_are_compared_as_numbers() {
        assert!(is_newer("1.10.0", "1.9.3"));
        assert!(is_newer("2.0.0", "1.99.99"));
        assert!(!is_newer("1.0.0", "1.0.0"));
        assert!(!is_newer("0.9.0", "1.0.0"));
        assert!(!is_newer("latest", "1.0.0"));
    }

    #[test]
    fn only_plain_version_tags_are_accepted() {
        assert_eq!(
            read_version(br#"{"tag_name":"v1.2.3"}"#).as_deref(),
            Some("1.2.3")
        );
        for body in [
            r#"{"tag_name":"v1.2.3-beta"}"#,
            r#"{"tag_name":"1.2.3.4"}"#,
            r#"{"tag_name":"<b>1.2.3</b>"}"#,
            r#"{"message":"Not Found"}"#,
            "not json",
        ] {
            assert_eq!(read_version(body.as_bytes()), None, "{body}");
        }
    }

    #[test]
    #[ignore = "ağ bağlantısı gerekir"]
    fn github_answers() {
        assert!(latest_version("cli/cli").unwrap().is_some());
        assert_eq!(
            latest_version("kaganksgl/no-such-repository").unwrap(),
            None
        );
    }
}
