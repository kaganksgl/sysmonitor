//! Widget penceresinin arka plan efektleri (blur) ve köşe yuvarlatma.
//!
//! Tauri'nin hazır `setEffects` API'si Windows 11'de acrylic için DWM'nin sistem
//! arka planını kullanır. O efekt pencere odakta değilken düz renge döner; masaüstü
//! widget'ı neredeyse hiç odakta olmadığı için burada odaktan bağımsız çalışan
//! `SetWindowCompositionAttribute` API'si kullanılır.

use serde::Deserialize;
use std::ffi::c_void;

/// Ayarlar panelindeki blur seviyeleri.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BlurLevel {
    /// Efekt yok: arkadaki masaüstü net görünür
    Off,
    /// Klasik Windows blur'u
    Light,
    /// Acrylic: daha yoğun, buzlu cam görünümü
    Strong,
}

#[cfg(windows)]
mod imp {
    use super::{BlurLevel, c_void};

    const WCA_ACCENT_POLICY: u32 = 19;
    const ACCENT_DISABLED: u32 = 0;
    const ACCENT_ENABLE_BLURBEHIND: u32 = 3;
    const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_ROUND: u32 = 2;

    #[repr(C)]
    struct AccentPolicy {
        accent_state: u32,
        accent_flags: u32,
        /// AABBGGRR biçiminde renk
        gradient_color: u32,
        animation_id: u32,
    }

    #[repr(C)]
    struct WindowCompositionAttribData {
        attrib: u32,
        data: *mut c_void,
        size: usize,
    }

    type SetWindowCompositionAttribute =
        unsafe extern "system" fn(*mut c_void, *mut WindowCompositionAttribData) -> i32;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn LoadLibraryA(name: *const u8) -> *mut c_void;
        fn GetProcAddress(module: *mut c_void, name: *const u8) -> *const c_void;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: *mut c_void,
            attribute: u32,
            value: *const c_void,
            size: u32,
        ) -> i32;
    }

    pub fn apply_blur(hwnd: *mut c_void, level: BlurLevel) -> Result<(), String> {
        let (accent_state, gradient_color) = match level {
            BlurLevel::Off => (ACCENT_DISABLED, 0),
            BlurLevel::Light => (ACCENT_ENABLE_BLURBEHIND, 0),
            // Acrylic tamamen saydam renkle bozuk görünebildiği için çok hafif bir gri tonu verilir
            BlurLevel::Strong => (ACCENT_ENABLE_ACRYLICBLURBEHIND, 0x10F0_F0F0),
        };

        let mut policy = AccentPolicy {
            accent_state,
            accent_flags: 0,
            gradient_color,
            animation_id: 0,
        };
        let mut data = WindowCompositionAttribData {
            attrib: WCA_ACCENT_POLICY,
            data: &mut policy as *mut _ as *mut c_void,
            size: std::mem::size_of::<AccentPolicy>(),
        };

        // Bu fonksiyon belgelenmemiş olduğu için user32.dll'den çalışma anında alınır
        unsafe {
            let user32 = LoadLibraryA(c"user32.dll".as_ptr().cast());
            if user32.is_null() {
                return Err("user32.dll yüklenemedi".into());
            }
            let proc = GetProcAddress(user32, c"SetWindowCompositionAttribute".as_ptr().cast());
            if proc.is_null() {
                return Err("SetWindowCompositionAttribute bulunamadı".into());
            }
            let set_attribute: SetWindowCompositionAttribute = std::mem::transmute(proc);
            if set_attribute(hwnd, &mut data) == 0 {
                return Err("blur uygulanamadı".into());
            }
        }
        Ok(())
    }

    /// Windows 11'de pencere köşelerini yuvarlatır. Windows 10'da etkisizdir.
    pub fn round_corners(hwnd: *mut c_void) {
        let preference = DWMWCP_ROUND;
        unsafe {
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &preference as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[cfg(windows)]
pub use imp::{apply_blur, round_corners};

#[cfg(not(windows))]
pub fn apply_blur(_hwnd: *mut c_void, _level: BlurLevel) -> Result<(), String> {
    Ok(())
}

#[cfg(not(windows))]
pub fn round_corners(_hwnd: *mut c_void) {}
