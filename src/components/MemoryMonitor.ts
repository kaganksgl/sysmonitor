import { t } from "../i18n";
import type { SystemStats } from "../types/system";
import type { History } from "../services/history";
import { h, setText } from "../utils/dom";
import { formatBytes, formatPercent } from "../utils/format";
import { Graph } from "./Graph";
import { ProcessList } from "./ProcessList";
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

  /** Çubuğun yerine geçmiş grafiği koyar */
  addGraph(graph: Graph): void {
    this.bar.el.replaceWith(graph.el);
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
  private graph = new Graph({ max: 100, format: (v) => formatPercent(v, 1) });
  private ram = new UsagePanel(t.nav.memory, [t.total, t.used, t.available]);
  private swap = new UsagePanel(t.swap, [t.total, t.used, t.freeSpace]);

  private processes = new ProcessList(t.topMemory);

  constructor() {
    this.ram.addGraph(this.graph);
    this.el = h("section", { class: "page-body" }, [this.ram.el, this.processes.el, this.swap.el]);
  }

  update({ memory: m, processes }: SystemStats, history: History): void {
    this.processes.update(processes?.by_memory, (p) => formatBytes(p.memory));
    this.graph.update(history.get("ram"));
    this.ram.update(m.ram_usage, [m.total_ram, m.used_ram, m.available_ram]);
    this.swap.update(m.swap_usage, [m.total_swap, m.used_swap, m.free_swap]);
  }
}
