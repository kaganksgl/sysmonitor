import { t } from "../i18n";
import type { CardId } from "../services/settings";
import type { SystemStats } from "../types/system";
import { h, setText } from "../utils/dom";
import { HEADLINES } from "./cards";

/** Mini mod: seçili kartların yalnızca adı ve değeri, tek satırda. Boş yerinden sürüklenir. */
export class MiniStrip {
  readonly el: HTMLDivElement;
  private values = new Map<CardId, HTMLSpanElement>();

  constructor(cards: CardId[], expandButton: HTMLButtonElement) {
    const items = cards.map((id) => {
      const value = h("span", { class: "mini-value drag-area", text: "–" });
      this.values.set(id, value);
      return h("div", { class: `mini-item drag-area is-${id}` }, [
        h("span", { class: "mini-label drag-area", text: t.nav[id] }),
        value,
      ]);
    });
    this.el = h("div", { class: "mini drag-area" }, [...items, expandButton]);
  }

  update(stats: SystemStats): void {
    for (const [id, el] of this.values) {
      const { value, alert } = HEADLINES[id](stats);
      setText(el, value);
      el.classList.toggle("is-high", alert === true);
    }
  }
}
