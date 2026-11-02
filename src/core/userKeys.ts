/** User-defined function keys F9–F11 (configured in SysFunc Admin). */
import { isAppId, type AppId } from './apps';

export type UserKeyAction =
  | { type: 'none' }
  | { type: 'open-app'; app: AppId }
  | { type: 'toggle-night' }
  | { type: 'toggle-quiet' };

export type UserKeyMap = { 1: UserKeyAction; 2: UserKeyAction; 3: UserKeyAction };

export const DEFAULT_USER_KEYS: UserKeyMap = { 1: { type: 'none' }, 2: { type: 'none' }, 3: { type: 'none' } };

export function sanitiseUserKeyAction(v: unknown): UserKeyAction {
  if (!v || typeof v !== 'object') return { type: 'none' };
  const o = v as Record<string, unknown>;
  if (o.type === 'open-app' && isAppId(o.app) && o.app !== 'landing') return { type: 'open-app', app: o.app };
  if (o.type === 'toggle-night' || o.type === 'toggle-quiet') return { type: o.type };
  return { type: 'none' };
}

export function sanitiseUserKeys(v: unknown): UserKeyMap {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { 1: sanitiseUserKeyAction(o[1]), 2: sanitiseUserKeyAction(o[2]), 3: sanitiseUserKeyAction(o[3]) };
}
