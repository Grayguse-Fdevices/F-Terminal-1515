/**
 * Hardware Abstraction Layer (HAL) interfaces.
 *
 * The UI and core logic depend only on these interfaces. Platform adapters
 * (windows/, linux/ later) and mocks (mock/) implement them. Every adapter
 * declares `kind` so the UI can never present a simulation as real hardware.
 */
import type { Reading, SystemSnapshot } from '../core/status';

export type AdapterKind = 'hardware' | 'simulated' | 'none';

export interface AdapterInfo {
  kind: AdapterKind;
  /** Human-readable, e.g. "MOCK UAV (SIMULATED)". */
  label: string;
}

/** Volume, Wi-Fi, Bluetooth, brightness. */
export interface SystemStatusProvider {
  readonly info: AdapterInfo;
  snapshot(): Promise<SystemSnapshot>;
  /** Lower-only setters used by Night mode. Return the resulting reading. */
  setVolume(level: number): Promise<Reading<{ level: number; muted: boolean }>>;
  setMute(muted: boolean): Promise<boolean>;
  setBrightness(level: number): Promise<Reading<{ level: number }>>;
  dispose(): void;
}

export interface GpsFix { lat: number; lon: number; altM: number | null; accuracyM: number | null; at: number }
export interface GpsProvider {
  readonly info: AdapterInfo;
  current(): Promise<Reading<GpsFix>>;
}

export type LinkState = 'no-integration' | 'disconnected' | 'connecting' | 'connected';

export interface UavTelemetry { batteryPct: number | null; altM: number | null; headingDeg: number | null }
export interface UavLink {
  readonly info: AdapterInfo;
  state(): LinkState;
  telemetry(): Reading<UavTelemetry>;
  /** F1 Quiet: request position hold. Must report whether a real aircraft acknowledged it. */
  holdPosition(): Promise<{ acknowledged: boolean; detail: string }>;
  resume(): Promise<{ acknowledged: boolean; detail: string }>;
  disconnect(): Promise<void>;
}

export type RadioBand = 'UHF' | 'VHF' | 'HF';
export interface RadioChannel { band: RadioBand; channel: number; label: string }
export interface RadioLink {
  readonly info: AdapterInfo;
  state(): LinkState;
  select(ch: RadioChannel): Promise<void>;
  /** Press-and-hold PTT. Simulated adapters must NOT transmit. */
  pttDown(): Promise<void>;
  pttUp(): Promise<void>;
  disconnect(): Promise<void>;
}

export interface SatReceiver {
  readonly info: AdapterInfo;
  state(): LinkState;
  disconnect(): Promise<void>;
}

/** Hardware indicator LEDs (keyboard backlight, status LEDs) – used by F1 Quiet. */
export interface LedControl {
  readonly info: AdapterInfo;
  setAllOff(off: boolean): Promise<{ supported: boolean; detail: string }>;
}
