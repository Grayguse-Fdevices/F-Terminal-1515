/**
 * Lite session. First sign-in needs the terminal (password checked there); the phone then keeps the user's
 * wrapped data key and a local password verifier so later sign-ins also work offline. The encryption key
 * is asked for whenever Medical Logs is opened and is never stored.
 */
import { scrypt } from 'scrypt-js';
import { storage } from '../shared/platform';
import { CompanionLink } from '../shared/companion';
import { unwrapDataKey } from '@core/companion/crypto';
import type { VaultRecord } from '@core/companion/protocol';

export const link = new CompanionLink('lite', 'GrayGuse Terminal Lite');

interface CachedUser { name: string; userNumber: number; vault: VaultRecord; verifier: { salt: string; hash: string } }
export interface Session { user: string; login: string; userNumber: number; vault: VaultRecord }

const enc = new TextEncoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const norm = (u: string) => u.normalize('NFKC').trim().toLowerCase();
async function verifierHash(password: string, salt: Uint8Array) { return b64(await scrypt(enc.encode(password.normalize('NFKC')), salt, 16384, 8, 1, 32)); }

let session: Session | null = null;
let password: string | null = null; // memory only, to re-authenticate the terminal link for SYNC
export const currentSession = () => session;

export async function signIn(username: string, pw: string): Promise<{ session: Session; online: boolean }> {
  const name = norm(username);
  if (!name || !pw) throw new Error('ENTER USERNAME AND PASSWORD');
  if (link.status === 'online') {
    const r = await link.userAuth(username, pw);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const cached: CachedUser = { name, userNumber: r.userNumber, vault: r.vault, verifier: { salt: b64(salt), hash: await verifierHash(pw, salt) } };
    const all = (await storage.getJson<CachedUser[]>('users', [])).filter((u) => u.name !== name);
    await storage.setJson('users', [...all, cached]);
    session = { user: `User ${r.userNumber}`, login: username, userNumber: r.userNumber, vault: r.vault }; password = pw;
    return { session, online: true };
  }
  const u = (await storage.getJson<CachedUser[]>('users', [])).find((x) => x.name === name);
  if (!u) throw new Error('USER NOT FOUND ON THIS PHONE – SIGN IN ONCE WHILE CONNECTED TO THE TERMINAL');
  if ((await verifierHash(pw, unb64(u.verifier.salt))) !== u.verifier.hash) throw new Error('INCORRECT PASSWORD');
  session = { user: `User ${u.userNumber}`, login: username, userNumber: u.userNumber, vault: u.vault }; password = pw;
  return { session, online: false };
}

/** Re-authenticate the terminal link (after a reconnect) using the in-memory password. */
export async function ensureLinkUser(): Promise<void> {
  if (!session || !password) throw new Error('SIGN IN FIRST');
  await link.userAuth(session.login, password);
}

export async function unlockMedical(encryptionKey: string): Promise<CryptoKey | null> {
  if (!session) return null;
  return unwrapDataKey(session.vault, encryptionKey);
}

export function signOut() { session = null; password = null; if (link.status === 'online') link.userSignOut(); }
