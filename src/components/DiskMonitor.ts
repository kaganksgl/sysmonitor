import { t } from "../i18n";
import type { DiskStats, SystemStats } from "../types/system";
import { h, setText, syncList } from "../utils/dom";
import { formatBytes, formatPercent, formatSpeed } from "../utils/format";
import { KeyValue, ProgressBar } from "./parts";

class DiskPanel {
  readonly el: HTMLDivElement;
  private title = h("span", { class: "big-label" });
  private value = h("span", { class: "big-value" });
  private bar = new ProgressBar();
  private fs = new KeyValue(t.fileSystem);
  private total = new KeyValue(t.total);
  private used = new KeyValue(t.used);
  private free = new KeyValue(t.freeSpace);
  private read = new KeyValue(t.read);
  private write = new KeyValue(t.write);

  constructor() {
    this.el = h("div", { class: "panel" }, [
      h("div", { class: "big-line" }, [this.title, this.value]),
      this.bar.el,
      this.fs.el,
      this.total.el,
      this.used.el,
      this.free.el,
      this.read.el,
      this.write.el,
    ]);
  }

  update(d: DiskStats): void {
    setText(this.title, `${d.name || t.localDisk} (${d.mount_point.replace(/\\$/, "")})`);
    setText(this.value, formatPercent(d.usage, 1));
    this.bar.set(d.usage);
    this.fs.set(d.file_system);
    this.total.set(formatBytes(d.total_space, 2));
    this.used.set(formatBytes(d.used_space, 2));
    this.free.set(formatBytes(d.available_space, 2));
    this.read.set(formatSpeed(d.read_speed));
    this.write.set(formatSpeed(d.write_speed));
  }
}

/** Disk detay sayfası: her disk için bir panel */
export class DiskMonitor {
  readonly el: HTMLElement;
  private panels = new Map<string, DiskPanel>();

  constructor() {
    this.el = h("section", { class: "page-body" });
  }

  update({ disks }: SystemStats): void {
    syncList(this.el, this.panels, disks, (d) => d.mount_point, () => new DiskPanel());
  }
}
