# Platform limitations & manual tests

## Windows limitations
- **F-keys only work while GrayGuse has focus.** Ctrl+Alt+Del, Win-key combinations and Alt+Tab cannot be blocked by an application.
- Many laptops need **Fn** (or Fn-Lock) to send F1–F12 instead of media keys. Set Fn-Lock in the BIOS/keyboard for field use.
- **Night (F2):** the red filter applies to GrayGuse only, not the whole desktop. Brightness can only be set on displays that support WMI brightness (most laptop panels; external monitors usually don't). Volume uses Core Audio. Neither is raised when Night is turned off.
- **Quiet (F1):** GrayGuse goes black and mutes; the backlight is not switched off (Windows wakes the screen on any input). Keyboard/indicator LED control is not available on Windows.
- **Coms kill (F3):** only GrayGuse's own connections are cut and blocked; local services on 127.0.0.1 are allowed.
- Wi-Fi parsing uses English `netsh` output; on non-English Windows the WLAN indicator shows "unavailable".
- Battery runtime comes from Chromium; desktops without a battery show 100% / AC.

## Must be tested manually on Windows (not possible from the Linux build machine)
1. Exe starts on a clean Windows 10 and 11 machine (SmartScreen → Run anyway).
2. Status bar: VOL level/mute, WLAN SSID + S/M/W grade, BT ON/OFF, battery %, runtime.
3. F2 Night on a laptop: brightness drops to ≤50%, volume to ≤20%; not raised on F2 off.
4. F1 Quiet: system audio muted and restored.
5. Physical keyboard: hold F4 (PTT flag shows, disappears on release); hold F12 5 s (zeroise screen).
6. Kiosk mode: full-screen, no taskbar; EXIT GRAYGUSE works.
