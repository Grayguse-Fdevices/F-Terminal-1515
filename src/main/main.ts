/**
 * GrayGuse main process: window, protocols, global F-key capture, IPC, services, lifecycle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, net, powerSaveBlocker, webContents, type WebContents } from 'electron';
import { ALL_RIGHTS, SignInGuard, UserStore, ProvisionError } from '../core/auth';
import { isFKey, topRowKey } from '../core/fkeys';
import { loadJson, saveJson } from '../core/storage';
import { DEFAULT_SETTINGS, sanitiseSettings, type Settings } from '../core/settings';
import { nightTarget } from '../core/status';
import type { AuthState, ComsKillResult, FKeyEvent, SessionInfo, SignInResponse } from '../core/ipcContract';
import type { RadioSelection } from '../core/radio/common';
import type { LlmMessage } from '../core/llm';
import type { GpsProvider, SystemStatusProvider } from '../hal/interfaces';
import { SerialGps } from '../hal/linux/serialGps';
import { WindowsGps } from '../hal/windows/windowsGps';
import { SdrReceiver, type SdrMode } from './sdr';
import { MapPackBuilder, type MapPackJob } from './mappack';
import { MAP_AREAS } from '../core/mapAreas';
import { MockSatReceiver, MockUavLink, NoGps, NoWeatherSensor, SimulatedRadio, UnsupportedLeds } from '../hal/mock/mockDevices';
import { runDownload, type AreasDoc } from './imagery/downloader';
import type { ImageryInfo } from '../core/ipcContract';
import { UnavailableStatusProvider } from '../hal/unavailableStatus';
import { WindowsStatusProvider } from '../hal/windows/windowsStatus';
import { LinuxStatusProvider } from '../hal/linux/linuxStatus';
import { LinuxNetworkControl } from '../hal/linux/linuxNetwork';
import { PlaceholderNetworkControl, WindowsNetworkControl, type NetworkControl } from '../hal/network';
import { Logger } from './logger';
import { resolvePaths, resourcePath } from './paths';
import { BrowserHost } from './browser';
import { clampStick, type TerminalMsg } from '../core/uav/protocol';
import { UavLinkServer } from './uavlink/server';
import { isLinuxTerminal, PassphraseGuard, runRoot, verifyDiskPassphrase, zeroiseDisk } from './linux/terminal';
import { applyPackage, scanUpdates, setSystemTimeZone, terminalId, UPDATE_KEY } from './linux/updates';
import { AutoMounter } from './linux/automount';
import { DriveRoles } from './drives';
import { DRIVE_ROLES, type DriveRole } from '../core/drives';
import { SpeechService } from './speech';
import { CompanionServer } from './companion/server';
import type { KdeEvent } from './kdeconnect/service';
import type { Overview, OverviewMessage } from '../core/companion/protocol';
import { GG } from '../core/ggpc';
import type { RadioLogEntry } from '../core/ipcContract';
import { ComsKill } from './comsKill';
import { GgFs } from './ggfs';
import { installProtocols, registerSchemes } from './protocols';
import { MedicalVault } from './medical';
import { LlmService } from './llm';
import { NavService } from './nav';
import { ContactsVault } from './contacts';
import { PrefsStore } from './prefs';
import { KdeConnectService } from './kdeconnect/service';
import { SignalService, findSignalCli } from './signal/service';
import QRCode from 'qrcode';
import os from 'node:os';
import { spawn } from 'node:child_process';
import type { PlatformInfo, PowerAction, SysInfo } from '../core/ipcContract';

registerSchemes();

// Software WebGL fallback (SwiftShader) for machines without a usable GPU (and for headless tests).
// Map rendering needs WebGL; only local content uses it in this build.
// --safe-graphics: no GPU at all (for PCs whose graphics driver stops Chromium from painting).
if (process.argv.includes('--safe-graphics')) app.disableHardwareAcceleration();
// Test hook: a synthetic microphone/radio input (Chromium fake media devices).
if (process.env.GRAYGUSE_FAKE_MEDIA === '1') { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); }
if (process.env.GRAYGUSE_SOFTWARE_GL === '1' || process.argv.includes('--safe-graphics')) {
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
}

const paths = resolvePaths();
const log = new Logger(paths.logs);
const windowed = process.argv.includes('--windowed') || process.env.GRAYGUSE_WINDOWED === '1';
/** GrayGuse 1.1 on the Linux terminal (Debian kiosk). */
const linuxTerminal = isLinuxTerminal();
const zeroGuard = new PassphraseGuard();
/** Removable media on the kiosk (no desktop automounter). */
const autoMount = linuxTerminal ? new AutoMounter((m) => log.info(`usb: ${m}`), () => win?.webContents.send('gg:removable-changed')) : null;
/** Drive roles (G: AI · D: IMAGE ANALYSE · F: MAPS), assigned once after installation. */
const driveRoles = new DriveRoles(path.join(paths.data, 'drives.json'),
  () => (autoMount?.devices() ?? []).map((d) => ({ uuid: d.uuid, label: d.label, size: d.size, mount: d.mountpoint, fstype: d.fstype })));
/** Terminal-side record of applied signed updates and per-user settings they set (e.g. time zone). */
interface TerminalState { applied: string[]; userTimeZones: Record<string, string> }
let termState: TerminalState = { applied: [], userTimeZones: {} };
const termStatePath = () => path.join(paths.data, 'terminal-state.json');
const DEFAULT_TZ = 'Australia/Sydney';
let currentTz: string | null = null;
async function applyUserTimeZone(userNumber: number | null) {
  if (!linuxTerminal) return;
  const tz = (userNumber !== null && termState.userTimeZones[String(userNumber)]) || DEFAULT_TZ;
  if (tz === currentTz) return;
  const r = await setSystemTimeZone(tz);
  if (r.code === 0) { currentTz = tz; log.info(`time zone ${tz}`); } else log.warn(`time zone ${tz}: ${r.err.trim()}`);
}

const users = new UserStore(paths.users);
const guard = new SignInGuard();
let dbState: AuthState['db'] = 'missing';
let currentSession: SessionInfo | null = null;
let settings: Settings = DEFAULT_SETTINGS;

const status: SystemStatusProvider = process.platform === 'win32'
  ? new WindowsStatusProvider(resourcePath('sysinfo-win.ps1'), (m) => log.warn(m))
  : linuxTerminal ? new LinuxStatusProvider()
    : new UnavailableStatusProvider(`No ${process.platform} status adapter outside the GrayGuse terminal`);
/** Separate helper process for slow network operations (scans, pairing) so the status bar never stalls. */
const netHelper = process.platform === 'win32' ? new WindowsStatusProvider(resourcePath('sysinfo-win.ps1'), (m) => log.warn(`net helper: ${m}`)) : null;
const network: NetworkControl = netHelper ? new WindowsNetworkControl((c, a) => netHelper.request(c, a))
  : linuxTerminal ? new LinuxNetworkControl() : new PlaceholderNetworkControl();
const uav = new MockUavLink();
const radio = new SimulatedRadio();
const sat = new MockSatReceiver();
const leds = new UnsupportedLeds();
const serialGps = linuxTerminal ? new SerialGps((m) => log.info(m)) : null;
const winGps = process.platform === 'win32' ? new WindowsGps(resourcePath('gps-win.ps1'), (m) => log.info(m)) : null;
const gps: GpsProvider = serialGps ?? winGps ?? new NoGps();
/** Built-in map installer (administrator): street map + terrain packs. */
const mapPack = new MapPackBuilder({
  pmtilesExe: () => { const p = process.env.GRAYGUSE_PMTILES ?? resourcePath(path.join('pmtiles', process.platform === 'win32' ? 'pmtiles.exe' : 'pmtiles')); return fs.existsSync(p) ? p : null; },
  fetch: (url, init) => { if (comsKill.killed) throw new Error('COMS KILLED (F3)'); return net.fetch(url, init as never); },
  log: (m) => log.info(`map installer: ${m}`), progress: (p) => win?.webContents.send('gg:mappack-progress', p), pcRoot: () => ggfs.root,
});
/** Optional RTL-SDR (aircraft, ships, weather-satellite pictures) for SatSystem. */
const sdr = new SdrReceiver({
  pcRoot: () => ggfs.root, log: (m) => log.info(m), changed: () => win?.webContents.send('gg:sat-changed'),
  position: () => { const v = gps.sky?.().view; return v && v.lat !== null && v.lon !== null ? { lat: v.lat, lon: v.lon, altM: v.altM ?? 0 } : null; },
  fetchText: async (url) => { if (comsKill.killed) throw new Error('COMS KILLED (F3)'); const r = await net.fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); },
});
const weatherSensor = new NoWeatherSensor();
let imageryCtl: AbortController | null = null;
const comsKill = new ComsKill();
const browser = new BrowserHost({
  comsKill,
  downloadsDir: () => path.join(ggfs.root, 'downloads'),
  send: (e) => win?.webContents.send('gg:browser-event', e),
  log: (m) => log.info(m),
});
const ggfs = new GgFs();
const medical = new MedicalVault(users, ggfs);
const nav = new NavService(ggfs, comsKill);
const contacts = new ContactsVault(users, ggfs);
const kde = new KdeConnectService({ dir: path.join(paths.data, 'kdeconnect'), deviceName: 'GrayGuse F-Terminal', log: (m) => log.info(m) });
kde.on('state', (st) => win?.webContents.send('gg:kde-state', st));
kde.on('event', (ev) => win?.webContents.send('gg:kde-event', ev));
const signal = new SignalService(path.join(paths.data, 'signal-cli'), () => findSignalCli(ggfs.root), (m) => log.info(m));
signal.on('state', (st) => win?.webContents.send('gg:signal-state', st));
signal.on('message', (m) => win?.webContents.send('gg:signal-message', m));
signal.on('call', (c) => { pushMsg('SIGNAL APP CALL', c.fromName || c.from, ''); win?.webContents.send('gg:signal-call', c); });
signal.on('message', (m) => { if (!m.outgoing) pushMsg('SIGNAL APP MSG', m.fromName || m.from, m.text); });
kde.on('event', (ev: KdeEvent) => {
  if (ev.kind === 'call' && ev.event === 'ringing' && !ev.cancelled) pushMsg('INCOMING CALL CELL', ev.contact || ev.number, '');
  if (ev.kind === 'sms') for (const m of ev.messages.filter((x) => x.incoming && x.date > Date.now() - 120_000).slice(-3)) pushMsg('CELLULAR MSG', m.address, m.body);
});
const prefs = new PrefsStore(paths.data);
const speech = new SpeechService({ resourceDir: resourcePath('whisper'), pcRoot: () => ggfs.root, log: (m) => log.info(m) });
/** Last radio transcripts (for the FT1515 companion app); newest last. */
const radioLog: RadioLogEntry[] = [];
/** Companion apps (GrayGuse Lite / FT1515): live overview + medical sync. */
const recentMsgs: OverviewMessage[] = [];
const pushMsg = (kind: OverviewMessage['kind'], from: string, preview: string) => { recentMsgs.push({ at: Date.now(), kind, from: from.slice(0, 60), preview: preview.slice(0, 140) }); if (recentMsgs.length > 20) recentMsgs.shift(); };
let uiOverview: Partial<Overview> = {};
function weatherSummary(): Overview['weather'] {
  try {
    const w = JSON.parse(fs.readFileSync(path.join(ggfs.root, 'NAV', 'weather-cache.json'), 'utf8')) as { fetchedAt: number; lat: number; lon: number; data?: { current?: Record<string, number> } };
    const c = w.data?.current ?? {};
    return { source: Date.now() - w.fetchedAt < 30 * 60_000 ? 'live' : 'cache', fetchedAt: w.fetchedAt, lat: w.lat, lon: w.lon, tempC: c.temperature_2m ?? null, windKmh: c.wind_speed_10m ?? null, windDir: c.wind_direction_10m ?? null, gustKmh: c.wind_gusts_10m ?? null, pressureHpa: c.pressure_msl ?? null, humidity: c.relative_humidity_2m ?? null, code: c.weather_code ?? null };
  } catch { return null; }
}
const companion = new CompanionServer({
  dir: path.join(paths.data, 'companion'), name: 'GrayGuse F-Terminal', log: (m) => log.info(m), hostOverride: process.env.GRAYGUSE_UAV_HOST,
  hooks: {
    verifyUser: async (u, p) => { const r = await users.verify(u, p); return r.result === 'ok' ? { ok: true, userNumber: r.user.number } : { ok: false, error: r.result === 'user-not-found' ? 'USER NOT FOUND' : 'INCORRECT PASSWORD' }; },
    vaultRecord: (n) => users.vaultRecord(n),
    medList: (o) => medical.envelopes(o),
    medGet: async (o, id) => { const env = await medical.readEnvelope(o, id); if (!env) return null; const st = await fs.promises.stat(path.join(ggfs.pc(GG.medLogs), `${id}.gglog`)); return { env, mtime: Math.round(st.mtimeMs) }; },
    medPut: (o, id, env, mtime) => medical.writeEnvelope(o, id, env, mtime),
    overview: (): Overview => ({
      at: Date.now(), terminal: 'GrayGuse F-Terminal', signedIn: !!currentSession, comsKilled: comsKill.killed,
      battery: uiOverview.battery ?? null, gps: null, weather: weatherSummary(), coms: uiOverview.coms ?? null,
      transcripts: radioLog.slice(-10), messages: recentMsgs.slice(-10),
      uav: { connected: uavLink.state().connected, aircraft: uavLink.state().aircraft?.model ?? null },
    }),
  },
});
companion.on('state', (st) => win?.webContents.send('gg:companion-state', st));
companion.on('medical-changed', () => win?.webContents.send('gg:medical-changed'));
const uavLink = new UavLinkServer({ dir: path.join(paths.data, 'uavlink'), name: 'GrayGuse F-Terminal', log: (m) => log.info(m), hostOverride: process.env.GRAYGUSE_UAV_HOST });
uavLink.on('state', (st) => win?.webContents.send('gg:uav-state', st));
uavLink.on('telemetry', (t) => win?.webContents.send('gg:uav-telemetry', t));
uavLink.on('frame', (f) => win?.webContents.send('gg:uav-frame', f));
uavLink.on('event', (ev) => win?.webContents.send('gg:uav-event', ev));
const llm = new LlmService(ggfs, (m) => log.info(m), (s) => win?.webContents.send('gg:llm-status', s));

let win: BrowserWindow | null = null;
let quietMutedSystem = false;

process.on('uncaughtException', (e) => log.error(`uncaught: ${e.stack ?? e}`));
process.on('unhandledRejection', (e) => log.error(`unhandled rejection: ${String(e)}`));

if (!app.requestSingleInstanceLock()) {
  log.warn('another GrayGuse instance is already running – asking it to show its window and exiting');
  app.quit();
}
app.on('second-instance', () => {
  log.info('second launch: bringing the window to the front');
  if (!win || win.isDestroyed()) { if (app.isReady()) createWindow(); return; }
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.show();
  win.focus();
});
app.on('child-process-gone', (_e, d) => log.error(`${d.type} process gone: ${d.reason} (exit ${d.exitCode})`));

/**
 * Capture F1–F12 (F11/F12 unused) before any page can consume them. Key-down is observed but not consumed
 * (consuming it makes Chromium drop the matching key-up, breaking press-and-hold); key-up is consumed.
 */
function hookFKeys(wc: WebContents) {
  wc.on('before-input-event', (event, input) => {
    const key = isFKey(input.key) ? input.key : isFKey(input.code) ? input.code : linuxTerminal ? topRowKey(input.code) : null;
    if (!key) return;
    if (!isFKey(input.key) && !isFKey(input.code)) event.preventDefault(); // top-row alias: no media action as well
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
    title: process.platform === 'win32' ? 'GrayGuse Windows Test Environment' : 'GrayGuse F-TERMINAL 1515',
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
      webviewTag: true,
    },
  });
  browser.attachGuard(win);
  // Radio interface PTT: Web Serial in the UI. Pick the saved port, else the usual USB-serial chips
  // (AIOC = 1209:7388; Digirig = CP210x; also CH340, FTDI, Prolific), else the first port. Never a GPS receiver.
  win.webContents.session.on('select-serial-port', (event, ports, _wc, callback) => {
    event.preventDefault();
    const hint = settings.radioSerialHint;
    const pick = ports.find((p) => hint && (p.portName === hint || p.displayName === hint))
      ?? ports.find((p) => ['1209', '10c4', '1a86', '0403', '067b'].includes(String(p.vendorId ?? '').toLowerCase()))
      ?? ports.find((p) => !/u-blox|gps|gnss/i.test(`${p.displayName ?? ''} ${p.portName}`) && String(p.vendorId ?? '').toLowerCase() !== '1546');
    log.info(`radio serial: ${ports.length} port(s); using ${pick ? `${pick.portName} ${pick.displayName ?? ''}` : 'none'}`);
    callback(pick?.portId ?? '');
  });
  win.webContents.session.setDevicePermissionHandler((d) => d.deviceType === 'serial' && d.origin.startsWith('ggapp://'));
  win.setMenu(null);
  // Show as soon as the UI has painted; if that never happens (GPU/driver trouble, a stuck renderer),
  // show the window anyway after 8 s so GrayGuse can never run invisibly.
  const t0 = Date.now();
  const fallback = setTimeout(() => {
    if (win && !win.isDestroyed() && !win.isVisible()) { log.warn('ready-to-show did not fire within 8 s – showing the window anyway'); win.show(); }
  }, 8000);
  win.once('ready-to-show', () => { clearTimeout(fallback); log.info(`window ready after ${Date.now() - t0} ms`); win?.show(); });
  win.webContents.on('did-fail-load', (_e, code, desc, url) => log.error(`UI failed to load (${code} ${desc}) ${url}`));
  win.webContents.on('preload-error', (_e, p, err) => log.error(`preload error ${p}: ${err.stack ?? err}`));
  win.webContents.on('console-message', (e) => { if (e.level === 'error') log.error(`[ui console] ${e.message.slice(0, 500)}`); });
  win.on('unresponsive', () => log.warn('window unresponsive'));
  win.on('responsive', () => log.info('window responsive again'));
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

/** What F3 changed, so restoring returns the PC to exactly its previous state. */
interface KillState { isolated: boolean; wifiRadio: boolean; wifiProfile: string | null; bt: boolean; kde: boolean; signal: boolean }
let killState: KillState | null = null;

/**
 * F3 – isolate the PC: block all GrayGuse traffic, stop phone link / Signal / simulated links, switch off every
 * network adapter (Ethernet, WLAN, cellular) via the installed SYSTEM task, and turn the Bluetooth radio off.
 * Pressing F3 again restores exactly what was changed.
 */
async function setComsKilled(killed: boolean): Promise<ComsKillResult> {
  const details: string[] = [];
  if (killed && !killState) {
    comsKill.set(true);
    const st: KillState = { isolated: false, wifiRadio: false, wifiProfile: null, bt: false, kde: kde.running, signal: signal.state().running };
    kde.stop(); signal.stop(); imageryCtl?.abort(); mapPack.stop();
    companion.stop();
    if (uavLink.state().listening) { uavLink.stop(); details.push('UAV LINK CUT – AIRCRAFT FOLLOWS ITS LINK-LOSS SETTING'); }
    await radio.disconnect(); await uav.disconnect(); await sat.disconnect();
    details.push('GRAYGUSE LINKS CUT');
    const snap = await status.snapshot();
    if (await network.isolationInstalled()) {
      const r = await network.runIsolation('Isolate');
      st.isolated = r.ok;
      details.push(r.ok ? 'ETHERNET + WLAN + CELLULAR ADAPTERS OFF' : 'ADAPTER ISOLATION FAILED');
      if (!r.ok) log.warn(`F3 isolate task: ${r.detail}`);
    } else {
      details.push(process.platform === 'win32' ? 'ETHERNET: NOT ISOLATED – SET UP IN SYSFUNC' : 'ETHERNET: LINUX BUILD *');
    }
    if (!st.isolated && snap.wifi.kind === 'ok') {
      const r = await status.setRadio('WiFi', false);
      if (r.ok) { st.wifiRadio = true; details.push('WLAN OFF'); }
      else {
        const d = await status.wifiDisconnect();
        if (d.ok) { st.wifiProfile = d.profile; details.push('WLAN DISCONNECTED'); } else details.push('WLAN: NOT CONTROLLABLE');
        log.warn(`F3 wlan radio: ${r.detail}; disconnect: ${d.detail}`);
      }
    } else if (!st.isolated) details.push(snap.wifi.kind === 'off' ? 'WLAN ALREADY OFF' : 'WLAN: UNAVAILABLE');
    if (snap.bluetooth.kind === 'ok') {
      const r = await status.setRadio('Bluetooth', false);
      if (r.ok) { st.bt = true; details.push('BT OFF'); } else { details.push('BT: NOT CONTROLLABLE'); log.warn(`F3 bt: ${r.detail}`); }
    } else details.push(snap.bluetooth.kind === 'off' ? 'BT ALREADY OFF' : 'BT: UNAVAILABLE');
    killState = st;
  } else if (!killed && killState) {
    const st = killState;
    if (st.isolated) { const r = await network.runIsolation('Restore'); details.push(r.ok ? 'NETWORK ADAPTERS RESTORED' : 'ADAPTERS: RESTORE FAILED – SEE SYSFUNC'); }
    if (st.wifiRadio) { const r = await status.setRadio('WiFi', true); details.push(r.ok ? 'WLAN ON' : 'WLAN: TURN ON MANUALLY'); }
    else if (st.wifiProfile) { const r = await status.wifiConnect(st.wifiProfile); details.push(r.ok ? 'WLAN RECONNECTING' : 'WLAN: RECONNECT MANUALLY'); }
    if (st.bt) { const r = await status.setRadio('Bluetooth', true); details.push(r.ok ? 'BT ON' : 'BT: TURN ON MANUALLY'); }
    comsKill.set(false);
    if (st.kde) await kde.start();
    if (st.signal) void signal.start();
    if (currentSession && companion.state().devices.length) void companion.listen();
    details.push('GRAYGUSE LINKS PERMITTED');
    killState = null;
  }
  log.info(`coms kill ${killed ? 'ENGAGED' : 'RELEASED'}: ${details.join(', ')}`);
  return { killed: comsKill.killed, details };
}

/** Start the phone link / Signal for the signed-in session if enabled; stop them at sign-out. */
async function startUserServices() {
  if (comsKill.killed) return;
  if (settings.phoneLink) await kde.start();
  if (settings.signalOn) void signal.start();
  if (companion.state().devices.length) void companion.listen();
}
function stopUserServices() { kde.stop(); signal.stop(); companion.dropUsers(); companion.stop(); }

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
      void startUserServices();
      void applyUserTimeZone(r.user.number);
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
    contacts.lock();
    stopUserServices();
    uavLink.stop();
    llm.stop();
    await browser.clear();
    await radio.pttUp();
    void applyUserTimeZone(null);
  });

  // ---- system
  ipcMain.handle('sys:snapshot', () => status.snapshot());
  ipcMain.handle('sys:adapters', () => ({ status: status.info.label, uav: uav.info.label, radio: radio.info.label, sat: `${gps.info.label}${sdr.state.dongle === 'present' ? ' + RTL-SDR' : ''}`, platform: process.platform, pcRoot: ggfs.root, beta: !linuxTerminal }));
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
    // F1 Quiet pauses the aircraft: the bridge is told to hold position (no-op when no bridge).
    if (on && uavLink.send({ t: 'cmd', cmd: 'hold' })) log.info('quiet: UAV HOLD sent to bridge');
    const l = await leds.setAllOff(!!on);
    log.info(`quiet ${on ? 'ON' : 'OFF'}; system muted=${systemMuted}; uav=${u.detail}; leds=${l.detail}`);
    return { systemMuted, uav: u.detail, leds: l.supported ? 'LEDS OFF' : 'LED CONTROL N/A' };
  });
  ipcMain.handle('sys:setComsKilled', (_e, killed: boolean) => setComsKilled(!!killed));
  ipcMain.handle('sys:quit', () => app.quit());
  const clamp = (v: unknown) => Math.min(100, Math.max(0, Math.round(Number(v) || 0)));
  ipcMain.handle('sys:setVolume', authed((l: number) => status.setVolume(clamp(l))));
  ipcMain.handle('sys:setMute', authed((m: boolean) => status.setMute(!!m)));
  ipcMain.handle('sys:setBrightness', authed((l: number) => status.setBrightness(clamp(l))));
  ipcMain.handle('sys:setRadio', authed((k: 'WiFi' | 'Bluetooth', on: boolean) => status.setRadio(k === 'Bluetooth' ? 'Bluetooth' : 'WiFi', !!on)));
  // Sleep is allowed signed in or not (battery critical can happen on the sign-in screen).
  ipcMain.handle('sys:platform', (): PlatformInfo => ({
    kind: linuxTerminal ? 'linux-terminal' : process.platform === 'win32' ? 'windows-beta' : 'dev',
    version: app.getVersion(), maintenance: linuxTerminal,
  }));
  ipcMain.handle('sys:zeroise', async (_e, diskPassphrase?: string) => {
    if (!linuxTerminal) {
      // Windows beta / development: sign-out only, and only for a signed-in user.
      if (!currentSession) return { ok: false, error: 'ZEROISE NOT AVAILABLE BEFORE SIGN-IN ON THIS BUILD' };
      log.warn(`zeroise (beta: sign-out only) by user ${currentSession.userNumber}`);
      return { ok: true, mode: 'signout' };
    }
    if (!currentSession) {
      if (zeroGuard.locked()) return { ok: false, error: 'TOO MANY WRONG DISK PASSPHRASES – WAIT 5 MINUTES' };
      if (!(await verifyDiskPassphrase(String(diskPassphrase ?? '')))) { zeroGuard.fail(); log.warn('zeroise: wrong Disk Passphrase'); return { ok: false, error: 'INCORRECT DISK PASSPHRASE' }; }
      zeroGuard.ok();
    }
    log.warn(`ZEROISE CONFIRMED (${currentSession ? `user ${currentSession.userNumber}` : 'sign-in screen, Disk Passphrase verified'}) – erasing disk keys`);
    // Stop everything that could write while the keys are destroyed.
    stopUserServices(); llm.stop(); medical.lock(); contacts.lock(); uavLink.stop(); companion.stop();
    win?.webContents.send('gg:zeroising');
    const r = await zeroiseDisk(); // helper erases the keys, then powers off
    if (r.code === 0) { log.warn('zeroise: disk keys destroyed – powering off'); return { ok: true, mode: 'wipe' }; }
    log.error(`zeroise helper failed (${r.code}): ${r.err.slice(0, 300)}`);
    return { ok: false, error: `ZEROISE FAILED (${r.code}) – SEE TECHNICIAN` };
  });
  ipcMain.handle('sys:sleep', async () => {
    log.warn('battery critical: sleeping');
    const [cmd, args] = process.platform === 'win32'
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"]]
      : ['systemctl', ['suspend']];
    if (process.env.GRAYGUSE_NO_POWER === '1') return { ok: true, detail: `TEST: ${cmd} sleep` };
    return new Promise((resolve) => {
      const p = spawn(cmd, args, { windowsHide: true });
      p.on('error', (e) => resolve({ ok: false, detail: e.message }));
      p.on('exit', (code) => resolve(code === 0 ? { ok: true, detail: 'SLEEPING' } : { ok: false, detail: `exit ${code}` }));
    });
  });
  ipcMain.handle('sys:power', authed(async (a: PowerAction) => {
    const s = requireSession();
    log.warn(`power ${a} requested by user ${s.userNumber}`);
    const [cmd, args] = process.platform === 'win32'
      ? ['shutdown.exe', a === 'restart' ? ['/r', '/t', '5', '/c', 'GrayGuse restart'] : ['/s', '/t', '5', '/c', 'GrayGuse shutdown']]
      : ['systemctl', [a === 'restart' ? 'reboot' : 'poweroff']];
    if (process.env.GRAYGUSE_NO_POWER === '1') return { ok: true, detail: `TEST: ${cmd} ${args.join(' ')}` };
    return new Promise((resolve) => {
      const p = spawn(cmd, args, { windowsHide: true });
      p.on('error', (e) => resolve({ ok: false, detail: e.message }));
      p.on('exit', (code) => resolve(code === 0 ? { ok: true, detail: a === 'restart' ? 'RESTARTING IN 5 s' : 'SHUTTING DOWN IN 5 s' } : { ok: false, detail: `exit ${code}` }));
    });
  }));
  ipcMain.handle('sys:info', authed(async (): Promise<SysInfo> => {
    const disk = async (label: string, p: string) => {
      try { const s = await fs.promises.statfs(p); return { label, path: p, free: s.bavail * s.bsize, total: s.blocks * s.bsize }; }
      catch { return { label, path: p, free: null, total: null }; }
    };
    const disks = [await disk('GRAYGUSE PC', ggfs.root)];
    if (settings.imageryDir) disks.push(await disk('Imagery pack', settings.imageryDir));
    const c = os.cpus();
    return { version: app.getVersion(), platform: process.platform, osRelease: os.release(), cpu: c[0]?.model ?? 'unknown', cores: c.length,
      ramTotal: os.totalmem(), ramFree: os.freemem(), uptimeSec: Math.round(os.uptime()), disks };
  }));

  // ---- users (admin only) & shared keys
  const requireAdmin = () => { const s = requireSession(); if (!users.isAdmin(s.userNumber)) throw new Error('ADMIN ONLY'); return s; };
  ipcMain.handle('users:list', () => { requireAdmin(); return users.listUsers(); });

  // ---- drive assignment (first start after installation; administrator / technician)
  const driveState = () => ({
    needed: !driveRoles.cfg.done, active: linuxTerminal || !!process.env.GRAYGUSE_TEST_DRIVES,
    roles: DRIVE_ROLES.map((r) => ({ ...r, assigned: driveRoles.cfg.roles[r.role], present: !!driveRoles.mountOf(r.role) })),
    devices: driveRoles.list().map((d) => ({ uuid: d.uuid, label: d.label, size: d.size, fstype: d.fstype, mounted: !!d.mount })),
  });
  ipcMain.handle('drives:state', async () => { requireAdmin(); if (autoMount) await autoMount.tick(); return driveState(); });
  ipcMain.handle('drives:assign', async (_e, role: DriveRole, uuid: string | null) => {
    requireAdmin();
    if (!linuxTerminal && !process.env.GRAYGUSE_TEST_DRIVES) return driveState(); // Windows: letters belong to Windows – nothing changes
    if (!DRIVE_ROLES.some((r) => r.role === role)) throw new Error('UNKNOWN ROLE');
    await driveRoles.assign(role, uuid ? String(uuid) : null);
    log.info(`drive role ${role} → ${uuid ? 'assigned' : 'cleared'}`);
    return driveState();
  });
  ipcMain.handle('drives:finish', async () => { requireAdmin(); await driveRoles.finish(); log.info('drive assignment completed'); return driveState(); });

  // ---- maintenance (admin only; real on the Linux terminal)
  const updateCtx = () => ({ version: app.getVersion(), applied: termState.applied });
  ipcMain.handle('maint:info', async () => {
    requireAdmin();
    let keyInstalled = false; try { keyInstalled = fs.existsSync(process.env.GRAYGUSE_UPDATE_KEY ?? UPDATE_KEY); } catch { /* no */ }
    return { terminal: linuxTerminal, terminalId: linuxTerminal ? terminalId() : 'WINDOWS BETA', version: app.getVersion(), keyInstalled, applied: [...termState.applied], userTimeZones: { ...termState.userTimeZones }, defaultTimeZone: DEFAULT_TZ };
  });
  ipcMain.handle('maint:scan', async () => {
    requireAdmin();
    if (autoMount) await autoMount.tick();
    const found = await scanUpdates(ggfs.removableRoots().map((r) => r.path), updateCtx());
    return found.map((f) => ({ dir: f.dir, id: f.manifest?.id ?? null, description: f.manifest?.description ?? '', created: f.manifest?.created ?? '', terminal: f.manifest?.terminal ?? '',
      packageVersion: f.manifest?.package?.version ?? null, userSettings: f.manifest?.userSettings ?? [], signature: f.signature, applicable: f.applicable, reason: f.reason }));
  });
  ipcMain.handle('maint:apply', async (_e, dir: string) => {
    requireAdmin();
    if (!linuxTerminal) return { ok: false, detail: 'UPDATES FROM USB ARE FOR THE LINUX TERMINAL. WINDOWS BETA: RUN THE NEW INSTALLER.' };
    const allowed = ggfs.removableRoots().map((r) => path.resolve(r.path));
    const d = path.resolve(String(dir));
    if (!allowed.some((r) => path.dirname(d) === r)) return { ok: false, detail: 'NOT AN UPDATE FOLDER ON A REMOVABLE DRIVE' };
    const [f] = await scanUpdates([path.dirname(d)], updateCtx());
    if (!f?.manifest || !f.applicable) return { ok: false, detail: f?.reason || 'NO UPDATE FOUND' };
    const m = f.manifest;
    for (const u of m.userSettings ?? []) if (u.timeZone) termState.userTimeZones[String(u.user)] = u.timeZone;
    termState.applied = [...termState.applied, m.id].slice(-200);
    await saveJson(termStatePath(), termState);
    log.info(`update ${m.id} accepted (${m.package ? `package ${m.package.version}` : 'settings only'})`);
    if (currentSession) void applyUserTimeZone(currentSession.userNumber);
    if (!m.package) return { ok: true, detail: `${m.id} APPLIED` };
    stopUserServices();
    const r = await applyPackage(d); // reboots on success
    if (r.code !== 0) {
      termState.applied = termState.applied.filter((x) => x !== m.id); await saveJson(termStatePath(), termState);
      log.error(`update ${m.id} install failed: ${r.err.trim()}`);
      return { ok: false, detail: `INSTALL FAILED: ${(r.err.trim() || r.out.trim()).split('\n').pop()?.slice(0, 160) ?? ''}` };
    }
    return { ok: true, detail: `${m.id} INSTALLED – RESTARTING` };
  });
  ipcMain.handle('maint:console', async (_e, username: string, password: string) => {
    const s = requireAdmin();
    if (!linuxTerminal) return { ok: false, detail: 'THE MAINTENANCE CONSOLE IS PART OF THE LINUX TERMINAL' };
    const v = await users.verify(String(username), String(password));
    if (v.result !== 'ok' || v.user.number !== s.userNumber) { log.warn('maintenance console: admin re-check failed'); return { ok: false, detail: 'ADMIN USERNAME OR PASSWORD INCORRECT' }; }
    log.warn(`maintenance console opened by user ${s.userNumber}`);
    const r = await runRoot(['maintenance'], undefined, 15_000);
    return r.code === 0 ? { ok: true, detail: 'MAINTENANCE CONSOLE ON CTRL+ALT+F2 – RETURN WITH CTRL+ALT+F1' } : { ok: false, detail: r.err.trim() || 'HELPER FAILED' };
  });
  ipcMain.handle('users:create', async (_e, u: string, p: string, k: string, adminKey: string) => {
    const s = requireAdmin();
    let grant: Record<string, Buffer> = {};
    if (users.hasShared('contacts')) {
      const g = await users.unlockAllShared(s.userNumber, String(adminKey));
      if (!g) return { ok: false, error: 'ADMIN ENCRYPTION KEY INCORRECT' };
      grant = g;
    }
    try {
      const nu = await users.addUser(String(u), String(p), String(k), [], grant);
      log.info(`user ${nu.number} created by user ${s.userNumber}`);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof ProvisionError ? e.message : 'CREATE FAILED' };
    } finally { for (const b of Object.values(grant)) b.fill(0); }
  });
  ipcMain.handle('shared:status', authed(() => ({ contacts: users.hasShared('contacts') })));
  ipcMain.handle('shared:initContacts', async (_e, k: string) => {
    const s = requireAdmin();
    try {
      const ok = await users.initShared(s.userNumber, String(k), 'contacts');
      if (ok) log.info('shared contacts key created');
      return ok ? { ok: true } : { ok: false, error: 'INCORRECT ENCRYPTION KEY' };
    } catch (e) { return { ok: false, error: e instanceof ProvisionError ? e.message : 'FAILED' }; }
  });

  // ---- contacts (shared, encrypted)
  ipcMain.handle('contacts:unlock', async (_e, k: string) => { const s = requireSession(); const r = await contacts.unlock(s.userNumber, String(k)); log.info(`contacts unlock user ${s.userNumber}: ${r}`); return r; });
  ipcMain.handle('contacts:lock', () => contacts.lock());
  ipcMain.handle('contacts:get', authed(() => contacts.read()));
  ipcMain.handle('contacts:save', authed((d: unknown) => contacts.write(d)));

  // ---- maps: imagery pack, GPS, weather sensor
  const areasDoc = (): AreasDoc => {
    for (const f of [resourcePath('nsw-areas.json'), path.join(app.getAppPath(), 'tools', 'nsw-imagery', 'nsw-areas.json')]) {
      try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* next */ }
    }
    throw new Error('Imagery area file missing');
  };
  const bboxOf = (geo: unknown): [number, number, number, number] => {
    let b: [number, number, number, number] = [180, 90, -180, -90];
    const walk = (c: unknown): void => { if (Array.isArray(c) && typeof c[0] === 'number') { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1] as number), Math.max(b[2], c[0]), Math.max(b[3], c[1] as number)]; } else if (Array.isArray(c)) c.forEach(walk); };
    walk((geo as { coordinates?: unknown })?.coordinates);
    return b;
  };
  /** Imagery folder: the one chosen, else NSW-IMAGERY found on a GRAYGUSE-MAPS drive (F: MAPS first). */
  const effectiveImageryDir = (): string => {
    if (settings.imageryDir && fs.existsSync(settings.imageryDir)) return settings.imageryDir;
    for (const r of ggfs.removableRoots()) {
      const c = path.join(r.path, 'GRAYGUSE-MAPS', 'NSW-IMAGERY');
      if (fs.existsSync(path.join(c, 'tiles'))) return c;
    }
    return settings.imageryDir;
  };
  const imageryInfo = async (): Promise<ImageryInfo> => {
    const d = areasDoc();
    const cov = d.coverage as { base?: unknown; region?: unknown };
    const dir = effectiveImageryDir();
    let meta: { updatedAt?: string } | null = null;
    try { meta = dir ? JSON.parse(await fs.promises.readFile(path.join(dir, 'meta.json'), 'utf8')) : null; } catch { meta = null; }
    let present = false;
    try { present = !!dir && (await fs.promises.readdir(path.join(dir, 'tiles'))).length > 0; } catch { present = false; }
    return { dir, configured: !!dir, present, updatedAt: meta?.updatedAt ?? null, attribution: d.attribution,
      areas: d.areas.map((a) => ({ name: a.name, detail: a.detail, tiles: a.tiles, bbox: bboxOf(a.name === 'REGION' ? cov.region : cov.base) })) };
  };
  const setImageryDir = async (dir: string) => {
    settings = sanitiseSettings({ ...settings, imageryDir: dir });
    await saveJson(paths.settings, settings);
    log.info(`imagery pack folder: ${dir}`);
    return imageryInfo();
  };
  ipcMain.handle('maps:imagery', authed(() => imageryInfo()));
  ipcMain.handle('maps:chooseImageryDir', authed(async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'NSW imagery pack folder (contains tiles and meta.json)', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? imageryInfo() : setImageryDir(r.filePaths[0]);
  }));
  ipcMain.handle('maps:setImageryDir', authed((d: string) => setImageryDir(String(d).trim())));
  ipcMain.handle('maps:imageryDownload', authed(async (o: { areas: Array<'REGION' | 'BASE'>; test: boolean; update: boolean }) => {
    requireAdmin();
    if (imageryCtl) return;
    if (!settings.imageryDir) throw new Error('CHOOSE A FOLDER FIRST');
    if (comsKill.killed) throw new Error('COMS KILLED (F3)');
    imageryCtl = new AbortController();
    const blocker = powerSaveBlocker.start('prevent-app-suspension');
    try {
      await runDownload({
        outDir: settings.imageryDir, doc: areasDoc(), areas: (o.areas ?? []).filter((a) => a === 'REGION' || a === 'BASE'), test: !!o.test,
        updateOlderThanDays: o.update ? 180 : undefined, signal: imageryCtl.signal,
        fetchFn: (url, init) => { if (comsKill.killed) throw new Error('COMS KILLED'); return net.fetch(url, init); },
        serviceUrl: process.env.GG_IMAGERY_SERVICE || undefined,
        onProgress: (p) => win?.webContents.send('gg:imagery-progress', p), log: (m) => log.info(`imagery: ${m}`),
      });
    } finally { powerSaveBlocker.stop(blocker); imageryCtl = null; }
  }));
  ipcMain.handle('maps:imageryStop', () => imageryCtl?.abort());

  // ---- built-in map installer (administrator): where packs can go, run, stop
  const packTargets = () => {
    const removable = ggfs.removableRoots();
    const out = [...removable.map((r) => ({ path: r.path, label: r.label, pc: false })), { path: ggfs.root, label: 'GRAYGUSE PC (small areas only)', pc: true }];
    const f = out.findIndex((t) => t.label.startsWith('F: '));
    return { targets: out, preferred: out[f >= 0 ? f : 0].path, areas: MAP_AREAS };
  };
  ipcMain.handle('maps:packTargets', async () => { requireAdmin(); if (autoMount) await autoMount.tick(); return packTargets(); });
  ipcMain.handle('maps:packRun', async (_e, j: MapPackJob) => {
    requireAdmin();
    if (comsKill.killed) throw new Error('COMS KILLED (F3) – RESTORE THE NETWORK FIRST');
    const t = packTargets().targets.find((x) => path.resolve(x.path) === path.resolve(String(j?.target)));
    if (!t) throw new Error('CHOOSE WHERE TO SAVE THE MAPS');
    const job: MapPackJob = { area: String(j.area), bbox: Array.isArray(j.bbox) && j.bbox.length === 4 && j.bbox.every(Number.isFinite) ? j.bbox : undefined, target: t.path, map: !!j.map, terrain: !!j.terrain,
      mapMaxZoom: Math.min(15, Math.max(6, Math.round(Number(j.mapMaxZoom) || 15))), terrainMaxZoom: Math.min(12, Math.max(6, Math.round(Number(j.terrainMaxZoom) || 11))) };
    const blocker = powerSaveBlocker.start('prevent-app-suspension');
    try { return await mapPack.run(job); } finally { powerSaveBlocker.stop(blocker); }
  });
  ipcMain.handle('maps:packStop', () => { requireAdmin(); mapPack.stop(); });
  ipcMain.handle('maps:packState', authed(() => mapPack.state));
  /** Where map packs and terrain are read from: GRAYGUSE PC/NAV and GRAYGUSE-MAPS on every removable drive. */
  ipcMain.handle('maps:dataDirs', authed(() => {
    const dirs = [path.join(ggfs.root, 'NAV'), ...ggfs.removableRoots().map((r) => path.join(r.path, 'GRAYGUSE-MAPS')).filter((d) => fs.existsSync(d))];
    return { maps: dirs.map((d) => path.join(d, 'maps')), elevation: dirs.map((d) => path.join(d, 'elevation')) };
  }));
  ipcMain.handle('maps:gps', authed(() => gps.current()));
  ipcMain.handle('maps:sensor', authed(() => weatherSensor.current()));

  // ---- SatSystem: GNSS satellites (USB GPS) + optional RTL-SDR
  ipcMain.handle('sat:status', authed(async () => ({
    gnss: gps.sky ? gps.sky() : null, gpsLabel: gps.info.label, sdr: await sdr.status(),
  })));
  ipcMain.handle('sat:sdrStart', authed((m: SdrMode) => (['adsb', 'ais', 'wxsat'].includes(m) ? sdr.start(m) : { ok: false, detail: 'UNKNOWN MODE' })));
  ipcMain.handle('sat:sdrStop', authed(() => { sdr.stop(); sdr.cancelSchedule(); return { ok: true, detail: 'STOPPED' }; }));
  ipcMain.handle('sat:tleUpdate', authed(() => sdr.updateTles()));
  ipcMain.handle('sat:schedulePass', authed(() => sdr.scheduleNextPass()));

  // ---- network control (WLAN / Ethernet / Bluetooth / isolation)
  ipcMain.handle('net:supported', authed(() => ({ supported: network.supported, label: network.label })));
  ipcMain.handle('net:wlanStatus', authed(() => network.wlanStatus()));
  ipcMain.handle('net:wlanNetworks', authed(() => network.wlanNetworks()));
  ipcMain.handle('net:wlanProfiles', authed(() => network.wlanProfiles()));
  ipcMain.handle('net:wlanConnect', authed((p: string, ssid: string) => network.wlanConnect(String(p), String(ssid))));
  ipcMain.handle('net:wlanAdd', authed((ssid: string, pw: string, auth: string) => network.wlanAdd(String(ssid).slice(0, 32), String(pw), String(auth))));
  ipcMain.handle('net:wlanRemove', authed((p: string) => network.wlanRemove(String(p))));
  ipcMain.handle('net:wlanDisconnect', authed(async () => { const d = await status.wifiDisconnect(); return { ok: d.ok, detail: d.detail }; }));
  ipcMain.handle('net:ethernet', authed(() => network.ethernet()));
  ipcMain.handle('net:bt', authed(async (paired: boolean) => { try { return { devices: await network.btDevices(!!paired) }; } catch (e) { return { devices: [], error: String((e as Error).message ?? e) }; } }));
  ipcMain.handle('net:btPair', authed((id: string, pair: boolean) => network.btPair(String(id), !!pair)));
  ipcMain.handle('net:isolation', authed(async () => ({ supported: network.supported, installed: await network.isolationInstalled() })));
  ipcMain.handle('net:isolationSetup', authed(async () => {
    if (process.platform !== 'win32') return { ok: false, detail: 'LINUX BUILD *' };
    const ps1 = resourcePath(path.join('net-isolation', 'SETUP-NETWORK-ISOLATION.ps1'));
    const src = resourcePath(path.join('net-isolation', 'GrayGuse-NetIsolation.ps1'));
    const inner = `-NoProfile -ExecutionPolicy Bypass -File "${ps1}" -Source "${src}"`.replace(/'/g, "''");
    return new Promise((resolve) => {
      const p = spawn('powershell.exe', ['-NoProfile', '-Command', `Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList '${inner}'`], { windowsHide: true });
      p.on('error', (e) => resolve({ ok: false, detail: e.message }));
      p.on('exit', (code) => resolve({ ok: code === 0, detail: code === 0 ? 'SETUP FINISHED' : 'SETUP CANCELLED OR FAILED' }));
    });
  }));

  // ---- phone link (KDE Connect protocol)
  ipcMain.handle('kde:state', authed(() => kde.state()));
  ipcMain.handle('kde:enable', authed(async (on: boolean) => {
    settings = sanitiseSettings({ ...settings, phoneLink: !!on });
    await saveJson(paths.settings, settings);
    if (on && !comsKill.killed) await kde.start(); else if (!on) kde.stop();
    return kde.state();
  }));
  ipcMain.handle('kde:pair', authed((id: string) => kde.requestPair(String(id))));
  ipcMain.handle('kde:answer', authed((id: string, a: boolean) => kde.answerPair(String(id), !!a)));
  ipcMain.handle('kde:unpair', authed((id: string) => kde.unpair(String(id))));
  ipcMain.handle('kde:dial', authed((id: string, n: string) => kde.dial(String(id), String(n))));
  ipcMain.handle('kde:sms', authed((id: string, n: string, t: string) => kde.sendSms(String(id), String(n).slice(0, 32), String(t).slice(0, 1600))));
  ipcMain.handle('kde:conversations', authed((id: string) => kde.requestConversations(String(id))));
  ipcMain.handle('kde:connectTo', authed((h: string) => (/^[0-9a-fA-F.:]{3,45}$/.test(String(h)) ? kde.connectTo(String(h)) : false)));

  // ---- Signal (signal-cli)
  ipcMain.handle('signal:state', authed(() => signal.state()));
  ipcMain.handle('signal:enable', authed(async (on: boolean) => {
    settings = sanitiseSettings({ ...settings, signalOn: !!on });
    await saveJson(paths.settings, settings);
    if (on && !comsKill.killed) await signal.start(); else if (!on) signal.stop();
    return signal.state();
  }));
  ipcMain.handle('signal:link', authed(() => { if (comsKill.killed) throw new Error('COMS KILLED (F3)'); signal.link(); }));
  ipcMain.handle('signal:cancelLink', authed(() => signal.cancelLink()));
  ipcMain.handle('signal:refresh', authed(() => signal.refreshChats()));
  ipcMain.handle('signal:elect', authed((c: Array<{ id: string; name: string; group: boolean }>) => signal.setElected(Array.isArray(c) ? c : [])));
  ipcMain.handle('signal:send', authed((c: string, t: string) => signal.send(String(c), String(t).slice(0, 4000))));
  ipcMain.handle('signal:history', authed((c: string) => signal.history(String(c))));
  // ---- radio interface (USB audio + serial PTT) and built-in transcription
  ipcMain.handle('radio:speechStatus', authed(() => speech.status()));
  ipcMain.handle('radio:transcribe', authed(async (pcm: Int16Array) => {
    if (!(pcm instanceof Int16Array) || pcm.length > 16000 * 120) throw new Error('INVALID AUDIO');
    return speech.transcribe(pcm);
  }));
  ipcMain.handle('radio:downloadModel', authed(async () => {
    if (comsKill.killed) throw new Error('COMS KILLED (F3)');
    return speech.download((u) => net.fetch(u), (pct) => win?.webContents.send('gg:speech-progress', pct));
  }));
  ipcMain.handle('radio:logAdd', authed((e: RadioLogEntry) => {
    const entry: RadioLogEntry = { at: Number(e.at) || Date.now(), dir: e.dir === 'TX' ? 'TX' : 'RX', band: String(e.band ?? '').slice(0, 8), channel: String(e.channel ?? '').slice(0, 40), text: String(e.text ?? '').slice(0, 2000), seconds: Math.max(0, Math.min(600, Number(e.seconds) || 0)) };
    radioLog.push(entry); if (radioLog.length > 100) radioLog.shift();
    log.info(`radio ${entry.dir} ${entry.band} ${entry.channel}: ${entry.seconds.toFixed(1)} s transcribed`);
  }));
  ipcMain.handle('radio:log', authed(() => radioLog.slice()));
  ipcMain.handle('companion:state', authed(() => companion.state()));
  ipcMain.handle('companion:pair', authed(async () => {
    if (comsKill.killed) throw new Error('COMS KILLED (F3)');
    const st = await companion.pair();
    const qr = st.pairing ? await QRCode.toString(JSON.stringify(st.pairing), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) : '';
    return { state: st, qr };
  }));
  ipcMain.handle('companion:remove', authed((id: string) => { companion.removeDevice(String(id)); }));
  ipcMain.handle('companion:ui', authed((p: Partial<Overview>) => {
    uiOverview = {
      battery: p.battery && Number.isFinite(p.battery.percent) ? { percent: Math.round(p.battery.percent), charging: !!p.battery.charging } : null,
      coms: p.coms ? { band: String(p.coms.band).slice(0, 8), channel: String(p.coms.channel).slice(0, 40), radio: p.coms.radio === 'usb' ? 'usb' : 'simulated', live: !!p.coms.live, ptt: String(p.coms.ptt).slice(0, 10) } : null,
    };
  }));
  ipcMain.handle('uav:state', authed(() => uavLink.state()));
  ipcMain.handle('uav:start', authed(async () => {
    if (comsKill.killed) throw new Error('COMS KILLED (F3)');
    const st = await uavLink.start();
    const qr = st.pairing ? await QRCode.toString(JSON.stringify(st.pairing), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) : '';
    return { state: st, qr };
  }));
  ipcMain.handle('uav:stop', authed(() => { uavLink.stop(); }));
  ipcMain.handle('uav:send', authed((m: TerminalMsg) => {
    if (!m || typeof m !== 'object') return false;
    switch (m.t) {
      case 'stick': return uavLink.send({ t: 'stick', seq: Number(m.seq) | 0, pitch: clampStick(m.pitch), roll: clampStick(m.roll), yaw: clampStick(m.yaw), throttle: clampStick(m.throttle) });
      case 'gimbal': return uavLink.send({ t: 'gimbal', tilt: clampStick(m.tilt), pan: clampStick(m.pan) });
      case 'camera': return uavLink.send({ t: 'camera', source: m.source === 'ir' ? 'ir' : 'visible' });
      case 'drop': log.warn('UAV payload drop commanded'); return uavLink.send({ t: 'drop' });
      case 'cmd': {
        const ok = ['takeoff', 'land', 'rth', 'hold', 'photo', 'record-start', 'record-stop'].includes(m.cmd);
        if (ok) log.info(`UAV command ${m.cmd}`);
        return ok && uavLink.send({ t: 'cmd', cmd: m.cmd });
      }
      default: return false;
    }
  }));
  ipcMain.handle('signal:qr', authed((t: string) => QRCode.toString(String(t).slice(0, 2000), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })));

  // ---- per-user preferences
  ipcMain.handle('prefs:get', () => prefs.get(requireSession().userNumber));
  ipcMain.handle('prefs:set', (_e, v: unknown) => prefs.set(requireSession().userNumber, v));

  // ---- radio (simulated)
  ipcMain.handle('radio:select', authed((sel: RadioSelection) => radio.select(sel)));
  ipcMain.handle('radio:ptt', (_e, down: boolean) => (down ? radio.pttDown() : radio.pttUp()));
  ipcMain.handle('radio:morse', authed((morse: string, timeline: Array<[boolean, number]>) => {
    if (comsKill.killed) throw new Error('COMS KILLED');
    return radio.transmitMorse(String(morse), timeline);
  }));
  radio.onReceive((seg) => win?.webContents.send('gg:radio-rx', seg));

  // ---- files
  ipcMain.handle('browser:clear', authed(() => browser.clear()));
  ipcMain.handle('fs:roots', authed(() => ggfs.roots()));
  ipcMain.handle('fs:eject', authed(async (p: string) => (autoMount ? autoMount.eject(String(p)) : { ok: false, detail: 'REMOVE THE DRIVE WITH THE OPERATING SYSTEM' })));
  ipcMain.handle('fs:removable', authed(async () => {
    if (autoMount) await autoMount.tick();
    if (!netHelper) return ggfs.removableRoots();
    try {
      const r = await netHelper.request('drives', {}, 15000) as { drives?: { letter: string; label: string }[] };
      return ggfs.removableRoots(Array.isArray(r?.drives) ? r.drives : []);
    } catch (e) { log.warn(`removable drives: ${String(e)}`); return ggfs.removableRoots(null); }
  }));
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

app.whenReady().then(async () => {
  let startupError: unknown = null;
  try {
    log.info(`GrayGuse ${app.getVersion()} starting on ${process.platform}; data=${paths.data}; windowed=${windowed}`);
    dbState = await users.load();
    if (dbState === 'corrupt') log.error('users.json is corrupt and no usable backup exists – sign-in disabled');
    const s = await loadJson(paths.settings, (v): v is unknown => typeof v === 'object' && v !== null);
    settings = s.status === 'ok' ? sanitiseSettings(s.data) : DEFAULT_SETTINGS;
    if (s.status === 'corrupt') log.warn('settings.json corrupt – defaults used');
    try {
      log.info(`GRAYGUSE PC at ${await ggfs.init((m) => log.warn(m))}`);
    } catch (e) { log.error(String(e)); }

    installProtocols(path.join(__dirname, '../renderer'), ggfs, () => settings.imageryDir);
    comsKill.install();
    browser.install();
    app.on('web-contents-created', (_e, wc) => {
      hookFKeys(wc);
      // Browser tabs (<webview>) get their own handler (BrowserHost): link → new tab, scripted pop-ups blocked.
      if (wc.getType() !== 'webview') wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    });
    driveRoles.load();
    if (linuxTerminal || process.env.GRAYGUSE_TEST_DRIVES) ggfs.labeler = (p) => driveRoles.labelFor(p);
    if (linuxTerminal) {
      const t = await loadJson(termStatePath(), (v): v is TerminalState => typeof v === 'object' && v !== null && Array.isArray((v as TerminalState).applied));
      if (t.status === 'ok') termState = { applied: t.data.applied.filter((x) => typeof x === 'string'), userTimeZones: typeof t.data.userTimeZones === 'object' && t.data.userTimeZones ? t.data.userTimeZones : {} };
      autoMount?.start();
      serialGps?.start();
      void applyUserTimeZone(null);
      log.info(`Linux terminal ${terminalId()}`);
    }
    winGps?.start();
    registerIpc();
  } catch (e) {
    startupError = e;
    log.error(`startup failed: ${(e as Error)?.stack ?? String(e)}`);
  }
  // The window is always created, even after a startup error, so GrayGuse never runs invisibly.
  try { createWindow(); log.info('window created'); } catch (e) { log.error(`createWindow failed: ${(e as Error)?.stack ?? String(e)}`); }
  if (startupError) dialog.showErrorBox('GrayGuse – startup problem', `GrayGuse started with an error and some functions may not work.\n\n${String(startupError)}\n\nLog: ${paths.logs}`);
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => {
  stopUserServices();
  llm.stop();
  medical.lock();
  contacts.lock();
  status.dispose();
  netHelper?.dispose();
  autoMount?.stop();
  serialGps?.stop();
  winGps?.stop();
  sdr.dispose();
  log.info('GrayGuse shut down');
  log.close();
});
