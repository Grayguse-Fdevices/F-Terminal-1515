/**
 * Encrypted medical log store. Logs are AES-256-GCM encrypted with the signed-in user's data key,
 * which is only unwrapped with that user's encryption key (separate from the password).
 * The vault auto-locks after 10 minutes without use, on sign-out, and whenever the UI leaves Medical Logs.
 */
import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { UserStore } from '../core/auth';
import { GG } from '../core/ggpc';
import { logToHtml, sanitiseLog, typeLabel, type MedLog, type MedLogSummary } from '../core/medical';
import { safeFileName, dtgZ } from '../core/notes';
import { SEC_MEDICAL } from '../core/security';
import type { GgFs } from './ggfs';
import { embeddedFontCss, htmlToPdf } from './pdf';

export const MED_IDLE_MS = 10 * 60 * 1000;

interface Envelope { v: 1; alg: 'AES-256-GCM'; owner: number; iv: string; tag: string; data: string }

export class MedicalVault {
  private key: Buffer | null = null;
  private owner = 0;
  private lastUse = 0;

  constructor(private readonly users: UserStore, private readonly fs: GgFs, private readonly now = () => Date.now()) {}

  async unlock(userNumber: number, encryptionKey: string): Promise<boolean> {
    this.lock();
    const k = await this.users.unlockVault(userNumber, String(encryptionKey));
    if (!k) return false;
    this.key = k; this.owner = userNumber; this.lastUse = this.now();
    return true;
  }

  lock() { this.key?.fill(0); this.key = null; this.owner = 0; }

  isUnlocked(): boolean {
    if (this.key && this.now() - this.lastUse > MED_IDLE_MS) this.lock();
    return this.key !== null;
  }

  private need(): Buffer {
    if (!this.isUnlocked()) throw new Error('MEDICAL LOGS LOCKED');
    this.lastUse = this.now();
    return this.key!;
  }

  private dir() { return this.fs.pc(GG.medLogs); }
  private file(id: string) {
    if (!/^[a-z0-9-]{8,64}$/.test(id)) throw new Error('Invalid log id');
    return path.join(this.dir(), `${id}.gglog`);
  }

  private encrypt(log: MedLog): Envelope {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', this.need(), iv);
    c.setAAD(Buffer.from(`gglog:${log.id}:${this.owner}`));
    const data = Buffer.concat([c.update(JSON.stringify(log), 'utf8'), c.final()]);
    return { v: 1, alg: 'AES-256-GCM', owner: this.owner, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  }

  private decrypt(id: string, env: Envelope): MedLog | null {
    if (env.owner !== this.owner) return null;
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', this.need(), Buffer.from(env.iv, 'base64'));
      d.setAAD(Buffer.from(`gglog:${id}:${this.owner}`));
      d.setAuthTag(Buffer.from(env.tag, 'base64'));
      return sanitiseLog(JSON.parse(Buffer.concat([d.update(Buffer.from(env.data, 'base64')), d.final()]).toString('utf8')));
    } catch { return null; }
  }

  async list(): Promise<MedLogSummary[]> {
    this.need();
    const out: MedLogSummary[] = [];
    let names: string[] = [];
    try { names = await fsp.readdir(this.dir()); } catch { return out; }
    for (const n of names) {
      if (!n.endsWith('.gglog')) continue;
      const id = n.slice(0, -6);
      try {
        const log = this.decrypt(id, JSON.parse(await fsp.readFile(this.file(id), 'utf8')));
        if (log) out.push({ id: log.id, type: log.type, title: log.title, createdAt: log.createdAt, updatedAt: log.updatedAt, user: log.user });
      } catch { /* unreadable / other user's – skipped */ }
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async get(id: string): Promise<MedLog | null> {
    this.need();
    try { return this.decrypt(id, JSON.parse(await fsp.readFile(this.file(id), 'utf8'))); } catch { return null; }
  }

  async save(raw: unknown): Promise<MedLog> {
    this.need();
    const log = sanitiseLog(raw);
    if (!log) throw new Error('Invalid log');
    log.updatedAt = this.now();
    await this.fs.writeText(this.file(log.id), JSON.stringify(this.encrypt(log)));
    return log;
  }

  async remove(id: string): Promise<void> { this.need(); await this.fs.remove(this.file(id)); }

  /** Writes a decrypted PDF to medical/exports and returns its path. */
  async exportPdf(id: string): Promise<string> {
    const log = await this.get(id);
    if (!log) throw new Error('Log not found');
    const d = new Date(this.now());
    const html = logToHtml(log, embeddedFontCss(), dtgZ(d));
    const pdf = await htmlToPdf(html, SEC_MEDICAL);
    const name = safeFileName(`${typeLabel(log.type)}-${log.title || log.id}-${dtgZ(d).replace(' ', '-')}`) + '.pdf';
    const out = path.join(this.fs.pc(GG.medExports), name);
    await this.fs.writeBinary(out, pdf);
    return out;
  }
}
