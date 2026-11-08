import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ALL_RIGHTS, SignInGuard, UserStore, ProvisionError } from '../../src/core/auth';

const FAST = { N: 2 ** 10, r: 8, p: 1 };
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gg-auth-')), 'users.json');

describe('UserStore', () => {
  it('provisions, verifies and distinguishes unknown user from wrong password', async () => {
    const f = tmp();
    const s = new UserStore(f, FAST);
    expect(await s.load()).toBe('missing');
    const u = await s.addUser('Tester', '135790', 'test-encryption-key', [ALL_RIGHTS]);
    expect(u.number).toBe(1);
    expect(await s.verify('tester', '135790')).toEqual({ result: 'ok', user: { number: 1, rights: ['*'] } });
    expect(await s.verify('  TESTER ', '135790')).toMatchObject({ result: 'ok' });
    expect(await s.verify('tester', '000000')).toEqual({ result: 'incorrect-password' });
    expect(await s.verify('nobody', '135790')).toEqual({ result: 'user-not-found' });

    const raw = fs.readFileSync(f, 'utf8');
    for (const secret of ['tester', 'Tester', '135790', 'test-encryption-key']) expect(raw).not.toContain(secret);

    const s2 = new UserStore(f, FAST);
    expect(await s2.load()).toBe('ok');
    expect(await s2.verify('tester', '135790')).toMatchObject({ result: 'ok' });
  });

  it('vault data key unlocks only with the correct encryption key', async () => {
    const s = new UserStore(tmp(), FAST);
    await s.load();
    await s.addUser('tester', '135790', 'test-encryption-key', [ALL_RIGHTS]);
    const k = await s.unlockVault(1, 'test-encryption-key');
    expect(k?.length).toBe(32);
    expect(await s.unlockVault(1, 'wrong-encryption-key')).toBeNull();
    expect(await s.unlockVault(1, '135790')).toBeNull();
  });

  it('enforces validation, uniqueness and the five-user limit', async () => {
    const s = new UserStore(tmp(), FAST);
    await s.load();
    await expect(s.addUser('ab', '135790', 'test-encryption-key', [])).rejects.toThrow(ProvisionError);
    await expect(s.addUser('abc', '123', 'test-encryption-key', [])).rejects.toThrow('PASSWORD TOO SHORT');
    await expect(s.addUser('abc', '135790', 'short', [])).rejects.toThrow('ENCRYPTION KEY TOO SHORT');
    await s.addUser('one', '135790', 'key-number-one', []);
    await expect(s.addUser('ONE', '135791', 'key-number-two', [])).rejects.toThrow('USER ALREADY EXISTS');
    await s.addUser('two', '135790', 'key-number-two', []);
    await s.addUser('three', '135790', 'key-number-three', []);
    await s.addUser('four', '135790', 'key-number-four', []);
    await s.addUser('five', '135790', 'key-number-five', []);
    await expect(s.addUser('six', '135790', 'key-number-six', [])).rejects.toThrow('USER LIMIT REACHED');
  });

  it('reports a corrupt database and recovers from backup when possible', async () => {
    const f = tmp();
    const s = new UserStore(f, FAST);
    await s.load();
    await s.addUser('one', '135790', 'key-number-one', []);
    await s.addUser('two', '135790', 'key-number-two', []); // creates .bak containing user one
    fs.writeFileSync(f, '{broken');
    const r = new UserStore(f, FAST);
    expect(await r.load()).toBe('ok');
    expect(await r.verify('one', '135790')).toMatchObject({ result: 'ok' });
    fs.writeFileSync(f, '{broken'); fs.writeFileSync(f + '.bak', 'also broken');
    expect(await new UserStore(f, FAST).load()).toBe('corrupt');
  });
});

describe('SignInGuard', () => {
  it('terminates on the third failure and resets on success', () => {
    const g = new SignInGuard();
    expect(g.recordFailure()).toEqual({ remaining: 2, terminate: false });
    g.reset();
    expect(g.recordFailure()).toEqual({ remaining: 2, terminate: false });
    expect(g.recordFailure()).toEqual({ remaining: 1, terminate: false });
    expect(g.recordFailure()).toEqual({ remaining: 0, terminate: true });
  });
});
