// Rust tarafındaki `SystemStats` yapısının karşılıkları (src-tauri/src/models, src-tauri/src/monitoring).
// Miktarlar bayt, hızlar bayt/saniye, yüzdeler 0–100 aralığındadır.

export interface CpuInfo {
  brand: string;
  vendor_id: string;
  architecture: string;
  core_count: number;
}

export interface CoreStats {
  /** 1'den başlayan çekirdek numarası */
  index: number;
  usage: number;
  /** MHz */
  frequency: number;
}

export interface CpuStats {
  global_usage: number;
  /** MHz */
  average_frequency: number;
  cores: CoreStats[];
}

export interface MemoryStats {
  total_ram: number;
  used_ram: number;
  available_ram: number;
  ram_usage: number;
  total_swap: number;
  used_swap: number;
  free_swap: number;
  swap_usage: number;
}

export interface DiskStats {
  name: string;
  mount_point: string;
  /** Windows'un kurulu olduğu sürücü */
  is_system: boolean;
  file_system: string;
  total_space: number;
  used_space: number;
  available_space: number;
  usage: number;
  read_speed: number;
  write_speed: number;
}

export type InterfaceType =
  | "Wireless"
  | "Wired"
  | "Cellular"
  | "Virtual"
  | "Bluetooth"
  | "Unknown";

export interface InterfaceStats {
  name: string;
  interface_type: InterfaceType;
  /** İnternet trafiğinin geçtiği arayüz */
  is_default: boolean;
  download_speed: number;
  upload_speed: number;
  total_received: number;
  total_transmitted: number;
}

/** Aynı ada sahip süreçlerin toplamı */
export interface ProcessStats {
  name: string;
  count: number;
  /** Bütün işlemciye göre yüzde */
  cpu: number;
  memory: number;
}

export interface TopProcesses {
  by_cpu: ProcessStats[];
  by_memory: ProcessStats[];
}

export interface GpuStats {
  name: string;
  usage: number;
  /** Kartın kendi belleği */
  dedicated_used: number;
  dedicated_total: number;
  /** Sistem RAM'inden kullandığı */
  shared_used: number;
  shared_total: number;
}

export interface BatteryStats {
  percent: number;
  charging: boolean;
  plugged_in: boolean;
  remaining_secs: number | null;
}

export interface SystemStats {
  cpu_info: CpuInfo;
  cpu: CpuStats;
  memory: MemoryStats;
  disks: DiskStats[];  networks: InterfaceStats[];
  /** GPU kartı kapalıyken ölçülmez ve boştur */
  gpus: GpuStats[];
  battery: BatteryStats | null;
  uptime_secs: number;
  /** Yalnızca `watchProcesses(true)` iken gelir */
  processes: TopProcesses | null;
}

export type BlurLevel = "off" | "light" | "strong";
