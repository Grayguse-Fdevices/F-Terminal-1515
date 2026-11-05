# Decisions (Milestone 1 approved 02NOV2026; Beta 2 approved 02NOV2026)

| # | Decision |
|---|---|
| D1 | Framework: Electron + TypeScript + React. Windows is a testbench; final target is Linux. |
| D2 | Layout: status bar + large left main panel + skinny right side panel + skinny bottom panel for every app. Launcher only on the landing page. HOME button in the same place (top of side panel) in every app. |
| D3 | Users: up to 3; rights assigned in a later build. User 1 has all rights. Credentials are entered at first-run provisioning – never hard-coded. |
| D4 | Display: never show username or password. Users are shown as "User N". Username is visible while typing; password masked. |
| D5 | Sign-in messages: "USER NOT FOUND" for unknown users, "INCORRECT PASSWORD" for a known user with a wrong password, plus attempts remaining. |
| D6 | 3 failed attempts (any kind) terminate GrayGuse. Restarting resets the counter. Actual zeroisation deferred (see SECURITY.md). |
| D7 | F12: press → sign-out confirmation (F12 again confirms, ESC cancels). Hold 5 s → zeroise screen, F12 confirms. In beta, zeroise confirm = sign out only. |
| D8 | F3: kill/block GrayGuse-managed connections only. Linux build will control the whole machine's connections. |
| D9 | F1 Quiet: black screen, mute GrayGuse + system audio, request UAV position hold, LEDs off where supported. Press again to undo. F1/F3/F12 remain active while quiet. |
| D10 | Per-user encryption key (separate from password) wraps a random data key for sensitive data (Medical Logs etc.). |
| D11 | Kiosk full-screen by default; `--windowed` for development. |
| D12 | Logo created from scratch: V-formation chevron + extended heavy wordmark. Digits use a sans-serif font with slashed zeros (Roboto Mono); text uses Inter. |
| D13 | Weather: Open-Meteo. Maps: offline NSW + QLD, 300 km inland from the coast, with room for alternative imagery providers. |
| D14 | Local LLM: Ollama from USB "AI media", prompted when the user elects to use the LLM. |
| D15 | Coms: simulated UHF/VHF/HF; buttons for Wi-Fi, Cellular, Ethernet, Bluetooth, Signal (placeholders). Wi-Fi page pre-filled from the current Windows connection. |
| D16 | Distribution: unsigned portable .exe. |

## Implementation choices (made during Milestone 1)

- **scrypt** (Node built-in) instead of Argon2id – both memory-hard; scrypt needs no native module, which keeps cross-building the Windows exe from Linux reliable.
- **PowerShell helper** for Windows status instead of a compiled helper – no extra toolchain; failure degrades to "unavailable". May be replaced with a compiled helper if startup time is a problem.
- **Usernames stored as HMAC digests** – users.json does not reveal usernames.
- **Night filter**: luminance → red channel, with a gamma lift so pure red stays legible.
- Volume indicator turns red above 50% (light/noise-discipline cue) – assumption, not in the reference.
- The red "!" beside "Signed in" is treated as the active-warnings indicator (hover lists warnings) – assumption.
- First-run provisioning screen is the only way to create User 1; a corrupt user DB disables sign-in rather than re-provisioning.

## Beta 2 (approved)

| # | Decision |
|---|---|
| D17 | Natural Mono (Regular/Bold, slashed zero) for all interface text and numbers. Logo lettering unchanged; side lines removed; small ® after GRAYGUSE. |
| D18 | Status bar: no "!"; clock "2105 hrs (+11 UTC)" over "1105 ZULU", same size; one date; "Signed in" pulses subtly; icons show 1–3 bars (≤33 / ≤66 / >66 %) for volume, Wi-Fi, battery; fixed-width indicators. |
| D19 | Info messages: black box, green outline + label, magenta text. Warnings/errors unchanged (red). |
| D20 | Apps use BACK with a left chevron in the same place. |
| D21 | F3 also switches Wi-Fi (and Bluetooth) off on the Windows testbench; still GrayGuse-scoped for all other traffic. |
| D22 | Every note/log/route carries `[SEC=OFFICIAL]`; medical items `[SEC=OFFICIAL - SENSITIVE MEDICAL DATA]` (spelling of "SENSITIVE" corrected from the request). |
| D23 | Installer places data in `C:\GRAYGUSE PC` with the approved folder set (+ `medical\Med Info`, `NAV\maps|elevation|routes`, `photos\edited`, `office\notes`). |
| D24 | Built-in file browser, 5 tiles across (file-type logo + name). |
| D25 | Coms: Radio type screen (UHF/VHF/HF) → tuner. UHF CH1–80 (supplied table), VHF by MHz (supplied plan), HF free kHz + marine D&S presets. Emergency channels red. Push-to-talk wording. PTT WAIT 0.5 s, 0.3 s tail. Morse TX + simulated loopback + translate; hardware retrofit via RadioLink. Export/Update Office note named `BAND-TOKEN-DDMMMYYYY-HHMMZ-USERn`. |
| D26 | Medical: key required each time the tab is opened (and after 10 min idle); CASEVAC = 9-line + MIST-AT; minor log fields as proposed; PDF export (unencrypted, marked on every page). |
| D27 | Maps: MGRS + lat/long; true + magnetic headings (plus mils); movement types walk/run/camo/vehicle; maximum-detail map pack (z15) + terrain (z12) built on the PC. |
| D28 | LLM: Qwen3-8B Q4_K_M GGUF via llama.cpp `llama-server` from USB (no llamafile). |

### Implementation choices (Beta 2)
- RAW: embedded-preview extraction instead of LibRaw (LibRaw-WASM needs cross-origin-isolated threads). Edits apply to the preview.
- Map pack covers NSW + QLD in full (a superset of the 300 km coastal band) – simpler and larger, as requested.
- Assisted NSIS installer is built with makensis directly (electron-builder's NSIS target needs Wine on Linux).
- `GRAYGUSE_SOFTWARE_GL=1` enables SwiftShader WebGL for PCs/VMs without a usable GPU (used by the tests).

## Beta 3 (approved 03NOV2026)

| # | Decision |
|---|---|
| D29 | Countdown end: persistent ACK alert; tone repeats until ACK (silent in Night/Quiet). Banner countdown flashes red/black; others alert bottom-right. |
| D30 | Error while holding a key (e.g. F4 with no channel) holds the error tone until release. |
| D31 | F12: hold 3 s, then confirm. Fast siren from the three tones + flashing red label until confirm/cancel; silent in Night, Quiet or when muted. |
| D32 | UAV: CONNECT UAV in the right panel; placeholders `LINK: NOT CONNECTED`, `WARNING: PLACEHOLDER INFO`; kt / ft / hPa. |
| D33 | PTD: the last app stays in the main panel after BACK until another app is launched; side/bottom panels do not keep the app; logo after sign-in. Medical Logs red in the launcher. |
| D34 | SysFunc: volume/brightness, Night, mute, WLAN/BT, units, F3 isolation, shut down/restart (confirmed), system info, colour schemes; Linux-only items marked `*`. Only the admin creates users. |
| D35 | "Wi-Fi" renamed WLAN everywhere. Coms: WLAN manager, Ethernet info, Bluetooth manager, Cellular via KDE Connect (implemented in GrayGuse; phone runs the KDE Connect app), Signal via signal-cli (≤ 5 chats). |
| D36 | Contacts: one shared encrypted document; every user unlocks it with their own key (key slots); the admin is asked to set it up at first start. |
| D37 | F3 isolates the whole PC (all adapters via the SYSTEM task, BT off, all GrayGuse links); pressing again restores exactly the previous state; also in SysFunc. |
| D38 | Browser: built-in, ≤ 10 tabs, no history, in-memory session, insecure warning, camera/mic/location/pop-ups blocked, downloads to `GRAYGUSE PC\downloads`, search DuckDuckGo Lite, KILL ALL CONNECTIONS = F3. |
| D39 | Maps: GR (MGRS) rulers with lat/long toggle, compass rose; grid follows the UTM zone at the map centre; click adds POI (PAN/ADD POI removed); "Explore and POIs" / "Routes"; right-click vertex = stop, right-click leg = speed; duration/gain/descent; imperial option. GPS + weather-sensor retrofit points. |
| D40 | Satellite imagery: NSW Spatial Services (CC BY 4.0), 4 m to 250 km inland + 0.25 m Grafton→QLD border region; replaces the street map except in QLD; hybrid labels off by default; separate updatable pack. |
| D41 | Image Analyse: wheel zoom; click = dot + label; Shift-click chains lines (release Shift ends); right-click names/deletes; annotations saved beside the photo (`.ggann.json`) + annotated export. Import shows removable media automatically ("NO REMOVABLE MEDIA FOUND"), then IMPORT TO LOCAL DRIVE or EDIT FIRST (queue with COMPLETE / SAVE ALL TO LOCAL DRIVE → `photos\edited`). |
| D42 | Medical forms simplified to a single column; Beta 2 logs migrate automatically. |

### Implementation choices (Beta 3)
- KDE Connect certificates are built with a ~150-line DER encoder instead of node-forge (current node-forge releases had open advisories whose fixes were too new to adopt).
- Browser pop-ups: `allowpopups` is set on each `<webview>` only so that every window request reaches the main-process handler, which always denies it; user link clicks that ask for a new tab open a GrayGuse tab instead.
- Removable media on Windows = drive type Removable **or** a USB/SD/MMC bus (USB hard drives report "Fixed").
- Image annotations use image-pixel coordinates, so they stay aligned at any zoom and in the export.

## Beta 4 (approved 05NOV2026)

See `docs/BETA4-SPEC.md`. Implementation choices:
- DJI control goes through an Android bridge (GrayGuse Terminal Lite running DJI Mobile SDK v5): DJI offers no Windows/Linux flight-control SDK. Target aircraft Mini 3 / 3 Pro / 4 Pro (original Mavic Pro unsupported by MSDK v5). Thermal mod = separate video source; payload drop = bottom auxiliary light pulse.
- Keyboard control must be switched on in the cockpit and only acts while UAV Cockpit is on screen; the bridge hovers after 500 ms without stick messages.
- Radio: USB audio + serial RTS PTT (Digirig-type). Channel programming over USB deferred until the Baofeng model is known.
- Transcription: whisper.cpp bundled; the English base model is downloaded once (huggingface.co was blocked in the build environment) or copied into tools/whisper.
- Companion link separate from the UAV link (different ports, per-device tokens). Medical sync exchanges encrypted envelopes only; the terminal returns the user's wrapped data key after password verification, the phone unwraps with the encryption key.
- Phone apps: one web code base (React) for Lite and FT1515, Capacitor 8 flavours; ZEROISE = lock screen (device-admin force-lock) + clearApplicationUserData (apps cannot power phones off).
- Place search covers all of Australia (GeoNames ≥ 1000 people).
- A fourth tone (message chirp) was added to the three speaker tones by request.
- MapLibre upgraded to 6.14 for GHSA-jrc7-96c5-q579.
