//! Widget penceresinin boyutu ve konumu.
//!
//! Yükseklik görünen içeriğe göre değişir (arayüz `fit_window` komutunu çağırır).
//! Kullanıcının bıraktığı yer ayrıca saklanır: pencere ekrandan taşmasın diye
//! geçici olarak kaydırılsa bile, yer açılınca eski konumuna döner.

use std::{
    ptr,
    sync::{
        Mutex, OnceLock,
        atomic::{AtomicBool, AtomicIsize, Ordering},
    },
    thread,
    time::Duration,
};

use tauri::{AppHandle, Manager, Monitor, WebviewWindow, WebviewWindowBuilder};
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, WPARAM},
    UI::{
        Shell::{DefSubclassProc, SetWindowSubclass},
        WindowsAndMessaging::{
            GWL_EXSTYLE, IsWindowVisible, SPI_SETWORKAREA, STYLESTRUCT, SWP_NOACTIVATE,
            SWP_NOZORDER, SetWindowPos, WINDOWPOS, WM_DISPLAYCHANGE, WM_DPICHANGED,
            WM_ENTERSIZEMOVE, WM_EXITSIZEMOVE, WM_HOTKEY, WM_SETTINGCHANGE, WM_STYLECHANGING,
            WM_WINDOWPOSCHANGING, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
        },
    },
};

use crate::{
    services::{desktop_service, settings_service::SettingsStore, shortcut_service},
    utils::{
        placement::{WorkArea, place},
        window_effects,
    },
};

pub const WINDOW_LABEL: &str = "main";

/// Arayüzün isteyebileceği en küçük ve en büyük kenar (sayfa pikseli)
const MIN_SIDE: f64 = 20.0;
const MAX_SIDE: f64 = 1200.0;

/// Ekran değişince Windows'un kendi taşıma işlemlerinin bitmesi beklenir
const DISPLAY_SETTLE: Duration = Duration::from_millis(600);

/// İçeriğin istediği genişlik ve yükseklik (sayfa pikseli; boyut ayarı uygulanmadan önce)
pub struct ContentSize(Mutex<(f64, f64)>);

impl Default for ContentSize {
    fn default() -> Self {
        Self(Mutex::new((260.0, 220.0)))
    }
}

/// Pencere tanıtıcısı; başka iş parçacıkları ana iş parçacığını beklemeden sorgulayabilsin diye saklanır
static WIDGET: AtomicIsize = AtomicIsize::new(0);
static APP: OnceLock<AppHandle> = OnceLock::new();
static DRAGGING: AtomicBool = AtomicBool::new(false);
static DRAG_START: Mutex<Option<(i32, i32)>> = Mutex::new(None);

/// Pencereyi oluşturur ve mesajlarını dinlemeye başlar. Arayüz açılır açılmaz komut
/// çağırabildiği için ayarlar bundan önce yüklenmiş olmalıdır. Ana iş parçacığında çağrılmalıdır.
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let _ = APP.set(app.clone());
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|config| config.label == WINDOW_LABEL)
        .expect("tauri.conf.json içinde main penceresi olmalı");
    let window = WebviewWindowBuilder::from_config(app, config)?.build()?;

    let hwnd = window.hwnd()?.0;
    WIDGET.store(hwnd as isize, Ordering::Relaxed);
    unsafe { SetWindowSubclass(hwnd, Some(window_proc), 1, 0) };
    hide_from_alt_tab(hwnd);
    window_effects::round_corners(&window)
}

pub fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(WINDOW_LABEL)
}

pub(super) fn handle() -> HWND {
    WIDGET.load(Ordering::Relaxed) as HWND
}

pub fn is_visible() -> bool {
    unsafe { IsWindowVisible(handle()) != 0 }
}

/// İçeriğin boyutu değişince pencereyi buna uydurur.
pub fn fit(app: &AppHandle, width: f64, height: f64) {
    if !width.is_finite() || !height.is_finite() {
        return;
    }
    if let Ok(mut current) = app.state::<ContentSize>().0.lock() {
        *current = (
            width.clamp(MIN_SIDE, MAX_SIDE),
            height.clamp(MIN_SIDE, MAX_SIDE),
        );
    }
    apply(app);
}

/// Boyut ayarını uygular: sayfa yakınlaştırılır, pencere aynı oranda büyür.
pub fn apply_size(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = main_window(app) {
        window.set_zoom(zoom(app))?;
        apply(app);
    }
    Ok(())
}

fn zoom(app: &AppHandle) -> f64 {
    app.state::<SettingsStore>().settings().size as f64 / 100.0
}

/// Kayıtlı konumu siler ve widget'ı ana ekranın sağ üstüne koyar.
pub fn reset_position(app: &AppHandle) {
    save_position(app, None);
    apply(app);
}

/// Boyutu ve konumu tek seferde uygular (ayrı ayrı uygulanırsa pencere titrer).
fn apply(app: &AppHandle) {
    let app = app.clone();
    let _ = app.clone().run_on_main_thread(move || {
        if DRAGGING.load(Ordering::Relaxed) {
            return;
        }
        if let Err(err) = try_apply(&app) {
            log::error!("pencere yerleştirilemedi: {err}");
        }
    });
}

fn try_apply(app: &AppHandle) -> tauri::Result<()> {
    let Some(window) = main_window(app) else {
        return Ok(());
    };
    let (width, height) = app
        .state::<ContentSize>()
        .0
        .lock()
        .map_or((MIN_SIDE, MIN_SIDE), |size| *size);
    let zoom = zoom(app);
    let anchor = app.state::<SettingsStore>().position();
    let Some(rect) = place(anchor, (width * zoom, height * zoom), &work_areas(&window)?) else {
        return Ok(());
    };

    // Pencerenin görünmeyen kenarlıkları vardır; hesap görünen alan üzerinden yapılır
    let (outer, inner) = (window.outer_position()?, window.inner_position()?);
    let (outer_size, inner_size) = (window.outer_size()?, window.inner_size()?);
    unsafe {
        SetWindowPos(
            window.hwnd()?.0,
            ptr::null_mut(),
            rect.x - (inner.x - outer.x),
            rect.y - (inner.y - outer.y),
            rect.width + outer_size.width as i32 - inner_size.width as i32,
            rect.height + outer_size.height as i32 - inner_size.height as i32,
            SWP_NOZORDER | SWP_NOACTIVATE,
        );
    }
    Ok(())
}

/// Bağlı ekranların kullanılabilir alanları; ana ekran ilk sıradadır.
fn work_areas(window: &WebviewWindow) -> tauri::Result<Vec<WorkArea>> {
    let to_area = |monitor: &Monitor| {
        let area = monitor.work_area();
        WorkArea {
            x: area.position.x,
            y: area.position.y,
            width: area.size.width as i32,
            height: area.size.height as i32,
            scale: monitor.scale_factor(),
        }
    };
    let mut areas: Vec<WorkArea> = window.available_monitors()?.iter().map(to_area).collect();
    if let Some(primary) = window.primary_monitor()?.as_ref().map(to_area) {
        areas.sort_by_key(|area| *area != primary);
    }
    Ok(areas)
}

fn save_position(app: &AppHandle, position: Option<(i32, i32)>) {
    if let Err(err) = app.state::<SettingsStore>().set_position(position) {
        log::error!("konum kaydedilemedi: {err}");
    }
}

fn visible_position(app: &AppHandle) -> Option<(i32, i32)> {
    let position = main_window(app)?.inner_position().ok()?;
    Some((position.x, position.y))
}

fn drag_started() {
    DRAGGING.store(true, Ordering::Relaxed);
    if let (Some(app), Ok(mut start)) = (APP.get(), DRAG_START.lock()) {
        *start = visible_position(app);
    }
}

fn drag_finished() {
    DRAGGING.store(false, Ordering::Relaxed);
    let Some(app) = APP.get() else { return };
    let start = DRAG_START.lock().ok().and_then(|mut start| start.take());
    let end = visible_position(app);
    // Kenara yalnızca tıklandıysa konum değişmemiştir; geçici olarak kaydırılmış
    // yer kullanıcının seçtiği yer sanılmamalı
    if end.is_some() && end != start {
        save_position(app, end);
        apply(app);
    }
}

fn display_changed() {
    let Some(app) = APP.get() else { return };
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(DISPLAY_SETTLE);
        apply(&app);
    });
}

fn hide_from_alt_tab(hwnd: HWND) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetWindowLongPtrW};
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        // Asıl değişikliği window_proc içindeki WM_STYLECHANGING yapar
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style);
    }
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _data: usize,
) -> LRESULT {
    match message {
        WM_ENTERSIZEMOVE => drag_started(),
        WM_EXITSIZEMOVE => drag_finished(),
        WM_DISPLAYCHANGE | WM_DPICHANGED => display_changed(),
        WM_SETTINGCHANGE if wparam == SPI_SETWORKAREA as usize => display_changed(),
        WM_HOTKEY => {
            if let Some(app) = APP.get() {
                shortcut_service::pressed(app);
            }
        }
        // Tıklanınca da dahil, z sırasındaki yeri yalnızca desktop_service belirler
        WM_WINDOWPOSCHANGING => {
            let position = unsafe { &mut *(lparam as *mut WINDOWPOS) };
            if position.flags & SWP_NOZORDER == 0 {
                position.hwndInsertAfter = desktop_service::insert_after(hwnd);
            }
        }
        // Tauri pencere stilini her değiştirdiğinde "araç penceresi" stili korunur;
        // böylece widget Alt+Tab'da ve görev çubuğunda görünmez
        WM_STYLECHANGING if wparam as i32 == GWL_EXSTYLE => {
            let style = unsafe { &mut *(lparam as *mut STYLESTRUCT) };
            style.styleNew = (style.styleNew & !WS_EX_APPWINDOW) | WS_EX_TOOLWINDOW;
        }
        _ => {}
    }
    unsafe { DefSubclassProc(hwnd, message, wparam, lparam) }
}
