# Architecture

**Stack:** Electron 44 + TypeScript + React 19 (Vite), Zustand for UI state, MapLibre GL + PMTiles (maps), pdf.js (PDF), Natural Mono (interface font). No native Node modules,
so the Windows exe cross-builds from Linux and the same code runs on the future Linux build.

```
src/core/      Pure TypeScript – no Electron/UI. Reusable on Linux.
  apps.ts          App identifiers
  auth.ts          UserStore (scrypt hashes, username digests, per-user vault keys), SignInGuard
  fkeys.ts         FKeyController: F1–F12 → semantic actions (PTT hold, F12 5 s hold)
  userKeys.ts      F9–F11 user-defined actions
  settings.ts      settings.json schema + sanitising
  status.ts        Reading<T> model: ok | off | unavailable | simulated | no-integration
  storage.ts       Atomic JSON writes, .bak recovery, corruption detection
  time.ts          05OCT2026 / 2105 hrs / UTC offset formatting
  ipcContract.ts   Typed UI ↔ main-process API
src/hal/       Hardware Abstraction Layer
  interfaces.ts    SystemStatusProvider, GpsProvider, UavLink, RadioLink, SatReceiver, LedControl
  mock/            Labelled simulations (never report real connections, never transmit)
  windows/         Windows adapters (PowerShell status helper client)
  unavailableStatus.ts  Fallback: every reading 'unavailable'
src/main/      Electron main process: window, F-key capture, IPC, coms kill switch, logging, paths
src/preload/   Sandboxed, typed bridge (window.grayguse)
src/renderer/  React UI
  theme/           Fonts + centralised tokens (theme.css)
  components/      StatusBar, Logo, icons
  shell/           Shell (3-panel layout, keep-alive), AppFrame (portals, Home button), Overlays
  screens/         Boot, Provisioning, Sign-in, Corrupt-DB
  apps/            registry.tsx + one module per application
resources/sysinfo-win.ps1   Windows status helper (JSON lines over stdin/stdout)
tests/unit, tests/e2e        Vitest + Playwright-Electron
```

## Layout

All screens share: **status bar** (top), **main panel** (large left – the primary working view),
**side panel** (skinny right) and **bottom panel** (skinny bottom). On the landing page the side panel
is the application launcher. In every other app the side panel starts with the **HOME** button in the
same position, followed by app settings/information; the bottom panel holds contextual instructions.

## Application lifecycle

- An app is mounted the first time it is opened and **stays mounted until sign-out**. Inactive apps
  are hidden (`visibility:hidden` + `inert`), so typed text, selections and scroll positions survive.
- Each app is one React component that renders into all three panels via portals (`AppFrame`), so its
  working state is shared across its panels.
- Sign-out unmounts every app (fresh state for the next user). Persistent data (settings, future
  databases) is saved explicitly, not via UI state.
- Background work runs in the main process (status helper, future timers/LLM processes). Polling is
  guarded so calls never stack.

## Function keys

1. `before-input-event` on **every** webContents (main UI and any future embedded browser tabs)
   sees F1–F12 before the page. Key-down is observed but *not* consumed (consuming it makes Chromium
   drop the matching key-up, which would break PTT and the F12 hold). Key-up is consumed.
2. The renderer swallows F-keys so focused widgets never act on them.
3. `FKeyController` (core) turns raw down/up events into actions, ignores auto-repeat, and releases
   held keys when the window loses focus.
4. While Quiet is active only F1, F3 and F12 act; before sign-in only F2 acts.

## Status bar data sources

| Indicator | Source | When unavailable |
|---|---|---|
| VOL | Windows Core Audio (helper) | `—` greyed |
| WLAN | Windows Radio API + `netsh wlan` | `—` (no adapter/unparseable) vs `OFF` (disconnected) |
| BT | Windows Radio API | `—` vs `OFF` |
| UAV / SAT | No integration in beta | `N/A` |
| UHF | Simulated radio | `SIM` / channel, amber |
| Clock | System clock: local + offset, UTC | – |
| Battery | Chromium Battery API (Windows) | `—`; `AC` when charging/no battery |
| Timer (Office) | Office stopwatch (later milestone) | `--` |

## Future integration points

- **Linux:** add `src/hal/linux/*` (PipeWire/ALSA, NetworkManager, BlueZ, sysfs backlight) speaking the
  same `SystemStatusProvider` interface; machine-wide F3 kill switch (nmcli/rfkill); auto-start session.
- **Maps:** `MapProvider` interface (planned) so offline vector tiles (NSW+QLD coastal 300 km band)
  and imagery sources (state government imagery, licensed providers) are interchangeable.
- **Lookup LLM:** AI media on USB containing a portable Ollama + models; GrayGuse starts it as a child
  process on 127.0.0.1 with `OLLAMA_MODELS` pointing at the USB, streams output, stops it on exit.

## Beta 2 additions

| Area | Module(s) |
|---|---|
| UI origin | `ggapp://app/` serves the bundled UI; `ggfile://f/<path>` streams local files (Range/seek) – both in `src/main/protocols.ts`, every file request checked against the allow-list |
| GRAYGUSE PC | `src/core/ggpc.ts` (layout), `src/main/ggfs.ts` (allow-listed list/read/write/copy/search; writes only inside GRAYGUSE PC) |
| File browser / viewers | `components/FileBrowser.tsx` (5-across tiles), `components/Viewers.tsx` (pdf.js, image, RAW embedded preview, video, text) |
| Coms | `core/radio/{uhf,vhf,hf,common}.ts` (channel plans), `core/ptt.ts` (WAIT 500 ms / tail 300 ms), `core/morse.ts`, `apps/Coms.tsx` |
| Radio retrofit | `RadioLink.transmitMorse()` and `RadioLink.onReceive()` in `hal/interfaces.ts`; the simulated adapter loops Morse back; a hardware adapter replaces it without UI changes |
| Office | `core/{notes,calc,timers,calendar}.ts`, `apps/Office.tsx`, `officeTimers.ts` (status-bar timer) |
| Medical | `core/medical.ts` (templates), `main/medical.ts` (AES-256-GCM vault, auto-lock), `main/pdf.ts` (marked PDF export) |
| Lookup LLM | `main/llm.ts` (USB detection, llama-server lifecycle, SSE streaming, timeouts), `core/llm.ts` |
| Maps | `apps/mapEngine.ts` (PMTiles via IPC range reads, Natural Earth fallback, terrain, elevation, WMM declination, `MapProvider` interface for future imagery), `core/nav.ts` (distance, bearings, ETAs), `main/nav.ts` (Open-Meteo weather + elevation, cache) |
| F3 | `main.ts › setComsKilled`: blocks GrayGuse traffic, switches Wi-Fi/BT radios off via the Windows Radio API (fallback: `netsh wlan disconnect`), restores only what it turned off |
| Packaging | `scripts/after-pack.mjs` (icon + version via resedit), `build/installer.nsi` + `scripts/build-installer.mjs` (makensis, no Wine) |

## Beta 3 additions

| Area | Module(s) |
|---|---|
| Primary task display | `store.ts` (`ptd`), `shell/Shell.tsx`: after BACK the last app stays in the main panel until another app opens; side/bottom panels return to the launcher. Hidden app layers are `visibility:hidden` + no pointer events (fixes the Maps overlap). |
| Alerts / tones | `officeTimers.ts` (countdown → persistent ACK alert, tone every 2 s unless Night/Quiet), `tones.ts` (`holdTone`, `startSiren`), `shell/Overlays.tsx` (banner/corner alerts, F12 siren + flashing label) |
| Users / shared keys | `core/auth.ts` key slots: each shared key (contacts) wrapped per user with that user's data key; admin-only user creation; `main/contacts.ts` (encrypted shared contacts vault), `main/prefs.ts` (per-user colour scheme/units) |
| Colour schemes | `core/colour.ts` (WCAG contrast ≥ 7:1), `components/ColourWheel.tsx`, `renderer/scheme.ts` (`--gg-panel-bg/fg` only – PTD and messages unchanged) |
| Units | `core/units.ts` (metric/imperial; UAV always kt/ft/hPa) |
| Coms | `apps/coms/{Wlan,Ethernet,Bluetooth,Cellular,Signal}Page.tsx`; `core/net.ts` (netsh/NetAdapter parsing, profile XML); `hal/network.ts`; PowerShell helper commands in `resources/sysinfo-win.ps1` |
| Phone link | `main/kdeconnect/` – KDE Connect protocol v7 inside GrayGuse (UDP 1716 discovery, TCP 1716–1764 + mutual TLS, pinned certificate fingerprints, `cert.ts` self-signed RSA-2048 via a small DER builder): pair, dial (share `tel:`), SMS send/read, battery |
| Signal | `main/signal/service.ts` – signal-cli `link` (QR) + `jsonRpc` over stdio; up to 5 elected chats; nothing saved to disk |
| F3 isolation | `main.ts › setComsKilled` + scheduled tasks `\GrayGuse\Isolate` / `\GrayGuse\Restore` (SYSTEM, installed once by `resources/net-isolation/SETUP-NETWORK-ISOLATION.ps1`); fallback: WLAN radio/disconnect + BT radio. `main/comsKill.ts` blocks all GrayGuse sessions (the browser session strictly, including localhost). |
| Maps | `core/grid.ts` (UTM zone at map centre, MGRS/lat-long rulers), `apps/maps/{gridOverlay.ts,Compass.tsx}`, `core/nav.ts` (stops, leg speeds, gain/descent totals), `ggtile://nsw/z/x/y` imagery protocol, `hal/interfaces.ts` `GpsProvider` / `WeatherSensorProvider` retrofit points |
| Imagery | `main/imagery/downloader.ts` (shared engine) + standalone downloader app; `tools/nsw-imagery/nsw-areas.json` |
| Image Analyse | `core/annotations.ts`, `apps/image/Annotator.tsx` (zoom/pan, dots, Shift chains, names, `NAME.ggann.json` sidecar, annotated export); removable-media detection `fs:removable` (Windows: helper `drives` = Removable drive type or USB/SD bus) |
| Internet Browser | `main/browser.ts` (`BrowserHost`: in-memory `gg-browser` partition, permission denial, window-open policy, http/https only, downloads, wipe), `apps/Browser.tsx` (`<webview>` tabs, max 10), `core/browserUrl.ts` |
| Medical | single-column forms; `core/medical.ts › migrateFields` folds Beta 2 fields into the new ones |

## Beta 4 additions

| Area | Module(s) |
|---|---|
| UAV (DJI) | `core/uav/controls.ts` (key → stick mapping, legend), `core/uav/protocol.ts` (terminal ↔ bridge v1), `main/uavlink/server.ts` (TLS WebSocket, QR pairing with pinned cert, one bridge), `apps/Uav.tsx`; bridge = GrayGuse Terminal Lite (`mobile/src/lite/Uav.tsx` + `GgDjiPlugin.java`, DJI MSDK v5); simulator `tools/uav-sim/bridge-sim.cjs` |
| Radio | `renderer/radioUsb.ts` (USB audio in/out, Web Serial RTS PTT, squelch detector `core/radio/squelch.ts`), `apps/coms/RadioInterface.tsx`, `main/speech.ts` (bundled whisper.cpp `resources/whisper`, model in `GRAYGUSE PC/tools/whisper`) |
| Companion apps | `main/companion/server.ts` (pairing, device tokens, overview push, medical envelope sync), `core/companion/{protocol,crypto}.ts` (shared with the phones), `apps/sysfunc/Companions.tsx` |
| Phone apps | `mobile/` – Vite multi-app (Lite, FT1515) + Capacitor 8 Android project with flavours; plugins `GgLink` (pinned TLS WebSocket), `GgDevice` (keep-awake, battery, zeroise), `GgDji` |
| Maps | grey grid with slanted ruler labels (`maps/gridOverlay.ts`), search (`core/placeSearch.ts`, gazetteer `core/data/gazetteer-au.json` from GeoNames via `scripts/build-gazetteer.mjs`), map resizes with its panel (ResizeObserver); MapLibre 6 with bundled ES-module worker |
| Messages & tones | `toast(kind 'msg')` → `MSG - …`; 4th tone `message`; Signal call events |
| Battery | `core/battery.ts` (warnings/critical state machine), `shell/BatteryGuard.tsx`, `sys:sleep` |
| Downloader | own app name + userData so it runs alongside GrayGuse |
