// Detay sayfalarında ortak kullanılan küçük parçalar.

import type { Sample } from "../services/history";
import { h, setText } from "../utils/dom";
import { formatSpeed } from "../utils/format";
import { Graph } from "./Graph";

/** Doluluk çubuğu. Aksi söylenmedikçe %90 üzerinde uyarı rengine geçer. */
export class ProgressBar {
  readonly el: HTMLDivElement;
  private fill: HTMLDivElement;

  constructor(extraClass = "") {
    this.fill = h("div", { class: "bar-fill" });
    this.el = h("div", { class: `bar ${extraClass}`.trim() }, [this.fill]);
  }

  set(percent: number, alert = percent >= 90): void {
    const value = Math.min(Math.max(percent, 0), 100);
    this.fill.style.width = `${value}%`;
    this.fill.classList.toggle("is-high", alert);
  }
}

/** "Etiket ........ değer" satırı */
export class KeyValue {
  readonly el: HTMLDivElement;
  private value: HTMLSpanElement;

  constructor(label: string, value = "–") {
    this.value = h("span", { class: "kv-value", text: value });
    this.el = h("div", { class: "kv" }, [h("span", { class: "kv-label", text: label }), this.value]);
  }

  set(text: string): void {
    setText(this.value, text);
  }
}

export function sectionTitle(text: string): HTMLHeadingElement {
  return h("h3", { class: "section-title", text });
}

/** Grafiklerde bundan yavaş trafik düz çizgiye yakın görünür (bayt/saniye) */
export const MIN_SPEED_SCALE = 100 * 1024;

/** Etiket, anlık hız ve geçmiş grafiği (indirme/yükleme, okuma/yazma) */
export class SpeedGraph {
  readonly el: HTMLDivElement;
  private value = h("span", { class: "speed-value", text: "–" });
  private graph = new Graph({ minScale: MIN_SPEED_SCALE, format: formatSpeed });

  constructor(label: string) {
    this.el = h("div", { class: "speed" }, [
      h("span", { class: "speed-label", text: label }),
      this.value,
      this.graph.el,
    ]);
  }

  update(bytesPerSecond: number, samples: readonly Sample[]): void {
    setText(this.value, formatSpeed(bytesPerSecond));
    this.graph.update(samples);
  }
}
