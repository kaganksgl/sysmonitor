import {
  availableMonitors,
  getCurrentWindow,
  LogicalSize,
  PhysicalPosition,
  primaryMonitor,
} from "@tauri-apps/api/window";

const STORAGE_KEY = "sysmonitor.position";
/** Varsayılan konumda ekran kenarına bırakılan boşluk (mantıksal piksel) */
const EDGE_MARGIN = 24;

/**
 * Widget'ı son bırakıldığı yere koyar. Kayıtlı konum yoksa ya da o konum artık
 * hiçbir ekranın içinde değilse (ekran çıkarılmışsa) ana ekranın sağ üstüne yerleştirir.
 */
export async function restorePosition(): Promise<void> {
  const win = getCurrentWindow();
  const saved = readSaved();
  await placeWindow(win, saved);
}

/** Kayıtlı konumu siler ve widget'ı ana ekranın sağ üstüne geri koyar. */
export async function resetPosition(): Promise<void> {
  localStorage.removeItem(STORAGE_KEY);
  await placeWindow(getCurrentWindow(), null);
}

async function placeWindow(
  win: ReturnType<typeof getCurrentWindow>,
  saved: { x: number; y: number } | null,
): Promise<void> {
  if (saved) {
    const monitors = await availableMonitors();
    const visible = monitors.some((m) => {
      const { position, size } = m.workArea;
      return (
        saved.x >= position.x &&
        saved.y >= position.y &&
        saved.x < position.x + size.width &&
        saved.y < position.y + size.height
      );
    });
    if (visible) {
      await win.setPosition(new PhysicalPosition(saved.x, saved.y));
      return;
    }
  }

  const monitor = await primaryMonitor();
  if (!monitor) return;
  const { position, size } = monitor.workArea;
  const windowSize = await win.outerSize();
  const margin = Math.round(EDGE_MARGIN * monitor.scaleFactor);
  await win.setPosition(
    new PhysicalPosition(
      position.x + size.width - windowSize.width - margin,
      position.y + margin,
    ),
  );
}

/** Widget sürüklendikçe yeni konumu kaydeder. */
export async function trackPosition(): Promise<void> {
  let timer: number | undefined;
  await getCurrentWindow().onMoved(({ payload }) => {
    // Sürükleme sırasında çok sayıda olay gelir; yalnızca durunca kaydet
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ x: payload.x, y: payload.y }));
    }, 300);
  });
}

/** Genişliği koruyarak pencere yüksekliğini (mantıksal piksel) ayarlar. */
export async function setWindowHeight(height: number): Promise<void> {
  const win = getCurrentWindow();
  const scale = await win.scaleFactor();
  const { width } = (await win.innerSize()).toLogical(scale);
  await win.setSize(new LogicalSize(width, Math.ceil(height)));
}

export function showWindow(): Promise<void> {
  return getCurrentWindow().show();
}

function readSaved(): { x: number; y: number } | null {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) return value;
  } catch {
    /* bozuk kayıt: varsayılan konum kullanılır */
  }
  return null;
}
