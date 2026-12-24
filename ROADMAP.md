# Roadmap to 1.0

What has to change before sysmonitor can be handed to other people. Each item is one commit
(or a few), pushed to `main` as soon as it is finished and checked.

## A. Fix

- [x] **A1. Project clean-up.** Two empty `format.rs` files, `authors = ["you"]`, a 0-byte favicon,
      "MIT License" in the copyright field, a comment that says the opposite of the code.
- [x] **A2. Security hardening.** No Content-Security-Policy is set, the whole Tauri API is exposed on
      `window`, and the page holds permissions it never uses.
- [x] **A3. Saved settings are trusted blindly.** A damaged or outdated value (unknown theme, text where a
      number belongs) reaches the UI and Rust unchecked. Validate every field, and add automated tests.
- [x] **A4. The window can leave the screen.** Detail pages grow downwards past the bottom edge; nothing
      happens when a monitor is unplugged or the resolution/scale changes while running.
- [x] **A5. Win+D hides the widget.** A desktop widget must stay visible when the desktop is shown.
- [x] **A6. Work is wasted while hidden.** Measuring and drawing continue when the widget is hidden from the tray.
- [x] **A7. Failures are invisible.** If measuring cannot start, the widget shows dashes forever and the error
      goes to a console that does not exist in the release build. Show it, and write a log file.
- [x] **A8. Network type is guessed from the name.** A VirtualBox adapter called "Ethernet 2" shows as wired, and
      renamed or localised adapters are "Unknown". Ask Windows instead.
- [x] **A9. Assumes Windows is on C:.** Use the real system drive.
- [x] **A10. Accessibility.** Arrow keys in option groups, readable contrast in every theme, focus kept out of the
      closed settings panel, reduced motion.

## B. Add

- [x] **B1. English interface** next to Turkish: follows the Windows language, can be changed in settings
      (widget, tray menu and notifications).
- [x] **B2. History graphs** of the last 60 measurements on the cards and detail pages.
- [x] **B3. Top processes** by CPU and by memory on those pages.
- [x] **B4. GPU** usage and memory.
- [x] **B5. Battery and uptime.** Battery is only offered on computers that have one.
- [x] **B6. Choose the cards** shown on the overview.
- [x] **B7. High-usage alerts** as Windows notifications (off by default).
- [x] **B8. About section** with version, project page and a link to new releases.
- [x] **B9. New-version notice.** A daily check of the published version number, with an off switch.

## C. Ship

- [x] **C1. Own icon** instead of the Tauri logo (app, tray, installer).
- [x] **C2. Installer check:** install, run, start with Windows, upgrade, uninstall without leftovers.
- [x] **C3. Continuous integration:** type check, tests and lints on every push; a release workflow that builds the
      installer and prepares a draft release from a version tag.
- [x] **C4. Documentation:** English and Turkish README with screenshots, changelog.

## Not planned

- **Temperatures:** Windows only gives these to programs running as administrator or with their own driver.
- **Code signing:** needs a paid certificate. Until then SmartScreen may warn on first run.
