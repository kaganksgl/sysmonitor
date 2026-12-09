# sysmonitor

Tauri (Rust + TypeScript) ile geliştirilen bir sistem izleme uygulaması. CPU, bellek, disk ve ağ kullanımını gösterir.

> Geliştirme aşamasında. İlk versiyonda ölçümler terminal üzerinden çalışıyor.

## Gereksinimler

- [Node.js](https://nodejs.org/)
- [Rust](https://www.rust-lang.org/tools/install) — Windows'ta MSVC araç zinciri (`stable-x86_64-pc-windows-msvc`)
- [Tauri ön gereksinimleri](https://tauri.app/start/prerequisites/)

## Kurulum

```bash
npm install
```

## Terminal ölçümleri

`src-tauri` klasöründe çalıştırın. Her biri saniyede bir yenilenir, `Ctrl+C` ile durur.

```bash
cargo run --example cpu       # CPU kullanımı ve frekanslar
cargo run --example memory    # RAM ve swap
cargo run --example disk      # Disk kapasitesi, okuma/yazma hızı
cargo run --example network   # Ağ arayüzleri, indirme/yükleme hızı
```

## Uygulamayı çalıştırma

```bash
npm run tauri dev
```
