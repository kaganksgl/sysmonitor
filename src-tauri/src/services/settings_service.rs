//! Ayarların ve pencere konumunun diskte saklanması (settings.json).

use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};

use serde_json::{Value, json};

use crate::models::{settings::Settings, shortcut::Shortcut};

#[derive(Debug, Clone, Default, PartialEq)]
struct Stored {
    settings: Settings,
    /// Widget'ın kullanıcı tarafından bırakıldığı yer (fiziksel piksel)
    position: Option<(i32, i32)>,
    /// Widget'ı öne getiren kısayol
    shortcut: Option<Shortcut>,
}

pub struct SettingsStore {
    path: PathBuf,
    data: Mutex<Stored>,
}

impl SettingsStore {
    /// Dosyayı okur. Dosya yoksa ya da bozuksa varsayılanlarla başlar.
    pub fn load(path: PathBuf) -> Self {
        let data = fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
            .map(|value| Stored {
                settings: Settings::from_json(&value["settings"]),
                position: read_position(&value["position"]),
                shortcut: value["shortcut"]
                    .as_str()
                    .and_then(|text| text.parse().ok()),
            })
            .unwrap_or_default();
        Self {
            path,
            data: Mutex::new(data),
        }
    }

    pub fn settings(&self) -> Settings {
        self.lock().settings.clone()
    }

    pub fn position(&self) -> Option<(i32, i32)> {
        self.lock().position
    }

    pub fn shortcut(&self) -> Option<Shortcut> {
        self.lock().shortcut
    }

    pub fn set_settings(&self, settings: Settings) -> io::Result<()> {
        self.update(|data| data.settings = settings)
    }

    pub fn set_position(&self, position: Option<(i32, i32)>) -> io::Result<()> {
        self.update(|data| data.position = position)
    }

    pub fn set_shortcut(&self, shortcut: Option<Shortcut>) -> io::Result<()> {
        self.update(|data| data.shortcut = shortcut)
    }

    fn update(&self, change: impl FnOnce(&mut Stored)) -> io::Result<()> {
        let mut data = self.lock();
        let before = data.clone();
        change(&mut data);
        if *data == before {
            return Ok(());
        }
        write(&self.path, &data)
    }

    fn lock(&self) -> MutexGuard<'_, Stored> {
        self.data
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// Önce geçici dosyaya yazıp sonra adını değiştirir; yazma sırasında bilgisayar
/// kapanırsa eski ayarlar bozulmaz.
fn write(path: &Path, data: &Stored) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let value = json!({
        "settings": data.settings,
        "position": data.position.map(|(x, y)| json!({ "x": x, "y": y })),
        "shortcut": data.shortcut.map(|shortcut| shortcut.to_string()),
    });
    let temp = path.with_extension("tmp");
    fs::write(&temp, serde_json::to_vec_pretty(&value)?)?;
    fs::rename(&temp, path)
}

fn read_position(value: &Value) -> Option<(i32, i32)> {
    let axis = |name: &str| value[name].as_i64().and_then(|v| i32::try_from(v).ok());
    Some((axis("x")?, axis("y")?))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_file(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("sysmonitor-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir.join("settings.json")
    }

    #[test]
    fn saved_values_are_read_back() {
        let path = temp_file("roundtrip");
        let store = SettingsStore::load(path.clone());
        assert_eq!(store.position(), None);

        let settings = Settings {
            theme: "mint".into(),
            ..Settings::default()
        };
        store.set_settings(settings.clone()).unwrap();
        store.set_position(Some((-120, 40))).unwrap();
        let shortcut = "Ctrl+Alt+M".parse().ok();
        store.set_shortcut(shortcut).unwrap();

        let reloaded = SettingsStore::load(path.clone());
        assert_eq!(reloaded.settings(), settings);
        assert_eq!(reloaded.position(), Some((-120, 40)));
        assert_eq!(reloaded.shortcut(), shortcut);
        assert!(shortcut.is_some());

        reloaded.set_position(None).unwrap();
        assert_eq!(SettingsStore::load(path.clone()).position(), None);
        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn a_corrupt_file_falls_back_to_defaults() {
        let path = temp_file("corrupt");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, b"{ not json").unwrap();
        let store = SettingsStore::load(path.clone());
        assert_eq!(store.settings(), Settings::default());
        assert_eq!(store.position(), None);
        let _ = fs::remove_dir_all(path.parent().unwrap());
    }
}
