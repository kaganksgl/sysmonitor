import { t } from "../i18n";
import type { Sample } from "../services/history";
import { h, setText } from "../utils/dom";
import { Graph } from "./Graph";
import { ProgressBar } from "./parts";

interface CardOptions {
  bar?: boolean;
  /** Grafiğin dikey ekseni (Graph.ts) */
  max?: number;
  minScale?: number;
  class?: string;
}

interface CardContent {
  value: string;
  sub: string;
  percent?: number;
  /** Çubuk uyarı renginde gösterilsin mi; verilmezse %90 üzeri uyarıdır */
  alert?: boolean;
  samples?: readonly Sample[];
}

/**
 * Ana sayfadaki özet kartı: üstte etiket ve değer yan yana, altında çubuk ve
 * ek bilgi. Tıklanınca ilgili detay sayfasına gider.
 */
export class StatCard {
  readonly el: HTMLButtonElement;
  private value = h("span", { class: "card-value", text: "–" });
  private sub = h("span", { class: "card-sub" });
  private bar: ProgressBar | null;
  private graph: Graph;

  constructor(label: string, onOpen: () => void, options: CardOptions = {}) {
    this.bar = options.bar === false ? null : new ProgressBar("card-bar");
    this.graph = new Graph({ max: options.max, minScale: options.minScale, class: "card-graph" });

    this.el = h(
      "button",
      { class: `card ${options.class ?? ""}`.trim(), attrs: { type: "button", title: t.cardHint(label) } },
      [
        this.graph.el,
        h("span", { class: "card-head" }, [h("span", { class: "card-label", text: label }), this.value]),
        // Çubuğu olmayan kartta aynı boşluk bırakılır, alt satırlar hizalı kalsın
        this.bar ? this.bar.el : h("span", { class: "bar card-bar is-placeholder" }),
        this.sub,
      ],
    );
    this.el.addEventListener("click", onOpen);
  }

  update({ value, sub, percent = 0, alert, samples = [] }: CardContent): void {
    setText(this.value, value);
    // Boş kalan satır yerini korusun
    setText(this.sub, sub || "\u00a0");
    this.bar?.set(percent, alert);
    this.graph.update(samples);
  }
}
