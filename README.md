# GrayGuse® F-TERMINAL 1515 — Windows beta

Repository F-Terminal-1515: the GrayGuse beta builds for the F-Terminal 1515.

Windows 10/11 is the **testbench** for the GrayGuse beta; the final product is a Linux field terminal.
UAV, radio and satellite links are **simulated** in the beta and labelled as such.

## Install / run (Windows)

- **Installer** `GrayGuse-F-TERMINAL-<ver>-Setup-x64.exe` – per-user (no admin), creates `C:\GRAYGUSE PC`,
  desktop + Start-menu shortcuts (incl. a windowed shortcut), uninstaller. Uninstall keeps your data.
- **Portable** `GrayGuse-F-TERMINAL-<ver>-portable-x64.exe` – no install; creates `C:\GRAYGUSE PC` on first start.
- Unsigned: SmartScreen → *More info → Run anyway*.
- First start shows **INITIAL PROVISIONING** (User 1: username, password, encryption key).
- Exit: SysFunc Admin › EXIT GRAYGUSE, or Alt+F4. `--windowed` runs in a normal window.

Locations: users/settings `%APPDATA%\GrayGuse` · logs `%LOCALAPPDATA%\GrayGuse\logs` · files `C:\GRAYGUSE PC`.

Offline maps: run `C:\GRAYGUSE PC\NAV\maps\BUILD-MAP-PACK.cmd` once while online. Local LLM: see [docs/AI-MEDIA.md](docs/AI-MEDIA.md).

## Develop

Node.js 22.

```bash
npm install
npm start                # build + run windowed
npm test                 # unit tests
npm run test:e2e         # end-to-end (Linux: xvfb-run -a npm run test:e2e)
npm run dist:win         # portable exe + installer in release/ (works on Linux, no Wine)
```

Test/dev environment variables: `GRAYGUSE_DATA_DIR`, `GRAYGUSE_PC_DIR`, `GRAYGUSE_EXTRA_ROOTS`, `GRAYGUSE_AI_PATHS`,
`GRAYGUSE_WINDOWED=1`, `GRAYGUSE_WINDOW_SIZE=1600x1000`, `GRAYGUSE_SOFTWARE_GL=1`, `GRAYGUSE_LOG_STDOUT=1`.

## Documentation
[ARCHITECTURE](docs/ARCHITECTURE.md) · [DECISIONS](docs/DECISIONS.md) · [SECURITY](docs/SECURITY.md) · [LIMITATIONS & manual tests](docs/LIMITATIONS.md) · [AI media](docs/AI-MEDIA.md) · [DEVLOG](docs/DEVLOG.md)
