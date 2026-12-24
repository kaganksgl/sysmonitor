use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::utils::{locale::Language, window_effects::BlurLevel};

/// Arayüzdeki tema kimlikleri (src/services/themes.ts ile aynı olmalı)
const THEMES: [&str; 16] = [
    "snow", "rose", "lavender", "sky", "mint", "sage", "lemon", "peach", "sand", "night", "cyber",
    "matrix", "ocean", "ember", "gold", "carbon",
];
const TRANSPARENCY_MAX: u64 = 85;
/// Ayarlar panelindeki boyut seçenekleri (yüzde)
const SIZES: [u64; 4] = [85, 100, 125, 150];

/// Yenileme aralığının sınırları (milisaniye)
pub const MIN_INTERVAL_MS: u64 = 500;
pub const MAX_INTERVAL_MS: u64 = 10_000;

/// Ana sayfada gösterilebilen kartlar. Sıraları ekrandaki sıradır.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Card {
    Cpu,
    Memory,
    Disk,
    Network,
    Gpu,
    Battery,
}

const ALL_CARDS: [Card; 6] = [
    Card::Cpu,
    Card::Memory,
    Card::Disk,
    Card::Network,
    Card::Gpu,
    Card::Battery,
];

/// Kullanıcının ayarlar panelinden değiştirebildiği her şey.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub theme: String,
    /// Arka plan saydamlığı, yüzde (0 = opak)
    pub transparency: u64,
    pub blur: BlurLevel,
    /// Ölçümler arası süre (milisaniye)
    pub refresh_interval: u64,
    /// Açıkken widget sürüklenemez
    pub position_locked: bool,
    /// Masaüstünde değil, bütün pencerelerin üstünde durur
    pub always_on_top: bool,
    pub language: Language,
    /// Gösterilen kartlar; en az bir tane
    pub cards: Vec<Card>,
    /// Yüksek kullanımda bildirim göster
    pub alerts: bool,
    /// Günde bir yeni sürüm var mı diye bak
    pub check_updates: bool,
    /// Widget'ın büyüklüğü, yüzde
    pub size: u64,
    /// Tek satırlık küçük görünüm
    pub mini: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: "night".into(),
            transparency: 10,
            blur: BlurLevel::Strong,
            refresh_interval: 1_000,
            position_locked: false,
            always_on_top: false,
            language: Language::Auto,
            cards: vec![Card::Cpu, Card::Memory, Card::Disk, Card::Network],
            alerts: false,
            check_updates: true,
            size: 100,
            mini: false,
        }
    }
}

impl Settings {
    /// JSON'dan ayar okur. Her alan ayrı ayrı denetlenir: eksik, bozuk ya da
    /// tanınmayan bir değer yalnızca o alanı varsayılana döndürür.
    pub fn from_json(value: &Value) -> Self {
        let default = Self::default();
        Self {
            theme: value["theme"]
                .as_str()
                .filter(|id| THEMES.contains(id))
                .map_or(default.theme, str::to_string),
            transparency: value["transparency"]
                .as_f64()
                .map_or(default.transparency, |v| {
                    v.round().clamp(0.0, TRANSPARENCY_MAX as f64) as u64
                }),
            blur: read(&value["blur"]).unwrap_or(default.blur),
            refresh_interval: value["refreshInterval"]
                .as_u64()
                .map_or(default.refresh_interval, |v| {
                    v.clamp(MIN_INTERVAL_MS, MAX_INTERVAL_MS)
                }),
            position_locked: value["positionLocked"]
                .as_bool()
                .unwrap_or(default.position_locked),
            always_on_top: value["alwaysOnTop"]
                .as_bool()
                .unwrap_or(default.always_on_top),
            language: read(&value["language"]).unwrap_or(default.language),
            cards: read_cards(&value["cards"]).unwrap_or(default.cards),
            alerts: value["alerts"].as_bool().unwrap_or(default.alerts),
            check_updates: value["checkUpdates"]
                .as_bool()
                .unwrap_or(default.check_updates),
            size: value["size"]
                .as_u64()
                .filter(|size| SIZES.contains(size))
                .unwrap_or(default.size),
            mini: value["mini"].as_bool().unwrap_or(default.mini),
        }
    }
}

/// Tanınmayan ve yinelenen kartları atlar, ekrandaki sıraya koyar.
fn read_cards(value: &Value) -> Option<Vec<Card>> {
    let chosen: Vec<Card> = value.as_array()?.iter().filter_map(read).collect();
    let cards: Vec<Card> = ALL_CARDS
        .into_iter()
        .filter(|card| chosen.contains(card))
        .collect();
    (!cards.is_empty()).then_some(cards)
}

fn read<T: serde::de::DeserializeOwned>(value: &Value) -> Option<T> {
    serde_json::from_value(value.clone()).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn round_trips_through_json() {
        let settings = Settings {
            theme: "ember".into(),
            transparency: 40,
            blur: BlurLevel::Light,
            refresh_interval: 5_000,
            position_locked: true,
            always_on_top: true,
            language: Language::En,
            cards: vec![Card::Gpu],
            alerts: true,
            check_updates: false,
            size: 125,
            mini: true,
        };
        let json = serde_json::to_value(&settings).unwrap();
        assert_eq!(Settings::from_json(&json), settings);
    }

    #[test]
    fn missing_or_non_object_input_gives_defaults() {
        for value in [json!({}), json!(null), json!([1, 2]), json!("x")] {
            assert_eq!(Settings::from_json(&value), Settings::default());
        }
    }

    #[test]
    fn a_bad_field_does_not_affect_the_others() {
        let settings = Settings::from_json(&json!({
            "theme": "neon",
            "transparency": "lots",
            "blur": "extreme",
            "refreshInterval": -5,
            "positionLocked": true,
            "size": 9000,
            "mini": "yes",
        }));
        assert_eq!(
            settings,
            Settings {
                position_locked: true,
                ..Settings::default()
            }
        );
    }

    #[test]
    fn cards_are_cleaned_up_and_never_empty() {
        let cards = |value: Value| Settings::from_json(&json!({ "cards": value })).cards;
        assert_eq!(
            cards(json!(["battery", "cpu", "clock", "cpu", 7])),
            [Card::Cpu, Card::Battery]
        );
        assert_eq!(cards(json!([])), Settings::default().cards);
        assert_eq!(cards(json!(["clock"])), Settings::default().cards);
    }

    #[test]
    fn numbers_are_clamped() {
        let settings = Settings::from_json(&json!({ "transparency": 300, "refreshInterval": 1 }));
        assert_eq!(settings.transparency, TRANSPARENCY_MAX);
        assert_eq!(settings.refresh_interval, MIN_INTERVAL_MS);
    }
}
