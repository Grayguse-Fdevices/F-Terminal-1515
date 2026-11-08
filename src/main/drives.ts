/** Drive assignment store + device list (see core/drives). */
import fs from 'node:fs';
import path from 'node:path';
import { assign, DRIVE_ROLES, EMPTY_DRIVES, roleOf, sanitiseDrives, type DriveConfig, type DriveRole } from '../core/drives';
import { saveJson } from '../core/storage';

export interface DriveDevice { uuid: string; label: string; size: string; mount: string | null; fstype: string }

export class DriveRoles {
  cfg: DriveConfig = EMPTY_DRIVES;
  constructor(private file: string, private devices: () => DriveDevice[]) {}
  load() { try { this.cfg = sanitiseDrives(JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch { this.cfg = EMPTY_DRIVES; } }
  private save() { return saveJson(this.file, this.cfg); }
  list(): DriveDevice[] {
    if (process.env.GRAYGUSE_TEST_DRIVES) { try { return JSON.parse(process.env.GRAYGUSE_TEST_DRIVES) as DriveDevice[]; } catch { return []; } }
    return this.devices().filter((d) => d.uuid);
  }
  async assign(role: DriveRole, uuid: string | null) {
    const d = uuid ? this.list().find((x) => x.uuid === uuid) : null;
    if (uuid && !d) throw new Error('DRIVE NOT INSERTED');
    this.cfg = assign(this.cfg, role, d ? { uuid: d.uuid, label: d.label || d.uuid } : null);
    await this.save();
  }
  async finish() { this.cfg = { ...this.cfg, done: true, doneAt: new Date().toISOString() }; await this.save(); }
  /** "F: MAPS (label)" for a mounted drive path. */
  labelFor(p: string): string | null {
    const d = this.list().find((x) => x.mount && path.resolve(x.mount) === path.resolve(p));
    const r = d ? roleOf(this.cfg, d.uuid) : null;
    return r ? `${r.letter}: ${r.title}${d!.label ? ` (${d!.label})` : ''}` : null;
  }
  /** Mount path of the drive that holds a role, if inserted. */
  mountOf(role: DriveRole): string | null {
    const ref = this.cfg.roles[role];
    return ref ? this.list().find((x) => x.uuid === ref.uuid)?.mount ?? null : null;
  }
  roles() { return DRIVE_ROLES; }
}
