//! Arayüz dili ve Rust tarafındaki metinler (tepsi menüsü, bildirimler).
//! Widget'ın kendi metinleri src/i18n klasöründedir.

use serde::{Deserialize, Serialize};
use std::ptr;
use windows_sys::{
    Win32::{
        Foundation::ERROR_SUCCESS,
        Globalization::GetUserDefaultUILanguage,
        System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_MULTI_SZ, RegGetValueW},
    },
    w,
};

/// Ayarlardaki dil seçimi
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    /// Windows'taki dil tercihini izler
    Auto,
    Tr,
    En,
}

/// Gerçekte kullanılan dil
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Locale {
    Tr,
    En,
}

pub struct Texts {
    pub toggle: &'static str,
    pub reset_position: &'static str,
    pub autostart: &'static str,
    pub quit: &'static str,
    /// (yüzde)
    pub cpu_alert: fn(&str) -> String,
    pub memory_alert: fn(&str) -> String,
    /// (sürücü, yüzde)
    pub disk_alert: fn(&str, &str) -> String,
}

const TR: Texts = Texts {
    toggle: "Göster / Gizle",
    reset_position: "Konumu sıfırla",
    autostart: "Windows ile başlat",
    quit: "Çıkış",
    cpu_alert: |percent| format!("CPU kullanımı 30 saniyedir yüksek ({percent})."),
    memory_alert: |percent| format!("RAM dolmak üzere ({percent})."),
    disk_alert: |drive, percent| format!("{drive} sürücüsü dolmak üzere ({percent})."),
};

const EN: Texts = Texts {
    toggle: "Show / Hide",
    reset_position: "Reset position",
    autostart: "Start with Windows",
    quit: "Quit",
    cpu_alert: |percent| format!("CPU usage has been high for 30 seconds ({percent})."),
    memory_alert: |percent| format!("Memory is almost full ({percent})."),
    disk_alert: |drive, percent| format!("Drive {drive} is almost full ({percent})."),
};

impl Language {
    pub fn locale(self) -> Locale {
        match self {
            Self::Tr => Locale::Tr,
            Self::En => Locale::En,
            Self::Auto => preferred_language().map_or_else(
                || from_language_id(unsafe { GetUserDefaultUILanguage() }),
                |tag| from_language_tag(&tag),
            ),
        }
    }
}

impl Locale {
    /// Türkçede yüzde işareti başa yazılır
    pub fn percent(self, value: f64) -> String {
        match self {
            Self::Tr => format!("%{value:.0}"),
            Self::En => format!("{value:.0}%"),
        }
    }

    pub fn texts(self) -> &'static Texts {
        match self {
            Self::Tr => &TR,
            Self::En => &EN,
        }
    }
}

/// Ayarlar > Dil listesindeki ilk dil ("tr", "en-US"...). Windows'un kendi görüntü
/// dili farklı olsa bile kullanıcının uygulamalar için istediği dil budur.
fn preferred_language() -> Option<String> {
    let mut buffer = [0u16; 256];
    let mut size = size_of_val(&buffer) as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Control Panel\\International\\User Profile"),
            w!("Languages"),
            RRF_RT_REG_MULTI_SZ,
            ptr::null_mut(),
            buffer.as_mut_ptr().cast(),
            &mut size,
        )
    };
    if status != ERROR_SUCCESS {
        return None;
    }
    // Birden çok metin arka arkaya, aralarında 0 ile durur; ilki yeterli
    let first = buffer.split(|&unit| unit == 0).next()?;
    (!first.is_empty()).then(|| String::from_utf16_lossy(first))
}

fn from_language_tag(tag: &str) -> Locale {
    match tag.split('-').next() {
        Some(language) if language.eq_ignore_ascii_case("tr") => Locale::Tr,
        _ => Locale::En,
    }
}

/// Windows dil kimliğinin alt 10 biti ana dili verir. Türkçe dışındaki diller İngilizce görür.
fn from_language_id(id: u16) -> Locale {
    const LANG_TURKISH: u16 = 0x1F;
    if id & 0x3FF == LANG_TURKISH {
        Locale::Tr
    } else {
        Locale::En
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_language_decides_the_automatic_choice() {
        assert_eq!(from_language_id(0x041F), Locale::Tr);
        assert_eq!(from_language_id(0x0409), Locale::En);
        assert_eq!(from_language_id(0x0407), Locale::En);
        assert_eq!(from_language_tag("tr"), Locale::Tr);
        assert_eq!(from_language_tag("tr-TR"), Locale::Tr);
        assert_eq!(from_language_tag("en-US"), Locale::En);
    }
}
