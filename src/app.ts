import { CpuMonitor } from "./components/CpuMonitor";
import { DiskMonitor } from "./components/DiskMonitor";
import { MemoryMonitor } from "./components/MemoryMonitor";
import { NetworkMonitor } from "./components/NetworkMonitor";
import { MIN_SPEED_SCALE } from "./components/parts";
import { SettingsPanel } from "./components/SettingsPanel";
import { StatCard } from "./components/StatCard";
import { locale, setLocale, t } from "./i18n";
import { History } from "./services/history";
import { applyAppearance, saveSettings, type Settings } from "./services/settings";
import {
  getAutostart,
  getLatestStats,
  onAutostartChanged,
  onMonitorError,
  onStats,
  quitApp,
  setAutostart,
  watchProcesses,
} from "./services/system";
import { fitWindowHeight, showWidget } from "./services/window";
import type { SystemStats } from "./types/system";
import { h, setText } from "./utils/dom";
import { formatBytes, formatFrequency, formatPercent, formatSpeed } from "./utils/format";

type PageId = "overview" | "cpu" | "memory" | "disk" | "network";

interface DetailPage {
  el: HTMLElement;
  update(stats: SystemStats, history: History): void;
}

const PAGES: PageId[] = ["overview", "cpu", "memory", "disk", "network"];

/** Uzun detay sayfaları (ör. 16 çekirdekli CPU listesi) bu yükseklikten sonra kaydırılır */
const MAX_PAGE_HEIGHT = 300;

/** components.css'teki .settings geçiş süresiyle aynı olmalı */
const SETTINGS_ANIMATION_MS = 230;

const GEAR_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z"/></svg>`;

/** Arayüz baştan kurulurken (dil değişince) korunan görünüm */
interface ViewState {
  page: PageId;
  settingsScroll: number | null;
  history: History;
}

export class App {
  private stats: SystemStats | null = null;
  private history = new History();
  private current: PageId = "overview";

  private navButtons = new Map<PageId, HTMLButtonElement>();
  private pages = new Map<PageId, HTMLElement>();
  private details: Record<Exclude<PageId, "overview">, DetailPage> = {
    cpu: new CpuMonitor(),
    memory: new MemoryMonitor(),
    disk: new DiskMonitor(),
    network: new NetworkMonitor(),
  };

  private cards = {
    cpu: new StatCard(t.nav.cpu, () => this.navigate("cpu"), { max: 100 }),
    memory: new StatCard(t.nav.memory, () => this.navigate("memory"), { max: 100 }),
    disk: new StatCard(t.nav.disk, () => this.navigate("disk")),
    network: new StatCard(t.nav.network, () => this.navigate("network"), { bar: false, minScale: MIN_SPEED_SCALE }),
  };

  private footerInfo = h("span", { class: "footer-info drag-area", attrs: { role: "status" } });
  private settingsButton = h("button", {
    class: "icon-btn",
    attrs: { type: "button", title: t.settings, "aria-label": t.settings },
  });
  private settingsPanel: SettingsPanel;
  private topbar!: HTMLElement;
  private main!: HTMLElement;
  private bottombar!: HTMLElement;
  private windowHeight = 0;
  private fitQueued = false;
  private saveTimer: number | undefined;
  private closed = new AbortController();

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
    if (view) this.history = view.history;
    applyAppearance(this.settings);
    this.render();
    this.applyLock(this.settings.positionLocked);
    this.navigate(view?.page ?? "overview");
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
    void getAutostart().then((enabled) => this.settingsPanel.setAutostart(enabled));
    const latest = await getLatestStats();
    if (latest && !this.stats) this.update(latest);
  }

  /** Dinleyiciyi arayüz yeniden kurulana kadar açık tutar. */
  private listen(subscription: Promise<() => void>): void {
    void subscription.then((stop) => {
      if (this.closed.signal.aborted) stop();
      else this.closed.signal.addEventListener("abort", stop);
    });
  }

  /** Dil değişince bütün metinler yenilensin diye arayüzü baştan kurar. */
  private rebuild(): void {
    this.closed.abort();
    const view = {
      page: this.current,
      history: this.history,
      settingsScroll: this.settingsPanel.isOpen ? this.settingsPanel.scroll : null,
    };
    void new App(this.root, this.settings).start(view);
  }

  private render(): void {
    const nav = h("nav", { class: "nav", attrs: { "aria-label": t.nav.label } });
    for (const id of PAGES) {
      const button = h("button", { class: "nav-btn", text: t.nav[id], attrs: { type: "button" } });
      button.addEventListener("click", () => this.navigate(id));
      this.navButtons.set(id, button);
      nav.append(button);
    }

    const overview = h("section", { class: "overview" }, [
      this.cards.cpu.el,
      this.cards.memory.el,
      this.cards.disk.el,
      this.cards.network.el,
    ]);
    this.pages.set("overview", overview);
    for (const [id, page] of Object.entries(this.details)) this.pages.set(id as PageId, page.el);

    this.settingsButton.innerHTML = GEAR_ICON;
    this.settingsButton.addEventListener("click", () => this.toggleSettings(true));

    // Sürüklenebilir alanlar "drag-area" sınıfıyla işaretlenir; kilit kapalıyken
    // applyLock() bunlara Tauri'nin data-tauri-drag-region özniteliğini ekler, açıkken kaldırır.
    const widget = h("div", { class: "widget" }, [
      (this.topbar = h("header", { class: "topbar drag-area" }, [
        nav,
        h("span", { class: "grip drag-area", attrs: { title: t.drag } }),
      ])),
      (this.main = h("main", { class: "pages" }, [...this.pages.values()])),
      (this.bottombar = h("footer", { class: "bottombar drag-area" }, [
        this.footerInfo,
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
    for (const [pageId, el] of this.pages) el.hidden = pageId !== id;
    for (const [pageId, button] of this.navButtons) {
      button.classList.toggle("is-active", pageId === id);
      button.setAttribute("aria-current", pageId === id ? "page" : "false");
    }
    const page = this.pages.get(id);
    if (page) page.scrollTop = 0;
    void watchProcesses(id === "cpu" || id === "memory");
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
    const page = this.pages.get(this.current);
    if (!page) return;
    const content =
      this.topbar.offsetHeight + Math.min(page.scrollHeight, MAX_PAGE_HEIGHT) + this.bottombar.offsetHeight;
    const height = this.settingsPanel.isOpen ? Math.max(content, this.settingsPanel.el.offsetHeight) : content;
    if (Math.abs(height - this.windowHeight) < 1) return;
    this.windowHeight = height;
    await fitWindowHeight(height);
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
    if (this.current === "overview") this.updateOverview(stats);
    else this.details[this.current].update(stats, this.history);
  }

  private updateOverview({ cpu, memory, disks, networks }: SystemStats): void {
    this.cards.cpu.update(
      formatPercent(cpu.global_usage),
      t.average(formatFrequency(cpu.average_frequency)),
      this.history.get("cpu"),
      cpu.global_usage,
    );

    this.cards.memory.update(
      formatPercent(memory.ram_usage),
      `${formatBytes(memory.used_ram)} / ${formatBytes(memory.total_ram)}`,
      this.history.get("ram"),
      memory.ram_usage,
    );

    const disk = disks.find((d) => d.is_system) ?? disks[0];
    if (disk) {
      this.cards.disk.update(
        formatPercent(disk.usage),
        `${disk.mount_point.replace(/\\$/, "")} · ${t.free(formatBytes(disk.available_space))}`,
        [],
        disk.usage,
      );
    }

    const net = networks.at(0);
    if (net) {
      this.cards.network.update(
        `↓ ${formatSpeed(net.download_speed)}`,
        `↑ ${formatSpeed(net.upload_speed)} · ${net.name}`,
        this.history.get(`down:${net.name}`),
      );
    } else {
      this.cards.network.update("–", t.noConnection, []);
    }
  }

  /** Kaydırıcı sürüklenirken her adımda diske yazmamak için kısa süre bekler. */
  private scheduleSave(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.save(), 150);
  }

  private async save(): Promise<void> {
    const applied = await saveSettings(this.settings);
    if (applied.locale !== locale) {
      setLocale(applied.locale);
      this.rebuild();
    }
  }

  private updateSettings(settings: Settings): void {
    const previous = this.settings;
    this.settings = settings;
    applyAppearance(settings);
    this.scheduleSave();
    if (settings.positionLocked !== previous.positionLocked) this.applyLock(settings.positionLocked);
  }
}

/** "Intel(R) Core(TM) Ultra 7 255H" → "Intel Core Ultra 7 255H" */
function shortCpuName(brand: string): string {
  return brand.replace(/\((R|TM)\)/gi, "").replace(/\s+/g, " ").trim();
}
