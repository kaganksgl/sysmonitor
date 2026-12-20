import type { BlurLevel } from "../types/system";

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

const STORAGE_KEY = "sysmonitor.settings";

const DEFAULTS: Settings = {
  theme: "snow",
  transparency: 18,
  blur: "strong",
  refreshInterval: 1000,
  positionLocked: false,
};

export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

/** Tema ve saydamlığı CSS değişkenleri üzerinden uygular. Blur ayrıca Rust'a gönderilir. */
export function applyAppearance(settings: Settings): void {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  const transparency = Math.min(Math.max(settings.transparency, 0), TRANSPARENCY_MAX);
  root.style.setProperty("--tint-alpha", String(1 - transparency / 100));
}
