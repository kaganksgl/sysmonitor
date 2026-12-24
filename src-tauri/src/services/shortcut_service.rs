//! Widget'ı her yerden öne getiren ya da gizleyen klavye kısayolu.
//!
//! Kısayol pencereye bağlıdır; bu yüzden buradaki işlevler pencerenin iş
//! parçacığında (ana iş parçacığı) çağrılmalıdır. Basıldığında gelen WM_HOTKEY
//! iletisini window_service karşılar.

use std::{
    ptr,
    sync::atomic::{AtomicBool, Ordering},
};

use serde::Serialize;
use tauri::{AppHandle, Manager};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetKeyboardLayoutList, HKL, MAPVK_VK_TO_VSC, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT,
    MapVirtualKeyExW, RegisterHotKey, ToUnicodeEx, UnregisterHotKey, VK_CONTROL, VK_MENU, VK_SHIFT,
};

use crate::{
    models::shortcut::Shortcut,
    services::{desktop_service, settings_service::SettingsStore, tray_service, window_service},
};

const HOTKEY_ID: i32 = 1;

/// Kayıtlı kısayol şu an gerçekten çalışıyor mu?
static ACTIVE: AtomicBool = AtomicBool::new(false);

/// Arayüzün açıklayabildiği nedenler
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ShortcutError {
    /// Harf, rakam ya da F tuşu değil veya yeterli değiştirici tuş yok
    Invalid,
    /// Bu tuşlar klavyede bir karakter yazıyor (AltGr)
    Types,
    /// Başka bir program kullanıyor
    Taken,
    /// Ayar dosyasına yazılamadı
    Storage,
}

/// Kayıtlı kısayolu açar.
pub fn init(app: &AppHandle) {
    if let Some(shortcut) = app.state::<SettingsStore>().shortcut()
        && !register(shortcut)
    {
        log::warn!("{shortcut} kısayolu alınamadı, başka bir program kullanıyor olabilir");
    }
}

pub fn is_active() -> bool {
    ACTIVE.load(Ordering::Relaxed)
}

/// Kısayolu değiştirir ve kaydeder; `None` kaldırır. Yenisi alınamazsa eskisi geçerli kalır.
pub fn change(app: &AppHandle, shortcut: Option<Shortcut>) -> Result<(), ShortcutError> {
    let store = app.state::<SettingsStore>();
    let previous = store.shortcut();
    let result = match shortcut {
        Some(shortcut) if types_character(shortcut) => Err(ShortcutError::Types),
        Some(shortcut) if !register(shortcut) => Err(ShortcutError::Taken),
        _ => store.set_shortcut(shortcut).map_err(|err| {
            log::error!("kısayol kaydedilemedi: {err}");
            ShortcutError::Storage
        }),
    };
    if result.is_err() || shortcut.is_none() {
        unregister();
    }
    if let (Err(_), Some(previous)) = (result, previous) {
        register(previous);
    }
    result
}

/// Ayarlarda yeni kısayol beklenirken eskisi durdurulur; yoksa basılınca widget
/// gizlenir ve tuşlar sayfaya ulaşmaz.
pub fn pause(app: &AppHandle, paused: bool) {
    if paused {
        unregister();
    } else if let Some(shortcut) = app.state::<SettingsStore>().shortcut() {
        register(shortcut);
    }
}

/// Widget hep üstteyse gizler/gösterir. Masaüstündeyse öne getirir, yeniden
/// basılınca yerine gönderir: gizlemek, pencerelerin arkasında fark edilmezdi.
pub(super) fn pressed(app: &AppHandle) {
    if !window_service::is_visible() {
        desktop_service::set_raised(true);
        tray_service::show_window(app);
    } else if desktop_service::is_always_on_top() {
        tray_service::hide_window(app);
    } else {
        desktop_service::set_raised(!desktop_service::is_raised());
    }
}

fn register(shortcut: Shortcut) -> bool {
    unregister();
    let mut modifiers = MOD_NOREPEAT;
    for (held, flag) in [
        (shortcut.ctrl, MOD_CONTROL),
        (shortcut.alt, MOD_ALT),
        (shortcut.shift, MOD_SHIFT),
    ] {
        if held {
            modifiers |= flag;
        }
    }
    let registered = unsafe {
        RegisterHotKey(
            window_service::handle(),
            HOTKEY_ID,
            modifiers,
            shortcut.key.into(),
        )
    } != 0;
    ACTIVE.store(registered, Ordering::Relaxed);
    registered
}

fn unregister() {
    if ACTIVE.swap(false, Ordering::Relaxed) {
        unsafe { UnregisterHotKey(window_service::handle(), HOTKEY_ID) };
    }
}

/// AltGr, Windows için Ctrl+Alt demektir: Türkçe klavyede Ctrl+Alt+Q kısayol olursa
/// "@" yazılamaz. Yüklü klavye düzenlerinden birinde karakter yazan tuşlar kabul edilmez.
fn types_character(shortcut: Shortcut) -> bool {
    if !(shortcut.ctrl && shortcut.alt) {
        return false;
    }
    let mut layouts: Vec<HKL> =
        vec![ptr::null_mut(); unsafe { GetKeyboardLayoutList(0, ptr::null_mut()) }.max(0) as usize];
    unsafe { GetKeyboardLayoutList(layouts.len() as i32, layouts.as_mut_ptr()) };
    layouts
        .into_iter()
        .any(|layout| types_character_in(shortcut, layout))
}

fn types_character_in(shortcut: Shortcut, layout: HKL) -> bool {
    /// Klavyenin bekleyen vurgu işaretini değiştirmeden sorar
    const KEEP_STATE: u32 = 1 << 2;
    const DOWN: u8 = 0x80;
    let mut keys = [0u8; 256];
    keys[VK_CONTROL as usize] = DOWN;
    keys[VK_MENU as usize] = DOWN;
    if shortcut.shift {
        keys[VK_SHIFT as usize] = DOWN;
    }
    let mut text = [0u16; 8];
    let key = shortcut.key.into();
    let length = unsafe {
        ToUnicodeEx(
            key,
            MapVirtualKeyExW(key, MAPVK_VK_TO_VSC, layout),
            keys.as_ptr(),
            text.as_mut_ptr(),
            text.len() as i32,
            KEEP_STATE,
            layout,
        )
    };
    // Eksi değer, sonraki harfle birleşen bir işarettir (ör. "~")
    length < 0 || (length > 0 && text[0] >= u16::from(b' '))
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows_sys::{Win32::UI::Input::KeyboardAndMouse::LoadKeyboardLayoutW, w};

    /// Klavye düzeni yükleyip kullanıcının listesini değiştirebildiği için elle çalıştırılır:
    /// `cargo test turkish_altgr -- --ignored`
    #[test]
    #[ignore]
    fn turkish_altgr_characters_are_recognised() {
        let turkish = unsafe { LoadKeyboardLayoutW(w!("0000041F"), 0) };
        let types = |text: &str| types_character_in(text.parse().unwrap(), turkish);
        assert!(types("Ctrl+Alt+Q"));
        assert!(types("Ctrl+Alt+E"));
        assert!(types("Ctrl+Alt+7"));
        assert!(!types("Ctrl+Alt+M"));
        assert!(!types("Ctrl+Alt+F2"));
    }
}
