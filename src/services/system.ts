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

/** Ölçümler arası süreyi (milisaniye) değiştirir; Rust 500–10000 aralığına sıkıştırır. */
export function setRefreshInterval(ms: number): Promise<number> {
  return invoke<number>("set_refresh_interval", { ms });
}

export function setBlur(level: BlurLevel): Promise<void> {
  return invoke("set_blur", { level });
}

/** Widget Windows açılışında başlıyor mu? */
export function getAutostart(): Promise<boolean> {
  return invoke<boolean>("get_autostart");
}

/** Windows ile başlatmayı açar/kapatır; gerçekte uygulanan durumu döndürür. */
export function setAutostart(enabled: boolean): Promise<boolean> {
  return invoke<boolean>("set_autostart", { enabled });
}

/** Uygulamadan tamamen çıkar (tepsi simgesi dahil). */
export function quitApp(): Promise<void> {
  return invoke("quit_app");
}

/** Otomatik başlatma tepsi menüsünden değiştirildiğinde çağrılır. */
export function onAutostartChanged(callback: (enabled: boolean) => void): Promise<UnlistenFn> {
  return listen<boolean>("autostart-changed", (event) => callback(event.payload));
}

/** Tepsi menüsünden "Konumu sıfırla" seçildiğinde çağrılır. */
export function onResetPosition(callback: () => void): Promise<UnlistenFn> {
  return listen("reset-position", () => callback());
}
