/**
 * Authentication, user records and per-user encryption vaults.
 *
 * - Passwords are hashed with scrypt (Node built-in, memory-hard); never stored in plaintext.
 * - Usernames are stored only as keyed digests, so the user file does not reveal them.
 * - Each user has a random 256-bit data key, wrapped (AES-256-GCM) by a key derived
 *   from that user's separate *encryption key* passphrase. Sensitive modules
 *   (Medical Logs etc.) encrypt with the data key. Destroying the wrapped key
 *   renders that data unreadable (basis for future zeroisation).
 * - No credentials are compiled into the application: the first user is created
 *   through the first-run provisioning screen.
 */
import crypto from 'node:crypto';
import { loadJson, saveJson } from './storage';

import { MAX_USERS } from './limits';
export { MAX_USERS };
export const MAX_SIGNIN_ATTEMPTS = 3;
export const ALL_RIGHTS = '*';

export interface KdfParams { salt: string; N: number; r: number; p: number }
export interface UserRecord {
  /** Display number: "User 1". Usernames are never shown in the interface. */
  number: number;
  usernameDigest: string;
  password: KdfParams & { hash: string };
  rights: string[];
  vault: { kdf: KdfParams; iv: string; tag: string; wrappedKey: string };
  /** Shared keys (e.g. 'contacts') wrapped with this user's data key – one slot per user, no universal key. */
  shared?: Record<string, { iv: string; tag: string; wrapped: string }>;
  createdAt: string;
}
export interface UserDb { version: 1; installSalt: string; users: UserRecord[] }

export interface PublicUser { number: number; rights: string[] }

export type VerifyResult =
  | { result: 'ok'; user: PublicUser }
  | { result: 'user-not-found' }
  | { result: 'incorrect-password' };

/** scrypt cost. ~64 MiB / a few hundred ms on a laptop. Tests may lower it. */
export interface CostOptions { N: number; r: number; p: number }
export const DEFAULT_COST: CostOptions = { N: 2 ** 16, r: 8, p: 1 };

function isUserDb(v: unknown): v is UserDb {
  const o = v as UserDb;
  return !!o && o.version === 1 && typeof o.installSalt === 'string' && Array.isArray(o.users);
}

const b64 = (b: Buffer) => b.toString('base64');
const unb64 = (s: string) => Buffer.from(s, 'base64');

function scrypt(secret: string, k: KdfParams): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    crypto.scrypt(secret.normalize('NFKC'), unb64(k.salt), 32, { N: k.N, r: k.r, p: k.p, maxmem: 256 * k.N * k.r + 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export const normaliseUsername = (u: string) => u.normalize('NFKC').trim().toLowerCase();

export class ProvisionError extends Error {}

export class UserStore {
  private db: UserDb | null = null;

  constructor(private readonly file: string, private readonly cost: CostOptions = DEFAULT_COST) {}

  /** 'missing' → first-run provisioning required; 'corrupt' → refuse sign-in, never auto re-provision. */
  async load(): Promise<'ok' | 'missing' | 'corrupt'> {
    const r = await loadJson(this.file, isUserDb);
    if (r.status === 'ok') { this.db = r.data; return 'ok'; }
    if (r.status === 'corrupt' && r.recoveredFromBackup) {
      this.db = r.recoveredFromBackup;
      await saveJson(this.file, this.db);
      return 'ok';
    }
    this.db = null;
    return r.status;
  }

  get userCount(): number { return this.db?.users.length ?? 0; }

  private digest(username: string, installSalt: string): string {
    return crypto.createHmac('sha256', unb64(installSalt)).update(normaliseUsername(username)).digest('base64');
  }

  private newKdf(): KdfParams {
    return { salt: b64(crypto.randomBytes(16)), ...this.cost };
  }

  static validateNew(username: string, password: string, encryptionKey: string): string | null {
    if (normaliseUsername(username).length < 3) return 'USERNAME TOO SHORT (MIN 3)';
    if (password.length < 6) return 'PASSWORD TOO SHORT (MIN 6)';
    if (encryptionKey.length < 10) return 'ENCRYPTION KEY TOO SHORT (MIN 10)';
    if (encryptionKey === password) return 'ENCRYPTION KEY MUST DIFFER FROM PASSWORD';
    return null;
  }

  listUsers(): PublicUser[] { return (this.db?.users ?? []).map((u) => ({ number: u.number, rights: [...u.rights] })); }
  isAdmin(userNumber: number): boolean { return !!this.db?.users.find((u) => u.number === userNumber)?.rights.includes(ALL_RIGHTS); }
  hasShared(name: string): boolean { return !!this.db?.users.some((u) => u.shared?.[name]); }

  private static wrapShared(dataKey: Buffer, name: string, key: Buffer) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', dataKey, iv);
    c.setAAD(Buffer.from(`shared:${name}`));
    const wrapped = Buffer.concat([c.update(key), c.final()]);
    return { iv: b64(iv), tag: b64(c.getAuthTag()), wrapped: b64(wrapped) };
  }

  /** Unwraps every shared key this user holds (needs their encryption key). */
  async unlockAllShared(userNumber: number, encryptionKey: string): Promise<Record<string, Buffer> | null> {
    const u = this.db?.users.find((x) => x.number === userNumber);
    const dk = await this.unlockVault(userNumber, encryptionKey);
    if (!u || !dk) return null;
    const out: Record<string, Buffer> = {};
    try {
      for (const [name, s] of Object.entries(u.shared ?? {})) {
        const d = crypto.createDecipheriv('aes-256-gcm', dk, unb64(s.iv));
        d.setAAD(Buffer.from(`shared:${name}`));
        d.setAuthTag(unb64(s.tag));
        out[name] = Buffer.concat([d.update(unb64(s.wrapped)), d.final()]);
      }
      return out;
    } catch { return null; } finally { dk.fill(0); }
  }

  async unlockShared(userNumber: number, encryptionKey: string, name: string): Promise<Buffer | null> {
    const all = await this.unlockAllShared(userNumber, encryptionKey);
    if (!all) return null;
    const k = all[name] ?? null;
    for (const [n, v] of Object.entries(all)) if (n !== name) v.fill(0);
    return k;
  }

  /** Creates a shared key (first time only) and gives the creating user a slot. Returns null on wrong key. */
  async initShared(userNumber: number, encryptionKey: string, name: string): Promise<boolean> {
    if (this.hasShared(name)) throw new ProvisionError('ALREADY SET UP');
    const u = this.db?.users.find((x) => x.number === userNumber);
    const dk = await this.unlockVault(userNumber, encryptionKey);
    if (!u || !dk) return false;
    const key = crypto.randomBytes(32);
    u.shared = { ...(u.shared ?? {}), [name]: UserStore.wrapShared(dk, name, key) };
    dk.fill(0); key.fill(0);
    await saveJson(this.file, this.db);
    return true;
  }

  /** Adds a user. When no database exists this creates it (first-run provisioning). `shared` keys are granted to the new user. */
  async addUser(username: string, password: string, encryptionKey: string, rights: string[], shared: Record<string, Buffer> = {}): Promise<PublicUser> {
    const problem = UserStore.validateNew(username, password, encryptionKey);
    if (problem) throw new ProvisionError(problem);
    const db: UserDb = this.db ?? { version: 1, installSalt: b64(crypto.randomBytes(32)), users: [] };
    if (db.users.length >= MAX_USERS) throw new ProvisionError('USER LIMIT REACHED');
    const usernameDigest = this.digest(username, db.installSalt);
    if (db.users.some((u) => u.usernameDigest === usernameDigest)) throw new ProvisionError('USER ALREADY EXISTS');

    const pw = this.newKdf();
    const pwHash = await scrypt(password, pw);
    const vk = this.newKdf();
    const kek = await scrypt(encryptionKey, vk);
    const dataKey = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', kek, iv);
    const wrapped = Buffer.concat([c.update(dataKey), c.final()]);
    const sharedSlots: NonNullable<UserRecord['shared']> = {};
    for (const [name, k] of Object.entries(shared)) sharedSlots[name] = UserStore.wrapShared(dataKey, name, k);
    dataKey.fill(0);
    kek.fill(0);

    const number = Math.max(0, ...db.users.map((u) => u.number)) + 1;
    db.users.push({
      number, usernameDigest, rights,
      password: { ...pw, hash: b64(pwHash) },
      vault: { kdf: vk, iv: b64(iv), tag: b64(c.getAuthTag()), wrappedKey: b64(wrapped) },
      ...(Object.keys(sharedSlots).length ? { shared: sharedSlots } : {}),
      createdAt: new Date().toISOString(),
    });
    await saveJson(this.file, db);
    this.db = db;
    return { number, rights };
  }

  async verify(username: string, password: string): Promise<VerifyResult> {
    if (!this.db) return { result: 'user-not-found' };
    const d = this.digest(username, this.db.installSalt);
    const u = this.db.users.find((x) => x.usernameDigest === d);
    if (!u) return { result: 'user-not-found' };
    const h = await scrypt(password, u.password);
    const expected = unb64(u.password.hash);
    if (h.length === expected.length && crypto.timingSafeEqual(h, expected)) {
      return { result: 'ok', user: { number: u.number, rights: [...u.rights] } };
    }
    return { result: 'incorrect-password' };
  }

  /**
   * The user's wrapped data key (still encrypted with their encryption key) for a signed-in companion device.
   * The device unwraps it locally with the encryption key; the terminal never sees that key.
   */
  vaultRecord(userNumber: number): UserRecord['vault'] | null {
    const u = this.db?.users.find((x) => x.number === userNumber);
    return u ? { kdf: { ...u.vault.kdf }, iv: u.vault.iv, tag: u.vault.tag, wrappedKey: u.vault.wrappedKey } : null;
  }

  /** Returns the user's data key, or null when the encryption key is wrong. Caller must zero it after use. */
  async unlockVault(userNumber: number, encryptionKey: string): Promise<Buffer | null> {
    const u = this.db?.users.find((x) => x.number === userNumber);
    if (!u) return null;
    const kek = await scrypt(encryptionKey, u.vault.kdf);
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', kek, unb64(u.vault.iv));
      d.setAuthTag(unb64(u.vault.tag));
      return Buffer.concat([d.update(unb64(u.vault.wrappedKey)), d.final()]);
    } catch {
      return null;
    } finally {
      kek.fill(0);
    }
  }
}

/**
 * Counts failed sign-in attempts for this process only.
 * Beta behaviour (approved): the 3rd failure terminates GrayGuse; restarting resets the count.
 * Both "user not found" and "incorrect password" count as failures.
 */
export class SignInGuard {
  private failures = 0;
  constructor(private readonly max = MAX_SIGNIN_ATTEMPTS) {}
  recordFailure(): { remaining: number; terminate: boolean } {
    this.failures += 1;
    const remaining = Math.max(0, this.max - this.failures);
    return { remaining, terminate: remaining === 0 };
  }
  reset(): void { this.failures = 0; }
  get remaining(): number { return Math.max(0, this.max - this.failures); }
}
