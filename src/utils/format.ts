import { locale, t } from "../i18n";

const UNITS = ["B", "KB", "MB", "GB", "TB"];

const formatters = new Map<string, Intl.NumberFormat>();

/** Sayıyı geçerli dilin ondalık ayracıyla yazar: 1.5 → "1,5" (tr), "1.5" (en) */
export function formatNumber(value: number, digits = 0): string {
  const key = `${locale}:${digits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      useGrouping: false,
    });
    formatters.set(key, formatter);
  }
  return formatter.format(value);
}

/** Bayt miktarını okunabilir birime çevirir: 1536 → "1.5 KB" */
export function formatBytes(bytes: number, digits = 1): string {
  let value = bytes;
  let unit = 0;
  // 1000–1023 arası da bir üst birime geçer; "1009 B" yerine "1.0 KB" yazılır
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${formatNumber(value, unit === 0 ? 0 : digits)} ${UNITS[unit]}`;
}

/** Bayt/saniye → "540.2 KB/s" */
export function formatSpeed(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

/** Türkçede yüzde işareti başa yazılır: %12 */
export function formatPercent(value: number, digits = 0): string {
  const number = formatNumber(value, digits);
  return locale === "tr" ? `%${number}` : `${number}%`;
}

/** MHz → "1.53 GHz" ya da "700 MHz" */
export function formatFrequency(mhz: number): string {
  return mhz >= 1000 ? `${formatNumber(mhz / 1000, 2)} GHz` : `${formatNumber(mhz)} MHz`;
}

/** Saniye → en büyük iki birim: "3 d 4 h", "2 h 5 min", "12 min" */
export function formatDuration(seconds: number): string {
  const { day, hour, minute } = t.duration;
  const minutes = Math.floor(seconds / 60);
  const [d, h, m] = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24, minutes % 60];
  if (d > 0) return `${d} ${day} ${h} ${hour}`;
  if (h > 0) return `${h} ${hour} ${m} ${minute}`;
  return `${m} ${minute}`;
}
