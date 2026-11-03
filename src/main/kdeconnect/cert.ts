/**
 * Minimal self-signed X.509 v1 certificate builder (RSA-2048, sha256WithRSAEncryption) using only Node crypto.
 * KDE Connect identifies devices by self-signed TLS certificates with CN = device id.
 */
import crypto from 'node:crypto';

const len = (n: number) => (n < 0x80 ? Buffer.from([n]) : n < 0x100 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]));
const tlv = (tag: number, body: Buffer) => Buffer.concat([Buffer.from([tag]), len(body.length), body]);
const seq = (...items: Buffer[]) => tlv(0x30, Buffer.concat(items));
const set = (...items: Buffer[]) => tlv(0x31, Buffer.concat(items));
const nul = () => Buffer.from([0x05, 0x00]);
const utf8 = (s: string) => tlv(0x0c, Buffer.from(s, 'utf8'));
function oid(dotted: string): Buffer {
  const p = dotted.split('.').map(Number);
  const out = [40 * p[0] + p[1]];
  for (const v of p.slice(2)) {
    const stack = [v & 0x7f];
    for (let x = v >> 7; x > 0; x >>= 7) stack.unshift((x & 0x7f) | 0x80);
    out.push(...stack);
  }
  return tlv(0x06, Buffer.from(out));
}
function int(b: Buffer): Buffer { const v = b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b; return tlv(0x02, v); }
function utcTime(d: Date): Buffer {
  const p = (n: number) => String(n).padStart(2, '0');
  return tlv(0x17, Buffer.from(`${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`, 'ascii'));
}
const name = (cn: string) => seq(
  set(seq(oid('2.5.4.10'), utf8('KDE'))),
  set(seq(oid('2.5.4.11'), utf8('KDE Connect'))),
  set(seq(oid('2.5.4.3'), utf8(cn))),
);

export interface Identity { certPem: string; keyPem: string }

export function makeSelfSigned(commonName: string, now = new Date()): Identity {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const algo = seq(oid('1.2.840.113549.1.1.11'), nul());
  const serial = crypto.randomBytes(16); serial[0] &= 0x7f; if (serial[0] === 0) serial[0] = 1;
  const notBefore = new Date(now.getTime() - 365 * 86_400_000);
  const notAfter = new Date(Date.UTC(now.getUTCFullYear() + 10 > 2049 ? 2049 : now.getUTCFullYear() + 10, now.getUTCMonth(), 1));
  const tbs = seq(int(serial), algo, name(commonName), seq(utcTime(notBefore), utcTime(notAfter)), name(commonName), spki);
  const sig = crypto.sign('sha256', tbs, privateKey);
  const der = seq(tbs, algo, tlv(0x03, Buffer.concat([Buffer.from([0]), sig])));
  const b64 = der.toString('base64').replace(/.{1,64}/g, '$&\n');
  return { certPem: `-----BEGIN CERTIFICATE-----\n${b64}-----END CERTIFICATE-----\n`, keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
}

/** SHA-256 fingerprint of a certificate's DER bytes (used to pin paired devices). */
export const fingerprint = (der: Buffer) => crypto.createHash('sha256').update(der).digest('hex');
