/**
 * GrayGuse companion link v1 – terminal ↔ phone apps (GrayGuse Terminal Lite, FT1515).
 * TLS WebSocket on the local network; the phone pins the terminal certificate from the pairing code.
 * Pair once with a one-time code (SysFunc › Companion devices) → the device gets its own token.
 */
export const COMPANION_PROTOCOL = 1;
export type CompanionApp = 'lite' | 'ft1515';

export interface CompanionPairing { v: 1; app: 'grayguse-companion'; host: string; hosts: string[]; port: number; code: string; fp: string; name: string }

export interface OverviewMessage { at: number; kind: 'CELLULAR MSG' | 'INCOMING CALL CELL' | 'SIGNAL APP MSG' | 'SIGNAL APP CALL'; from: string; preview: string }
export interface OverviewTranscript { at: number; dir: 'RX' | 'TX'; band: string; channel: string; text: string; seconds: number }
export interface Overview {
  at: number; terminal: string; signedIn: boolean; comsKilled: boolean;
  battery: { percent: number; charging: boolean } | null;
  gps: { lat: number; lon: number; mgrs: string; accuracyM: number | null; at: number } | null;
  weather: { source: 'live' | 'cache'; fetchedAt: number; lat: number; lon: number; tempC: number | null; windKmh: number | null; windDir: number | null; gustKmh: number | null; pressureHpa: number | null; humidity: number | null; code: number | null } | null;
  coms: { band: string; channel: string; radio: 'simulated' | 'usb'; live: boolean; ptt: string } | null;
  transcripts: OverviewTranscript[];
  messages: OverviewMessage[];
  uav: { connected: boolean; aircraft: string | null } | null;
  /** Phones connected to the terminal right now (signed-in user number, or null). `you` marks the receiving phone. */
  phones?: Array<{ name: string; user: number | null; you: boolean }>;
}

export type DeviceMsg =
  | { t: 'pair'; code: string; deviceId: string; name: string; app: CompanionApp; v: number }
  | { t: 'auth'; deviceId: string; token: string; app: CompanionApp; v: number }
  | { t: 'subscribe' }
  | { t: 'user-auth'; username: string; password: string }
  | { t: 'user-signout' }
  | { t: 'med-list' }
  | { t: 'med-get'; id: string }
  | { t: 'med-put'; id: string; env: unknown; mtime: number };

export interface VaultRecord { kdf: { salt: string; N: number; r: number; p: number }; iv: string; tag: string; wrappedKey: string }
export type TerminalMsg =
  | { t: 'paired'; token: string; terminal: string }
  | { t: 'hello'; terminal: string; v: number; app: CompanionApp }
  | { t: 'overview'; d: Overview }
  | { t: 'user'; ok: true; userNumber: number; vault: VaultRecord }
  | { t: 'user'; ok: false; error: string; attemptsLeft: number }
  | { t: 'med-list'; items: Array<{ id: string; mtime: number }> }
  | { t: 'med-env'; id: string; env: unknown; mtime: number }
  | { t: 'med-put-ok'; id: string }
  | { t: 'error'; text: string };

/** Which logs to pull/push: newer modification time wins; missing on one side is copied. */
export function syncPlan(local: Array<{ id: string; mtime: number }>, remote: Array<{ id: string; mtime: number }>) {
  const l = new Map(local.map((x) => [x.id, x.mtime])), r = new Map(remote.map((x) => [x.id, x.mtime]));
  const pull = remote.filter((x) => !l.has(x.id) || l.get(x.id)! < x.mtime - 1000).map((x) => x.id);
  const push = local.filter((x) => !r.has(x.id) || r.get(x.id)! < x.mtime - 1000).map((x) => x.id);
  return { pull, push };
}
