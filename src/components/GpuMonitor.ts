import { t } from "../i18n";
import type { History } from "../services/history";
import type { GpuStats, SystemStats } from "../types/system";
import { h, setText, syncList } from "../utils/dom";
import { formatBytes, formatPercent } from "../utils/format";
import { Graph } from "./Graph";
import { KeyValue } from "./parts";

type IndexedGpu = GpuStats & { index: number };

class GpuPanel {
  readonly el: HTMLDivElement;
  private title = h("span", { class: "big-label" });
  private value = h("span", { class: "big-value" });
  private graph = new Graph({ max: 100, format: (v) => formatPercent(v, 1) });
  private dedicated = new KeyValue(t.dedicatedMemory);
  private shared = new KeyValue(t.sharedMemory);

  constructor() {
    this.el = h("div", { class: "panel" }, [
      h("div", { class: "big-line" }, [this.title, this.value]),
      this.graph.el,
      this.dedicated.el,
      this.shared.el,
    ]);
  }

  update(gpu: IndexedGpu, history: History): void {
    setText(this.title, gpu.name);
    this.title.title = gpu.name;
    setText(this.value, formatPercent(gpu.usage, 1));
    this.graph.update(history.get(`gpu:${gpu.index}`));
    this.dedicated.set(`${formatBytes(gpu.dedicated_used)} / ${formatBytes(gpu.dedicated_total)}`);
    this.shared.set(`${formatBytes(gpu.shared_used)} / ${formatBytes(gpu.shared_total)}`);
  }
}

/** Ekran kartı detay sayfası: her kart için bir panel */
export class GpuMonitor {
  readonly el: HTMLElement;
  private list = h("div", { class: "page-list" });
  private empty = h("p", { class: "empty", text: t.noGpu });
  private panels = new Map<string, GpuPanel>();

  constructor() {
    this.el = h("section", { class: "page-body" }, [this.empty, this.list]);
  }

  update({ gpus }: SystemStats, history: History): void {
    this.empty.hidden = gpus.length > 0;
    // Aynı model iki kart olabilir; bu yüzden ad değil sıra numarası kullanılır
    const items = gpus.map((gpu, index) => ({ ...gpu, index }));
    syncList(
      this.list,
      this.panels,
      items,
      (g) => String(g.index),
      () => new GpuPanel(),
      history,
    );
  }
}
