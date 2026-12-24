import { invoke } from "@tauri-apps/api/core";

import type { BlurLevel } from "../types/system";

/** Rust'taki `Settings` yapısının karşılığı (src-tauri/src/models/settings.rs) */
export interface Settings {
  /** themes.ts içindeki tema kimliği */
  theme: string;
  /** Arka plan saydamlığı, yüzde (0 = opak) */
  transparency: number;
  blur: BlurLevel;
  /** Ölçümler arası süre, milisaniye */
  refreshInterval: number;
  /** Açıkken widget sürüklenemez */
  positionLocked: boolean;
}

/** Ayarlar panelindeki yenileme aralığı seçenekleri (milisaniye) */
export const REFRESH_INTERVALS = [1000, 2000, 5000];

export const TRANSPARENCY_MAX = 85;

/** Rust'a ulaşılamazsa kullanılır; asıl varsayılanlar Rust tarafındadır */
const FALLBACK: Settings = {
  theme: "snow",
  transparency: 18,
  blur: "strong",
  refreshInterval: 1000,
  positionLocked: false,
};

/** Eski sürümlerin ayarları tarayıcı deposunda tuttuğu anahtar */
const LEGACY_KEY = "sysmonitor.settings";

export async function loadSettings(): Promise<Settings> {
  try {
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const settings = await saveSettings(JSON.parse(legacy));
      localStorage.removeItem(LEGACY_KEY);
      return settings;
    }
  } catch {
    localStorage.removeItem(LEGACY_KEY);
  }
  return invoke<Settings>("get_settings").catch(() => ({ ...FALLBACK }));
}

/** Ayarları uygular ve kaydeder; Rust'ın denetleyip kabul ettiği hali döner. */
export function saveSettings(settings: Settings): Promise<Settings> {
  return invoke<Settings>("save_settings", { settings });
}

/** Tema ve saydamlığı CSS değişkenleri üzerinden uygular. Blur'u ayarlar kaydedilirken Rust uygular. */
export function applyAppearance(settings: Settings): void {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  const transparency = Math.min(Math.max(settings.transparency, 0), TRANSPARENCY_MAX);
  root.style.setProperty("--tint-alpha", String(1 - transparency / 100));
}
