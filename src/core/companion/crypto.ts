/**
 * Phone-side medical crypto (GrayGuse Terminal Lite). Mirrors the terminal exactly:
 *  - data key = AES-256-GCM-unwrap(wrappedKey, scrypt(encryptionKey NFKC, salt, N, r, p, 32))
 *  - log envelope = AES-256-GCM(JSON(log)), AAD "gglog:<id>:<owner>", 12-byte IV
 * Uses WebCrypto (phone WebView, Node 20+) and scrypt-js; no keys ever leave the device.
 */
import { scrypt } from 'scrypt-js';
import type { VaultRecord } from './protocol';

export interface Envelope { v: 1; alg: 'AES-256-GCM'; owner: number; iv: string; tag: string; data: string }
const subtle = () => globalThis.crypto.subtle;
const b64d = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64e = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const cat = (a: Uint8Array, b: Uint8Array) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

/** Unwrap the user's data key with their encryption key. Returns null when the key is wrong. */
export async function unwrapDataKey(vault: VaultRecord, encryptionKey: string, onProgress?: (p: number) => void): Promise<CryptoKey | null> {
  const pw = new TextEncoder().encode(encryptionKey.normalize('NFKC'));
  const kek = await scrypt(pw, b64d(vault.kdf.salt), vault.kdf.N, vault.kdf.r, vault.kdf.p, 32, onProgress ? (p: number) => { onProgress(p); return false; } : undefined);
  try {
    const k = await subtle().importKey('raw', kek as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['decrypt']);
    const raw = await subtle().decrypt({ name: 'AES-GCM', iv: b64d(vault.iv) as Uint8Array<ArrayBuffer> }, k, cat(b64d(vault.wrappedKey), b64d(vault.tag)) as Uint8Array<ArrayBuffer>);
    return await subtle().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  } catch { return null; }
  finally { kek.fill(0); }
}

export async function openEnvelope<T = unknown>(key: CryptoKey, owner: number, id: string, env: Envelope): Promise<T | null> {
  if (!env || env.owner !== owner) return null;
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: b64d(env.iv) as Uint8Array<ArrayBuffer>, additionalData: new TextEncoder().encode(`gglog:${id}:${owner}`) }, key, cat(b64d(env.data), b64d(env.tag)) as Uint8Array<ArrayBuffer>);
    return JSON.parse(new TextDecoder().decode(pt)) as T;
  } catch { return null; }
}

export async function sealEnvelope(key: CryptoKey, owner: number, id: string, log: unknown): Promise<Envelope> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`gglog:${id}:${owner}`) }, key, new TextEncoder().encode(JSON.stringify(log))));
  return { v: 1, alg: 'AES-256-GCM', owner, iv: b64e(iv), tag: b64e(ct.subarray(ct.length - 16)), data: b64e(ct.subarray(0, ct.length - 16)) };
}
