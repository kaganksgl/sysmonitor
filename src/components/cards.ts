// Ana sayfadaki özet kartları: her kartın ölçümden hangi değeri göstereceği.

import { t } from "../i18n";
import type { History } from "../services/history";
import type { CardId } from "../services/settings";
import type { SystemStats } from "../types/system";
import { formatBytes, formatFrequency, formatPercent, formatSpeed } from "../utils/format";
import { batteryState, isBatteryLow } from "./BatteryMonitor";
import { MIN_SPEED_SCALE } from "./parts";
import { StatCard } from "./StatCard";

export interface OverviewCard {
  el: HTMLElement;
  update(stats: SystemStats, history: History): void;
}

type CardFactory = (onOpen: () => void) => OverviewCard;

const NO_DATA = "–";

export const CARDS: Record<CardId, CardFactory> = {
  cpu: (onOpen) =>
    connect(new StatCard(t.nav.cpu, onOpen, { max: 100 }), (card, { cpu }, history) => {
      card.update({
        value: formatPercent(cpu.global_usage),
        sub: t.average(formatFrequency(cpu.average_frequency)),
        percent: cpu.global_usage,
        samples: history.get("cpu"),
      });
    }),

  memory: (onOpen) =>
    connect(new StatCard(t.nav.memory, onOpen, { max: 100 }), (card, { memory }, history) => {
      card.update({
        value: formatPercent(memory.ram_usage),
        sub: `${formatBytes(memory.used_ram)} / ${formatBytes(memory.total_ram)}`,
        percent: memory.ram_usage,
        samples: history.get("ram"),
      });
    }),

  disk: (onOpen) =>
    connect(new StatCard(t.nav.disk, onOpen), (card, { disks }) => {
      const disk = disks.find((d) => d.is_system) ?? disks.at(0);
      if (!disk) return card.update({ value: NO_DATA, sub: "" });
      card.update({
        value: formatPercent(disk.usage),
        sub: `${disk.mount_point.replace(/\\$/, "")} · ${t.free(formatBytes(disk.available_space))}`,
        percent: disk.usage,
      });
    }),

  network: (onOpen) =>
    connect(
      new StatCard(t.nav.network, onOpen, { bar: false, minScale: MIN_SPEED_SCALE, class: "is-wide-value" }),
      (card, { networks }, history) => {
        const net = networks.at(0);
        if (!net) return card.update({ value: NO_DATA, sub: t.noConnection });
        card.update({
          value: `↓ ${formatSpeed(net.download_speed)}`,
          sub: `↑ ${formatSpeed(net.upload_speed)} · ${net.name}`,
          samples: history.get(`down:${net.name}`),
        });
      },
    ),

  gpu: (onOpen) =>
    connect(new StatCard(t.nav.gpu, onOpen, { max: 100 }), (card, { gpus }, history) => {
      if (gpus.length === 0) return card.update({ value: NO_DATA, sub: t.noGpu });
      // Birden çok ekran kartı varsa o an en çok çalışan gösterilir
      const index = gpus.reduce((best, gpu, i) => (gpu.usage > gpus[best].usage ? i : best), 0);
      const gpu = gpus[index];
      card.update({
        value: formatPercent(gpu.usage),
        sub: formatBytes(gpu.dedicated_used + gpu.shared_used),
        percent: gpu.usage,
        samples: history.get(`gpu:${index}`),
      });
    }),

  battery: (onOpen) =>
    connect(new StatCard(t.nav.battery, onOpen), (card, { battery }) => {
      if (!battery) return card.update({ value: NO_DATA, sub: t.noBattery });
      card.update({
        value: formatPercent(battery.percent),
        sub: batteryState(battery),
        percent: battery.percent,
        alert: isBatteryLow(battery),
      });
    }),
};

function connect(
  card: StatCard,
  update: (card: StatCard, stats: SystemStats, history: History) => void,
): OverviewCard {
  return { el: card.el, update: (stats, history) => update(card, stats, history) };
}
