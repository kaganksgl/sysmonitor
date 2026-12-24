import { t } from "../i18n";
import { h, setText } from "../utils/dom";
import type { Sample } from "../services/history";
import { Graph } from "./Graph";
import { ProgressBar } from "./parts";

/**
 * Ana sayfadaki özet kartı: üstte etiket ve değer yan yana, altında çubuk ve
 * ek bilgi. Tıklanınca ilgili detay sayfasına gider.
 */
export class StatCard {
  readonly el: HTMLButtonElement;
  private value: HTMLSpanElement;
  private sub: HTMLSpanElement;
  private bar: ProgressBar | null;
  private graph: Graph;

  constructor(label: string, onClick: () => void, options: { bar?: boolean; max?: number; minScale?: number } = {}) {
    this.value = h("span", { class: "card-value", text: "–" });
    this.sub = h("span", { class: "card-sub", text: "" });
    this.bar = options.bar === false ? null : new ProgressBar("card-bar");

    this.graph = new Graph({ max: options.max, minScale: options.minScale, class: "card-graph" });

    this.el = h("button", { class: "card", attrs: { type: "button", title: t.cardHint(label) } }, [
      this.graph.el,
      h("span", { class: "card-head" }, [h("span", { class: "card-label", text: label }), this.value]),
      // Çubuğu olmayan kartta aynı boşluk bırakılır, alt satırlar hizalı kalsın
      this.bar ? this.bar.el : h("span", { class: "bar card-bar is-placeholder" }),
      this.sub,
    ]);
    this.el.addEventListener("click", onClick);
  }

  update(value: string, sub: string, samples: readonly Sample[], percent?: number): void {
    setText(this.value, value);
    setText(this.sub, sub);
    this.graph.update(samples);
    if (this.bar && percent !== undefined) this.bar.set(percent);
  }
}
