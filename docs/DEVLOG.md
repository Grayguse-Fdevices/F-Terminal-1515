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
