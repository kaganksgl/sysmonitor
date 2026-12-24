import { t } from "../i18n";
import { h, setText } from "../utils/dom";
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

  constructor(label: string, onClick: () => void, options: { bar?: boolean } = {}) {
    this.value = h("span", { class: "card-value", text: "–" });
    this.sub = h("span", { class: "card-sub", text: "" });
    this.bar = options.bar === false ? null : new ProgressBar("card-bar");

    this.el = h("button", { class: "card", attrs: { type: "button", title: t.cardHint(label) } }, [
      h("span", { class: "card-head" }, [h("span", { class: "card-label", text: label }), this.value]),
      // Çubuğu olmayan kartta aynı boşluk bırakılır, alt satırlar hizalı kalsın
      this.bar ? this.bar.el : h("span", { class: "bar card-bar is-placeholder" }),
      this.sub,
    ]);
    this.el.addEventListener("click", onClick);
  }

  update(value: string, sub: string, percent?: number): void {
    setText(this.value, value);
    setText(this.sub, sub);
    if (this.bar && percent !== undefined) this.bar.set(percent);
  }
}
