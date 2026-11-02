/**
 * GrayGuse main process: window, protocols, global F-key capture, IPC, services, lifecycle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, ipcMain, webContents, type WebContents } from 'electron';
import { ALL_RIGHTS, SignInGuard, UserStore, ProvisionError } from '../core/auth';
import { isFKey } from '../core/fkeys';
import { loadJson, saveJson } from '../core/storage';
import { DEFAULT_SETTINGS, sanitiseSettings, type Settings } from '../core/settings';
import { nightTarget } from '../core/status';
import type { AuthState, ComsKillResult, FKeyEvent, SessionInfo, SignInResponse } from '../core/ipcContract';
import type { RadioSelection } from '../core/radio/common';
import type { LlmMessage } from '../core/llm';
import type { SystemStatusProvider } from '../hal/interfaces';
import { MockSatReceiver, MockUavLink, SimulatedRadio, UnsupportedLeds } from '../hal/mock/mockDevices';
import { UnavailableStatusProvider } from '../hal/unavailableStatus';
import { WindowsStatusProvider } from '../hal/windows/windowsStatus';
import { Logger } from './logger';
import { resolvePaths, resourcePath } from './paths';
import { ComsKill } from './comsKill';
import { GgFs } from './ggfs';
import { installProtocols, registerSchemes } from './protocols';
import { MedicalVault } from './medical';
import { LlmService } from './llm';
import { NavService } from './nav';

registerSchemes();

// Software WebGL fallback (SwiftShader) for machines without a usable GPU (and for headless tests).
// Map rendering needs WebGL; only local content uses it in this build.
if (process.env.GRAYGUSE_SOFTWARE_GL === '1') {
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
}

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
const ggfs = new GgFs();
const medical = new MedicalVault(users, ggfs);
const nav = new NavService(ggfs, comsKill);
const llm = new LlmService(ggfs, (m) => log.info(m), (s) => win?.webContents.send('gg:llm-status', s));

/** Radios GrayGuse switched off on F3 (only these are restored). */
let killedRadios: { wifiRadio: boolean; wifiProfile: string | null; bt: boolean } = { wifiRadio: false, wifiProfile: null, bt: false };

let win: BrowserWindow | null = null;
let quietMutedSystem = false;

process.on('uncaughtException', (e) => log.error(`uncaught: ${e.stack ?? e}`));
process.on('unhandledRejection', (e) => log.error(`unhandled rejection: ${String(e)}`));

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

/**
 * Capture F1–F12 before any page can consume them. Key-down is observed but not consumed
 * (consuming it makes Chromium drop the matching key-up, breaking press-and-hold); key-up is consumed.
 */
function hookFKeys(wc: WebContents) {
  wc.on('before-input-event', (event, input) => {
    const key = isFKey(input.key) ? input.key : isFKey(input.code) ? input.code : null;
    if (!key) return;
    if (input.type !== 'keyDown' && input.type !== 'keyUp') return;
    if (input.type === 'keyUp') event.preventDefault();
    const e: FKeyEvent = { key, phase: input.type === 'keyDown' ? 'down' : 'up', repeat: !!input.isAutoRepeat };
    win?.webContents.send('gg:fkey', e);
  });
}

function requireSession(): SessionInfo {
  if (!currentSession) throw new Error('NOT SIGNED IN');
  return currentSession;
}

function createWindow() {
  const size = /^(\d+)x(\d+)$/.exec(process.env.GRAYGUSE_WINDOW_SIZE ?? '');
  win = new BrowserWindow({
    width: size ? Number(size[1]) : 1600, height: size ? Number(size[2]) : 1000, useContentSize: true,
    minWidth: 1024, minHeight: 640,
    backgroundColor: '#000000',
    show: false,
    title: 'GrayGuse F-TERMINAL 1515',
    icon: resourcePath('icon.png'),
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
  win.webContents.setWindowOpenHandler(({ url }) => { log.warn(`blocked window.open to ${url}`); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', (_e, d) => log.error(`renderer gone: ${d.reason}`));
  void win.loadURL('ggapp://app/index.html');
  win.on('closed', () => { win = null; });
}

/** Wrap a handler so it requires a signed-in session. */
function authed<A extends unknown[], R>(fn: (...a: A) => R) {
  return (_e: unknown, ...a: A) => { requireSession(); return fn(...a); };
}

async function setComsKilled(killed: boolean): Promise<ComsKillResult> {
  const details: string[] = [];
  if (killed) {
    comsKill.set(true);
    await radio.disconnect(); await uav.disconnect(); await sat.disconnect();
    details.push('GRAYGUSE LINKS CUT');
    const snap = await status.snapshot();
    // Wi-Fi: switch the radio off; if Windows refuses, disconnect the network instead.
    killedRadios = { wifiRadio: false, wifiProfile: null, bt: false };
    if (snap.wifi.kind === 'ok') {
      const r = await status.setRadio('WiFi', false);
      if (r.ok) { killedRadios.wifiRadio = true; details.push('WI-FI OFF'); }
      else {
        const d = await status.wifiDisconnect();
        if (d.ok) { killedRadios.wifiProfile = d.profile; details.push('WI-FI DISCONNECTED'); }
        else details.push('WI-FI: NOT CONTROLLABLE');
        log.warn(`F3 wifi radio: ${r.detail}; disconnect: ${d.detail}`);
      }
    } else details.push(snap.wifi.kind === 'off' ? 'WI-FI ALREADY OFF' : 'WI-FI: UNAVAILABLE');
    if (snap.bluetooth.kind === 'ok') {
      const r = await status.setRadio('Bluetooth', false);
      if (r.ok) { killedRadios.bt = true; details.push('BT OFF'); } else { details.push('BT: NOT CONTROLLABLE'); log.warn(`F3 bt: ${r.detail}`); }
    } else details.push(snap.bluetooth.kind === 'off' ? 'BT ALREADY OFF' : 'BT: UNAVAILABLE');
  } else {
    comsKill.set(false);
    details.push('GRAYGUSE LINKS PERMITTED');
    if (killedRadios.wifiRadio) { const r = await status.setRadio('WiFi', true); details.push(r.ok ? 'WI-FI ON' : 'WI-FI: TURN ON MANUALLY'); }
    else if (killedRadios.wifiProfile) { const r = await status.wifiConnect(killedRadios.wifiProfile); details.push(r.ok ? 'WI-FI RECONNECTING' : 'WI-FI: RECONNECT MANUALLY'); }
    if (killedRadios.bt) { const r = await status.setRadio('Bluetooth', true); details.push(r.ok ? 'BT ON' : 'BT: TURN ON MANUALLY'); }
    killedRadios = { wifiRadio: false, wifiProfile: null, bt: false };
  }
  log.info(`coms kill ${killed ? 'ENGAGED' : 'RELEASED'}: ${details.join(', ')}`);
  return { killed: comsKill.killed, details };
}

function registerIpc() {
  // ---- auth
  ipcMain.handle('auth:state', (): AuthState => ({ db: dbState, session: currentSession, attemptsRemaining: guard.remaining }));
  ipcMain.handle('auth:provision', async (_e, username: string, password: string, encryptionKey: string) => {
    if (dbState !== 'missing') return { ok: false, error: 'ALREADY PROVISIONED' };
    try {
      await users.addUser(String(username), String(password), String(encryptionKey), [ALL_RIGHTS]);
      dbState = 'ok';
      log.info('first-run provisioning complete (user 1 created)');
      return { ok: true };
    } catch (e) {
      if (e instanceof ProvisionError) return { ok: false, error: e.message };
      log.error(`provision failed: ${String(e)}`);
      return { ok: false, error: 'PROVISIONING FAILED' };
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
      log.warn('maximum sign-in attempts reached – terminating GrayGuse');
      setTimeout(() => app.exit(3), 2500);
    }
    return { ok: false, error: r.result === 'user-not-found' ? 'USER NOT FOUND' : 'INCORRECT PASSWORD', attemptsRemaining: f.remaining, terminate: f.terminate };
  });
  ipcMain.handle('auth:signOut', async () => {
    if (currentSession) log.info(`sign-out: user ${currentSession.userNumber}`);
    currentSession = null;
    medical.lock();
    llm.stop();
    await radio.pttUp();
  });

  // ---- system
  ipcMain.handle('sys:snapshot', () => status.snapshot());
  ipcMain.handle('sys:adapters', () => ({ status: status.info.label, uav: uav.info.label, radio: radio.info.label, sat: sat.info.label, platform: process.platform, pcRoot: ggfs.root, beta: true }));
  ipcMain.handle('sys:applyNight', async () => {
    const snap = await status.snapshot();
    let brightness = 'BRIGHTNESS N/A';
    let volume = 'VOLUME N/A';
    if (snap.brightness.kind === 'ok') {
      const t = nightTarget(snap.brightness.value.level, settings.nightBrightnessCap);
      if (t === null) brightness = `BRIGHTNESS ${snap.brightness.value.level}%`;
      else { const r = await status.setBrightness(t); brightness = r.kind === 'ok' ? `BRIGHTNESS ${r.value.level}%` : 'BRIGHTNESS NOT SET'; }
    }
    if (snap.volume.kind === 'ok') {
      const t = nightTarget(snap.volume.value.level, settings.nightVolumeCap);
      if (t === null) volume = `VOLUME ${snap.volume.value.level}%`;
      else { const r = await status.setVolume(t); volume = r.kind === 'ok' ? `VOLUME ${r.value.level}%` : 'VOLUME NOT SET'; }
    }
    log.info(`night applied: ${brightness}; ${volume}`);
    return { brightness, volume };
  });
  ipcMain.handle('sys:setQuiet', async (_e, on: boolean) => {
    for (const wc of webContents.getAllWebContents()) wc.setAudioMuted(!!on);
    let systemMuted = false;
    if (on) {
      const snap = await status.snapshot();
      if (snap.volume.kind === 'ok' && !snap.volume.value.muted) quietMutedSystem = await status.setMute(true);
      systemMuted = quietMutedSystem || (snap.volume.kind === 'ok' && snap.volume.value.muted);
    } else if (quietMutedSystem) { await status.setMute(false); quietMutedSystem = false; }
    const u = on ? await uav.holdPosition() : await uav.resume();
    const l = await leds.setAllOff(!!on);
    log.info(`quiet ${on ? 'ON' : 'OFF'}; system muted=${systemMuted}; uav=${u.detail}; leds=${l.detail}`);
    return { systemMuted, uav: u.detail, leds: l.supported ? 'LEDS OFF' : 'LED CONTROL N/A' };
  });
  ipcMain.handle('sys:setComsKilled', (_e, killed: boolean) => setComsKilled(!!killed));
  ipcMain.handle('sys:quit', () => app.quit());

  // ---- radio (simulated)
  ipcMain.handle('radio:select', authed((sel: RadioSelection) => radio.select(sel)));
  ipcMain.handle('radio:ptt', (_e, down: boolean) => (down ? radio.pttDown() : radio.pttUp()));
  ipcMain.handle('radio:morse', authed((morse: string, timeline: Array<[boolean, number]>) => {
    if (comsKill.killed) throw new Error('COMS KILLED');
    return radio.transmitMorse(String(morse), timeline);
  }));
  radio.onReceive((seg) => win?.webContents.send('gg:radio-rx', seg));

  // ---- files
  ipcMain.handle('fs:roots', authed(() => ggfs.roots()));
  ipcMain.handle('fs:list', authed((d: string) => ggfs.list(d)));
  ipcMain.handle('fs:readText', authed((p: string) => ggfs.readText(p)));
  ipcMain.handle('fs:writeText', authed((p: string, t: string) => ggfs.writeText(p, t)));
  ipcMain.handle('fs:readBinary', authed((p: string) => ggfs.readBinary(p)));
  ipcMain.handle('fs:readRange', authed((p: string, o: number, l: number) => ggfs.readRange(p, o, l)));
  ipcMain.handle('fs:writeBinary', authed((p: string, d: Uint8Array) => ggfs.writeBinary(p, d)));
  ipcMain.handle('fs:remove', authed((p: string) => ggfs.remove(p)));
  ipcMain.handle('fs:copyInto', authed((s: string, d: string) => ggfs.copyInto(s, d)));
  ipcMain.handle('fs:search', authed((q: string, u?: string) => ggfs.search(q, u)));

  // ---- medical (encrypted)
  ipcMain.handle('med:unlock', async (_e, key: string) => {
    const s = requireSession();
    const ok = await medical.unlock(s.userNumber, String(key));
    log.info(`medical unlock user ${s.userNumber}: ${ok ? 'OK' : 'WRONG KEY'}`);
    return ok;
  });
  ipcMain.handle('med:lock', () => medical.lock());
  ipcMain.handle('med:isUnlocked', () => medical.isUnlocked());
  ipcMain.handle('med:list', authed(() => medical.list()));
  ipcMain.handle('med:get', authed((id: string) => medical.get(id)));
  ipcMain.handle('med:save', authed((l: unknown) => medical.save(l)));
  ipcMain.handle('med:remove', authed((id: string) => medical.remove(id)));
  ipcMain.handle('med:exportPdf', authed(async (id: string) => { const p = await medical.exportPdf(id); log.warn(`medical log exported to PDF: ${path.basename(p)}`); return p; }));

  // ---- local LLM
  ipcMain.handle('llm:detect', authed(() => llm.detect()));
  ipcMain.handle('llm:start', authed((m: string) => llm.start(String(m))));
  ipcMain.handle('llm:stop', () => llm.stop());
  ipcMain.on('llm:chat', (e, id: number, msgs: LlmMessage[]) => {
    if (!currentSession) return;
    llm.chat(id, msgs, (c) => { if (!e.sender.isDestroyed()) e.sender.send('gg:llm-chunk', c); });
  });
  ipcMain.on('llm:abort', (_e, id: number) => llm.abort(id));

  // ---- navigation (online)
  ipcMain.handle('nav:weather', authed((lat: number, lon: number) => nav.weather(Number(lat), Number(lon))));
  ipcMain.handle('nav:elevation', authed((pts: Array<{ lat: number; lon: number }>) => nav.elevation(pts.slice(0, 500))));

  // ---- settings
  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('settings:set', async (_e, s: unknown) => {
    requireSession();
    settings = sanitiseSettings(s);
    await saveJson(paths.settings, settings);
    return settings;
  });

  ipcMain.on('log', (_e, level: 'info' | 'warn' | 'error', message: string) => log.write(level, `[ui] ${String(message)}`));
}

/** Places the map-pack builder into GRAYGUSE PC/NAV/maps (never overwrites user files). */
async function installMapPackTools() {
  const dest = ggfs.pc('NAV/maps');
  for (const f of ['BUILD-MAP-PACK.ps1', 'BUILD-MAP-PACK.cmd', 'README.txt']) {
    const target = path.join(dest, f);
    try { await fs.promises.copyFile(resourcePath(path.join('map-pack', f)), target, fs.constants.COPYFILE_EXCL); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') log.warn(`map-pack tool ${f}: ${String(e)}`); }
  }
}

app.whenReady().then(async () => {
  log.info(`GrayGuse ${app.getVersion()} starting on ${process.platform}; data=${paths.data}; windowed=${windowed}`);
  dbState = await users.load();
  if (dbState === 'corrupt') log.error('users.json is corrupt and no usable backup exists – sign-in disabled');
  const s = await loadJson(paths.settings, (v): v is unknown => typeof v === 'object' && v !== null);
  settings = s.status === 'ok' ? sanitiseSettings(s.data) : DEFAULT_SETTINGS;
  if (s.status === 'corrupt') log.warn('settings.json corrupt – defaults used');
  try {
    log.info(`GRAYGUSE PC at ${await ggfs.init((m) => log.warn(m))}`);
    await installMapPackTools();
  } catch (e) { log.error(String(e)); }

  installProtocols(path.join(__dirname, '../renderer'), ggfs);
  comsKill.install();
  app.on('web-contents-created', (_e, wc) => {
    hookFKeys(wc);
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  });
  registerIpc();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => {
  llm.stop();
  medical.lock();
  status.dispose();
  log.info('GrayGuse shut down');
  log.close();
});
