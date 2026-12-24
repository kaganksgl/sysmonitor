import { t } from "../i18n";
import type { SystemStats } from "../types/system";
import { h, setText } from "../utils/dom";
import { formatBytes, formatPercent } from "../utils/format";
import { KeyValue, ProgressBar } from "./parts";

/** Kullanım yüzdesi + çubuk + üç satırlık ayrıntı paneli (RAM ve swap için ortak) */
class UsagePanel {
  readonly el: HTMLDivElement;
  private value = h("span", { class: "big-value", text: "–" });
  private bar = new ProgressBar();
  private rows: KeyValue[];

  constructor(title: string, labels: [string, string, string]) {
    this.rows = labels.map((label) => new KeyValue(label));
    this.el = h("div", { class: "panel" }, [
      h("div", { class: "big-line" }, [h("span", { class: "big-label", text: title }), this.value]),
      this.bar.el,
      ...this.rows.map((r) => r.el),
    ]);
  }

  update(percent: number, values: [number, number, number]): void {
    setText(this.value, formatPercent(percent, 1));
    this.bar.set(percent);
    values.forEach((v, i) => this.rows[i].set(formatBytes(v, 2)));
  }
}

/** RAM ve swap detay sayfası */
export class MemoryMonitor {
  readonly el: HTMLElement;
  private ram = new UsagePanel(t.nav.memory, [t.total, t.used, t.available]);
  private swap = new UsagePanel(t.swap, [t.total, t.used, t.freeSpace]);

  constructor() {
    this.el = h("section", { class: "page-body" }, [this.ram.el, this.swap.el]);
  }

  update({ memory: m }: SystemStats): void {
    this.ram.update(m.ram_usage, [m.total_ram, m.used_ram, m.available_ram]);
    this.swap.update(m.swap_usage, [m.total_swap, m.used_swap, m.free_swap]);
  }
}
