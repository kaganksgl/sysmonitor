import { t } from "../i18n";
import {
  describeKeys,
  getShortcut,
  pauseShortcut,
  setShortcut,
  type ShortcutError,
} from "../services/shortcut";
import { h, setText } from "../utils/dom";

/** Tıklanınca bir sonraki tuş birleşimini kısayol olarak kaydeden düğme */
export class ShortcutInput {
  readonly el: HTMLDivElement;
  private button = h("button", { class: "chip shortcut", attrs: { type: "button" } });
  private hint = h("span", { class: "setting-hint", attrs: { role: "status" } });
  private shortcut: string | null = null;
  private recording = false;

  constructor() {
    this.el = h("div", { class: "setting setting-line setting-shortcut" }, [
      h("span", {}, [h("span", { class: "setting-label", text: t.shortcut }), this.hint]),
      this.button,
    ]);
    this.button.addEventListener("click", () => this.record());
    this.button.addEventListener("keydown", (e) => this.onKeyDown(e));
    // Düğmeden çıkılınca vazgeçilmiş sayılır
    this.button.addEventListener("blur", () => this.cancel());
    this.show(t.shortcutHint);
    void getShortcut().then(({ shortcut, active }) => {
      this.shortcut = shortcut;
      this.show(shortcut && !active ? t.shortcutErrors.taken : t.shortcutHint);
    });
  }

  private show(hint: string): void {
    const label = this.recording
      ? t.shortcutPress
      : (this.shortcut?.replaceAll("+", " + ") ?? t.shortcutNone);
    setText(this.button, label);
    this.button.setAttribute("aria-label", `${t.shortcut}: ${label}`);
    this.button.classList.toggle("is-active", this.recording);
    setText(this.hint, hint);
  }

  private record(): void {
    if (this.recording) return;
    this.recording = true;
    this.show(t.shortcutHelp);
    void pauseShortcut(true);
  }

  private cancel(): void {
    if (!this.recording) return;
    this.recording = false;
    this.show(t.shortcutHint);
    void pauseShortcut(false);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.recording || event.key === "Tab") return;
    // Esc ayarlar panelini kapatmasın, Alt pencere menüsünü açmasın
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") this.cancel();
    else if (event.key === "Delete" || event.key === "Backspace") void this.save(null);
    else {
      const shortcut = describeKeys(event);
      if (shortcut) void this.save(shortcut);
    }
  }

  private async save(shortcut: string | null): Promise<void> {
    this.recording = false;
    try {
      await setShortcut(shortcut);
      this.shortcut = shortcut;
      this.show(t.shortcutHint);
    } catch (error) {
      this.show(t.shortcutErrors[error as ShortcutError] ?? t.shortcutErrors.storage);
    }
  }
}
