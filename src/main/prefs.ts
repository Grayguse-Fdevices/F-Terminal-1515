/** Per-user preferences (colour schemes). %APPDATA%/GrayGuse/prefs-user<N>.json */
import path from 'node:path';
import { loadJson, saveJson } from '../core/storage';
import { sanitiseSchemes, type Scheme } from '../core/colour';

export interface UserPrefs { schemes: Scheme[]; active: string | null }
export class PrefsStore {
  constructor(private readonly dir: string) {}
  private file(n: number) { return path.join(this.dir, `prefs-user${n}.json`); }
  async get(n: number): Promise<UserPrefs> {
    const r = await loadJson(this.file(n), (v): v is unknown => typeof v === 'object' && v !== null);
    return r.status === 'ok' ? sanitiseSchemes(r.data) : { schemes: [], active: null };
  }
  async set(n: number, v: unknown): Promise<UserPrefs> {
    const clean = sanitiseSchemes(v);
    await saveJson(this.file(n), { version: 1, ...clean });
    return clean;
  }
}
