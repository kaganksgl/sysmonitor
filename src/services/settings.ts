import { invoke } from "@tauri-apps/api/core";

import type { Locale } from "../i18n";
import type { BlurLevel } from "../types/system";
import type { ThemeId } from "./themes";

export type LanguageSetting = "auto" | Locale;

/** Rust'taki `Settings` yapısının karşılığı (src-tauri/src/models/settings.rs) */
export interface Settings {
  theme: ThemeId;
  /** Arka plan saydamlığı, yüzde (0 = opak) */
  transparency: number;
  blur: BlurLevel;
  /** Ölçümler arası süre, milisaniye */
  refreshInterval: number;
  /** Açıkken widget sürüklenemez */
  positionLocked: boolean;
  language: LanguageSetting;
}

/** Rust'ın denetleyip uyguladığı ayarlar ve gerçekte kullanılan dil */
export interface AppliedSettings {
  settings: Settings;
  locale: Locale;
}

/** Ayarlar panelindeki yenileme aralığı seçenekleri (milisaniye) */
export const REFRESH_INTERVALS = [1000, 2000, 5000];

export const TRANSPARENCY_MAX = 85;

/** Eski sürümlerin ayarları tarayıcı deposunda tuttuğu anahtar */
const LEGACY_KEY = "sysmonitor.settings";

export async function loadSettings(): Promise<AppliedSettings> {
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy) {
    localStorage.removeItem(LEGACY_KEY);
    try {
      return await saveSettings(JSON.parse(legacy));
    } catch {
      /* eski kayıt okunamadı: Rust'taki ayarlar kullanılır */
    }
  }
  return invoke<AppliedSettings>("get_settings");
}

/** Ayarları uygular ve kaydeder. */
export function saveSettings(settings: Settings): Promise<AppliedSettings> {
  return invoke<AppliedSettings>("save_settings", { settings });
}

/** Tema ve saydamlığı CSS değişkenleri üzerinden uygular. Blur'u ayarlar kaydedilirken Rust uygular. */
export function applyAppearance(settings: Settings): void {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.style.setProperty("--tint-alpha", String(1 - settings.transparency / 100));
}
