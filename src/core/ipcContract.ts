/** Typed contract between the renderer (UI) and the main process. Types only. */
import type { FKey, FKeyPhase } from './fkeys';
import type { Reading, SystemSnapshot } from './status';
import type { Settings } from './settings';
import type { FsEntry, FsRoot } from './ggpc';
import type { MedLog, MedLogSummary } from './medical';
import type { LlmChunk, LlmMessage, LlmStatus } from './llm';
import type { RadioSelection } from './radio/common';
import type { RxSegment } from '../hal/interfaces';
import type { PublicUser } from './auth';
import type { ContactsDoc } from './contacts';
import type { Scheme } from './colour';
import type { BtDevice, EthernetAdapter, WlanNetwork } from './net';
import type { Result, WlanStatus } from '../hal/network';
import type { KdeEvent, KdeState } from '../main/kdeconnect/service';
import type { UavLinkState } from '../main/uavlink/server';
import type { SpeechStatus } from '../main/speech';
import type { CompanionState } from '../main/companion/server';
import type { Overview } from './companion/protocol';
import type { Telemetry, TerminalMsg } from './uav/protocol';
import type { SignalCall, SignalChat, SignalMessage, SignalState } from '../main/signal/service';
export type { UavLinkState, SpeechStatus, CompanionState };
/** One radio transmission with its transcription. */
export interface RadioLogEntry { at: number; dir: 'RX' | 'TX'; band: string; channel: string; text: string; seconds: number }
export type { Result, WlanStatus, KdeEvent, KdeState, SignalCall, SignalChat, SignalMessage, SignalState };

export interface SysInfo {
  version: string; platform: string; osRelease: string; cpu: string; cores: number; ramTotal: number; ramFree: number; uptimeSec: number;
  disks: Array<{ label: string; path: string; free: number | null; total: number | null }>;
}
export type PowerAction = 'shutdown' | 'restart';
export interface PlatformInfo { kind: 'linux-terminal' | 'windows-beta' | 'dev'; version: string; maintenance: boolean }
export interface ImageryInfo {
  dir: string; configured: boolean; present: boolean; updatedAt: string | null; attribution: string;
  areas: Array<{ name: string; detail: string; tiles: number; bbox: [number, number, number, number] }>;
}
export interface ImageryProgress { phase: string; total: number; processed: number; downloaded: number; skipped: number; missing: number; failed: number; bytes: number; rate: number; parallel: number; delayMs: number; mode: string; etaSec: number | null; z: number | null; message: string }

export interface SessionInfo { userNumber: number; startedAt: number; rights: string[] }

export interface AuthState {
  db: 'ok' | 'missing' | 'corrupt';
  session: SessionInfo | null;
  attemptsRemaining: number;
}

export type SignInResponse =
  | { ok: true; session: SessionInfo }
  | { ok: false; error: 'USER NOT FOUND' | 'INCORRECT PASSWORD' | 'NOT PROVISIONED'; attemptsRemaining: number; terminate: boolean };

export type ProvisionResponse = { ok: true } | { ok: false; error: string };

export interface NightResult { brightness: string; volume: string }
export interface QuietResult { systemMuted: boolean; uav: string; leds: string }
export interface ComsKillResult { killed: boolean; details: string[] }
export interface AdapterSummary { status: string; uav: string; radio: string; sat: string; platform: string; pcRoot: string; beta: true }
export interface FKeyEvent { key: FKey; phase: FKeyPhase; repeat: boolean }
export interface WeatherResult { source: 'live' | 'cache'; fetchedAt: number; lat: number; lon: number; data: unknown; error?: string }

export interface MaintInfo { terminal: boolean; terminalId: string; version: string; keyInstalled: boolean; applied: string[]; userTimeZones: Record<string, string>; defaultTimeZone: string }
export interface UpdateFound {
  dir: string; id: string | null; description: string; created: string; terminal: string; packageVersion: string | null;
  userSettings: Array<{ user: number; timeZone?: string }>; signature: 'valid' | 'invalid' | 'missing' | 'no-key'; applicable: boolean; reason: string;
}

export interface MapPackProgress { phase: 'idle' | 'lookup' | 'map' | 'terrain' | 'done' | 'error' | 'stopped'; detail: string; done: number; total: number; bytes: number }

export interface DriveState {
  needed: boolean; active: boolean;
  roles: Array<{ role: 'ai' | 'image' | 'maps'; letter: string; title: string; use: string; assigned: { uuid: string; label: string } | null; present: boolean }>;
  devices: Array<{ uuid: string; label: string; size: string; fstype: string; mounted: boolean }>;
}

export interface SatStatus {
  gnss: { connected: boolean; device: string | null; view: import('./gnss').SkyView } | null;
  gpsLabel: string;
  sdr: import('../main/sdr').SdrState;
}

export interface GrayGuseApi {
  auth: {
    state(): Promise<AuthState>;
    provision(username: string, password: string, encryptionKey: string): Promise<ProvisionResponse>;
    signIn(username: string, password: string): Promise<SignInResponse>;
    signOut(): Promise<void>;
  };
  sys: {
    snapshot(): Promise<SystemSnapshot>;
    applyNight(): Promise<NightResult>;
    setQuiet(on: boolean): Promise<QuietResult>;
    setComsKilled(killed: boolean): Promise<ComsKillResult>;
    adapters(): Promise<AdapterSummary>;
    quit(): Promise<void>;
    setVolume(level: number): Promise<Reading<{ level: number; muted: boolean }>>;
    setMute(muted: boolean): Promise<boolean>;
    setBrightness(level: number): Promise<Reading<{ level: number }>>;
    setRadio(kind: 'WiFi' | 'Bluetooth', on: boolean): Promise<{ ok: boolean; detail: string }>;
    power(action: PowerAction): Promise<{ ok: boolean; detail: string }>;
    /** Which build this is: the Linux terminal (real zeroise, Disk Passphrase), the Windows beta, or development. */
    platform(): Promise<PlatformInfo>;
    /**
     * ZEROISE. Linux terminal: verifies the Disk Passphrase when nobody is signed in, destroys the disk-encryption
     * keys and powers off (does not return on success). Windows beta: signs out only (mode 'signout').
     */
    zeroise(diskPassphrase?: string): Promise<{ ok: boolean; mode?: 'signout' | 'wipe'; error?: string }>;
    /** Put the computer to sleep (battery critical). */
    sleep(): Promise<{ ok: boolean; detail: string }>;
    /** Test hook: battery readings pushed by the test harness replace the browser's battery API. */
    onBatteryOverride(cb: (b: { level: number; charging: boolean }) => void): () => void;
    info(): Promise<SysInfo>;
  };
  users: {
    list(): Promise<PublicUser[]>;
    create(username: string, password: string, encryptionKey: string, adminEncryptionKey: string): Promise<ProvisionResponse>;
  };
  /** First-start drive assignment (administrator). Windows Test Environment: shown, but assigning does nothing. */
  drives: {
    state(): Promise<DriveState>;
    assign(role: 'ai' | 'image' | 'maps', uuid: string | null): Promise<DriveState>;
    finish(): Promise<DriveState>;
  };
  /** SatSystem: GNSS satellites from the USB GPS receiver, optional RTL-SDR decoders. */
  sat: {
    status(): Promise<SatStatus>;
    sdrStart(mode: 'adsb' | 'ais' | 'wxsat'): Promise<{ ok: boolean; detail: string }>;
    sdrStop(): Promise<{ ok: boolean; detail: string }>;
    tleUpdate(): Promise<{ ok: boolean; detail: string }>;
    schedulePass(): Promise<{ ok: boolean; detail: string }>;
    onChanged(cb: () => void): () => void;
  };
  /** Administrator: signed USB updates, terminal record, maintenance console (Linux terminal). */
  maint: {
    info(): Promise<MaintInfo>;
    scan(): Promise<UpdateFound[]>;
    apply(dir: string): Promise<{ ok: boolean; detail: string }>;
    console(username: string, password: string): Promise<{ ok: boolean; detail: string }>;
  };
  shared: {
    status(): Promise<{ contacts: boolean }>;
    initContacts(encryptionKey: string): Promise<{ ok: boolean; error?: string }>;
  };
  contacts: {
    unlock(encryptionKey: string): Promise<'ok' | 'wrong-key' | 'not-set-up'>;
    lock(): Promise<void>;
    get(): Promise<ContactsDoc>;
    save(doc: ContactsDoc): Promise<ContactsDoc>;
  };
  maps: {
    imagery(): Promise<ImageryInfo>;
    chooseImageryDir(): Promise<ImageryInfo>;
    setImageryDir(dir: string): Promise<ImageryInfo>;
    imageryDownload(o: { areas: Array<'REGION' | 'BASE'>; test: boolean; update: boolean }): Promise<void>;
    imageryStop(): Promise<void>;
    onImageryProgress(cb: (p: ImageryProgress) => void): () => void;
    /** Built-in map installer (administrator). */
    packTargets(): Promise<{ targets: Array<{ path: string; label: string; pc: boolean }>; preferred: string; areas: import('./mapAreas').MapArea[] }>;
    packRun(job: { area: string; bbox?: [number, number, number, number]; target: string; map: boolean; terrain: boolean; mapMaxZoom: number; terrainMaxZoom: number }): Promise<MapPackProgress>;
    packStop(): Promise<void>;
    packState(): Promise<MapPackProgress>;
    onPackProgress(cb: (p: MapPackProgress) => void): () => void;
    dataDirs(): Promise<{ maps: string[]; elevation: string[] }>;
    gps(): Promise<Reading<{ lat: number; lon: number; altM: number | null; accuracyM: number | null; at: number }>>;
    sensor(): Promise<Reading<{ pressureHpa: number | null; temperatureC: number | null; humidityPct: number | null; windKmh: number | null; windDirDeg: number | null; at: number }>>;
  };
  net: {
    supported(): Promise<{ supported: boolean; label: string }>;
    wlanStatus(): Promise<WlanStatus>;
    wlanNetworks(): Promise<{ networks: WlanNetwork[]; blocked: boolean; error?: string }>;
    wlanProfiles(): Promise<string[]>;
    wlanConnect(profile: string, ssid: string): Promise<Result>;
    wlanAdd(ssid: string, password: string, authentication: string): Promise<Result>;
    wlanRemove(profile: string): Promise<Result>;
    wlanDisconnect(): Promise<Result>;
    ethernet(): Promise<EthernetAdapter[] | null>;
    bt(paired: boolean): Promise<{ devices: BtDevice[]; error?: string }>;
    btPair(id: string, pair: boolean): Promise<Result>;
    isolation(): Promise<{ supported: boolean; installed: boolean }>;
    isolationSetup(): Promise<Result>;
  };
  companion: {
    state(): Promise<CompanionState>;
    /** New one-time pairing code (QR SVG) for GrayGuse Lite / FT1515. */
    pair(): Promise<{ state: CompanionState; qr: string }>;
    remove(deviceId: string): Promise<void>;
    /** UI-side facts for the FT1515 overview (coms selection, battery). */
    ui(p: Partial<Overview>): Promise<void>;
    onState(cb: (s: CompanionState) => void): () => void;
    onMedicalChanged(cb: () => void): () => void;
  };
  speech: {
    status(): Promise<SpeechStatus>;
    transcribe(pcm16k: Int16Array): Promise<string>;
    downloadModel(): Promise<string>;
    onProgress(cb: (pct: number) => void): () => void;
  };
  radioLog: {
    add(e: RadioLogEntry): Promise<void>;
    list(): Promise<RadioLogEntry[]>;
  };
  uav: {
    state(): Promise<UavLinkState>;
    /** Start the link server and get a fresh pairing QR (SVG) for GrayGuse Lite. */
    start(): Promise<{ state: UavLinkState; qr: string }>;
    stop(): Promise<void>;
    send(m: TerminalMsg): Promise<boolean>;
    onState(cb: (s: UavLinkState) => void): () => void;
    onTelemetry(cb: (t: Partial<Telemetry>) => void): () => void;
    onFrame(cb: (f: { source: 'visible' | 'ir'; jpeg: Uint8Array }) => void): () => void;
    onEvent(cb: (e: { level: 'info' | 'warn' | 'error'; text: string }) => void): () => void;
  };
  browser: {
    /** Wipe cookies, storage, cache and open connections of the browser session. */
    clear(): Promise<void>;
    onEvent(cb: (e: BrowserEvent) => void): () => void;
  };
  kde: {
    state(): Promise<KdeState>;
    enable(on: boolean): Promise<KdeState>;
    pair(id: string): Promise<boolean>;
    answer(id: string, accept: boolean): Promise<boolean>;
    unpair(id: string): Promise<void>;
    dial(id: string, number: string): Promise<boolean>;
    sms(id: string, number: string, text: string): Promise<boolean>;
    conversations(id: string): Promise<boolean>;
    connectTo(host: string): Promise<boolean>;
    onState(cb: (s: KdeState) => void): () => void;
    onEvent(cb: (e: KdeEvent) => void): () => void;
  };
  signal: {
    state(): Promise<SignalState>;
    enable(on: boolean): Promise<SignalState>;
    link(): Promise<void>;
    cancelLink(): Promise<void>;
    refresh(): Promise<void>;
    elect(chats: SignalChat[]): Promise<void>;
    send(chatId: string, text: string): Promise<void>;
    history(chatId: string): Promise<SignalMessage[]>;
    qr(text: string): Promise<string>;
    onState(cb: (s: SignalState) => void): () => void;
    onMessage(cb: (m: SignalMessage) => void): () => void;
    onCall(cb: (c: SignalCall) => void): () => void;
  };
  prefs: {
    get(): Promise<{ schemes: Scheme[]; active: string | null }>;
    set(p: { schemes: Scheme[]; active: string | null }): Promise<{ schemes: Scheme[]; active: string | null }>;
  };
  radio: {
    select(sel: RadioSelection): Promise<void>;
    ptt(down: boolean): Promise<void>;
    morse(morse: string, timeline: Array<[boolean, number]>): Promise<void>;
    onRx(cb: (s: RxSegment) => void): () => void;
  };
  fs: {
    roots(): Promise<FsRoot[]>;
    /** Removable media (USB sticks, SD cards, USB drives). */
    removable(): Promise<FsRoot[]>;
    /** Linux terminal: unmount + power off a removable drive ("safe to remove"). */
    eject(mountPath: string): Promise<{ ok: boolean; detail: string }>;
    onRemovableChanged(cb: () => void): () => void;
    list(dir: string): Promise<FsEntry[]>;
    readText(p: string): Promise<string | null>;
    writeText(p: string, text: string): Promise<void>;
    readBinary(p: string): Promise<Uint8Array>;
    readRange(p: string, offset: number, length: number): Promise<Uint8Array>;
    writeBinary(p: string, data: Uint8Array): Promise<void>;
    remove(p: string): Promise<void>;
    copyInto(src: string, destDir: string): Promise<string>;
    search(q: string, under?: string): Promise<FsEntry[]>;
  };
  medical: {
    unlock(encryptionKey: string): Promise<boolean>;
    lock(): Promise<void>;
    isUnlocked(): Promise<boolean>;
    list(): Promise<MedLogSummary[]>;
    get(id: string): Promise<MedLog | null>;
    save(log: MedLog): Promise<MedLog>;
    remove(id: string): Promise<void>;
    exportPdf(id: string): Promise<string>;
  };
  llm: {
    detect(): Promise<LlmStatus>;
    start(model: string): Promise<LlmStatus>;
    stop(): Promise<void>;
    chat(id: number, messages: LlmMessage[]): void;
    abort(id: number): void;
    onStatus(cb: (s: LlmStatus) => void): () => void;
    onChunk(cb: (c: LlmChunk) => void): () => void;
  };
  nav: {
    weather(lat: number, lon: number): Promise<WeatherResult>;
    elevation(points: Array<{ lat: number; lon: number }>): Promise<Array<number | null>>;
  };
  settings: {
    get(): Promise<Settings>;
    set(s: Settings): Promise<Settings>;
  };
  log(level: 'info' | 'warn' | 'error', message: string): void;
  onFKey(cb: (e: FKeyEvent) => void): () => void;
  onFocusLost(cb: () => void): () => void;
}

export type { Reading };

export interface BrowserDownload { id: number; name: string; state: 'progressing' | 'completed' | 'cancelled' | 'interrupted'; received: number; total: number; path: string }
export type BrowserEvent = { type: 'newtab'; url: string } | { type: 'popup-blocked'; url: string } | { type: 'download'; d: BrowserDownload };
