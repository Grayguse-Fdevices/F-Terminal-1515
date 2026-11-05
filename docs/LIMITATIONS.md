# Platform limitations & manual tests

## Windows limitations
- **F-keys only work while GrayGuse has focus.** Ctrl+Alt+Del, Win-key combinations and Alt+Tab cannot be blocked by an application.
- Many laptops need **Fn** (or Fn-Lock) to send F1–F12 instead of media keys. Set Fn-Lock in the BIOS/keyboard for field use.
- **Night (F2):** the red filter applies to GrayGuse only, not the whole desktop. Brightness can only be set on displays that support WMI brightness (most laptop panels; external monitors usually don't). Volume uses Core Audio. Neither is raised when Night is turned off.
- **Quiet (F1):** GrayGuse goes black and mutes; the backlight is not switched off (Windows wakes the screen on any input). Keyboard/indicator LED control is not available on Windows.
- **Coms kill (F3):** full PC isolation needs the one-time admin setup (SysFunc › Network isolation). Without it F3 cuts GrayGuse links, switches WLAN/BT off and blocks GrayGuse traffic, but Ethernet stays up.
- WLAN parsing uses English `netsh` output; on non-English Windows the WLAN indicator shows "unavailable".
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

## Beta 3 limitations
- **WLAN scanning** on Windows 11 24H2+ needs Location services on (Windows rule for Wi-Fi scans); GrayGuse shows a message when scanning is blocked.
- **KDE Connect** implements protocol v7 (current Android app). Older/newer protocol versions may not pair. Windows Firewall asks to allow GrayGuse on first start of the phone link – allow **Private networks**. The phone and PC must be on the same network (or use CONNECT BY IP).
- **SMS reading** depends on the KDE Connect app's SMS permission on the phone; dialling hands the number to the phone's dialler (the call is placed on the phone).
- **Signal** needs signal-cli + Java 21 in `GRAYGUSE PC\tools\signal-cli`. signal-cli is unofficial and may break when Signal changes its servers; update signal-cli if linking fails.
- **Bluetooth pairing** of devices that need a PIN may still require Windows Settings.
- **Satellite imagery** covers NSW only (QLD shows the street map). Without the pack, imagery views show the street map.
- **Linux-only items** (marked `*` in SysFunc) are placeholders on Windows.
- **Browser** runs the Chromium engine bundled with GrayGuse; there is no extension support, no password saving and no printing.

## Must be tested manually on Windows (Beta 3)
1. SysFunc › Network isolation: run the setup (UAC prompt once). F3: Ethernet, WLAN and cellular adapters go off, BT off, status bar shows isolated; F3 again restores exactly what was on before. Repeat from SysFunc › ISOLATE PC.
2. Coms › WLAN: scan, connect to a new network (password), switch, disconnect, forget; full info for the connected network; location-services message if scanning is blocked.
3. Coms › Ethernet: plugged in → adapter info + live speeds; unplugged → "NO ETHERNET CONNECTION – WLAN ACTIVE".
4. Coms › Bluetooth: saved + new devices, pair, forget, rescan.
5. Coms › Cellular: install KDE Connect on the Android phone, same WLAN, pair from both sides; dial a number (phone rings out), send an SMS, read conversations; contacts with notes (admin sets up the shared key at first start; a second user can read them with their own key).
6. Coms › Signal: install signal-cli, link with the QR (phone: Signal › Settings › Linked devices), elect ≤ 5 chats, send/receive.
7. Browser: search, open an http site (warning), download a file (appears in GRAYGUSE PC › downloads), camera/mic test sites are denied, KILL ALL CONNECTIONS blocks everything, CLOSE BROWSER signs you out of sites.
8. Image Analyse › Import image: insert an SD card / USB stick → appears automatically; remove → "NO REMOVABLE MEDIA FOUND". EDIT FIRST queue, COMPLETE, SAVE ALL. Preview: zoom, dots, Shift chains, naming, EXPORT ANNOTATED.
9. Maps: imagery pack from D:\ (Map packs › set folder), hybrid toggle, grid/rulers, compass, route stops/speeds, imperial.
10. Countdown alert ACK + repeating tone; F4 held with no channel holds the error tone; F12 3 s hold + siren; colour schemes per user; shut down / restart confirmation.

## Beta 4 limitations
- **Android apps**: the web layer is tested against the terminal; the Android build (Capacitor project, GgLink/GgDevice/GgDji plugins) could not be compiled here because dl.google.com (Android SDK) was blocked. Build with `mobile/README.md`.
- **DJI**: written against MSDK v5.18 (API checked against the published classes); untested with a real aircraft. Video to the terminal is ~4 fps JPEG.
- **Radio**: Baofeng channel cannot be set from GrayGuse yet; set it on the radio. Speech model must be downloaded once (148 MB). whisper.cpp needs the Visual C++ 2015–2022 runtime.
- **Lite maps**: the map pack must be chosen once per app session.

## Must be tested manually (Beta 4)
1. Imagery Downloader and GrayGuse open at the same time.
2. Map search: Wollongbar, a GR and a lat/long; grid labels readable.
3. Battery: unplug, watch 25/15/10 % warnings and the 5 % countdown (or use a low-battery laptop); CANCEL keeps it awake; Sleep works.
4. USB radio (Digirig + Baofeng): PTT keys the radio, receive detected, transcription text sensible; speech model download.
5. Build the APKs; pair Lite and FT1515; Lite sign-in, medical sync both ways; FT1515 overview.
6. DJI: Lite connects to the aircraft; take-off/land/RTH; bridge from the terminal at low height in an open area; F1 HOLD; F3 cut → hover/RTH; IR switch; drop rig.
7. Message tone and MSG notices for SMS, calls and Signal.
