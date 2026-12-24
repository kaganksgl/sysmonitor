import { t } from "../i18n";
import type { CoreStats, SystemStats } from "../types/system";
import type { History } from "../services/history";
import { h, setText, syncList } from "../utils/dom";
import { formatDuration, formatFrequency, formatPercent } from "../utils/format";
import { Graph } from "./Graph";
import { ProcessList } from "./ProcessList";
import { KeyValue, ProgressBar, sectionTitle } from "./parts";

class CoreRow {
  readonly el: HTMLDivElement;
  private bar = new ProgressBar("bar-thin");
  private usage = h("span", { class: "core-usage" });
  private freq = h("span", { class: "core-freq" });

  constructor(core: CoreStats) {
    this.el = h("div", { class: "core-row" }, [
      h("span", { class: "core-index", text: String(core.index).padStart(2, "0") }),
      this.bar.el,
      this.usage,
      this.freq,
    ]);
  }

  update(core: CoreStats): void {
    this.bar.set(core.usage);
    setText(this.usage, formatPercent(core.usage, 1));
    setText(this.freq, `${core.frequency} MHz`);
  }
}

/** CPU detay sayfası */
export class CpuMonitor {
  readonly el: HTMLElement;
  private brand = new KeyValue(t.brand);
  private vendor = new KeyValue(t.vendor);
  private arch = new KeyValue(t.architecture);
  private coreCount = new KeyValue(t.coreCount);
  private uptime = new KeyValue(t.uptime);
  private usageValue = h("span", { class: "big-value", text: "–" });
  private graph = new Graph({ max: 100, format: (v) => formatPercent(v, 1) });
  private avgFreq = new KeyValue(t.averageFrequency);
  private processes = new ProcessList(t.topCpu);
  private coreList = h("div", { class: "core-list" });
  private coreRows = new Map<string, CoreRow>();

  constructor() {
    this.el = h("section", { class: "page-body" }, [
      h("div", { class: "panel" }, [
        h("div", { class: "big-line" }, [h("span", { class: "big-label", text: t.usage }), this.usageValue]),
        this.graph.el,
        this.avgFreq.el,
      ]),
      this.processes.el,
      h("div", { class: "panel" }, [
        this.brand.el,
        this.vendor.el,
        this.arch.el,
        this.coreCount.el,
        this.uptime.el,
      ]),
      sectionTitle(t.cores),
      this.coreList,
    ]);
  }

  update(stats: SystemStats, history: History): void {
    const { cpu, cpu_info: info } = stats;
    this.brand.set(info.brand.trim());
    this.vendor.set(info.vendor_id);
    this.arch.set(info.architecture);
    this.uptime.set(formatDuration(stats.uptime_secs));
    this.coreCount.set(t.logicalCores(info.core_count));

    setText(this.usageValue, formatPercent(cpu.global_usage, 1));
    this.graph.update(history.get("cpu"));
    this.avgFreq.set(formatFrequency(cpu.average_frequency));

    this.processes.update(stats.processes?.by_cpu, (p) => formatPercent(p.cpu, 1));
    syncList(
      this.coreList,
      this.coreRows,
      cpu.cores,
      (c) => String(c.index),
      (c) => new CoreRow(c),
    );
  }
}
