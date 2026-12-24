import { invoke } from "@tauri-apps/api/core";

// Boyut ve konum hesabı Rust tarafındadır (src-tauri/src/services/window_service.rs).

/** Pencere yüksekliğini içeriğe (mantıksal piksel) uydurur; ekrandan taşarsa Rust içeri kaydırır. */
export function fitWindowHeight(height: number): Promise<void> {
  return invoke("fit_window", { height });
}

/** Arayüz hazır olunca pencereyi ilk kez gösterir. */
export function showWidget(): Promise<void> {
  return invoke("show_widget");
}
