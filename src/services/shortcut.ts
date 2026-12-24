import { invoke } from "@tauri-apps/api/core";

// Kısayol Rust tarafında kaydedilir ve denetlenir (src-tauri/src/services/shortcut_service.rs).

export interface ShortcutState {
  /** "Ctrl+Alt+M" biçiminde */
  shortcut: string | null;
  /** Başka bir program aynı kısayolu aldıysa kayıtlı olduğu halde çalışmaz */
  active: boolean;
}

/** Rust'taki `ShortcutError` */
export type ShortcutError = "invalid" | "types" | "taken" | "storage";

export function getShortcut(): Promise<ShortcutState> {
  return invoke<ShortcutState>("get_shortcut");
}

/** Kısayolu değiştirir, `null` kaldırır. Olmazsa `ShortcutError` ile reddedilir ve eskisi kalır. */
export function setShortcut(shortcut: string | null): Promise<void> {
  return invoke("set_shortcut", { shortcut });
}

/** Yeni kısayol beklenirken eskisi durdurulur. */
export function pauseShortcut(paused: boolean): Promise<void> {
  return invoke("pause_shortcut", { paused });
}

type Keys = Pick<KeyboardEvent, "ctrlKey" | "altKey" | "shiftKey" | "metaKey" | "keyCode">;

const [KEY_0, KEY_9, KEY_A, KEY_Z, KEY_F1, KEY_F12] = [48, 57, 65, 90, 112, 123];

/**
 * Basılan tuşların yazılışı; harf, rakam ya da F tuşu yoksa `null`. `keyCode` Windows'un tuş
 * kodudur: Shift ya da AltGr'nin yazdığı karakterden ve büyük/küçük "i" farkından etkilenmez.
 */
export function describeKeys({ ctrlKey, altKey, shiftKey, metaKey, keyCode: code }: Keys): string | null {
  let key: string;
  if (metaKey) return null;
  if ((code >= KEY_0 && code <= KEY_9) || (code >= KEY_A && code <= KEY_Z)) key = String.fromCharCode(code);
  else if (code >= KEY_F1 && code <= KEY_F12) key = `F${code - KEY_F1 + 1}`;
  else return null;
  return [ctrlKey && "Ctrl", altKey && "Alt", shiftKey && "Shift", key].filter(Boolean).join("+");
}
