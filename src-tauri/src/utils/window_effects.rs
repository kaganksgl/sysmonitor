//! Widget penceresinin arka plan efektleri (blur) ve köşe yuvarlatma.
//!
//! Tauri'nin hazır `setEffects` API'si Windows 11'de acrylic için DWM'nin sistem
//! arka planını kullanır. O efekt pencere odakta değilken düz renge döner; masaüstü
//! widget'ı neredeyse hiç odakta olmadığı için burada odaktan bağımsız çalışan
//! `SetWindowCompositionAttribute` API'si kullanılır.

use serde::{Deserialize, Serialize};
use std::ffi::c_void;
use tauri::WebviewWindow;
use windows_sys::{
    Win32::{
        Foundation::HWND,
        Graphics::Dwm::{DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND, DwmSetWindowAttribute},
        System::LibraryLoader::{GetModuleHandleW, GetProcAddress},
    },
    s, w,
};

/// Ayarlar panelindeki blur seviyeleri.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BlurLevel {
    /// Efekt yok: arkadaki masaüstü net görünür
    Off,
    /// Klasik Windows blur'u
    Light,
    /// Acrylic: daha yoğun, buzlu cam görünümü
    Strong,
}

const WCA_ACCENT_POLICY: u32 = 19;
const ACCENT_DISABLED: u32 = 0;
const ACCENT_ENABLE_BLURBEHIND: u32 = 3;
const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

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
    unsafe extern "system" fn(HWND, *mut WindowCompositionAttribData) -> i32;

pub fn apply_blur(window: &WebviewWindow, level: BlurLevel) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|err| err.to_string())?.0;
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
        data: (&raw mut policy).cast(),
        size: size_of::<AccentPolicy>(),
    };

    // Bu fonksiyon belgelenmemiş olduğu için user32.dll'den çalışma anında alınır
    let applied = unsafe {
        let user32 = GetModuleHandleW(w!("user32.dll"));
        let proc = GetProcAddress(user32, s!("SetWindowCompositionAttribute"))
            .ok_or("SetWindowCompositionAttribute bulunamadı")?;
        let set_attribute: SetWindowCompositionAttribute = std::mem::transmute(proc);
        set_attribute(hwnd, &mut data)
    };
    if applied == 0 {
        return Err("blur uygulanamadı".into());
    }
    Ok(())
}

/// Windows 11'de pencere köşelerini yuvarlatır. Windows 10'da etkisizdir.
pub fn round_corners(window: &WebviewWindow) -> tauri::Result<()> {
    let preference = DWMWCP_ROUND;
    unsafe {
        DwmSetWindowAttribute(
            window.hwnd()?.0,
            DWMWA_WINDOW_CORNER_PREFERENCE as u32,
            (&raw const preference).cast(),
            size_of_val(&preference) as u32,
        );
    }
    Ok(())
}
