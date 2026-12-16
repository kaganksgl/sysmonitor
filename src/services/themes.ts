// Renkler styles/themes.css içinde tanımlıdır; burada sadece ayarlar panelindeki liste var.

export interface Theme {
  id: string;
  name: string;
  /** Ayarlar panelindeki renk örneği */
  swatch: string;
}

export const THEMES: Theme[] = [
  { id: "snow", name: "Kar", swatch: "#ecedf0" },
  { id: "rose", name: "Pudra", swatch: "#f6e2e6" },
  { id: "lavender", name: "Lavanta", swatch: "#e6e2f6" },
  { id: "sky", name: "Gökyüzü", swatch: "#deecf8" },
  { id: "mint", name: "Nane", swatch: "#dcf2ea" },
  { id: "sage", name: "Adaçayı", swatch: "#e4ecde" },
  { id: "lemon", name: "Limon", swatch: "#f8f2d2" },
  { id: "peach", name: "Şeftali", swatch: "#fae8da" },
  { id: "sand", name: "Kum", swatch: "#eee6dc" },
  { id: "night", name: "Gece", swatch: "#2c3038" },
];
