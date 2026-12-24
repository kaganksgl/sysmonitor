import { invoke } from "@tauri-apps/api/core";

// Boyut ve konum hesabı Rust tarafındadır (src-tauri/src/services/window_service.rs).

/** Normal görünümün genişliği (sayfa pikseli) */
export const FULL_WIDTH = 260;

/** Pencereyi içeriğe (sayfa pikseli) uydurur; ekrandan taşarsa Rust içeri kaydırır. */
export function fitWindow(width: number, height: number): Promise<void> {
  return invoke("fit_window", { width, height });
}

/** Arayüz hazır olunca pencereyi ilk kez gösterir. */
export function showWidget(): Promise<void> {
  return invoke("show_widget");
}
