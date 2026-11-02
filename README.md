# GrayGuse® F-TERMINAL 1515 — Windows beta

Windows 10/11 is the **testbench** for the GrayGuse beta. The final product is a Linux field terminal
that boots straight into GrayGuse. All hardware links (UAV, radio, satellite) are **mock backends**
in this beta and are labelled as such.

## Run the packaged beta (Windows)

1. Download `GrayGuse-F-TERMINAL-<version>-win-x64.exe` (portable – no installer).
2. Run it. Windows SmartScreen will warn because the exe is unsigned: *More info → Run anyway*.
3. First run shows **INITIAL PROVISIONING**: enter User 1's username, password and encryption key.
   This screen only appears when no user database exists.
4. GrayGuse opens full-screen (kiosk). Use **SysFunc Admin → EXIT GRAYGUSE** or Alt+F4 to quit.
   Start with `--windowed` for a normal window.

Data: `%APPDATA%\GrayGuse` (users.json, settings.json). Logs: `%LOCALAPPDATA%\GrayGuse\logs`.
Delete `%APPDATA%\GrayGuse` to start again from provisioning.

## Develop

Requires Node.js 22.

```bash
npm install
npm start                  # build + run windowed
npm test                   # unit tests (Vitest)
npm run test:e2e           # end-to-end tests driving the real Electron app (Linux: prefix with xvfb-run -a)
npm run dist:win           # build release/GrayGuse-F-TERMINAL-<version>-win-x64.exe (works from Linux or Windows)
```

Environment overrides (testing): `GRAYGUSE_DATA_DIR`, `GRAYGUSE_WINDOWED=1`, `GRAYGUSE_WINDOW_SIZE=1600x1000`, `GRAYGUSE_LOG_STDOUT=1`.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – structure, layers, lifecycle, F-keys
- [docs/DECISIONS.md](docs/DECISIONS.md) – approved decisions and their rationale
- [docs/SECURITY.md](docs/SECURITY.md) – credentials, encryption, zeroisation, beta limitations
- [docs/LIMITATIONS.md](docs/LIMITATIONS.md) – OS limitations, status-bar sources, manual test list
- [docs/DEVLOG.md](docs/DEVLOG.md) – development log
