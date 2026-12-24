import { t } from "../i18n";
import type { InterfaceStats, SystemStats } from "../types/system";
import type { History } from "../services/history";
import { h, setText, syncList } from "../utils/dom";
import { formatBytes } from "../utils/format";
import { KeyValue, SpeedGraph } from "./parts";

class InterfacePanel {
  readonly el: HTMLDivElement;
  private title = h("span", { class: "big-label" });
  private type = h("span", { class: "tag" });
  private down = new SpeedGraph(`↓ ${t.download}`);
  private up = new SpeedGraph(`↑ ${t.upload}`);
  private received = new KeyValue(t.received);
  private sent = new KeyValue(t.sent);

  constructor() {
    this.el = h("div", { class: "panel" }, [
      h("div", { class: "big-line" }, [this.title, this.type]),
      h("div", { class: "speed-pair" }, [this.down.el, this.up.el]),
      this.received.el,
      this.sent.el,
    ]);
  }

  update(n: InterfaceStats, history: History): void {
    setText(this.title, n.name);
    setText(this.type, t.interfaceTypes[n.interface_type]);
    this.down.update(n.download_speed, history.get(`down:${n.name}`));
    this.up.update(n.upload_speed, history.get(`up:${n.name}`));
    this.received.set(formatBytes(n.total_received, 2));
    this.sent.set(formatBytes(n.total_transmitted, 2));
  }
}

/** Ağ detay sayfası: bağlı arayüzler, internete çıkan önce (sırayı Rust belirler) */
export class NetworkMonitor {
  readonly el: HTMLElement;
  private list = h("div", { class: "page-list" });
  private empty = h("p", { class: "empty", text: t.noConnection });
  private panels = new Map<string, InterfacePanel>();

  constructor() {
    this.el = h("section", { class: "page-body" }, [this.empty, this.list]);
  }

  update({ networks }: SystemStats, history: History): void {
    this.empty.hidden = networks.length > 0;
    syncList(
      this.list,
      this.panels,
      networks,
      (n) => n.name,
      () => new InterfacePanel(),
      history,
    );
  }
}
