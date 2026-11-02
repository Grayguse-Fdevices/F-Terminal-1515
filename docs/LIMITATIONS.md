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

## Beta 2 limitations
- **F3 radio switching** uses the Windows Radio API. It only works when *Settings › Privacy & security › Radios › Let apps control device radios* is on; otherwise GrayGuse disconnects Wi-Fi with `netsh` instead and reports BT as "NOT CONTROLLABLE". Restoring turns back on only what GrayGuse turned off.
- **Map display needs WebGL.** On PCs/VMs without a usable GPU start with `GRAYGUSE_SOFTWARE_GL=1` (slower).
- **Map pack builder** (`BUILD-MAP-PACK.cmd`) downloads go-pmtiles from GitHub and the newest Protomaps build; if the automatic lookup fails it asks for the build URL from https://maps.protomaps.com/builds. Full detail is several GB each for map and terrain and can take hours.
- **Elevation** comes from local terrain tiles if installed, otherwise Open-Meteo (online), otherwise "—".
- **RAW photos** open through the camera's embedded JPEG preview (usually full size for modern cameras, small for some older models); no demosaicing.
- **Video**: MP4 (H.264/AAC) and WebM play; HEVC/H.265 and many MOV files do not.
- **Wi-Fi page** shows the connected SSID only; connecting to new networks is the next Coms build. Stored passwords are never read.
- **Morse** is a simulated loopback (no receiver); sidetone at 700 Hz through the speakers (muted by F1).

## Must be tested manually on Windows (Beta 2)
1. Installer: installs without admin, creates `C:\GRAYGUSE PC`, shortcuts work, exe/installer show the GrayGuse icon; uninstall keeps `C:\GRAYGUSE PC`.
2. F3 on a laptop with Wi-Fi + BT: both switch off and back on (check the privacy setting above).
3. Volume/Wi-Fi/battery icons change bars at 33 / 66 %.
4. Map: Explore shows the built-in map; after running BUILD-MAP-PACK.cmd, the NSW/QLD street map and hillshade appear.
5. Weather online (CURRENT) and offline (CACHED).
6. Lookup › LLM with your USB (see AI-MEDIA.md).
7. Image Analyse: import from an SD card; open a RAW file from your camera; play an MP4.
8. Medical PDF export opens in a PDF reader with the marking on every page.
