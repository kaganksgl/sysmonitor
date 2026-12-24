//! Klavye kısayolu: ayarlarda "Ctrl+Alt+M" biçiminde yazılır.

use std::{fmt, str::FromStr};

const VK_F1: u16 = 0x70;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Shortcut {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    /// Windows tuş kodu; harf, rakam ya da F1–F12
    pub key: u16,
}

impl FromStr for Shortcut {
    type Err = ();

    /// En az iki değiştirici tuş gerekir: Ctrl+C ya da Alt+F4 gibi bir kısayol
    /// alınırsa diğer programlarda çalışmaz olurdu.
    fn from_str(text: &str) -> Result<Self, ()> {
        let mut parts: Vec<&str> = text.split('+').collect();
        let key = parts.pop().and_then(parse_key).ok_or(())?;
        let mut shortcut = Self {
            ctrl: false,
            alt: false,
            shift: false,
            key,
        };
        for part in &parts {
            let held = match *part {
                "Ctrl" => &mut shortcut.ctrl,
                "Alt" => &mut shortcut.alt,
                "Shift" => &mut shortcut.shift,
                _ => return Err(()),
            };
            if std::mem::replace(held, true) {
                return Err(());
            }
        }
        (parts.len() >= 2).then_some(shortcut).ok_or(())
    }
}

impl fmt::Display for Shortcut {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        for (held, name) in [
            (self.ctrl, "Ctrl"),
            (self.alt, "Alt"),
            (self.shift, "Shift"),
        ] {
            if held {
                write!(f, "{name}+")?;
            }
        }
        match self.key {
            VK_F1.. => write!(f, "F{}", self.key - VK_F1 + 1),
            key => write!(f, "{}", char::from(key as u8)),
        }
    }
}

/// Harf ve rakamların tuş kodu ASCII karşılıklarıyla aynıdır
fn parse_key(name: &str) -> Option<u16> {
    match name.as_bytes() {
        [key @ (b'A'..=b'Z' | b'0'..=b'9')] => Some((*key).into()),
        [b'F', number @ ..] if !number.starts_with(b"0") && !number.starts_with(b"+") => {
            let number: u16 = name[1..].parse().ok()?;
            (1..=12).contains(&number).then(|| VK_F1 + number - 1)
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_written_and_read_the_same_way() {
        for text in [
            "Ctrl+Alt+M",
            "Ctrl+Shift+7",
            "Alt+Shift+F12",
            "Ctrl+Alt+Shift+F1",
        ] {
            assert_eq!(text.parse::<Shortcut>().unwrap().to_string(), text);
        }
        let shortcut: Shortcut = "Ctrl+Alt+F2".parse().unwrap();
        assert_eq!((shortcut.key, shortcut.shift), (0x71, false));
    }

    #[test]
    fn combinations_other_programs_need_are_refused() {
        for text in [
            "",
            "M",
            "Ctrl+C",
            "Alt+F4",
            "Ctrl+Ctrl+C",
            "Ctrl+Alt",
            "Ctrl+Alt+",
            "Ctrl+Alt+F13",
            "Ctrl+Alt+F0",
            "Ctrl+Alt+F01",
            "Ctrl+Alt+m",
            "Ctrl+Alt+Ş",
            "Win+Alt+M",
        ] {
            assert_eq!(text.parse::<Shortcut>(), Err(()), "{text}");
        }
    }
}
