# sysmonitor

[Türkçe](README.tr.md)

A small desktop widget for Windows that shows what your computer is doing: CPU, memory, disk, network, GPU and battery.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots.png">
  <img src="docs/demo.webp" alt="The widget in use: the overview, the CPU and network pages, switching colour themes, choosing your own colours, and mini mode">
</picture>

<sub>The real widget, recorded with sample data.</sub>

- Sits on the desktop, below your windows, and stays visible when you press Win+D
- A page for each part, with graphs of the last 60 measurements and the programs using the most CPU and memory
- 16 colour themes or your own colours, adjustable transparency and blur
- Always on top if you like, or brought to the front with a shortcut of your choice
- Four sizes, and a mini mode that shows everything in a single line
- English and Turkish
- Optional notifications when CPU or memory use stays high or the system drive is almost full

## Install

1. Download `sysmonitor_…_x64-setup.exe` from [Releases](https://github.com/kaganksgl/sysmonitor/releases).
2. Run it. It installs for your user only and does not need administrator rights.

The installer is not signed with a paid certificate, so Windows may show "Windows protected your PC". If you downloaded it from the page above, choose **More info → Run anyway**. You can compare the file with `SHA256SUMS.txt` on the same page:

```powershell
Get-FileHash .\sysmonitor_*_x64-setup.exe
```

Developed and tested on Windows 11 (64-bit). It should also run on Windows 10, where the window corners are square; this has not been tested.

## Use

- **Move** it by dragging the top or bottom edge. It remembers its place.
- **Click a card** to open its page. Point at a graph to read a value. `Esc` goes back.
- **Mini mode:** the arrows next to the gear shrink the widget to one line, and bring it back.
- **Always on top** and a **keyboard shortcut** are in the settings. The shortcut brings the widget in front of your windows and puts it away again.
- **Settings** are behind the gear at the bottom right. A dot on the gear means a new version is ready; one click installs it.
- **Tray icon** (next to the clock): click to show or hide the widget, right-click for reset position, start with Windows and quit.

## Privacy

sysmonitor collects nothing and sends no data about you or your computer. Its only connection is to GitHub: once a day it asks for the latest version, which you can turn off with **Look for new versions** in the settings. It downloads an update only when you click the update button, and installs it only if its signature is genuine. Links in the About section open in your browser. The window is drawn by Microsoft Edge WebView2, a part of Windows that Microsoft maintains; if it is missing, the installer downloads it from Microsoft. Settings are kept in `%APPDATA%\com.kagan.sysmonitor` and logs in `%LOCALAPPDATA%\com.kagan.sysmonitor\logs`.

## Good to know

- **Memory use is roughly 150–200 MB**, almost all of it WebView2, which draws the window.
- **Blur has three levels**, not a slider, because Windows does not offer a blur strength.
- **CPU can stay below 100% at full load** on processors with low-power cores, because Windows keeps those cores asleep.
- **Temperatures are not shown.** Windows only gives them to programs that run as administrator or bring their own driver.

## Develop

You need [Node.js](https://nodejs.org/), [Rust](https://www.rust-lang.org/tools/install) with the MSVC toolchain, and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run tauri dev      # run
npm run tauri build    # installer in src-tauri/target/release/bundle/nsis
```

Checks (also run on every push):

```bash
npm run format:check && npm test && npm run build
cd src-tauri && cargo fmt --check && cargo clippy --all-targets && cargo test
```

`src-tauri/examples` has small terminal programs for each measurement, for example `cargo run --example cpu`. `cargo run --example snapshot` prints everything the widget receives.

**Releasing:** set the version in `src-tauri/Cargo.toml` and `package.json`, add a section to `CHANGELOG.md`, then push a tag such as `v1.3.0`. GitHub Actions builds and signs the installer and prepares a draft release to review and publish. Installed widgets offer the update once it is published.

Signing needs the repository secret `TAURI_SIGNING_PRIVATE_KEY`, the private half of the `pubkey` in `src-tauri/tauri.conf.json`. Keep a backup of that key: without it, installed widgets cannot be updated any more.

## License

[MIT](LICENSE). The bundled [Oxanium](https://github.com/sevmeyer/oxanium) font is under the [SIL Open Font License](public/licenses/Oxanium-OFL.txt).
