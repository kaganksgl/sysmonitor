import { expect, it } from "vitest";

import type { SystemStats } from "../types/system";
import { History, HISTORY_LENGTH } from "./history";

function stats(usage: number, mounts: string[] = []): SystemStats {
  return {
    cpu: { global_usage: usage, average_frequency: 0, cores: [] },
    memory: { ram_usage: 50 },
    disks: mounts.map((mount_point) => ({ mount_point, read_speed: 1, write_speed: 2 })),
    networks: [],
    gpus: [],
  } as unknown as SystemStats;
}

it("keeps only the most recent samples, oldest first", () => {
  const history = new History();
  for (let i = 0; i < HISTORY_LENGTH + 5; i++) history.push(stats(i), i * 1000);
  const samples = history.get("cpu");
  expect(samples).toHaveLength(HISTORY_LENGTH);
  expect(samples[0]).toEqual({ time: 5000, value: 5 });
  expect(samples.at(-1)?.value).toBe(HISTORY_LENGTH + 4);
});

it("forgets devices that are gone", () => {
  const history = new History();
  history.push(stats(1, ["C:\\", "E:\\"]));
  expect(history.get("read:E:\\")).toHaveLength(1);
  history.push(stats(1, ["C:\\"]));
  expect(history.get("read:E:\\")).toHaveLength(0);
  expect(history.get("read:C:\\")).toHaveLength(2);
});
