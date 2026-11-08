/**
 * Drive assignment (first start after installation, administrator/technician only). GrayGuse gives each removable
 * drive a fixed role and letter, used everywhere in GrayGuse:  G: AI MODEL · D: IMAGE ANALYSE · F: MAPS.
 * Linux terminal: a drive is recognised by its filesystem UUID. Windows Test Environment: Windows assigns letters
 * itself, so the page is shown for familiarity but its buttons do nothing.
 */
export type DriveRole = 'ai' | 'image' | 'maps';
export const DRIVE_ROLES: Array<{ role: DriveRole; letter: string; title: string; use: string }> = [
  { role: 'ai', letter: 'G', title: 'AI MODEL', use: 'Lookup › LLM looks for GRAYGUSE_AI here (the technician chooses the model).' },
  { role: 'image', letter: 'D', title: 'IMAGE ANALYSE', use: 'Image Analyse imports photos and video from this drive first (camera SD card or USB).' },
  { role: 'maps', letter: 'F', title: 'MAPS', use: 'Map packs, terrain and NSW imagery are kept and downloaded here (GRAYGUSE-MAPS folder).' },
];
export interface DriveRef { uuid: string; label: string }
export interface DriveConfig { done: boolean; doneAt: string | null; roles: Record<DriveRole, DriveRef | null> }
export const EMPTY_DRIVES: DriveConfig = { done: false, doneAt: null, roles: { ai: null, image: null, maps: null } };

export function sanitiseDrives(v: unknown): DriveConfig {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<DriveConfig>;
  const ref = (r: unknown): DriveRef | null => {
    const x = r as DriveRef | null;
    return x && typeof x.uuid === 'string' && /^[0-9A-Za-z-]{4,40}$/.test(x.uuid) ? { uuid: x.uuid, label: String(x.label ?? '').slice(0, 40) } : null;
  };
  const roles = (o.roles ?? {}) as Record<string, unknown>;
  return { done: o.done === true, doneAt: typeof o.doneAt === 'string' ? o.doneAt : null, roles: { ai: ref(roles.ai), image: ref(roles.image), maps: ref(roles.maps) } };
}

/** Role of a drive UUID, if any. */
export function roleOf(cfg: DriveConfig, uuid: string): (typeof DRIVE_ROLES)[number] | null {
  if (!uuid) return null;
  const r = (Object.keys(cfg.roles) as DriveRole[]).find((k) => cfg.roles[k]?.uuid === uuid);
  return r ? DRIVE_ROLES.find((d) => d.role === r)! : null;
}

/** Assign a role; a drive can hold only one role (re-assigning moves it). */
export function assign(cfg: DriveConfig, role: DriveRole, ref: DriveRef | null): DriveConfig {
  const roles = { ...cfg.roles };
  if (ref) for (const k of Object.keys(roles) as DriveRole[]) if (roles[k]?.uuid === ref.uuid) roles[k] = null;
  roles[role] = ref;
  return { ...cfg, roles };
}
