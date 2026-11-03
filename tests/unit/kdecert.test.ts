import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { makeSelfSigned } from '../../src/main/kdeconnect/cert';

describe('self-signed certificate builder', () => {
  it('produces a valid X.509 certificate that Node parses and verifies', () => {
    const id = makeSelfSigned('grayguse_0123456789abcdef0123456789ab', new Date(Date.UTC(2026, 10, 3)));
    const c = new crypto.X509Certificate(id.certPem);
    expect(c.subject).toContain('CN=grayguse_0123456789abcdef0123456789ab');
    expect(c.subject).toContain('O=KDE');
    expect(c.issuer).toBe(c.subject);
    expect(c.verify(c.publicKey)).toBe(true);
    expect(new Date(c.validFrom).getUTCFullYear()).toBe(2025);
    expect(new Date(c.validTo).getUTCFullYear()).toBe(2036);
    expect(c.checkPrivateKey(crypto.createPrivateKey(id.keyPem))).toBe(true);
  });
});
