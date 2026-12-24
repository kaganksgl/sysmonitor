import { BatteryMonitor } from "./components/BatteryMonitor";
import { CARDS } from "./components/cards";
import { CpuMonitor } from "./components/CpuMonitor";
import { DiskMonitor } from "./components/DiskMonitor";
import { GpuMonitor } from "./components/GpuMonitor";
import { MemoryMonitor } from "./components/MemoryMonitor";
import { MiniStrip } from "./components/MiniStrip";
import { NetworkMonitor } from "./components/NetworkMonitor";
import { SettingsPanel } from "./components/SettingsPanel";
import { locale, setLocale, t } from "./i18n";
import { History } from "./services/history";
import { applyAppearance, saveSettings, type CardId, type Settings } from "./services/settings";
import {
  getAutostart,
  getLatestStats,
  getUpdate,
  onAutostartChanged,
  onMonitorError,
  onStats,
  onUpdateAvailable,
  onUpdateProgress,
  quitApp,
  setAutostart,
  watchProcesses,
} from "./services/system";
import { fitWindow, FULL_WIDTH, showWidget } from "./services/window";
import type { SystemStats } from "./types/system";
import { h, setText } from "./utils/dom";

type PageId = "overview" | CardId;

interface Page {
  el: HTMLElement;
  update(stats: SystemStats, history: History): void;
}

const DETAIL_PAGES: Record<CardId, () => Page> = {
  cpu: () => new CpuMonitor(),
  memory: () => new MemoryMonitor(),
  disk: () => new DiskMonitor(),
  network: () => new NetworkMonitor(),
  gpu: () => new GpuMonitor(),
  battery: () => new BatteryMonitor(),
};

/** Uzun detay sayfaları (ör. 16 çekirdekli CPU listesi) bu yükseklikten sonra kaydırılır */
const MAX_PAGE_HEIGHT = 300;

/** components.css'teki .settings geçiş süresiyle aynı olmalı */
const SETTINGS_ANIMATION_MS = 230;

const GEAR_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z"/></svg>`;

const COLLAPSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>`;
const EXPAND_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;

/** Arayüz baştan kurulurken korunan görünüm */
interface ViewState {
  page: PageId;
  settingsScroll: number | null;
  history: History;
  stats: SystemStats | null;
}

export class App {
  private stats: SystemStats | null = null;
  private history = new History();
  private current: PageId = "overview";

  private navButtons = new Map<PageId, HTMLButtonElement>();
  private pages = new Map<PageId, Page>();

  private footerInfo = h("span", { class: "footer-info drag-area", attrs: { role: "status" } });
  private settingsButton = h("button", {
    class: "icon-btn",
    attrs: { type: "button", title: t.settings, "aria-label": t.settings },
  });
  /** Normal görünümde mini moda, mini modda normal görünüme geçirir */
  private modeButton = h("button", { class: "icon-btn mode-btn", attrs: { type: "button" } });
  private settingsPanel: SettingsPanel;
  /** Yalnızca mini modda vardır; o zaman sayfalar ve çubuklar kurulmaz */
  private mini: MiniStrip | null = null;
  private topbar!: HTMLElement;
  private main!: HTMLElement;
  private bottombar!: HTMLElement;
  private windowSize = "";
  private fitQueued = false;
  private saveTimer: number | undefined;
  private closed = new AbortController();
  /** Kurulu arayüzün düzeni; ayarlardaki düzen bundan farklıysa arayüz yeniden kurulur */
  private shown = "";

  constructor(
    private root: HTMLElement,
    private settings: Settings,
  ) {
    this.settingsPanel = new SettingsPanel(this.settings, {
      onChange: (s) => this.updateSettings(s),
      onClose: () => this.toggleSettings(false),
      onQuit: () => void quitApp(),
      onAutostartChange: (enabled) => {
        // Kayıt defterine yazılamazsa anahtar gerçek duruma geri döner
        setAutostart(enabled)
          .catch(() => getAutostart())
          .then((actual) => this.settingsPanel.setAutostart(actual));
      },
    });
  }

  async start(view?: ViewState): Promise<void> {
    if (view) {
      this.history = view.history;
      this.stats = view.stats;
    }
    applyAppearance(this.settings);
    this.shown = describeLayout(this.settings);
    this.render();
    this.applyLock(this.settings.positionLocked);
    // Mini moddan çıkınca önceki sayfaya dönülür
    const page = view?.page ?? "overview";
    this.navigate(this.mini || this.pages.has(page) ? page : "overview");
    if (view && view.settingsScroll !== null) {
      this.toggleSettings(true);
      this.settingsPanel.scroll = view.settingsScroll;
    }

    // Pencere görünmeden önce boyutlandırılır, böylece açılışta zıplama olmaz
    await this.fitWindow().catch(() => undefined);
    if (!view) await showWidget();

    this.listen(onAutostartChanged((enabled) => this.settingsPanel.setAutostart(enabled)));
    this.listen(onStats((stats) => this.update(stats)));
    this.listen(onMonitorError(() => setText(this.footerInfo, t.monitorError)));
    this.listen(onUpdateAvailable((version) => this.showUpdate(version)));
    this.listen(onUpdateProgress((percent) => this.settingsPanel.setUpdateProgress(percent)));
    void getUpdate().then((version) => version && this.showUpdate(version));
    void getAutostart().then((enabled) => this.settingsPanel.setAutostart(enabled));
    const latest = await getLatestStats();
    if (latest && !this.stats) this.update(latest);
  }

  private showUpdate(version: string): void {
    this.settingsPanel.setUpdate(version);
    (this.mini ? this.modeButton : this.settingsButton).classList.add("has-update");
    this.settingsButton.title = `${t.settings} · ${t.updateAvailable(version)}`;
    this.settingsButton.setAttribute("aria-label", this.settingsButton.title);
    this.scheduleFit();
  }

  /** Dinleyiciyi arayüz yeniden kurulana kadar açık tutar. */
  private listen(subscription: Promise<() => void>): void {
    void subscription.then((stop) => {
      if (this.closed.signal.aborted) stop();
      else this.closed.signal.addEventListener("abort", stop);
    });
  }

  /** Dil ya da gösterilen kartlar değişince arayüzü baştan kurar; görünüm ve geçmiş korunur. */
  private rebuild(): void {
    this.closed.abort();
    const view = {
      page: this.current,
      history: this.history,
      stats: this.stats,
      settingsScroll: this.settingsPanel.isOpen ? this.settingsPanel.scroll : null,
    };
    void new App(this.root, this.settings).start(view);
  }

  private render(): void {
    const modeLabel = this.settings.mini ? t.fullMode : t.miniMode;
    this.modeButton.innerHTML = this.settings.mini ? EXPAND_ICON : COLLAPSE_ICON;
    this.modeButton.title = modeLabel;
    this.modeButton.setAttribute("aria-label", modeLabel);
    this.modeButton.addEventListener("click", () => this.toggleMini());
    if (this.settings.mini) {
      this.mini = new MiniStrip(this.settings.cards, this.modeButton);
      this.root.replaceChildren(h("div", { class: "widget is-mini" }, [this.mini.el]));
      return;
    }
    const nav = h("nav", { class: "nav", attrs: { "aria-label": t.nav.label } });
    const cards = this.settings.cards.map((id) => CARDS[id](() => this.navigate(id)));
    this.pages.set("overview", {
      el: h(
        "section",
        { class: "overview" },
        cards.map((card) => card.el),
      ),
      update: (stats, history) => cards.forEach((card) => card.update(stats, history)),
    });
    for (const id of this.settings.cards) this.pages.set(id, DETAIL_PAGES[id]());

    nav.classList.toggle("is-dense", this.pages.size > 5);
    for (const id of this.pages.keys()) {
      const button = h("button", { class: "nav-btn", text: t.nav[id], attrs: { type: "button" } });
      button.addEventListener("click", () => this.navigate(id));
      this.navButtons.set(id, button);
      nav.append(button);
    }

    this.settingsButton.innerHTML = GEAR_ICON;
    this.settingsButton.addEventListener("click", () => this.toggleSettings(true));

    // Sürüklenebilir alanlar "drag-area" sınıfıyla işaretlenir; kilit kapalıyken
    // applyLock() bunlara Tauri'nin data-tauri-drag-region özniteliğini ekler, açıkken kaldırır.
    const widget = h("div", { class: "widget" }, [
      (this.topbar = h("header", { class: "topbar drag-area" }, [
        nav,
        h("span", { class: "grip drag-area", attrs: { title: t.drag } }),
      ])),
      (this.main = h(
        "main",
        { class: "pages" },
        [...this.pages.values()].map((page) => page.el),
      )),
      (this.bottombar = h("footer", { class: "bottombar drag-area" }, [
        this.footerInfo,
        this.modeButton,
        this.settingsButton,
      ])),
      this.settingsPanel.el,
    ]);

    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key !== "Escape") return;
        if (this.settingsPanel.isOpen) this.toggleSettings(false);
        else this.navigate("overview");
      },
      { signal: this.closed.signal },
    );

    this.root.replaceChildren(widget);
  }

  /** Konum kilitliyken sürükleme alanları devre dışı kalır ve tutamaç gizlenir. */
  private applyLock(locked: boolean): void {
    for (const el of this.root.querySelectorAll(".drag-area")) {
      if (locked) el.removeAttribute("data-tauri-drag-region");
      else el.setAttribute("data-tauri-drag-region", "");
    }
    this.root.querySelector(".widget")?.classList.toggle("is-locked", locked);
  }

  private navigate(id: PageId): void {
    this.current = id;
    for (const [pageId, { el }] of this.pages) el.hidden = pageId !== id;
    for (const [pageId, button] of this.navButtons) {
      button.classList.toggle("is-active", pageId === id);
      button.setAttribute("aria-current", pageId === id ? "page" : "false");
    }
    const page = this.pages.get(id);
    if (page) page.el.scrollTop = 0;
    void watchProcesses(!this.mini && (id === "cpu" || id === "memory"));
    if (this.stats) this.updatePage(this.stats);
    this.scheduleFit();
  }

  private toggleSettings(open: boolean): void {
    // Panel açıkken arkasında kalan düğmelere klavyeyle ulaşılamaz
    for (const el of [this.topbar, this.main, this.bottombar]) el.inert = open;
    if (open) {
      this.settingsPanel.open();
      this.scheduleFit();
    } else {
      this.settingsPanel.close();
      this.settingsButton.focus({ preventScroll: true });
      // Panel aşağı kayarken pencere küçülürse panel kesik görünür; animasyon bitince küçült
      window.setTimeout(() => this.scheduleFit(), SETTINGS_ANIMATION_MS);
    }
  }

  /** Bir sonraki karede pencere yüksekliğini içeriğe uydurur (aynı karede birden çok istek birleşir). */
  private scheduleFit(): void {
    if (this.fitQueued) return;
    this.fitQueued = true;
    requestAnimationFrame(() => {
      this.fitQueued = false;
      void this.fitWindow();
    });
  }

  /**
   * Pencereyi görünen sayfanın içeriği kadar uzatır ya da kısaltır; böylece
   * widget'ta boş alan kalmaz. Ayarlar açıkken panelin tamamı sığacak kadar uzar.
   */
  private async fitWindow(): Promise<void> {
    if (this.mini) return this.resize(this.mini.el.offsetWidth, this.mini.el.offsetHeight);
    const page = this.pages.get(this.current);
    if (!page) return;
    const content =
      this.topbar.offsetHeight +
      Math.min(page.el.scrollHeight, MAX_PAGE_HEIGHT) +
      this.bottombar.offsetHeight;
    const height = this.settingsPanel.isOpen
      ? Math.max(content, this.settingsPanel.el.offsetHeight)
      : content;
    await this.resize(FULL_WIDTH, height);
  }

  private async resize(width: number, height: number): Promise<void> {
    const size = `${Math.ceil(width)}x${Math.ceil(height)}`;
    if (size === this.windowSize) return;
    this.windowSize = size;
    await fitWindow(Math.ceil(width), Math.ceil(height));
  }

  private update(stats: SystemStats): void {
    this.stats = stats;
    this.history.push(stats);
    this.updatePage(stats);
    setText(this.footerInfo, shortCpuName(stats.cpu_info.brand));
    // Detay sayfalarında liste uzunluğu değişebilir (ör. disk takıldığında)
    this.scheduleFit();
  }

  /** Sadece görünen sayfa güncellenir; diğerleri açıldıklarında son veriyle dolar. */
  private updatePage(stats: SystemStats): void {
    if (this.mini) this.mini.update(stats);
    else this.pages.get(this.current)?.update(stats, this.history);
  }

  private toggleMini(): void {
    this.settings = { ...this.settings, mini: !this.settings.mini };
    void this.save();
  }

  /** Kaydırıcı sürüklenirken her adımda diske yazmamak için kısa süre bekler. */
  private scheduleSave(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.save(), 150);
  }

  private async save(): Promise<void> {
    const { settings } = this;
    const applied = await saveSettings(settings);
    // Bu arada başka bir ayar değiştiyse onun kaydı arayüzü yeniler
    if (this.settings !== settings) return;
    if (applied.locale === locale && this.shown === describeLayout(settings)) return;
    setLocale(applied.locale);
    this.rebuild();
  }

  private updateSettings(settings: Settings): void {
    const previous = this.settings;
    this.settings = settings;
    applyAppearance(settings);
    this.scheduleSave();
    if (settings.positionLocked !== previous.positionLocked) this.applyLock(settings.positionLocked);
  }
}

/** Değiştiğinde arayüzün baştan kurulması gereken ayarlar */
function describeLayout({ mini, cards }: Settings): string {
  return JSON.stringify([mini, cards]);
}

/** "Intel(R) Core(TM) Ultra 7 255H" → "Intel Core Ultra 7 255H" */
function shortCpuName(brand: string): string {
  return brand
    .replace(/\((R|TM)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}
