import { invoke } from "@tauri-apps/api/core";

import type { Locale } from "../i18n";
import type { BlurLevel } from "../types/system";
import { deriveTheme, toHex, type CustomColors } from "./colors";
import { CUSTOM_THEME, type ThemeId } from "./themes";

export type LanguageSetting = "auto" | Locale;

/** Kartlar ve detay sayfaları; ekrandaki sırayla */
export const CARD_IDS = ["cpu", "memory", "disk", "network", "gpu", "battery"] as const;
export type CardId = (typeof CARD_IDS)[number];

/** Rust'taki `Settings` yapısının karşılığı (src-tauri/src/models/settings.rs) */
export interface Settings {
  theme: ThemeId;
  /** Kendi temanın renkleri; hiç seçilmediyse `null` */
  customColors: CustomColors | null;
  /** Arka plan saydamlığı, yüzde (0 = opak) */
  transparency: number;
  blur: BlurLevel;
  /** Ölçümler arası süre, milisaniye */
  refreshInterval: number;
  /** Açıkken widget sürüklenemez */
  positionLocked: boolean;
  /** Masaüstünde değil, bütün pencerelerin üstünde durur */
  alwaysOnTop: boolean;
  language: LanguageSetting;
  /** Ana sayfada gösterilen kartlar */
  cards: CardId[];
  /** Yüksek kullanımda Windows bildirimi göster */
  alerts: boolean;
  /** Günde bir GitHub'da yeni sürüm aranır */
  checkUpdates: boolean;
  /** Widget'ın büyüklüğü, yüzde */
  size: number;
  /** Tek satırlık küçük görünüm */
  mini: boolean;
}

/** Rust'ın denetleyip uyguladığı ayarlar ve gerçekte kullanılan dil */
export interface AppliedSettings {
  settings: Settings;
  locale: Locale;
}

/** Ayarlar panelindeki yenileme aralığı seçenekleri (milisaniye) */
export const REFRESH_INTERVALS = [1000, 2000, 5000];

/** Ayarlar panelindeki boyut seçenekleri (yüzde) */
export const SIZES = [85, 100, 125, 150];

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
  // Satır içi değişkenler hazır temaların CSS'ini ezer; başka temaya geçince kalmamalı
  root.removeAttribute("style");
  root.style.setProperty("--tint-alpha", String(1 - settings.transparency / 100));
  if (settings.theme !== CUSTOM_THEME || !settings.customColors) return;
  for (const [name, value] of Object.entries(deriveTheme(settings.customColors).variables)) {
    root.style.setProperty(name, value);
  }
}

/** Ekrandaki temanın renkleri; kendi tema bunlarla başlar. */
export function currentColors(): CustomColors {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => toHex(style.getPropertyValue(name));
  return { background: read("--tint"), accent: read("--accent"), accent2: read("--accent-2") };
}
