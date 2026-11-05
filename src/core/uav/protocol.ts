/**
 * GrayGuse UAV link protocol v1 (terminal ↔ GrayGuse Lite bridge). JSON text frames over a TLS WebSocket.
 * The terminal is the server; the bridge connects using the pairing QR (host, port, token, certificate SHA-256).
 * Video arrives as binary frames: 1 byte source (0 = visible, 1 = IR) + JPEG bytes.
 * Safety: the bridge must command a hover if no 'stick' frame arrives for STICK_TIMEOUT_MS.
 */
export const UAV_PROTOCOL = 1;
export const STICK_HZ = 10;
export const STICK_TIMEOUT_MS = 500;

export interface Pairing { v: 1; app: 'grayguse-uav'; host: string; hosts: string[]; port: number; token: string; fp: string; name: string }

export type FlightCmd = 'takeoff' | 'land' | 'rth' | 'hold' | 'photo' | 'record-start' | 'record-stop';
export type TerminalMsg =
  | { t: 'hello'; v: number; name: string }
  | { t: 'stick'; seq: number; pitch: number; roll: number; yaw: number; throttle: number }
  | { t: 'gimbal'; tilt: number; pan: number }
  | { t: 'camera'; source: 'visible' | 'ir' }
  | { t: 'drop' }
  | { t: 'cmd'; cmd: FlightCmd };

export interface Telemetry {
  lat: number | null; lon: number | null; altM: number | null; hSpeedMs: number | null; vSpeedMs: number | null;
  headingDeg: number | null; pitchDeg: number | null; rollDeg: number | null; batteryPct: number | null; flightTimeLeftS: number | null;
  gpsSats: number | null; mode: string | null; armed: boolean | null; homeDistM: number | null; homeBearingDeg: number | null;
  linkQuality: number | null; qnhHpa: number | null;
}
export type BridgeMsg =
  | { t: 'auth'; token: string; v: number; bridge: string }
  | { t: 'aircraft'; model: string; serial?: string; irCamera: boolean; payloadDrop: boolean; simulated: boolean }
  | { t: 'telemetry'; d: Partial<Telemetry> }
  | { t: 'event'; level: 'info' | 'warn' | 'error'; text: string }
  /** Video frame as text (phone bridges): base64 JPEG. Binary frames are also accepted. */
  | { t: 'frame'; source: 'visible' | 'ir'; jpeg: string };

export const clampStick = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
export function parseBridgeMsg(raw: string): BridgeMsg | null {
  try {
    const m = JSON.parse(raw) as BridgeMsg;
    if (!m || typeof m !== 'object' || typeof (m as { t?: unknown }).t !== 'string') return null;
    return m;
  } catch { return null; }
}
