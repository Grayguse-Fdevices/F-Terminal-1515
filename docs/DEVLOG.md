# Development log

## 02NOV2026 – Milestone 1 (foundation)
- Requirements reviewed (project doc + 3 reference images); architecture proposed; decisions D1–D16 approved.
- Scaffolded Electron/Vite/React/TS project; core, HAL, main, preload, renderer layers.
- Implemented: boot splash, first-run provisioning, sign-in (messages, 3-strike termination), session timer,
  status bar (real/unavailable/simulated readings), landing page + launcher, 3-panel app frame with
  HOME button, keep-alive app lifecycle, placeholders for 8 modules, Coms radio subset (simulated
  channel + PTT), SysFunc Admin subset (F9–F11 config, adapter list, exit), F1–F12, Night filter,
  Quiet blackout, F3 GrayGuse-only kill switch, sign-out / zeroise dialogs, logging, settings persistence.
- Finding: consuming the F-key key-down in `before-input-event` makes Chromium drop the key-up, which
  breaks press-and-hold. Fixed by observing key-down and consuming only key-up.
- Finding: Playwright's synthetic keyboard bypasses `before-input-event`; e2e tests inject F-keys through
  `webContents.sendInputEvent` (the same path as hardware keys).
- Tests: 19 unit, 4 end-to-end (Linux/Xvfb). Windows portable exe cross-built (unsigned, default Electron icon).

## 02NOV2026 – Beta 2
- Global: Natural Mono everywhere; status bar redesign (fixed cells, level icons, stacked LOCAL/ZULU clock, pulsing "Signed in", Office timer name, no "!"); simpler SAT icon; logo lines removed; BACK chevron; green/magenta info messages; concise texts; exe/installer icon (chevron + G).
- F3 now switches Wi-Fi/BT radios (Windows Radio API; netsh fallback) and kills all GrayGuse connections.
- New: GRAYGUSE PC file system, built-in 5-across file browser, PDF/image/RAW/video/text viewers.
- Coms rebuilt (UHF/VHF/HF tables, spin fields, emergency highlighting, wavelength help, PTT WAIT/tail, Morse TX/loopback/translate, export/update Office notes).
- Office (notes, scientific calculator with saved calcs, named stopwatches/countdowns pinned to the banner, ±5-year calendar), Lookup (files, articles, USB LLM), Medical (encrypted CASEVAC/minor logs, PDF export, Med Info), Image Analyse (import, preview, edit/export), UAV cockpit layout (placeholders), Maps (offline map, terrain, POIs, routes with MGRS/ETA/true+magnetic headings, weather with cache).
- Findings: the map canvas needed its own positioning context (it rendered over the header); WebGL is unavailable on the headless build machine → software-GL switch for tests; electron-builder's NSIS target needs Wine on Linux → installer built with makensis directly.
- Tests: 38 unit, 8 end-to-end flows (Linux/Xvfb). Windows artefacts cross-built; Windows-only paths (PowerShell helper, radio switching, installer) need the manual checks in LIMITATIONS.md.

## 03NOV2026 – Imagery downloader (ahead of Beta 3)
- NSW imagery pack defined: 0.25 m (z16–19) Grafton→border region + 4 m (z0–15) 250 km band; 3,700,864 tiles (~55–110 GB).
- Shared download engine `src/main/imagery/downloader.ts` (fast→slow adaptive, resume, update, logs) + standalone
  Windows app `GrayGuse Imagery Downloader`. Tested against simulated ArcGIS servers (unit + e2e); the real
  NSW service could not be reached from the build environment – first real run is the user's TEST.
- PowerShell route abandoned: running a downloaded PowerShell binary to test it was not permitted here.

## 03NOV2026 – Beta 3
- Phase A (shell): PTD, Maps overlap fix, countdown ACK alerts, held error tone, F12 3 s + siren, red Medical Logs, units, colour schemes (≥ 7:1), admin-only users, shared contacts key slots, SysFunc rebuilt.
- Phase B (Coms): WLAN manager, Ethernet, Bluetooth, KDE Connect protocol inside GrayGuse, signal-cli, full F3 isolation with SYSTEM tasks. Findings: node-forge advisories → own DER certificate builder; KDE reconnect after restart needed a re-broadcast.
- Phase C (Maps): GR/lat-long rulers, compass rose, click-to-POI, route stops/leg speeds, totals, imperial units, NSW imagery + hybrid + map packs, GPS/sensor retrofit points. Finding: route layers were skipped while tiles loaded (`isStyleLoaded()` false) → check the source instead; a missing glyph (⏸) broke the waypoint layer.
- Phase D: UAV CONNECT placeholder, single-column Medical, image annotations + removable-media import queue, Internet Browser. Findings: drawing an `ggfile://` image taints the canvas → export decodes the bytes; `<webview>` needs `allowpopups` for link-to-new-tab, with all requests still denied by the main process; the generic window-open handler had to skip webviews.
- Tests: 67 unit, 17 end-to-end flows (Linux/Xvfb). Windows-only paths are on the Beta 3 manual list in LIMITATIONS.md.

## 05NOV2026 – Beta 4
- Phase A: downloader identity (runs with GrayGuse), grey grid + slanted labels, AU search, map ResizeObserver fix (clicks landed off after the route table opened), MSG notices + message tone, battery guard, browser start page.
- Phase B: UAV link server + keyboard flight controls + legend + simulated bridge; ws pinned to a patched version (advisories in older 8.x).
- Phase C: USB radio interface (Web Serial PTT, squelch receive), bundled whisper.cpp transcription.
- Phase D: companion server + phone crypto; Lite and FT1515 web apps tested in Chromium against the terminal; Capacitor Android project + Java plugins (not compiled – SDK host blocked).
- Security: MapLibre 6.14 (critical advisory in ≤6.4); v6 needs its worker URL set explicitly (blank map otherwise).
- Manuals: main handbook updated (Beta 4 chapters, External setup, Companion apps), new Lite & FT1515 user guide.
