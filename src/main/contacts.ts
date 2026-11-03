/**
 * Encrypted shared contacts document: GRAYGUSE PC/office/contacts.ggvault (AES-256-GCM with the shared 'contacts' key).
 * Each user unlocks it with their own encryption key (key slot in users.json). Locks on leave/sign-out/10 min idle.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import type { UserStore } from '../core/auth';
import { EMPTY_CONTACTS, sanitiseContacts, type ContactsDoc } from '../core/contacts';
import type { GgFs } from './ggfs';

export const CONTACTS_FILE = 'office/contacts.ggvault';
const IDLE_MS = 10 * 60 * 1000;

export class ContactsVault {
  private key: Buffer | null = null;
  private lastUse = 0;
  constructor(private readonly users: UserStore, private readonly fs: GgFs, private readonly now = () => Date.now()) {}

  private file() { return this.fs.pc(CONTACTS_FILE); }

  async unlock(userNumber: number, encryptionKey: string): Promise<'ok' | 'wrong-key' | 'not-set-up'> {
    this.lock();
    if (!this.users.hasShared('contacts')) return 'not-set-up';
    const k = await this.users.unlockShared(userNumber, encryptionKey, 'contacts');
    if (!k) return 'wrong-key';
    this.key = k; this.lastUse = this.now();
    return 'ok';
  }
  lock() { this.key?.fill(0); this.key = null; }
  isUnlocked() { if (this.key && this.now() - this.lastUse > IDLE_MS) this.lock(); return !!this.key; }
  private need(): Buffer { if (!this.isUnlocked()) throw new Error('CONTACTS LOCKED'); this.lastUse = this.now(); return this.key!; }

  async read(): Promise<ContactsDoc> {
    const key = this.need();
    const raw = await this.fs.readText(this.file());
    if (!raw) return EMPTY_CONTACTS;
    const env = JSON.parse(raw) as { iv: string; tag: string; data: string };
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv, 'base64'));
    d.setAAD(Buffer.from('gg:contacts'));
    d.setAuthTag(Buffer.from(env.tag, 'base64'));
    return sanitiseContacts(JSON.parse(Buffer.concat([d.update(Buffer.from(env.data, 'base64')), d.final()]).toString('utf8')));
  }

  async write(doc: unknown): Promise<ContactsDoc> {
    const key = this.need();
    const clean = sanitiseContacts(doc);
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    c.setAAD(Buffer.from('gg:contacts'));
    const data = Buffer.concat([c.update(JSON.stringify(clean), 'utf8'), c.final()]);
    await this.fs.writeText(this.file(), JSON.stringify({ v: 1, alg: 'AES-256-GCM', iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }));
    return clean;
  }

  static path(pcRoot: string) { return path.join(pcRoot, ...CONTACTS_FILE.split('/')); }
}
