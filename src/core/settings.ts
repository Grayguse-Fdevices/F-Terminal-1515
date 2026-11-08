/** Persistent, non-sensitive GrayGuse settings (settings.json). */
import { DEFAULT_USER_KEYS, sanitiseUserKeys, type UserKeyMap } from './userKeys';
import type { UnitSystem } from './units';

export interface Settings {
  version: 1;
  /** Spec: GrayGuse boots in Night mode. Kept as a setting for testbench convenience. */
  nightOnStartup: boolean;
  userKeys: UserKeyMap;
  /** Night-mode caps (percent). Values are only ever lowered, never raised. */
  nightBrightnessCap: number;
  nightVolumeCap: number;
  /** Display units for distances, elevations, speeds, temperatures (UAV always kt/ft; pressure always hPa). */
  units: UnitSystem;
  /** Folder of the NSW imagery pack (tiles/, meta.json). Empty = not configured. */
  imageryDir: string;
  /** Coms › Cellular: KDE Connect phone link enabled (starts at sign-in). */
  phoneLink: boolean;
  /** Coms › Signal: signal-cli forwarding enabled (starts at sign-in when linked). */
  signalOn: boolean;
  /** UAV Cockpit units: international aviation (kt, ft, ft/min, hPa) or metric (km/h, m, m/s, hPa). */
  uavUnits: 'aviation' | 'metric';
  /** Radio interface: simulated (no hardware) or USB (audio interface + serial PTT, e.g. Digirig + Baofeng). */
  radioIface: 'simulated' | 'usb';
  radioInputId: string; radioOutputId: string; radioSerialHint: string;
  /** PTT line: AIOC (keys on DTR with RTS low – AIOC firmware default) or RTS (Digirig and most USB-serial PTT). */
  radioPtt: 'aioc' | 'rts';
  /** Receive squelch 1–100 (input level that counts as a transmission). */
  radioSquelch: number;
  radioMonitor: boolean;
  radioTranscribe: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1, nightOnStartup: true, userKeys: DEFAULT_USER_KEYS, nightBrightnessCap: 50, nightVolumeCap: 20, units: 'metric', imageryDir: '', phoneLink: false, signalOn: false, uavUnits: 'aviation', radioIface: 'simulated', radioInputId: '', radioOutputId: '', radioSerialHint: '', radioPtt: 'aioc', radioSquelch: 12, radioMonitor: true, radioTranscribe: true,
};

const pct = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 100 ? Math.round(v) : d);

export function sanitiseSettings(v: unknown): Settings {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    version: 1,
    nightOnStartup: typeof o.nightOnStartup === 'boolean' ? o.nightOnStartup : DEFAULT_SETTINGS.nightOnStartup,
    userKeys: sanitiseUserKeys(o.userKeys),
    nightBrightnessCap: pct(o.nightBrightnessCap, DEFAULT_SETTINGS.nightBrightnessCap),
    nightVolumeCap: pct(o.nightVolumeCap, DEFAULT_SETTINGS.nightVolumeCap),
    units: o.units === 'imperial' ? 'imperial' : 'metric',
    imageryDir: typeof o.imageryDir === 'string' ? o.imageryDir.slice(0, 400) : '',
    phoneLink: o.phoneLink === true,
    signalOn: o.signalOn === true,
    uavUnits: o.uavUnits === 'metric' ? 'metric' : 'aviation',
    radioIface: o.radioIface === 'usb' ? 'usb' : 'simulated',
    radioInputId: typeof o.radioInputId === 'string' ? o.radioInputId.slice(0, 200) : '',
    radioOutputId: typeof o.radioOutputId === 'string' ? o.radioOutputId.slice(0, 200) : '',
    radioSerialHint: typeof o.radioSerialHint === 'string' ? o.radioSerialHint.slice(0, 100) : '',
    radioPtt: o.radioPtt === 'rts' ? 'rts' : 'aioc',
    radioSquelch: Number.isFinite(o.radioSquelch) ? Math.min(100, Math.max(1, Math.round(o.radioSquelch as number))) : 12,
    radioMonitor: o.radioMonitor !== false,
    radioTranscribe: o.radioTranscribe !== false,
  };
}
