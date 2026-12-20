# sysmonitor

Windows masaüstünde duran, sistem durumunu özetleyen bir widget. Tauri (Rust + TypeScript) ile geliştirildi.

- CPU, RAM, disk ve ağ kullanımını her saniye günceller
- Her biri için ayrıntılı sayfa (çekirdekler, swap, okuma/yazma hızı, ağ arayüzleri)
- Ayarlanabilir saydamlık, blur ve 10 renk teması
- Sistem tepsisi simgesi ve Windows ile otomatik başlatma

## Kullanım

- **Taşımak için** widget'ın üst ya da alt kenarından tutup sürükleyin. Konum hatırlanır.
- **Ayarlar** sağ alttaki ⚙️ butonundadır: saydamlık, blur, tema ve "Windows ile başlat".
- **Tepsi simgesi** (saatin yanında):
  - Sol tık: widget'ı göster / gizle
  - Sağ tık: Göster / Gizle, Konumu sıfırla, Windows ile başlat, Çıkış

## Kurulum dosyası

```bash
npm run tauri build
```

Kurulum dosyası `src-tauri/target/release/bundle/nsis/` klasörüne yazılır. Kullanıcı bazında kurulur, yönetici izni gerekmez.

## Geliştirme

### Gereksinimler

- [Node.js](https://nodejs.org/)
- [Rust](https://www.rust-lang.org/tools/install) — Windows'ta MSVC araç zinciri (`stable-x86_64-pc-windows-msvc`)
- [Tauri ön gereksinimleri](https://tauri.app/start/prerequisites/)

### Çalıştırma

```bash
npm install
npm run tauri dev
```

### Terminal ölçümleri

`src-tauri` klasöründe çalıştırın. Her biri saniyede bir yenilenir, `Ctrl+C` ile durur.

```bash
cargo run --example cpu       # CPU kullanımı ve frekanslar
cargo run --example memory    # RAM ve swap
cargo run --example disk      # Disk kapasitesi, okuma/yazma hızı
cargo run --example network   # Ağ arayüzleri, indirme/yükleme hızı
```
