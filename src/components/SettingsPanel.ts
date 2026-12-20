import { THEMES } from "../services/themes";
import { REFRESH_INTERVALS, TRANSPARENCY_MAX, type Settings } from "../services/settings";
import type { BlurLevel } from "../types/system";
import { h, setText } from "../utils/dom";

const BLUR_OPTIONS: { value: BlurLevel; label: string }[] = [
  { value: "off", label: "Kapalı" },
  { value: "light", label: "Hafif" },
  { value: "strong", label: "Yoğun" },
];

interface Callbacks {
  onChange(settings: Settings): void;
  onClose(): void;
  onQuit(): void;
  onAutostartChange(enabled: boolean): void;
}

/** Sağ alttaki dişli butonuyla açılan ayarlar paneli */
export class SettingsPanel {
  readonly el: HTMLDivElement;
  private settings: Settings;
  private transparencyValue = h("span", { class: "setting-value" });
  private slider: HTMLInputElement;
  private blurButtons = new Map<BlurLevel, HTMLButtonElement>();
  private swatches = new Map<string, HTMLButtonElement>();
  private autostart: HTMLInputElement;
  private intervalButtons = new Map<number, HTMLButtonElement>();
  private lock: HTMLInputElement;

  constructor(initial: Settings, private callbacks: Callbacks) {
    this.settings = { ...initial };

    this.slider = h("input", {
      class: "slider",
      attrs: { type: "range", min: "0", max: String(TRANSPARENCY_MAX), step: "1", "aria-label": "Saydamlık" },
    });
    this.slider.addEventListener("input", () => this.change({ transparency: Number(this.slider.value) }));

    const blurGroup = h("div", { class: "segmented", attrs: { role: "radiogroup", "aria-label": "Blur" } });
    for (const option of BLUR_OPTIONS) {
      const button = h("button", { class: "segment", text: option.label, attrs: { type: "button", role: "radio" } });
      button.addEventListener("click", () => this.change({ blur: option.value }));
      this.blurButtons.set(option.value, button);
      blurGroup.append(button);
    }

    const themeGrid = h("div", { class: "theme-grid" });
    for (const theme of THEMES) {
      const swatch = h("button", {
        class: "swatch",
        attrs: { type: "button", title: theme.name, "aria-label": `${theme.name} teması` },
      });
      swatch.style.setProperty("--swatch", theme.swatch);
      swatch.addEventListener("click", () => this.change({ theme: theme.id }));
      this.swatches.set(theme.id, swatch);
      themeGrid.append(swatch);
    }

    const intervalGroup = h("div", { class: "segmented", attrs: { role: "radiogroup", "aria-label": "Yenileme sıklığı" } });
    for (const ms of REFRESH_INTERVALS) {
      const button = h("button", { class: "segment", text: `${ms / 1000} sn`, attrs: { type: "button", role: "radio" } });
      button.addEventListener("click", () => this.change({ refreshInterval: ms }));
      this.intervalButtons.set(ms, button);
      intervalGroup.append(button);
    }

    this.lock = h("input", { class: "switch", attrs: { type: "checkbox", role: "switch" } });
    this.lock.addEventListener("change", () => this.change({ positionLocked: this.lock.checked }));

    this.autostart = h("input", { class: "switch", attrs: { type: "checkbox", role: "switch" } });
    this.autostart.addEventListener("change", () => callbacks.onAutostartChange(this.autostart.checked));

    const closeButton = h("button", { class: "text-btn", text: "Bitti", attrs: { type: "button" } });
    closeButton.addEventListener("click", () => callbacks.onClose());
    const quitButton = h("button", { class: "text-btn is-danger", text: "Widget'ı kapat", attrs: { type: "button" } });
    quitButton.addEventListener("click", () => callbacks.onQuit());

    this.el = h("div", { class: "settings", attrs: { role: "dialog", "aria-label": "Ayarlar" } }, [
      h("div", { class: "settings-head" }, [h("h2", { class: "settings-title", text: "Ayarlar" }), closeButton]),
      h("div", { class: "setting" }, [
        h("div", { class: "setting-line" }, [h("span", { class: "setting-label", text: "Saydamlık" }), this.transparencyValue]),
        this.slider,
      ]),
      h("div", { class: "setting" }, [h("span", { class: "setting-label", text: "Blur" }), blurGroup]),
      h("div", { class: "setting" }, [h("span", { class: "setting-label", text: "Renk teması" }), themeGrid]),
      h("div", { class: "setting" }, [h("span", { class: "setting-label", text: "Yenileme sıklığı" }), intervalGroup]),
      h("label", { class: "setting setting-line setting-toggle" }, [
        h("span", { class: "setting-label", text: "Konumu kilitle" }),
        this.lock,
      ]),
      h("label", { class: "setting setting-line setting-toggle" }, [
        h("span", { class: "setting-label", text: "Windows ile başlat" }),
        this.autostart,
      ]),
      h("div", { class: "settings-foot" }, [quitButton]),
    ]);

    this.render();
  }

  open(): void {
    this.el.classList.add("is-open");
  }

  close(): void {
    this.el.classList.remove("is-open");
  }

  /** Otomatik başlatmanın gerçek durumunu gösterir (Rust'tan ya da tepsi menüsünden gelir). */
  setAutostart(enabled: boolean): void {
    this.autostart.checked = enabled;
  }

  get isOpen(): boolean {
    return this.el.classList.contains("is-open");
  }

  private change(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    this.render();
    this.callbacks.onChange(this.settings);
  }

  private render(): void {
    const { transparency, blur, theme, refreshInterval, positionLocked } = this.settings;
    this.slider.value = String(transparency);
    setText(this.transparencyValue, `%${transparency}`);
    for (const [value, button] of this.blurButtons) {
      button.classList.toggle("is-active", value === blur);
      button.setAttribute("aria-checked", String(value === blur));
    }
    for (const [id, swatch] of this.swatches) swatch.classList.toggle("is-active", id === theme);
    for (const [ms, button] of this.intervalButtons) {
      button.classList.toggle("is-active", ms === refreshInterval);
      button.setAttribute("aria-checked", String(ms === refreshInterval));
    }
    this.lock.checked = positionLocked;
  }
}
