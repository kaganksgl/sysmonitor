// Kullanıcının seçtiği üç renkten tam bir tema türetir. Karşıtlık sınırları
// hazır temalarınkiyle aynıdır (bkz. styles/themes.css).

/** "#rrggbb" biçiminde; Rust tarafında da denetlenir (src-tauri/src/models/settings.rs) */
export interface CustomColors {
  background: string;
  accent: string;
  accent2: string;
}

type Rgb = readonly [number, number, number];

/** Okunmayan birleşimler: yazı zeminde ya da çubuklar zeminde seçilmiyor */
export type ColorProblem = "text" | "accent";

export interface DerivedTheme {
  /** Kök öğeye yazılan CSS değişkenleri */
  variables: Record<string, string>;
  problem: ColorProblem | null;
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
/** Uyarı rengi vurgularla karışmasın diye iki seçenek: önce kırmızı, sonra sarı */
const DARK_ALERTS: Rgb[] = [
  [255, 92, 92],
  [255, 206, 64],
];
const LIGHT_ALERTS: Rgb[] = [
  [196, 18, 44],
  [134, 66, 0],
];
const DISTINCT = 110;

const MIN_TEXT = 4.5;
const MIN_ACCENT = 3;
/** main.css'teki --text-muted ile aynı */
const MUTED = 0.74;

export function deriveTheme({ background, accent, accent2 }: CustomColors): DerivedTheme {
  const tint = parse(background);
  const accents = [parse(accent), parse(accent2)];
  const light = contrast(tint, BLACK) > contrast(tint, WHITE);
  const ink = mix(accents[0], light ? BLACK : WHITE, 0.1);
  const tint2 = mix(accents[0], tint, light ? 0.12 : 0.07);

  // Kartın zemini: vurgu parlaması ve kart rengi en çok burada üst üste gelir
  const card = light ? mix(WHITE, tint2, 0.45) : mix(ink, mix(accents[0], tint2, 0.1), 0.055);
  const weakest = (color: Rgb, on: Rgb[]) => Math.min(...on.map((other) => contrast(color, other)));
  let problem: ColorProblem | null = null;
  // Yazılar hem kartlarda hem doğrudan zeminde (sekmeler, alt çubuk) durur
  if ([card, tint, tint2].some((under) => contrast(mix(ink, under, MUTED), under) < MIN_TEXT))
    problem = "text";
  else if (weakest(card, accents) < MIN_ACCENT) problem = "accent";

  const onAccent = [tint, BLACK, WHITE].reduce((best, color) =>
    weakest(best, accents) >= MIN_TEXT || weakest(best, accents) >= weakest(color, accents) ? best : color,
  );
  const alerts = light ? LIGHT_ALERTS : DARK_ALERTS;
  const alert =
    alerts.find((color) => accents.every((other) => distance(color, other) > DISTINCT)) ?? alerts[0];

  return {
    problem,
    variables: {
      "--tint": write(tint),
      "--tint-2": write(tint2),
      "--ink": write(ink),
      "--accent": write(accents[0]),
      "--accent-2": write(accents[1]),
      "--alert": write(alert),
      "--on-accent": `rgb(${write(onAccent)})`,
      // Açık temada kartlar zeminden daha parlaktır, ışıma yoktur
      ...(light && {
        "--card-bg": "rgb(255 255 255 / 0.45)",
        "--card-bg-hover": "rgb(255 255 255 / 0.75)",
        "--glow": "transparent",
      }),
    },
  };
}

/** Bir temanın "8 11 18" biçimindeki CSS değişkenini "#080b12" yapar. */
export function toHex(components: string): string {
  const channels = components.trim().split(/\s+/).map(Number);
  return `#${channels.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function parse(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

function write(color: Rgb): string {
  return color.map(Math.round).join(" ");
}

/** `amount` kadar `top`, kalanı `under` */
function mix(top: Rgb, under: Rgb, amount: number): Rgb {
  const channel = (i: 0 | 1 | 2) => top[i] * amount + under[i] * (1 - amount);
  return [channel(0), channel(1), channel(2)];
}

function distance(a: Rgb, b: Rgb): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** WCAG karşıtlık oranı, 1–21 */
function contrast(a: Rgb, b: Rgb): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
