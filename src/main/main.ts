/**
 * GrayGuse main process: window, global F-key capture, IPC, adapters, lifecycle.
 */
import path from 'node:path';
import { app, BrowserWindow, ipcMain, webContents, type WebContents } from 'electron';
import { ALL_RIGHTS, SignInGuard, UserStore, ProvisionError } from '../core/auth';
import { isFKey } from '../core/fkeys';
import { loadJson, saveJson } from '../core/storage';
import { DEFAULT_SETTINGS, sanitiseSettings, type Settings } from '../core/settings';
import { nightTarget } from '../core/status';
import type { AuthState, FKeyEvent, SessionInfo, SignInResponse } from '../core/ipcContract';
import type { SystemStatusProvider, RadioBand } from '../hal/interfaces';
import { MockSatReceiver, MockUavLink, SimulatedRadio, UnsupportedLeds } from '../hal/mock/mockDevices';
import { UnavailableStatusProvider } from '../hal/unavailableStatus';
import { WindowsStatusProvider } from '../hal/windows/windowsStatus';
import { Logger } from './logger';
import { resolvePaths, resourcePath } from './paths';
import { ComsKill } from './comsKill';

const paths = resolvePaths();
const log = new Logger(paths.logs);
const windowed = process.argv.includes('--windowed') || process.env.GRAYGUSE_WINDOWED === '1';

const users = new UserStore(paths.users);
const guard = new SignInGuard();
let dbState: AuthState['db'] = 'missing';
let currentSession: SessionInfo | null = null;
let settings: Settings = DEFAULT_SETTINGS;

const status: SystemStatusProvider = process.platform === 'win32'
  ? new WindowsStatusProvider(resourcePath('sysinfo-win.ps1'), (m) => log.warn(m))
  : new UnavailableStatusProvider(`No ${process.platform} status adapter in this beta (Windows testbench only)`);
const uav = new MockUavLink();
const radio = new SimulatedRadio();
const sat = new MockSatReceiver();
const leds = new UnsupportedLeds();
const comsKill = new ComsKill();

let win: BrowserWindow | null = null;
let quietMutedSystem = false;

process.on('uncaughtException', (e) => log.error(`uncaught: ${e.stack ?? e}`));
process.on('unhandledRejection', (e) => log.error(`unhandled rejection: ${String(e)}`));

if (!app.requestSingleInstanceLock()) {
  app.quit();
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

/** Capture F1–F12 before any page (text fields, embedded browser tabs) can consume them. */
function hookFKeys(wc: WebContents) {
  wc.on('before-input-event', (event, input) => {
    if (!isFKey(input.key) && !isFKey(input.code)) return;
    const key = isFKey(input.key) ? input.key : input.code;
    if (!isFKey(key)) return;
    if (input.type !== 'keyDown' && input.type !== 'keyUp') return;
    // Do NOT preventDefault key-down: Chromium then suppresses the matching key-up, which
    // would break press-and-hold (F4 PTT, F12 hold). Pages still receive F-key events, but
    // GrayGuse always sees them first and pages cannot block them. The GrayGuse UI itself
    // swallows F-keys in the renderer (see installFKeys) so they trigger no default actions.
    if (input.type === 'keyUp') event.preventDefault();
    const e: FKeyEvent = { key, phase: input.type === 'keyDown' ? 'down' : 'up', repeat: !!input.isAutoRepeat };
    win?.webContents.send('gg:fkey', e);
  });
}

function requireSession(): SessionInfo {
  if (!currentSession) throw new Error('not signed in');
  return currentSession;
}

function createWindow() {
  const size = /^(\d+)x(\d+)$/.exec(process.env.GRAYGUSE_WINDOW_SIZE ?? '');
  win = new BrowserWindow({
    width: size ? Number(size[1]) : 1600, height: size ? Number(size[2]) : 1000, useContentSize: true, minWidth: 1024, minHeight: 640,
    backgroundColor: '#000000',
    show: false,
    title: 'GrayGuse F-TERMINAL 1515',
    autoHideMenuBar: true,
    kiosk: !windowed,
    fullscreen: !windowed,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.setMenu(null);
  win.once('ready-to-show', () => win?.show());
  win.on('blur', () => win?.webContents.send('gg:focus-lost'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    log.warn(`blocked window.open to ${url}`);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', (_e, d) => log.error(`renderer gone: ${d.reason}`));
  void win.loadFile(path.join(__dirname, '../renderer/index.html'));
  win.on('closed', () => { win = null; });
}

function registerIpc() {
  ipcMain.handle('auth:state', (): AuthState => ({ db: dbState, session: currentSession, attemptsRemaining: guard.remaining }));

  ipcMain.handle('auth:provision', async (_e, username: string, password: string, encryptionKey: string) => {
    if (dbState !== 'missing') return { ok: false, error: 'TERMINAL ALREADY PROVISIONED' };
    try {
      await users.addUser(String(username), String(password), String(encryptionKey), [ALL_RIGHTS]);
      dbState = 'ok';
      log.info('first-run provisioning complete (user 1 created)');
      return { ok: true };
    } catch (e) {
      if (e instanceof ProvisionError) return { ok: false, error: e.message };
      log.error(`provision failed: ${String(e)}`);
      return { ok: false, error: 'PROVISIONING FAILED – SEE LOG' };
    }
  });

  ipcMain.handle('auth:signIn', async (_e, username: string, password: string): Promise<SignInResponse> => {
    if (dbState !== 'ok') return { ok: false, error: 'NOT PROVISIONED', attemptsRemaining: guard.remaining, terminate: false };
    const r = await users.verify(String(username), String(password));
    if (r.result === 'ok') {
      guard.reset();
      currentSession = { userNumber: r.user.number, rights: r.user.rights, startedAt: Date.now() };
      log.info(`sign-in: user ${r.user.number}`);
      return { ok: true, session: currentSession };
    }
    const f = guard.recordFailure();
    log.warn(`sign-in failed (${r.result}); ${f.remaining} attempts remaining`);
    if (f.terminate) {
      // Approved beta interpretation: 3rd failure ends the GrayGuse process (no data wipe yet).
      log.warn('maximum sign-in attempts reached – terminating GrayGuse');
      setTimeout(() => app.exit(3), 2500);
    }
    return { ok: false, error: r.result === 'user-not-found' ? 'USER NOT FOUND' : 'INCORRECT PASSWORD', attemptsRemaining: f.remaining, terminate: f.terminate };
  });

  ipcMain.handle('auth:signOut', async () => {
    if (currentSession) log.info(`sign-out: user ${currentSession.userNumber}`);
    currentSession = null;
    await radio.pttUp();
  });

  ipcMain.handle('sys:snapshot', () => status.snapshot());
  ipcMain.handle('sys:adapters', () => ({
    status: status.info.label, uav: uav.info.label, radio: radio.info.label, sat: sat.info.label, platform: process.platform, beta: true,
  }));

  ipcMain.handle('sys:applyNight', async () => {
    const snap = await status.snapshot();
    let brightness = 'BRIGHTNESS: NOT AVAILABLE';
    let volume = 'VOLUME: NOT AVAILABLE';
    if (snap.brightness.kind === 'ok') {
      const t = nightTarget(snap.brightness.value.level, settings.nightBrightnessCap);
      if (t === null) brightness = `BRIGHTNESS ${snap.brightness.value.level}% (UNCHANGED)`;
      else {
        const r = await status.setBrightness(t);
        brightness = r.kind === 'ok' ? `BRIGHTNESS → ${r.value.level}%` : 'BRIGHTNESS: COULD NOT SET';
      }
    }
    if (snap.volume.kind === 'ok') {
      const t = nightTarget(snap.volume.value.level, settings.nightVolumeCap);
      if (t === null) volume = `VOLUME ${snap.volume.value.level}% (UNCHANGED)`;
      else {
        const r = await status.setVolume(t);
        volume = r.kind === 'ok' ? `VOLUME → ${r.value.level}%` : 'VOLUME: COULD NOT SET';
      }
    }
    log.info(`night applied: ${brightness}; ${volume}`);
    return { brightness, volume };
  });

  ipcMain.handle('sys:setQuiet', async (_e, on: boolean) => {
    for (const wc of webContents.getAllWebContents()) wc.setAudioMuted(!!on);
    let systemMuted = false;
    if (on) {
      const snap = await status.snapshot();
      if (snap.volume.kind === 'ok' && !snap.volume.value.muted) {
        quietMutedSystem = await status.setMute(true);
      }
      systemMuted = quietMutedSystem || (snap.volume.kind === 'ok' && snap.volume.value.muted);
    } else if (quietMutedSystem) {
      await status.setMute(false);
      quietMutedSystem = false;
    }
    const u = on ? await uav.holdPosition() : await uav.resume();
    const l = await leds.setAllOff(!!on);
    log.info(`quiet ${on ? 'ON' : 'OFF'}; system muted=${systemMuted}; uav=${u.detail}; leds=${l.detail}`);
    return { systemMuted, uav: u.detail, leds: l.supported ? 'LEDS OFF' : 'LED CONTROL NOT SUPPORTED' };
  });

  ipcMain.handle('sys:setComsKilled', async (_e, killed: boolean) => {
    comsKill.set(!!killed);
    if (killed) { await radio.disconnect(); await uav.disconnect(); await sat.disconnect(); }
    log.info(`coms kill ${killed ? 'ENGAGED' : 'RELEASED'}`);
    return { killed: comsKill.killed, blockedRequests: comsKill.blocked };
  });

  ipcMain.handle('sys:quit', () => app.quit());

  ipcMain.handle('radio:select', (_e, band: RadioBand, channel: number) => {
    requireSession();
    return radio.select({ band, channel, label: `${band} CH${channel}` });
  });
  ipcMain.handle('radio:ptt', (_e, down: boolean) => (down ? radio.pttDown() : radio.pttUp()));

  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('settings:set', async (_e, s: unknown) => {
    requireSession();
    settings = sanitiseSettings(s);
    await saveJson(paths.settings, settings);
    return settings;
  });

  ipcMain.on('log', (_e, level: 'info' | 'warn' | 'error', message: string) => log.write(level, `[ui] ${String(message)}`));
}

app.whenReady().then(async () => {
  log.info(`GrayGuse ${app.getVersion()} starting on ${process.platform}; data=${paths.data}; windowed=${windowed}`);
  dbState = await users.load();
  if (dbState === 'corrupt') log.error('users.json is corrupt and no usable backup exists – sign-in disabled');
  const s = await loadJson(paths.settings, (v): v is unknown => typeof v === 'object' && v !== null);
  settings = s.status === 'ok' ? sanitiseSettings(s.data) : DEFAULT_SETTINGS;
  if (s.status === 'corrupt') log.warn('settings.json corrupt – defaults used');

  comsKill.install();
  app.on('web-contents-created', (_e, wc) => hookFKeys(wc));
  registerIpc();
  createWindow();

  // Links clicked inside GrayGuse must never open an external browser silently.
  app.on('web-contents-created', (_e, wc) => wc.setWindowOpenHandler(() => ({ action: 'deny' })));
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => {
  status.dispose();
  log.info('GrayGuse shut down');
  log.close();
});
