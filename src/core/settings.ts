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
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1, nightOnStartup: true, userKeys: DEFAULT_USER_KEYS, nightBrightnessCap: 50, nightVolumeCap: 20, units: 'metric', imageryDir: '',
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
  };
}
