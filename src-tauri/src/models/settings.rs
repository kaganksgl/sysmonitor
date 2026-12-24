use serde::Serialize;
use serde_json::Value;

use crate::utils::{locale::Language, window_effects::BlurLevel};

/// Arayüzdeki tema kimlikleri (src/services/themes.ts ile aynı olmalı)
const THEMES: [&str; 10] = [
    "snow", "rose", "lavender", "sky", "mint", "sage", "lemon", "peach", "sand", "night",
];
const TRANSPARENCY_MAX: u64 = 85;

/// Yenileme aralığının sınırları (milisaniye)
pub const MIN_INTERVAL_MS: u64 = 500;
pub const MAX_INTERVAL_MS: u64 = 10_000;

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
    pub language: Language,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: "snow".into(),
            transparency: 18,
            blur: BlurLevel::Strong,
            refresh_interval: 1_000,
            position_locked: false,
            language: Language::Auto,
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
            language: read(&value["language"]).unwrap_or(default.language),
        }
    }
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
            theme: "night".into(),
            transparency: 40,
            blur: BlurLevel::Light,
            refresh_interval: 5_000,
            position_locked: true,
            language: Language::En,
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
    fn numbers_are_clamped() {
        let settings = Settings::from_json(&json!({ "transparency": 300, "refreshInterval": 1 }));
        assert_eq!(settings.transparency, TRANSPARENCY_MAX);
        assert_eq!(settings.refresh_interval, MIN_INTERVAL_MS);
    }
}
