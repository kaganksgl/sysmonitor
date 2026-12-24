import { t } from "../i18n";
import type { BatteryStats, SystemStats } from "../types/system";
import { h, setText } from "../utils/dom";
import { formatDuration, formatPercent } from "../utils/format";
import { KeyValue, ProgressBar } from "./parts";

const LOW_PERCENT = 20;

export function isBatteryLow(battery: BatteryStats): boolean {
  return battery.percent <= LOW_PERCENT && !battery.plugged_in;
}

export function batteryState(battery: BatteryStats): string {
  if (battery.charging) return t.charging;
  return battery.plugged_in ? t.pluggedIn : t.onBattery;
}

/** Pil detay sayfası */
export class BatteryMonitor {
  readonly el: HTMLElement;
  private empty = h("p", { class: "empty", text: t.noBattery });
  private value = h("span", { class: "big-value", text: "–" });
  private bar = new ProgressBar();
  private state = new KeyValue(t.batteryState);
  private remaining = new KeyValue(t.batteryRemaining);
  private panel = h("div", { class: "panel" }, [
    h("div", { class: "big-line" }, [h("span", { class: "big-label", text: t.nav.battery }), this.value]),
    this.bar.el,
    this.state.el,
    this.remaining.el,
  ]);

  constructor() {
    this.el = h("section", { class: "page-body" }, [this.empty, this.panel]);
  }

  update({ battery }: SystemStats): void {
    this.empty.hidden = battery !== null;
    this.panel.hidden = battery === null;
    if (!battery) return;
    setText(this.value, formatPercent(battery.percent));
    this.bar.set(battery.percent, isBatteryLow(battery));
    this.state.set(batteryState(battery));
    // Windows kalan süreyi yalnızca pildeyken ve bir süre sonra verir
    this.remaining.el.hidden = battery.remaining_secs === null;
    if (battery.remaining_secs !== null) this.remaining.set(formatDuration(battery.remaining_secs));
  }
}
