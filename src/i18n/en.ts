import type { BlurLevel, InterfaceType } from "../types/system";
import type { ThemeId } from "../services/themes";
import type { LanguageSetting } from "../services/settings";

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
};

export const en = {
  nav: { label: "Pages", overview: "All", cpu: "CPU", memory: "RAM", disk: "Disk", network: "Net" },
  drag: "Drag to move",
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
  theme: "Colour theme",
  themes,
  refreshRate: "Refresh every",
  seconds: (value: number) => `${value} s`,
  language: "Language",
  languages,
  lockPosition: "Lock position",
  autostart: "Start with Windows",
  quit: "Quit widget",
};

export type Texts = typeof en;
