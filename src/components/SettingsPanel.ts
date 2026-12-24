import { t } from "../i18n";
import {
  CARD_IDS,
  currentColors,
  REFRESH_INTERVALS,
  SIZES,
  TRANSPARENCY_MAX,
  type CardId,
  type LanguageSetting,
  type Settings,
} from "../services/settings";
import { getVersion, openLink, type Link } from "../services/system";
import { CUSTOM_THEME, THEME_IDS, THEMES, type ThemeId } from "../services/themes";
import type { BlurLevel } from "../types/system";
import { h, setText } from "../utils/dom";
import { formatPercent } from "../utils/format";
import { ColorPickers } from "./ColorPickers";
import { CheckGroup, RadioGroup, Toggle } from "./controls";
import { ShortcutInput } from "./ShortcutInput";
import { UpdateButton } from "./UpdateButton";

const BLUR_LEVELS: BlurLevel[] = ["off", "light", "strong"];
const LINKS: Link[] = ["releases", "project", "logs"];
const LANGUAGES: LanguageSetting[] = ["auto", "tr", "en"];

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
  private body: HTMLDivElement;
  private closeButton = h("button", { class: "text-btn", text: t.done, attrs: { type: "button" } });

  private transparencyValue = h("span", { class: "setting-value" });
  private slider = h("input", {
    class: "slider",
    attrs: {
      type: "range",
      min: "0",
      max: String(TRANSPARENCY_MAX),
      step: "1",
      "aria-label": t.transparency,
    },
  });
  private blur = new RadioGroup<BlurLevel>(
    t.blur,
    BLUR_LEVELS.map((value) => ({ value, label: t.blurLevels[value] })),
    (blur) => this.change({ blur }),
  );
  private customSwatch = h("span", { class: "custom-swatch" });
  private colors = new ColorPickers((customColors) => this.change({ customColors }));
  private theme = new RadioGroup<ThemeId>(
    t.theme,
    THEME_IDS.map((value) => ({ value, label: t.themes[value] })),
    (theme) => {
      // İlk seçilişte ekrandaki temanın renkleriyle başlar
      const customColors = this.settings.customColors ?? (theme === CUSTOM_THEME ? currentColors() : null);
      this.change({ theme, customColors });
    },
    { group: "theme-grid", item: "swatch" },
    (button, { value, label }) => {
      if (value === CUSTOM_THEME) {
        button.classList.add("is-custom");
        button.append(this.customSwatch, label);
        return;
      }
      button.title = label;
      button.setAttribute("aria-label", label);
      const [base, accent] = THEMES[value];
      button.style.setProperty("--swatch", base);
      button.style.setProperty("--swatch-accent", accent);
    },
  );
  private size = new RadioGroup<number>(
    t.size,
    SIZES.map((value) => ({ value, label: formatPercent(value) })),
    (size) => this.change({ size }),
  );
  private cards = new CheckGroup<CardId>(
    t.cards,
    CARD_IDS.map((value) => ({ value, label: t.cardNames[value] })),
    (cards) => this.change({ cards }),
  );
  private interval = new RadioGroup<number>(
    t.refreshRate,
    REFRESH_INTERVALS.map((value) => ({ value, label: t.seconds(value / 1000) })),
    (refreshInterval) => this.change({ refreshInterval }),
  );
  private language = new RadioGroup<LanguageSetting>(
    t.language,
    LANGUAGES.map((value) => ({ value, label: t.languages[value] })),
    (language) => this.change({ language }),
  );
  private version = h("span", { class: "setting-value" });
  private lock = new Toggle(t.lockPosition, (positionLocked) => this.change({ positionLocked }));
  private onTop = new Toggle(t.alwaysOnTop, (alwaysOnTop) => this.change({ alwaysOnTop }), t.alwaysOnTopHint);
  private alerts = new Toggle(t.alerts, (alerts) => this.change({ alerts }), t.alertsHint);
  private updates = new Toggle(
    t.checkUpdates,
    (checkUpdates) => this.change({ checkUpdates }),
    t.checkUpdatesHint,
  );
  private update = new UpdateButton();
  private autostart: Toggle;

  constructor(
    initial: Settings,
    private callbacks: Callbacks,
  ) {
    this.settings = { ...initial };
    this.slider.addEventListener("input", () => this.change({ transparency: Number(this.slider.value) }));
    this.autostart = new Toggle(t.autostart, (enabled) => callbacks.onAutostartChange(enabled));
    this.closeButton.addEventListener("click", () => callbacks.onClose());
    const quitButton = h("button", { class: "text-btn is-danger", text: t.quit, attrs: { type: "button" } });
    quitButton.addEventListener("click", () => callbacks.onQuit());

    this.body = h("div", { class: "settings-body" }, [
      this.update.el,
      h("div", { class: "setting" }, [
        h("div", { class: "setting-line" }, [
          h("span", { class: "setting-label", text: t.transparency }),
          this.transparencyValue,
        ]),
        this.slider,
      ]),
      setting(t.blur, this.blur.el),
      setting(t.theme, this.theme.el, this.colors.el),
      setting(t.size, this.size.el),
      setting(t.cards, this.cards.el),
      setting(t.refreshRate, this.interval.el),
      setting(t.language, this.language.el),
      this.lock.el,
      this.onTop.el,
      new ShortcutInput().el,
      this.autostart.el,
      this.alerts.el,
      this.updates.el,
      h("div", { class: "setting" }, [
        h("div", { class: "setting-line" }, [
          h("span", { class: "setting-label", text: t.about }),
          this.version,
        ]),
        h("div", { class: "chips" }, LINKS.map(linkButton)),
      ]),
    ]);

    this.el = h("div", { class: "settings", attrs: { role: "dialog", "aria-label": t.settings } }, [
      h("div", { class: "settings-head" }, [
        h("h2", { class: "settings-title", text: t.settings }),
        this.closeButton,
      ]),
      this.body,
      h("div", { class: "settings-foot" }, [quitButton]),
    ]);

    void getVersion().then((version) => setText(this.version, `sysmonitor ${version}`));
    this.render();
  }

  open(): void {
    this.body.scrollTop = 0;
    this.el.classList.add("is-open");
    this.closeButton.focus({ preventScroll: true });
  }

  close(): void {
    this.el.classList.remove("is-open");
  }

  get isOpen(): boolean {
    return this.el.classList.contains("is-open");
  }

  /** Dil değişip panel baştan kurulduğunda kaydırma yeri korunur. */
  get scroll(): number {
    return this.body.scrollTop;
  }

  set scroll(top: number) {
    this.body.scrollTop = top;
  }

  /** Otomatik başlatmanın gerçek durumunu gösterir (Rust'tan ya da tepsi menüsünden gelir). */
  setAutostart(enabled: boolean): void {
    this.autostart.set(enabled);
  }

  /** Yeni sürüm bulununca panelin en üstünde güncelleme düğmesi çıkar. */
  setUpdate(version: string): void {
    this.update.offer(version);
  }

  setUpdateProgress(percent: number): void {
    this.update.progress(percent);
  }

  private change(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    this.render();
    this.callbacks.onChange(this.settings);
  }

  private render(): void {
    const { settings: s } = this;
    this.slider.value = String(s.transparency);
    setText(this.transparencyValue, formatPercent(s.transparency));
    this.blur.set(s.blur);
    this.theme.set(s.theme);
    this.colors.set(s.theme === CUSTOM_THEME ? s.customColors : null);
    this.customSwatch.hidden = !s.customColors;
    if (s.customColors) {
      this.customSwatch.style.setProperty("--swatch", s.customColors.background);
      this.customSwatch.style.setProperty("--swatch-accent", s.customColors.accent);
    }
    this.size.set(s.size);
    this.cards.set(s.cards);
    this.interval.set(s.refreshInterval);
    this.language.set(s.language);
    this.lock.set(s.positionLocked);
    this.onTop.set(s.alwaysOnTop);
    this.alerts.set(s.alerts);
    this.updates.set(s.checkUpdates);
  }
}

function linkButton(link: Link): HTMLButtonElement {
  const button = h("button", { class: "chip", text: t.links[link], attrs: { type: "button" } });
  button.addEventListener("click", () => void openLink(link).catch(() => undefined));
  return button;
}

function setting(label: string, ...controls: HTMLElement[]): HTMLDivElement {
  return h("div", { class: "setting" }, [h("span", { class: "setting-label", text: label }), ...controls]);
}
