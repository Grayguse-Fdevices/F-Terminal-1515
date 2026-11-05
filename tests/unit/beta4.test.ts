import { describe, it, expect } from 'vitest';
import { mapSearch, parseGr, parseLatLon, searchPlaces } from '../../src/core/placeSearch';

describe('map search', () => {
  it('finds small places such as Wollongbar and ranks exact names first', () => {
    const w = searchPlaces('wollongbar');
    expect(w[0].label).toBe('Wollongbar');
    expect(w[0].detail).toContain('NSW');
    expect(w[0].lat).toBeCloseTo(-28.818, 2);
    expect(searchPlaces('sydney')[0].label).toBe('Sydney');
    expect(searchPlaces('x')).toEqual([]);
  });
  it('parses decimal and DMS lat/long in either order', () => {
    expect(parseLatLon('-28.82, 153.40')).toEqual({ lat: -28.82, lon: 153.4 });
    expect(parseLatLon('28.82S 153.40E')).toEqual({ lat: -28.82, lon: 153.4 });
    const d = parseLatLon(`153°23'49"E 28°49'05"S`)!;
    expect(d.lat).toBeCloseTo(-28.818, 3); expect(d.lon).toBeCloseTo(153.397, 3);
    expect(parseLatLon('Lismore')).toBeNull();
  });
  it('parses full and short grid references', () => {
    const f = parseGr('56J NP 04739 06837')!;
    expect(f.lat).toBeCloseTo(-28.866, 2); expect(f.lon).toBeCloseTo(153.049, 2);
    const s = parseGr('047 068', { lat: -28.8662, lon: 153.0486 })!;
    expect(s.mgrs).toBe('56J NP 047 068');
    expect(Math.abs(s.lat - f.lat)).toBeLessThan(0.002);
    expect(mapSearch('56JNP0473906837')[0].kind).toBe('gr');
    expect(mapSearch('Ballina')[0].kind).toBe('place');
  });
});

import { batteryStep, initialGuard, RENAG_MS } from '../../src/core/battery';
describe('battery guard', () => {
  it('warns once at 25/15/10, then counts down at 5 % and re-prompts after 5 minutes', () => {
    let s = initialGuard(); let a;
    const step = (p: number, t = 0, ex: string | null = null, ch = false) => { [s, a] = batteryStep(s, { percent: p, charging: ch }, t, ex); return a; };
    expect(step(40)).toBeNull();
    expect(step(25)).toEqual({ type: 'warn', level: 25 });
    expect(step(24)).toBeNull();
    expect(step(12)).toEqual({ type: 'warn', level: 15 });
    expect(step(9)).toEqual({ type: 'warn', level: 10 });
    expect(step(5, 1000)).toEqual({ type: 'critical' });
    expect(step(5, 2000)).toBeNull();                          // CANCEL → stays awake
    expect(step(4, 1000 + RENAG_MS + 1)).toEqual({ type: 'critical' });
    expect(step(4, 0, null, true)).toBeNull();                 // on AC: everything resets
    expect(step(4, 10, 'PILOTING')).toEqual({ type: 'held', reason: 'PILOTING' });
    expect(step(4, 20, 'PILOTING')).toBeNull();
  });
});

import { describe as describeCtl, gimbal, initialControls, keyDown, keyUp, legend, releaseAll, sticks } from '../../src/core/uav/controls';
describe('UAV keyboard controls', () => {
  it('maps WASD/arrows to scaled sticks, Q/E speed, G camera arrows, R IR, T double-press drop', () => {
    let s = initialControls(); let ev;
    [s] = keyDown(s, 'W', 0); [s] = keyDown(s, 'D', 0); [s] = keyDown(s, 'UP', 0);
    expect(sticks(s)).toEqual({ pitch: 0.3, roll: 0.3, yaw: 0, throttle: 0.3 });
    expect(describeCtl(s)).toBe('FWD + RIGHT · ALT UP · 30 %');
    for (let i = 0; i < 9; i++) [s] = keyDown(s, 'Q', 0);
    expect(s.speed).toBe(100);
    for (let i = 0; i < 12; i++) [s] = keyDown(s, 'E', 0);
    expect(s.speed).toBe(0);
    expect(describeCtl(s)).toBe('HOVER (SPEED 0 %)');
    [s] = keyDown(s, 'Q', 0); [s] = keyDown(s, 'Q', 0); [s] = keyDown(s, 'Q', 0);
    [s, ev] = keyDown(s, 'G', 0);
    expect(ev).toEqual({ type: 'arrows', arrows: 'camera' });
    [s] = keyDown(s, 'LEFT', 0);
    expect(sticks(s).yaw).toBe(0); expect(gimbal(s)).toEqual({ tilt: 0, pan: -1 });
    expect(legend('camera').find(([k]) => k === '←')![1]).toBe('CAM L');
    [s, ev] = keyDown(s, 'R', 0); expect(ev).toEqual({ type: 'camera', camera: 'ir' });
    [s, ev] = keyDown(s, 'T', 1000); expect(ev).toEqual({ type: 'drop-armed' });
    [s, ev] = keyDown(s, 'T', 3500); expect(ev).toEqual({ type: 'drop-armed' });   // too late – re-armed
    [s, ev] = keyDown(s, 'T', 4000); expect(ev).toEqual({ type: 'drop' });
    s = keyUp(s, 'W'); expect(sticks(s).pitch).toBe(0);
    s = releaseAll(s); expect(describeCtl(s)).toBe('HOVER');
  });
});

import { initialSquelch, squelchRms, squelchStep, toPcm16k } from '../../src/core/radio/squelch';
import { wavFile } from '../../src/main/speech';
describe('radio receive detector', () => {
  it('opens after 150 ms above squelch, closes after 900 ms quiet, drops short clips', () => {
    const th = squelchRms(12);
    let s = initialSquelch(); let ev;
    [s, ev] = squelchStep(s, 0.5, th, 0); expect(ev).toBeNull();
    [s, ev] = squelchStep(s, 0.5, th, 160); expect(ev).toEqual({ type: 'open', at: 0 });
    [s, ev] = squelchStep(s, 0.5, th, 2000); expect(ev).toBeNull();
    [s, ev] = squelchStep(s, 0.0001, th, 2100); expect(ev).toBeNull();
    [s, ev] = squelchStep(s, 0.0001, th, 3001); expect(ev).toEqual({ type: 'close', at: 3001, durationMs: 2100, keep: true });
    [s] = squelchStep(s, 0.5, th, 5000); [s, ev] = squelchStep(s, 0.5, th, 5200); expect(ev?.type).toBe('open');
    [s] = squelchStep(s, 0, th, 5300); [s, ev] = squelchStep(s, 0, th, 6300); expect(ev).toMatchObject({ type: 'close', keep: false });
    expect(squelchRms(1)).toBeCloseTo(0.002); expect(squelchRms(100)).toBeCloseTo(0.2);
  });
  it('resamples to 16 kHz PCM and writes a valid WAV header', () => {
    const f = new Float32Array(48000).map((_, i) => Math.sin(i / 10));
    const p = toPcm16k(f, 48000);
    expect(p.length).toBe(16000);
    const w = wavFile(p, 16000);
    expect(w.subarray(0, 4).toString()).toBe('RIFF'); expect(w.readUInt32LE(24)).toBe(16000); expect(w.length).toBe(44 + 32000);
  });
});

import { syncPlan } from '../../src/core/companion/protocol';
describe('companion medical sync plan', () => {
  it('copies missing logs both ways and lets the newer copy win', () => {
    const p = syncPlan([{ id: 'a', mtime: 1000 }, { id: 'b', mtime: 50_000 }, { id: 'c', mtime: 9000 }], [{ id: 'b', mtime: 10_000 }, { id: 'c', mtime: 20_000 }, { id: 'd', mtime: 5 }]);
    expect(p).toEqual({ pull: ['c', 'd'], push: ['a', 'b'] });
    expect(syncPlan([{ id: 'x', mtime: 1000 }], [{ id: 'x', mtime: 1500 }])).toEqual({ pull: [], push: [] });
  });
});

import nodeCrypto from 'node:crypto';
import { openEnvelope, sealEnvelope, unwrapDataKey } from '../../src/core/companion/crypto';
describe('phone-side medical crypto matches the terminal', () => {
  it('unwraps a terminal-style vault and round-trips envelopes the terminal can read', async () => {
    const enc = 'test-encryption-key', salt = nodeCrypto.randomBytes(16), kdf = { salt: salt.toString('base64'), N: 1024, r: 8, p: 1 };
    const kek = nodeCrypto.scryptSync(enc.normalize('NFKC'), salt, 32, { N: 1024, r: 8, p: 1 });
    const dataKey = nodeCrypto.randomBytes(32), iv = nodeCrypto.randomBytes(12);
    const c = nodeCrypto.createCipheriv('aes-256-gcm', kek, iv);
    const wrapped = Buffer.concat([c.update(dataKey), c.final()]);
    const vault = { kdf, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), wrappedKey: wrapped.toString('base64') };
    expect(await unwrapDataKey(vault, 'wrong-key-123')).toBeNull();
    const key = (await unwrapDataKey(vault, enc))!;
    const env = await sealEnvelope(key, 1, 'abc12345-log', { id: 'abc12345-log', title: 'Casualty' });
    // terminal-side decrypt (same code path as MedicalVault.decrypt)
    const d = nodeCrypto.createDecipheriv('aes-256-gcm', dataKey, Buffer.from(env.iv, 'base64'));
    d.setAAD(Buffer.from('gglog:abc12345-log:1')); d.setAuthTag(Buffer.from(env.tag, 'base64'));
    expect(JSON.parse(Buffer.concat([d.update(Buffer.from(env.data, 'base64')), d.final()]).toString())).toEqual({ id: 'abc12345-log', title: 'Casualty' });
    expect(await openEnvelope(key, 1, 'abc12345-log', env)).toEqual({ id: 'abc12345-log', title: 'Casualty' });
    expect(await openEnvelope(key, 2, 'abc12345-log', env)).toBeNull();      // other owner
    expect(await openEnvelope(key, 1, 'other-id-0000', env)).toBeNull();     // swapped id (AAD)
  });
});
