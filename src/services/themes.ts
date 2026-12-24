// Renkler styles/themes.css içinde tanımlıdır; burada sadece ayarlar panelindeki liste var.
// Kimlikler Rust tarafında da denetlenir (src-tauri/src/models/settings.rs).

/** Tema kimliği → ayarlar panelindeki renk örneği: [zemin, vurgu] */
export const THEMES = {
  snow: ["#e8eef7", "#0062e8"],
  rose: ["#240814", "#ff487c"],
  lavender: ["#160e30", "#a476ff"],
  sky: ["#061630", "#2ca4ff"],
  mint: ["#04201c", "#14e0a0"],
  sage: ["#101c0e", "#88d04a"],
  lemon: ["#201b04", "#ffd400"],
  peach: ["#281008", "#ff803e"],
  sand: ["#1e160e", "#e6aa60"],
  night: ["#080b12", "#6098ff"],
  cyber: ["#100420", "#ff3ccc"],
  matrix: ["#020a04", "#00ff5a"],
  ocean: ["#021822", "#00d6e0"],
  ember: ["#140604", "#ff542e"],
  gold: ["#0e0c08", "#f0be3c"],
  carbon: ["#0c0c0d", "#ced6e2"],
} as const;

/** Renklerini kullanıcının seçtiği tema (services/colors.ts) */
export const CUSTOM_THEME = "custom";

export type ThemeId = keyof typeof THEMES | typeof CUSTOM_THEME;

export const THEME_IDS = [...Object.keys(THEMES), CUSTOM_THEME] as ThemeId[];
