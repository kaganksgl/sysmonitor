import { CpuMonitor } from "./components/CpuMonitor";
import { DiskMonitor } from "./components/DiskMonitor";
import { MemoryMonitor } from "./components/MemoryMonitor";
import { NetworkMonitor, primaryInterface } from "./components/NetworkMonitor";
import { SettingsPanel } from "./components/SettingsPanel";
import { StatCard } from "./components/StatCard";
import { applyAppearance, loadSettings, saveSettings, type Settings } from "./services/settings";
import {
  getAutostart,
  getLatestStats,
  onAutostartChanged,
  onResetPosition,
  onStats,
  quitApp,
  setAutostart,
  setBlur,
  setRefreshInterval,
} from "./services/system";
import { resetPosition, restorePosition, setWindowHeight, showWindow, trackPosition } from "./services/window";
import type { SystemStats } from "./types/system";
import { h, setText } from "./utils/dom";
import { formatBytes, formatFrequency, formatPercent, formatSpeed } from "./utils/format";

type PageId = "overview" | "cpu" | "memory" | "disk" | "network";

interface DetailPage {
  el: HTMLElement;
  update(stats: SystemStats): void;
}

const NAV: { id: PageId; label: string }[] = [
  { id: "overview", label: "Genel" },
  { id: "cpu", label: "CPU" },
  { id: "memory", label: "RAM" },
  { id: "disk", label: "Disk" },
  { id: "network", label: "Ağ" },
];

/** Uzun detay sayfaları (ör. 16 çekirdekli CPU listesi) bu yükseklikten sonra kaydırılır */
const MAX_PAGE_HEIGHT = 300;

/** components.css'teki .settings geçiş süresiyle aynı olmalı */
const SETTINGS_ANIMATION_MS = 230;

const GEAR_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z"/></svg>`;

export class App {
  private settings: Settings = loadSettings();
  private stats: SystemStats | null = null;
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
    cpu: new StatCard("CPU", () => this.navigate("cpu")),
    memory: new StatCard("RAM", () => this.navigate("memory")),
    disk: new StatCard("Disk", () => this.navigate("disk")),
    network: new StatCard("Ağ", () => this.navigate("network"), { bar: false }),
  };

  private footerInfo = h("span", { class: "footer-info drag-area" });
  private settingsPanel: SettingsPanel;
  private topbar!: HTMLElement;
  private bottombar!: HTMLElement;
  private windowHeight = 0;
  private fitQueued = false;

  constructor(private root: HTMLElement) {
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

  async start(): Promise<void> {
    applyAppearance(this.settings);
    this.render();
    this.applyLock(this.settings.positionLocked);
    this.navigate("overview");
    void setRefreshInterval(this.settings.refreshInterval);

    // Pencere görünmeden önce boyut, efekt ve konum ayarlanır, böylece açılışta zıplama olmaz
    await this.fitWindow().catch(() => undefined);
    await Promise.allSettled([setBlur(this.settings.blur), restorePosition()]);
    await showWindow();
    void trackPosition();

    // Tepsi menüsünden gelen istekler
    void onResetPosition(() => void resetPosition());
    void onAutostartChanged((enabled) => this.settingsPanel.setAutostart(enabled));
    void getAutostart().then((enabled) => this.settingsPanel.setAutostart(enabled));

    await onStats((stats) => this.update(stats));
    const latest = await getLatestStats();
    if (latest && !this.stats) this.update(latest);
  }

  private render(): void {
    const nav = h("nav", { class: "nav", attrs: { "aria-label": "Sayfalar" } });
    for (const item of NAV) {
      const button = h("button", { class: "nav-btn", text: item.label, attrs: { type: "button" } });
      button.addEventListener("click", () => this.navigate(item.id));
      this.navButtons.set(item.id, button);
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

    const settingsButton = h("button", {
      class: "icon-btn",
      attrs: { type: "button", title: "Ayarlar", "aria-label": "Ayarlar" },
    });
    settingsButton.innerHTML = GEAR_ICON;
    settingsButton.addEventListener("click", () => this.toggleSettings(!this.settingsPanel.isOpen));

    // Sürüklenebilir alanlar "drag-area" sınıfıyla işaretlenir; kilit kapalıyken
    // applyLock() bunlara Tauri'nin data-tauri-drag-region özniteliğini ekler, açıkken kaldırır.
    const widget = h("div", { class: "widget" }, [
      (this.topbar = h("header", { class: "topbar drag-area" }, [
        nav,
        h("span", { class: "grip drag-area", attrs: { title: "Sürükle" } }),
      ])),
      h("main", { class: "pages" }, [...this.pages.values()]),
      (this.bottombar = h("footer", { class: "bottombar drag-area" }, [
        this.footerInfo,
        settingsButton,
      ])),
      this.settingsPanel.el,
    ]);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.settingsPanel.isOpen ? this.toggleSettings(false) : this.navigate("overview");
    });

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
    if (this.stats) this.updatePage(this.stats);
    this.scheduleFit();
  }

  private toggleSettings(open: boolean): void {
    if (open) {
      this.settingsPanel.open();
      this.scheduleFit();
    } else {
      this.settingsPanel.close();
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
    await setWindowHeight(height);
  }

  private update(stats: SystemStats): void {
    this.stats = stats;
    this.updatePage(stats);
    setText(this.footerInfo, shortCpuName(stats.cpu_info.brand));
    // Detay sayfalarında liste uzunluğu değişebilir (ör. disk takıldığında)
    this.scheduleFit();
  }

  /** Sadece görünen sayfa güncellenir; diğerleri açıldıklarında son veriyle dolar. */
  private updatePage(stats: SystemStats): void {
    if (this.current === "overview") this.updateOverview(stats);
    else this.details[this.current].update(stats);
  }

  private updateOverview({ cpu, memory, disks, networks }: SystemStats): void {
    this.cards.cpu.update(
      formatPercent(cpu.global_usage),
      `${formatFrequency(cpu.average_frequency)} ort.`,
      cpu.global_usage,
    );

    this.cards.memory.update(
      formatPercent(memory.ram_usage),
      `${formatBytes(memory.used_ram)} / ${formatBytes(memory.total_ram)}`,
      memory.ram_usage,
    );

    const disk = disks.find((d) => d.mount_point.startsWith("C:")) ?? disks[0];
    if (disk) {
      this.cards.disk.update(
        formatPercent(disk.usage),
        `${disk.mount_point.replace(/\\$/, "")} · ${formatBytes(disk.available_space)} boş`,
        disk.usage,
      );
    }

    const net = primaryInterface(networks);
    if (net) {
      this.cards.network.update(`↓ ${formatSpeed(net.download_speed)}`, `↑ ${formatSpeed(net.upload_speed)} · ${net.name}`);
    }
  }

  private updateSettings(settings: Settings): void {
    const previous = this.settings;
    this.settings = settings;
    applyAppearance(settings);
    saveSettings(settings);
    if (settings.blur !== previous.blur) void setBlur(settings.blur);
    if (settings.refreshInterval !== previous.refreshInterval) void setRefreshInterval(settings.refreshInterval);
    if (settings.positionLocked !== previous.positionLocked) this.applyLock(settings.positionLocked);
  }
}

/** "Intel(R) Core(TM) Ultra 7 255H" → "Intel Core Ultra 7 255H" */
function shortCpuName(brand: string): string {
  return brand.replace(/\((R|TM)\)/gi, "").replace(/\s+/g, " ").trim();
}
