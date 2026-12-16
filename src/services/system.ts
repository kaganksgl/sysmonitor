import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import type { BlurLevel, SystemStats } from "../types/system";

/** Rust tarafının her saniye gönderdiği olay (services/monitoring_service.rs) */
const STATS_EVENT = "system-stats";

/** Son ölçümü hemen alır; arka plan henüz ölçüm yapmadıysa `null` döner. */
export function getLatestStats(): Promise<SystemStats | null> {
  return invoke<SystemStats | null>("get_system_stats");
}

/** Her yeni ölçümde `callback` çağrılır. */
export function onStats(callback: (stats: SystemStats) => void): Promise<UnlistenFn> {
  return listen<SystemStats>(STATS_EVENT, (event) => callback(event.payload));
}

export function setBlur(level: BlurLevel): Promise<void> {
  return invoke("set_blur", { level });
}
