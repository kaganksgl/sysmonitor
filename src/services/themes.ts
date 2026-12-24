// Renkler styles/themes.css içinde tanımlıdır; burada sadece ayarlar panelindeki liste var.
// Kimlikler Rust tarafında da denetlenir (src-tauri/src/models/settings.rs).

/** Tema kimliği → ayarlar panelindeki renk örneği */
export const THEMES = {
  snow: "#ecedf0",
  rose: "#f6e2e6",
  lavender: "#e6e2f6",
  sky: "#deecf8",
  mint: "#dcf2ea",
  sage: "#e4ecde",
  lemon: "#f8f2d2",
  peach: "#fae8da",
  sand: "#eee6dc",
  night: "#2c3038",
};

export type ThemeId = keyof typeof THEMES;

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
