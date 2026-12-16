import type { InterfaceStats, InterfaceType, SystemStats } from "../types/system";
import { h, setText, syncList } from "../utils/dom";
import { formatBytes, formatSpeed } from "../utils/format";
import { KeyValue } from "./parts";

const TYPE_NAMES: Record<InterfaceType, string> = {
  Wireless: "Kablosuz",
  Wired: "Kablolu",
  Virtual: "Sanal",
  Loopback: "Loopback",
  Bluetooth: "Bluetooth",
  Unknown: "Bilinmiyor",
};

class InterfacePanel {
  readonly el: HTMLDivElement;
  private title = h("span", { class: "big-label" });
  private type = h("span", { class: "tag" });
  private down = h("span", { class: "speed-value" });
  private up = h("span", { class: "speed-value" });
  private received = new KeyValue("Toplam alınan");
  private sent = new KeyValue("Toplam gönderilen");

  constructor() {
    this.el = h("div", { class: "panel" }, [
      h("div", { class: "big-line" }, [this.title, this.type]),
      h("div", { class: "speed-pair" }, [
        h("div", { class: "speed" }, [h("span", { class: "speed-label", text: "↓ İndirme" }), this.down]),
        h("div", { class: "speed" }, [h("span", { class: "speed-label", text: "↑ Yükleme" }), this.up]),
      ]),
      this.received.el,
      this.sent.el,
    ]);
  }

  update(n: InterfaceStats): void {
    setText(this.title, n.name);
    setText(this.type, TYPE_NAMES[n.interface_type] ?? n.interface_type);
    setText(this.down, formatSpeed(n.download_speed));
    setText(this.up, formatSpeed(n.upload_speed));
    this.received.set(formatBytes(n.total_received, 2));
    this.sent.set(formatBytes(n.total_transmitted, 2));
  }
}

/** Ağ detay sayfası: kullanılan arayüzler önce, hiç trafiği olmayanlar sonda */
export class NetworkMonitor {
  readonly el: HTMLElement;
  private panels = new Map<string, InterfacePanel>();

  constructor() {
    this.el = h("section", { class: "page-body" });
  }

  update({ networks }: SystemStats): void {
    const sorted = [...networks].sort((a, b) => totalTraffic(b) - totalTraffic(a));
    syncList(this.el, this.panels, sorted, (n) => n.name, () => new InterfacePanel());
  }
}

/** Ana sayfada gösterilecek arayüz: loopback dışında en çok trafik görmüş olan */
export function primaryInterface(networks: InterfaceStats[]): InterfaceStats | undefined {
  return networks
    .filter((n) => n.interface_type !== "Loopback")
    .reduce<InterfaceStats | undefined>(
      (best, n) => (!best || totalTraffic(n) > totalTraffic(best) ? n : best),
      undefined,
    );
}

function totalTraffic(n: InterfaceStats): number {
  return n.total_received + n.total_transmitted;
}
