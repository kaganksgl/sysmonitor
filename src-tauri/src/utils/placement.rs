//! Widget'ın ekranda nereye konacağını hesaplar. Windows'a bağımlı değildir,
//! bu yüzden testlerle denetlenebilir. Tüm değerler fiziksel pikseldir.

/// Varsayılan konumda ekran kenarına bırakılan boşluk (mantıksal piksel)
const EDGE_MARGIN: f64 = 24.0;

/// Bir ekranın görev çubuğu dışında kalan alanı.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WorkArea {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub scale: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// `anchor` kullanıcının widget'ı bıraktığı yerdir. Widget oraya konur; ekrandan
/// taşan kısmı varsa (ör. uzun bir detay sayfası açılınca) içeri kaydırılır.
/// Yer hiçbir ekranda değilse ilk (ana) ekranın sağ üstü kullanılır.
///
/// `size` mantıksal pikseldir. `areas` boşsa `None` döner.
pub fn place(anchor: Option<(i32, i32)>, size: (f64, f64), areas: &[WorkArea]) -> Option<Rect> {
    let on_screen = anchor.and_then(|(x, y)| {
        areas
            .iter()
            .map(|area| {
                let rect = rect_at(x, y, size, area.scale);
                (overlap(&rect, area), rect, area)
            })
            .filter(|(shared, ..)| *shared > 0)
            .max_by_key(|(shared, ..)| *shared)
            .map(|(_, rect, area)| (rect, area))
    });

    let (rect, area) = match on_screen {
        Some(found) => found,
        None => {
            let area = areas.first()?;
            let margin = (EDGE_MARGIN * area.scale).round() as i32;
            let mut rect = rect_at(0, 0, size, area.scale);
            rect.x = area.x + area.width - rect.width - margin;
            rect.y = area.y + margin;
            (rect, area)
        }
    };

    Some(Rect {
        x: keep_inside(rect.x, rect.width, area.x, area.width),
        y: keep_inside(rect.y, rect.height, area.y, area.height),
        ..rect
    })
}

fn rect_at(x: i32, y: i32, (width, height): (f64, f64), scale: f64) -> Rect {
    Rect {
        x,
        y,
        width: (width * scale).ceil() as i32,
        height: (height * scale).ceil() as i32,
    }
}

fn overlap(rect: &Rect, area: &WorkArea) -> i64 {
    let width = (rect.x + rect.width).min(area.x + area.width) - rect.x.max(area.x);
    let height = (rect.y + rect.height).min(area.y + area.height) - rect.y.max(area.y);
    i64::from(width.max(0)) * i64::from(height.max(0))
}

/// Widget ekrandan büyükse başlangıç kenarı görünür kalır.
fn keep_inside(start: i32, length: i32, area_start: i32, area_length: i32) -> i32 {
    start.min(area_start + area_length - length).max(area_start)
}

#[cfg(test)]
mod tests {
    use super::*;

    const MAIN: WorkArea = WorkArea {
        x: 0,
        y: 0,
        width: 1920,
        height: 1040,
        scale: 1.0,
    };
    const LEFT_HIDPI: WorkArea = WorkArea {
        x: -2560,
        y: 0,
        width: 2560,
        height: 1400,
        scale: 1.5,
    };
    const SIZE: (f64, f64) = (260.0, 200.0);

    fn at(anchor: Option<(i32, i32)>, size: (f64, f64), areas: &[WorkArea]) -> (i32, i32) {
        let rect = place(anchor, size, areas).unwrap();
        (rect.x, rect.y)
    }

    #[test]
    fn starts_at_the_top_right_of_the_main_screen() {
        assert_eq!(at(None, SIZE, &[MAIN, LEFT_HIDPI]), (1920 - 260 - 24, 24));
    }

    #[test]
    fn stays_where_the_user_put_it() {
        assert_eq!(at(Some((300, 400)), SIZE, &[MAIN]), (300, 400));
    }

    #[test]
    fn a_taller_page_moves_up_and_comes_back() {
        let anchor = Some((300, 820));
        assert_eq!(at(anchor, (260.0, 360.0), &[MAIN]), (300, 1040 - 360));
        assert_eq!(at(anchor, SIZE, &[MAIN]), (300, 820));
    }

    #[test]
    fn a_missing_monitor_falls_back_to_the_main_one() {
        let anchor = Some((-1000, 100));
        assert_eq!(at(anchor, SIZE, &[MAIN, LEFT_HIDPI]), (-1000, 100));
        assert_eq!(at(anchor, SIZE, &[MAIN]), (1920 - 260 - 24, 24));
    }

    #[test]
    fn size_follows_the_scale_of_the_screen_it_is_on() {
        let rect = place(Some((-1000, 100)), SIZE, &[MAIN, LEFT_HIDPI]).unwrap();
        assert_eq!((rect.width, rect.height), (390, 300));
    }

    #[test]
    fn a_window_taller_than_the_screen_keeps_its_top_visible() {
        assert_eq!(at(Some((10, 500)), (260.0, 2000.0), &[MAIN]), (10, 0));
    }

    #[test]
    fn no_screens_means_no_position() {
        assert_eq!(place(None, SIZE, &[]), None);
    }
}
