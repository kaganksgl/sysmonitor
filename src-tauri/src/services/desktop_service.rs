//! Widget'ı her zaman masaüstünün hemen üstünde, diğer pencerelerin altında tutar.
//!
//! Win+D'de ("Masaüstünü göster") Windows, masaüstü penceresini diğer bütün
//! pencerelerin üstüne çıkarır. Sıradan bir "en alttaki pencere" bu sırada gizlenir;
//! burada widget masaüstü penceresini izler ve onun hemen üstüne yerleştirilir.
//!
//! "Her zaman üstte" ayarı açıkken ya da kısayolla öne getirildiğinde ise bütün
//! pencerelerin üstünde durur.

use std::{
    ptr,
    sync::{
        OnceLock,
        atomic::{AtomicBool, Ordering},
        mpsc::{Receiver, RecvTimeoutError, Sender, channel},
    },
    thread,
    time::Duration,
};

use windows_sys::{
    Win32::{
        Foundation::HWND,
        UI::{
            Accessibility::{HWINEVENTHOOK, SetWinEventHook},
            WindowsAndMessaging::{
                EVENT_SYSTEM_FOREGROUND, FindWindowExW, GW_HWNDPREV, GWL_EXSTYLE, GetWindow,
                GetWindowLongPtrW, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOP, HWND_TOPMOST,
                IsWindowVisible, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos,
                WINEVENT_OUTOFCONTEXT, WS_EX_TOPMOST,
            },
        },
    },
    w,
};

use crate::services::window_service;

/// Ön plan değiştikten sonra pencere sırası hemen oturmaz; bu aralıklarla bakılır
const CHECK_DELAYS: [Duration; 3] = [
    Duration::from_millis(40),
    Duration::from_millis(160),
    Duration::from_millis(500),
];
/// Masaüstü zaten odaktayken Win+D'ye basılırsa ön plan değişmez ve olay gelmez;
/// bu yüzden arada bir olaysız da bakılır
const IDLE_CHECK: Duration = Duration::from_millis(700);

static FOREGROUND_CHANGED: OnceLock<Sender<()>> = OnceLock::new();
/// "Her zaman üstte" ayarı
static ALWAYS_ON_TOP: AtomicBool = AtomicBool::new(false);
/// Kısayolla geçici olarak öne getirildi
static RAISED: AtomicBool = AtomicBool::new(false);

/// Ana iş parçacığında çağrılmalıdır: olaylar onun mesaj döngüsünden gelir.
pub fn init() {
    let (sender, receiver) = channel();
    if FOREGROUND_CHANGED.set(sender).is_err() {
        return;
    }
    thread::spawn(move || watch(&receiver));

    unsafe {
        SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            ptr::null_mut(),
            Some(on_foreground_changed),
            0,
            0,
            WINEVENT_OUTOFCONTEXT,
        )
    };
}

pub fn set_always_on_top(enabled: bool) {
    ALWAYS_ON_TOP.store(enabled, Ordering::Relaxed);
    RAISED.store(false, Ordering::Relaxed);
    keep_in_place();
}

pub(super) fn is_always_on_top() -> bool {
    ALWAYS_ON_TOP.load(Ordering::Relaxed)
}

pub(super) fn set_raised(raised: bool) {
    RAISED.store(raised, Ordering::Relaxed);
    keep_in_place();
}

pub(super) fn is_raised() -> bool {
    RAISED.load(Ordering::Relaxed)
}

fn belongs_on_top() -> bool {
    is_always_on_top() || is_raised()
}

unsafe extern "system" fn on_foreground_changed(
    _hook: HWINEVENTHOOK,
    _event: u32,
    _hwnd: HWND,
    _object: i32,
    _child: i32,
    _thread: u32,
    _time: u32,
) {
    if let Some(sender) = FOREGROUND_CHANGED.get() {
        let _ = sender.send(());
    }
}

fn watch(events: &Receiver<()>) {
    loop {
        match events.recv_timeout(IDLE_CHECK) {
            Ok(()) => {
                for delay in CHECK_DELAYS {
                    thread::sleep(delay);
                    // Beklerken gelen olaylar bu denetimle zaten karşılanır
                    while events.try_recv().is_ok() {}
                    keep_in_place();
                }
            }
            Err(RecvTimeoutError::Timeout) => keep_in_place(),
            Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}

fn keep_in_place() {
    let widget = window_service::handle();
    let in_place = if belongs_on_top() {
        is_topmost(widget)
    } else {
        !is_topmost(widget)
            && desktop_window().is_none_or(|desktop| is_directly_above(widget, desktop))
    };
    if !in_place {
        unsafe {
            SetWindowPos(
                widget,
                // Asıl yeri window_service içindeki WM_WINDOWPOSCHANGING belirler
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            )
        };
    }
}

/// Widget'ın z sırasında arkasına konması gereken pencere (`SetWindowPos` için).
pub(super) fn insert_after(widget: HWND) -> HWND {
    if belongs_on_top() {
        return HWND_TOPMOST;
    }
    if is_topmost(widget) {
        // Önce bu özellik kaldırılır; bir sonraki denetim yerine koyar
        return HWND_NOTOPMOST;
    }
    let Some(desktop) = desktop_window() else {
        return HWND_BOTTOM;
    };
    let mut above = unsafe { GetWindow(desktop, GW_HWNDPREV) };
    if above == widget {
        above = unsafe { GetWindow(widget, GW_HWNDPREV) };
    }
    // "Her zaman üstte" bir pencerenin arkasına konursa widget da öyle olabilir
    if above.is_null() || is_topmost(above) {
        HWND_TOP
    } else {
        above
    }
}

fn is_topmost(window: HWND) -> bool {
    unsafe { GetWindowLongPtrW(window, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST != 0 }
}

/// Masaüstünün üstündeki ilk görünür pencere widget mı? (Widget gizliyse de doğrudur.)
fn is_directly_above(widget: HWND, desktop: HWND) -> bool {
    if unsafe { IsWindowVisible(widget) } == 0 {
        return true;
    }
    let mut current = desktop;
    loop {
        current = unsafe { GetWindow(current, GW_HWNDPREV) };
        if current.is_null() {
            return false;
        }
        if unsafe { IsWindowVisible(current) } != 0 {
            return current == widget;
        }
    }
}

/// Masaüstü simgelerini barındıran pencere. Windows sürümüne göre `Progman`
/// ya da `WorkerW` sınıfındadır.
fn desktop_window() -> Option<HWND> {
    for class in [w!("Progman"), w!("WorkerW")] {
        let mut window = ptr::null_mut();
        loop {
            window = unsafe { FindWindowExW(ptr::null_mut(), window, class, ptr::null()) };
            if window.is_null() {
                break;
            }
            let icons = unsafe {
                FindWindowExW(window, ptr::null_mut(), w!("SHELLDLL_DefView"), ptr::null())
            };
            if !icons.is_null() {
                return Some(window);
            }
        }
    }
    None
}
