//! Yeni sürümü bulma ve tek tıkla kurma.
//!
//! Günde bir GitHub'daki `latest.json` okunur; bilgisayar ya da kullanıcı hakkında bir şey
//! gönderilmez. Kurulum yalnızca kullanıcı isteyince iner. İnen dosya, uygulamanın içindeki
//! açık anahtarla doğrulanmadan çalıştırılmaz (anahtar ve adres tauri.conf.json'dadır).

use std::{
    sync::{
        Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::UpdaterExt;

use crate::services::settings_service::SettingsStore;

/// Yeni sürüm bulununca arayüze gönderilir (sürüm numarası).
pub const UPDATE_EVENT: &str = "update-available";
/// İndirme sırasında gönderilir (0–100).
pub const PROGRESS_EVENT: &str = "update-progress";

/// Açılışta başka işlere öncelik verilir, ağ bağlantısının kurulması beklenir
const FIRST_CHECK: Duration = Duration::from_secs(20);
const CHECK_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);
/// Denetim başarısız olursa (ör. açılışta internet yoksa) ertesi gün beklenmez
const RETRY_INTERVAL: Duration = Duration::from_secs(60 * 60);
/// Ayar değişikliği ve uykudan uyanma bu aralıkla fark edilir
const POLL: Duration = Duration::from_secs(5);

/// Bulunan yeni sürümün numarası
#[derive(Default)]
pub struct AvailableUpdate(pub Mutex<Option<String>>);

static INSTALLING: AtomicBool = AtomicBool::new(false);

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        thread::sleep(FIRST_CHECK);
        let mut next_check = Instant::now();
        loop {
            let enabled = app.state::<SettingsStore>().settings().check_updates;
            if enabled && Instant::now() >= next_check {
                let answered = tauri::async_runtime::block_on(check(&app));
                next_check = Instant::now() + wait_after(answered);
            }
            thread::sleep(POLL);
        }
    });
}

fn wait_after(answered: bool) -> Duration {
    if answered {
        CHECK_INTERVAL
    } else {
        RETRY_INTERVAL
    }
}

/// Sunucudan yanıt alınabildiyse `true` döner.
async fn check(app: &AppHandle) -> bool {
    let result = match app.updater() {
        Ok(updater) => updater.check().await,
        Err(err) => Err(err),
    };
    match result {
        Ok(Some(update)) => {
            log::info!("yeni sürüm var: {}", update.version);
            if let Ok(mut slot) = app.state::<AvailableUpdate>().0.lock() {
                *slot = Some(update.version.clone());
            }
            let _ = app.emit(UPDATE_EVENT, update.version);
            true
        }
        Ok(None) => {
            log::info!("sürüm güncel");
            true
        }
        // Çevrimdışı olmak bir hata değildir
        Err(err) => {
            log::info!("sürüm denetlenemedi, bir saat sonra yeniden denenecek: {err}");
            false
        }
    }
}

/// Yeni sürümü indirir, imzasını doğrular ve kurar. Başarılı olursa geri dönmez:
/// uygulama kapanır, kurulum bitince yeni sürüm kendiliğinden açılır.
pub async fn install(app: &AppHandle) -> Result<(), String> {
    if INSTALLING.swap(true, Ordering::Relaxed) {
        return Ok(());
    }
    let result = download_and_install(app).await;
    INSTALLING.store(false, Ordering::Relaxed);
    result.map_err(|err| {
        log::error!("güncelleme kurulamadı: {err}");
        err.to_string()
    })
}

async fn download_and_install(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let Some(update) = app.updater()?.check().await? else {
        return Err(tauri_plugin_updater::Error::ReleaseNotFound);
    };
    log::info!("{} sürümü indiriliyor", update.version);

    let mut received = 0;
    let mut shown = None;
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                let percent = progress(received, total);
                if shown != Some(percent) {
                    shown = Some(percent);
                    let _ = app.emit(PROGRESS_EVENT, percent);
                }
            },
            || {},
        )
        .await?;
    log::info!("imza doğrulandı, kurulum başlıyor");
    update.install(bytes)
}

fn progress(received: u64, total: Option<u64>) -> u64 {
    match total {
        Some(total) if total > 0 => (received * 100 / total).min(100),
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failed_check_is_repeated_the_same_day() {
        assert_eq!(wait_after(true), CHECK_INTERVAL);
        assert_eq!(wait_after(false), RETRY_INTERVAL);
        assert!(RETRY_INTERVAL < CHECK_INTERVAL);
    }

    #[test]
    fn progress_is_a_percentage_even_without_a_known_size() {
        assert_eq!(progress(512, Some(1024)), 50);
        assert_eq!(progress(2000, Some(1024)), 100);
        assert_eq!(progress(512, None), 0);
        assert_eq!(progress(512, Some(0)), 0);
    }
}
