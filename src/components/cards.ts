// Ana sayfadaki özet kartları: her kartın ölçümden hangi değeri göstereceği.

import { t } from "../i18n";
import type { History } from "../services/history";
import type { CardId } from "../services/settings";
import type { DiskStats, GpuStats, SystemStats } from "../types/system";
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

interface Headline {
  value: string;
  percent?: number;
  alert?: boolean;
}

/** Her kartın tek değerlik özeti; hem kartlarda hem mini modda kullanılır. */
export const HEADLINES: Record<CardId, (stats: SystemStats) => Headline> = {
  cpu: ({ cpu }) => percentage(cpu.global_usage),
  memory: ({ memory }) => percentage(memory.ram_usage),
  disk: ({ disks }) => percentage(systemDisk(disks)?.usage),
  network: ({ networks }) => {
    const net = networks.at(0);
    return { value: net ? `↓ ${formatSpeed(net.download_speed)}` : NO_DATA };
  },
  gpu: ({ gpus }) => percentage(gpus.at(busiestGpu(gpus))?.usage),
  battery: ({ battery }) => ({
    ...percentage(battery?.percent),
    alert: battery !== null && isBatteryLow(battery),
  }),
};

function percentage(value: number | undefined): Headline {
  if (value === undefined) return { value: NO_DATA };
  return { value: formatPercent(value), percent: value, alert: value >= 90 };
}

function systemDisk(disks: DiskStats[]): DiskStats | undefined {
  return disks.find((d) => d.is_system) ?? disks.at(0);
}

/** Birden çok ekran kartı varsa o an en çok çalışan gösterilir. */
function busiestGpu(gpus: GpuStats[]): number {
  return gpus.reduce((best, gpu, i) => (gpu.usage > gpus[best].usage ? i : best), 0);
}

export const CARDS: Record<CardId, CardFactory> = {
  cpu: (onOpen) =>
    connect(new StatCard(t.nav.cpu, onOpen, { max: 100 }), (card, stats, history) => {
      card.update({
        ...HEADLINES.cpu(stats),
        sub: t.average(formatFrequency(stats.cpu.average_frequency)),
        samples: history.get("cpu"),
      });
    }),

  memory: (onOpen) =>
    connect(new StatCard(t.nav.memory, onOpen, { max: 100 }), (card, stats, history) => {
      const { used_ram, total_ram } = stats.memory;
      card.update({
        ...HEADLINES.memory(stats),
        sub: `${formatBytes(used_ram)} / ${formatBytes(total_ram)}`,
        samples: history.get("ram"),
      });
    }),

  disk: (onOpen) =>
    connect(new StatCard(t.nav.disk, onOpen), (card, stats) => {
      const disk = systemDisk(stats.disks);
      const drive = disk?.mount_point.replace(/\\$/, "");
      card.update({
        ...HEADLINES.disk(stats),
        sub: disk ? `${drive} · ${t.free(formatBytes(disk.available_space))}` : "",
      });
    }),

  network: (onOpen) =>
    connect(
      new StatCard(t.nav.network, onOpen, { bar: false, minScale: MIN_SPEED_SCALE, class: "is-wide-value" }),
      (card, stats, history) => {
        const net = stats.networks.at(0);
        card.update({
          ...HEADLINES.network(stats),
          sub: net ? `↑ ${formatSpeed(net.upload_speed)} · ${net.name}` : t.noConnection,
          samples: net && history.get(`down:${net.name}`),
        });
      },
    ),

  gpu: (onOpen) =>
    connect(new StatCard(t.nav.gpu, onOpen, { max: 100 }), (card, stats, history) => {
      const index = busiestGpu(stats.gpus);
      const gpu = stats.gpus.at(index);
      card.update({
        ...HEADLINES.gpu(stats),
        sub: gpu ? formatBytes(gpu.dedicated_used + gpu.shared_used) : t.noGpu,
        samples: history.get(`gpu:${index}`),
      });
    }),

  battery: (onOpen) =>
    connect(new StatCard(t.nav.battery, onOpen), (card, stats) => {
      card.update({
        ...HEADLINES.battery(stats),
        sub: stats.battery ? batteryState(stats.battery) : t.noBattery,
      });
    }),
};

function connect(
  card: StatCard,
  update: (card: StatCard, stats: SystemStats, history: History) => void,
): OverviewCard {
  return { el: card.el, update: (stats, history) => update(card, stats, history) };
}
