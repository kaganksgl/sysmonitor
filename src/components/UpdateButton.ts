import { t } from "../i18n";
import { installUpdate, openLink } from "../services/system";
import { h, setText } from "../utils/dom";
import { formatPercent } from "../utils/format";

/** Tek tıkla güncelleme: önerir, indirmenin ilerlemesini gösterir, olmazsa indirme sayfasına yönlendirir. */
export class UpdateButton {
  readonly el = h("button", { class: "update-btn", attrs: { type: "button" } });
  private state: "idle" | "offered" | "busy" | "failed" = "idle";

  constructor() {
    this.el.hidden = true;
    this.el.addEventListener("click", () => {
      if (this.state === "offered") void this.install();
      else if (this.state === "failed") void openLink("releases").catch(() => undefined);
    });
  }

  offer(version: string): void {
    if (this.state === "busy") return;
    this.set("offered", t.installUpdate(version));
  }

  progress(percent: number): void {
    this.set("busy", percent < 100 ? t.downloading(formatPercent(percent)) : t.installing);
    this.el.style.setProperty("--progress", `${percent}%`);
  }

  private async install(): Promise<void> {
    this.progress(0);
    try {
      await installUpdate();
    } catch {
      this.set("failed", `${t.updateFailed} ↗`);
    }
  }

  private set(state: UpdateButton["state"], text: string): void {
    this.state = state;
    this.el.hidden = false;
    this.el.classList.toggle("is-busy", state === "busy");
    this.el.setAttribute("aria-busy", String(state === "busy"));
    setText(this.el, text);
  }
}
