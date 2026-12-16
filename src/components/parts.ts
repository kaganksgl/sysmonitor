// Detay sayfalarında ortak kullanılan küçük parçalar.

import { h, setText } from "../utils/dom";

/** Doluluk çubuğu. %90 üzerinde uyarı rengine geçer. */
export class ProgressBar {
  readonly el: HTMLDivElement;
  private fill: HTMLDivElement;

  constructor(extraClass = "") {
    this.fill = h("div", { class: "bar-fill" });
    this.el = h("div", { class: `bar ${extraClass}`.trim() }, [this.fill]);
  }

  set(percent: number): void {
    const value = Math.min(Math.max(percent, 0), 100);
    this.fill.style.width = `${value}%`;
    this.fill.classList.toggle("is-high", value >= 90);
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
