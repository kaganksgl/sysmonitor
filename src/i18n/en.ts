import type { BlurLevel, InterfaceType } from "../types/system";
import type { ThemeId } from "../services/themes";
import type { ShortcutError } from "../services/shortcut";
import type { CardId, LanguageSetting } from "../services/settings";

const blurLevels: Record<BlurLevel, string> = { off: "Off", light: "Light", strong: "Strong" };

const languages: Record<LanguageSetting, string> = { auto: "Auto", tr: "Türkçe", en: "English" };

const interfaceTypes: Record<InterfaceType, string> = {
  Wireless: "Wireless",
  Wired: "Wired",
  Cellular: "Cellular",
  Virtual: "Virtual",
  Bluetooth: "Bluetooth",
  Unknown: "Unknown",
};

const themes: Record<ThemeId, string> = {
  snow: "Snow",
  rose: "Rose",
  lavender: "Lavender",
  sky: "Sky",
  mint: "Mint",
  sage: "Sage",
  lemon: "Lemon",
  peach: "Peach",
  sand: "Sand",
  night: "Night",
  cyber: "Cyber",
  matrix: "Matrix",
  ocean: "Ocean",
  ember: "Ember",
  gold: "Gold",
  carbon: "Carbon",
  custom: "My colours",
};

const cardNames: Record<CardId, string> = {
  cpu: "CPU",
  memory: "RAM",
  disk: "Disk",
  network: "Network",
  gpu: "GPU",
  battery: "Battery",
};

const shortcutErrors: Record<ShortcutError, string> = {
  invalid: "Hold at least two of Ctrl, Alt and Shift. Click to try again.",
  types: "Those keys type a character on your keyboard. Click to try others.",
  taken: "Another program uses those keys. Click to try others.",
  storage: "The shortcut could not be saved.",
};

export const en = {
  nav: {
    label: "Pages",
    overview: "All",
    cpu: "CPU",
    memory: "RAM",
    disk: "Disk",
    network: "Net",
    gpu: "GPU",
    battery: "Power",
  },
  drag: "Drag to move",
  miniMode: "Mini mode",
  fullMode: "Back to full size",
  cardHint: (name: string) => `${name} details`,
  monitorError: "System data can't be read. Trying again…",

  average: (value: string) => `${value} avg`,
  free: (value: string) => `${value} free`,

  usage: "Total usage",
  averageFrequency: "Average frequency",
  brand: "Model",
  vendor: "Vendor",
  architecture: "Architecture",
  coreCount: "Cores",
  logicalCores: (count: number) => `${count} logical`,
  cores: "Cores",
  topCpu: "Most CPU",
  topMemory: "Most memory",

  swap: "Swap",
  total: "Total",
  used: "Used",
  available: "Available",
  freeSpace: "Free",

  localDisk: "Local Disk",
  fileSystem: "File system",
  read: "Read",
  write: "Write",

  download: "Download",
  upload: "Upload",
  dedicatedMemory: "Dedicated memory",
  sharedMemory: "Shared memory",
  noGpu: "No graphics card found",

  charging: "Charging",
  pluggedIn: "Plugged in",
  onBattery: "On battery",
  noBattery: "No battery",
  batteryState: "Status",
  batteryRemaining: "Time left",
  uptime: "Running for",
  duration: { day: "d", hour: "h", minute: "min" },

  received: "Total received",
  sent: "Total sent",
  interfaceTypes,
  noConnection: "No connection",

  secondsAgo: (value: number) => (value === 0 ? "now" : `${value} s ago`),

  settings: "Settings",
  done: "Done",
  transparency: "Transparency",
  blur: "Blur",
  blurLevels,
  size: "Size",
  theme: "Colour theme",
  customColors: { background: "Background", accent: "Accent 1", accent2: "Accent 2" },
  colorProblems: {
    text: "Text is hard to read on this background. Try a darker or lighter one.",
    accent: "An accent is too close to the background. Bars and graphs are hard to see.",
  },
  cards: "Cards",
  cardNames,
  themes,
  refreshRate: "Refresh every",
  seconds: (value: number) => `${value} s`,
  language: "Language",
  languages,
  lockPosition: "Lock position",
  alwaysOnTop: "Always on top",
  alwaysOnTopHint: "Stays above other windows. Some full-screen games still cover it.",
  shortcut: "Shortcut",
  shortcutHint: "Brings the widget to the front from anywhere; press again to put it away.",
  shortcutNone: "Not set",
  shortcutPress: "Press keys…",
  shortcutHelp: "Two of Ctrl, Alt and Shift with a letter, number or F key. Esc cancels, Delete removes.",
  shortcutErrors,
  alerts: "High usage alerts",
  alertsHint: "Notifies you when CPU stays above 85%, RAM above 90% or the system drive above 95%.",
  autostart: "Start with Windows",
  checkUpdates: "Look for new versions",
  checkUpdatesHint: "Asks GitHub once a day. Installs only when you click.",
  updateAvailable: (version: string) => `Version ${version} is available`,
  installUpdate: (version: string) => `Update to ${version}`,
  downloading: (percent: string) => `Downloading… ${percent}`,
  installing: "Installing, the widget will restart…",
  updateFailed: "Update failed. Open the download page",
  about: "About",
  links: { project: "Project page", releases: "Releases", logs: "Log files" },
  quit: "Quit widget",
};

export type Texts = typeof en;
