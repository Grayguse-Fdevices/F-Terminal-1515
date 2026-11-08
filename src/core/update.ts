/**
 * Signed USB updates for the GrayGuse 1.1 terminal.
 * A USB drive carries the folder GRAYGUSE-UPDATE with update.json and update.json.sig (Ed25519 over the exact bytes
 * of update.json, made with the administrator's private key on their own PC). update.json can carry a new
 * GrayGuse package (.deb, checked by SHA-256) and/or per-user settings such as a time zone, as requested via the
 * administrator/technician. Pure validation here; signature checks in the main process and again in the root helper.
 */
export const UPDATE_DIR = 'GRAYGUSE-UPDATE';
export const UPDATE_FORMAT = 'grayguse-update/1';

export interface UpdatePackage { file: string; sha256: string; version: string }
export interface UserSetting { user: number; timeZone?: string }
export interface UpdateManifest {
  format: typeof UPDATE_FORMAT;
  /** Request / change reference, e.g. REQ-2026-0001 – applied once only. */
  id: string;
  created: string;
  /** 'ANY' or this terminal's ID. */
  terminal: string;
  description: string;
  package?: UpdatePackage;
  userSettings?: UserSetting[];
}

const TZ_RE = /^(UTC|[A-Z][A-Za-z_]+(\/[A-Z][A-Za-z0-9_+-]+){1,2})$/;
export const validTimeZone = (tz: string) => {
  if (!TZ_RE.test(tz)) return false;
  try { new Intl.DateTimeFormat('en-AU', { timeZone: tz }); return true; } catch { return false; }
};

/** Parse and check update.json. Throws with a readable reason. */
export function parseManifest(text: string): UpdateManifest {
  let o: Record<string, unknown>;
  try { o = JSON.parse(text) as Record<string, unknown>; } catch { throw new Error('update.json IS NOT VALID JSON'); }
  if (o.format !== UPDATE_FORMAT) throw new Error('UNKNOWN UPDATE FORMAT');
  const str = (k: string, max = 200) => { const v = o[k]; if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Error(`update.json: ${k} MISSING`); return v.trim(); };
  const id = str('id', 64);
  if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error('update.json: BAD id');
  const m: UpdateManifest = { format: UPDATE_FORMAT, id, created: str('created', 40), terminal: str('terminal', 64), description: str('description', 500) };
  if (o.package !== undefined) {
    const p = o.package as Record<string, unknown>;
    if (typeof p?.file !== 'string' || !/^grayguse_[0-9A-Za-z.~+-]+_amd64\.deb$/.test(p.file)) throw new Error('update.json: BAD package file name');
    if (typeof p.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(p.sha256)) throw new Error('update.json: BAD package sha256');
    if (typeof p.version !== 'string' || !/^\d+\.\d+\.\d+([-.~+][0-9A-Za-z.]+)?$/.test(p.version)) throw new Error('update.json: BAD package version');
    m.package = { file: p.file, sha256: p.sha256, version: p.version };
  }
  if (o.userSettings !== undefined) {
    if (!Array.isArray(o.userSettings) || o.userSettings.length > 5) throw new Error('update.json: BAD userSettings');
    m.userSettings = o.userSettings.map((u: Record<string, unknown>) => {
      if (!Number.isInteger(u?.user) || (u.user as number) < 1 || (u.user as number) > 5) throw new Error('update.json: userSettings.user MUST BE A USER NUMBER 1–5');
      const s: UserSetting = { user: u.user as number };
      if (u.timeZone !== undefined) { if (typeof u.timeZone !== 'string' || !validTimeZone(u.timeZone)) throw new Error(`update.json: UNKNOWN TIME ZONE ${String(u.timeZone)}`); s.timeZone = u.timeZone; }
      return s;
    });
  }
  if (!m.package && !m.userSettings?.length) throw new Error('update.json: NOTHING TO UPDATE');
  return m;
}

/** Compare dotted versions (1.1.0 < 1.1.1 < 1.2.0); pre-release suffix sorts before the release. */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => { const [core, pre = ''] = v.split(/[-~](.*)/s); return { n: core.split('.').map((x) => Number(x) || 0), pre }; };
  const A = split(a), B = split(b);
  for (let i = 0; i < 3; i++) { const d = (A.n[i] ?? 0) - (B.n[i] ?? 0); if (d) return Math.sign(d); }
  if (A.pre === B.pre) return 0;
  if (!A.pre) return 1; if (!B.pre) return -1;
  return A.pre < B.pre ? -1 : 1;
}

export type UpdateVerdict = { ok: true } | { ok: false; reason: string };
/** Decide whether a correctly signed manifest may be applied on this terminal. */
export function checkApplicable(m: UpdateManifest, ctx: { terminalId: string; version: string; applied: string[] }): UpdateVerdict {
  if (m.terminal !== 'ANY' && m.terminal !== ctx.terminalId) return { ok: false, reason: `FOR TERMINAL ${m.terminal}, THIS IS ${ctx.terminalId}` };
  if (ctx.applied.includes(m.id)) return { ok: false, reason: `${m.id} WAS ALREADY APPLIED` };
  if (m.package && compareVersions(m.package.version, ctx.version) < 0) return { ok: false, reason: `OLDER VERSION (${m.package.version}) – DOWNGRADE REFUSED` };
  return { ok: true };
}
