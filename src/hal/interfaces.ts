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

/** Volume, WLAN, Bluetooth, brightness. */
export interface SystemStatusProvider {
  readonly info: AdapterInfo;
  snapshot(): Promise<SystemSnapshot>;
  /** Lower-only setters used by Night mode. Return the resulting reading. */
  setVolume(level: number): Promise<Reading<{ level: number; muted: boolean }>>;
  setMute(muted: boolean): Promise<boolean>;
  setBrightness(level: number): Promise<Reading<{ level: number }>>;
  /** F3: switch a wireless radio on/off. `ok:false` + detail when not permitted/supported. */
  setRadio(kind: 'WiFi' | 'Bluetooth', on: boolean): Promise<RadioSwitchResult>;
  /** Fallback when the radio may not be switched: disconnect / reconnect the WLAN profile. */
  wifiDisconnect(): Promise<{ ok: boolean; profile: string | null; detail: string }>;
  wifiConnect(profile: string): Promise<{ ok: boolean; detail: string }>;
  dispose(): void;
}

export interface RadioSwitchResult { ok: boolean; detail: string }

export interface GpsFix { lat: number; lon: number; altM: number | null; accuracyM: number | null; at: number }
export interface GpsProvider {
  readonly info: AdapterInfo;
  current(): Promise<Reading<GpsFix>>;
  /** GNSS satellite view (receivers that report it). */
  sky?(): { connected: boolean; device: string | null; view: import('../core/gnss').SkyView };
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

export type { RadioBand } from '../core/radio/common';
import type { RadioSelection } from '../core/radio/common';

/** Something received on the tuned channel. Hardware adapters produce these from audio (speech-to-text / Morse decoder). */
export interface RxSegment {
  at: number;
  channel: string;
  kind: 'voice-text' | 'morse';
  /** Transcribed text, or Morse symbols ('.', '-', ' ', ' / ') for kind 'morse'. */
  content: string;
  simulated: boolean;
}

export interface RadioLink {
  readonly info: AdapterInfo;
  state(): LinkState;
  select(sel: RadioSelection): Promise<void>;
  /** Press-and-hold PTT keying. Simulated adapters must NOT transmit. */
  pttDown(): Promise<void>;
  pttUp(): Promise<void>;
  /**
   * Key Morse on the selected channel. RETROFIT POINT: a hardware adapter keys the transmitter
   * (CW / tone) using `timeline` (on/off, ms). The simulated adapter only loops the symbols back.
   */
  transmitMorse(morse: string, timeline: Array<[boolean, number]>): Promise<void>;
  /** RETROFIT POINT: subscribe to received audio decoded to text / Morse symbols. */
  onReceive(cb: (seg: RxSegment) => void): () => void;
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

/** On-board weather sensors (barometer, temperature, humidity, anemometer). RETROFIT POINT for future hardware. */
export interface SensorWeather { pressureHpa: number | null; temperatureC: number | null; humidityPct: number | null; windKmh: number | null; windDirDeg: number | null; at: number }
export interface WeatherSensorProvider {
  readonly info: AdapterInfo;
  current(): Promise<Reading<SensorWeather>>;
}
