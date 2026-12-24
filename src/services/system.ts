import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import type { SystemStats } from "../types/system";

/** Rust tarafının her saniye gönderdiği olay (services/monitoring_service.rs) */
const STATS_EVENT = "system-stats";

/** Son ölçümü hemen alır; arka plan henüz ölçüm yapmadıysa `null` döner. */
export function getLatestStats(): Promise<SystemStats | null> {
  return invoke<SystemStats | null>("get_system_stats");
}

/** Süreç listesini açar/kapatır; kapalıyken Rust süreçleri hiç okumaz. */
export function watchProcesses(enabled: boolean): Promise<void> {
  return invoke("watch_processes", { enabled });
}

/** Her yeni ölçümde `callback` çağrılır. */
export function onStats(callback: (stats: SystemStats) => void): Promise<UnlistenFn> {
  return listen<SystemStats>(STATS_EVENT, (event) => callback(event.payload));
}

/** Ölçüm başlatılamadığında çağrılır; Rust birkaç saniyede bir yeniden dener. */
export function onMonitorError(callback: () => void): Promise<UnlistenFn> {
  return listen("monitor-error", () => callback());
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

export function getVersion(): Promise<string> {
  return invoke<string>("get_version");
}

/** Bulunmuş yeni sürümün numarası; yoksa `null` */
export function getUpdate(): Promise<string | null> {
  return invoke<string | null>("get_update");
}

export function onUpdateAvailable(callback: (version: string) => void): Promise<UnlistenFn> {
  return listen<string>("update-available", (event) => callback(event.payload));
}

/** Yeni sürümü indirip kurar. Başarılı olursa uygulama kapanıp yeni sürümle açılır. */
export function installUpdate(): Promise<void> {
  return invoke("install_update");
}

/** İndirme ilerledikçe 0–100 arası yüzdeyle çağrılır. */
export function onUpdateProgress(callback: (percent: number) => void): Promise<UnlistenFn> {
  return listen<number>("update-progress", (event) => callback(event.payload));
}

/** Adresler Rust tarafındadır (src-tauri/src/commands/app.rs) */
export type Link = "project" | "releases" | "logs";

export function openLink(link: Link): Promise<void> {
  return invoke("open_link", { link });
}
