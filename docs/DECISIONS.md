# Decisions (approved 02NOV2026 unless noted)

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
