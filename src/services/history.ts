import type { SystemStats } from "../types/system";

export interface Sample {
  /** Ölçüm zamanı (milisaniye) */
  time: number;
  value: number;
}

/** Grafiklerde gösterilen ölçüm sayısı */
export const HISTORY_LENGTH = 60;

const EMPTY: readonly Sample[] = [];

/** Son ölçümleri grafikler için saklar. Her seri bir anahtarla tutulur, ör. "cpu" ya da "read:C:\". */
export class History {
  private series = new Map<string, Sample[]>();

  push(stats: SystemStats, time = Date.now()): void {
    const values = extract(stats);
    // Çıkarılan disk ya da kapanan ağ arayüzünün geçmişi de silinir
    for (const key of this.series.keys()) if (!values.has(key)) this.series.delete(key);
    for (const [key, value] of values) {
      const samples = this.series.get(key) ?? [];
      samples.push({ time, value });
      if (samples.length > HISTORY_LENGTH) samples.shift();
      this.series.set(key, samples);
    }
  }

  get(key: string): readonly Sample[] {
    return this.series.get(key) ?? EMPTY;
  }
}

function extract({ cpu, memory, disks, networks, gpus }: SystemStats): Map<string, number> {
  const values = new Map<string, number>([
    ["cpu", cpu.global_usage],
    ["ram", memory.ram_usage],
  ]);
  for (const d of disks) {
    values.set(`read:${d.mount_point}`, d.read_speed);
    values.set(`write:${d.mount_point}`, d.write_speed);
  }
  for (const n of networks) {
    values.set(`down:${n.name}`, n.download_speed);
    values.set(`up:${n.name}`, n.upload_speed);
  }
  gpus.forEach((gpu, i) => values.set(`gpu:${i}`, gpu.usage));
  return values;
}
