import { en, type Texts } from "./en";
import { tr } from "./tr";

export type Locale = "tr" | "en";

const TEXTS: Record<Locale, Texts> = { tr, en };

/** Geçerli dilin metinleri. Dil değişince arayüz baştan kurulur, bu yüzden saklanmamalıdır. */
export let t: Texts = en;
export let locale: Locale = "en";

export function setLocale(next: Locale): void {
  locale = next;
  t = TEXTS[next];
  if (typeof document !== "undefined") document.documentElement.lang = next;
}
