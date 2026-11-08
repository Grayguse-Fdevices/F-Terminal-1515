import { afterAll, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NmeaReader, nmeaChecksumOk } from '../../src/core/nmea';
import { checkApplicable, compareVersions, parseManifest, UPDATE_FORMAT } from '../../src/core/update';
import { topRowKey } from '../../src/core/fkeys';
import { pttSignals } from '../../src/core/radio/ptt';
import { findGpsDevice } from '../../src/hal/linux/serialGps';
import { inspectUpdate } from '../../src/main/linux/updates';

const cs = (body: string) => { let c = 0; for (const ch of body) c ^= ch.charCodeAt(0); return `$${body}*${c.toString(16).toUpperCase().padStart(2, '0')}`; };
const tmpDirs: string[] = [];
const tmp = (p: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); tmpDirs.push(d); return d; };
afterAll(() => { for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true }); });

describe('NMEA', () => {
  it('checks checksums and reads GGA + RMC (Wollongbar)', () => {
    const gga = cs('GPGGA,012345.00,2851.9720,S,15302.9160,E,1,08,0.9,152.3,M,30.0,M,,');
    expect(nmeaChecksumOk(gga)).toBe(true);
    expect(nmeaChecksumOk(gga.replace('152.3', '152.4'))).toBe(false);
    const r = new NmeaReader(() => 1000);
    expect(r.line(gga)).toBe(true);
    expect(r.fix!.lat).toBeCloseTo(-28.8662, 4);
    expect(r.fix!.lon).toBeCloseTo(153.0486, 4);
    expect(r.fix!.altM).toBe(152.3); expect(r.fix!.sats).toBe(8);
    expect(NmeaReader.accuracyM(r.fix!)).toBe(2.3);
    expect(r.line(cs('GNRMC,012346.00,A,2851.9720,S,15302.9160,E,3.5,90.0,081126,,,A'))).toBe(true);
    expect(r.fix!.speedKn).toBe(3.5); expect(r.fix!.altM).toBe(152.3);
    r.line(cs('GNRMC,012347.00,V,,,,,,,081126,,,N'));
    expect(r.fix).toBeNull();
  });
});

describe('signed updates', () => {
  const base = { format: UPDATE_FORMAT, id: 'REQ-2026-0001', created: '2026-11-08T10:00+11:00', terminal: 'ANY', description: 'Time zone for user 2' };
  it('validates manifests', () => {
    expect(parseManifest(JSON.stringify({ ...base, userSettings: [{ user: 2, timeZone: 'Australia/Perth' }] })).userSettings).toEqual([{ user: 2, timeZone: 'Australia/Perth' }]);
    expect(() => parseManifest(JSON.stringify({ ...base, userSettings: [{ user: 2, timeZone: 'Mars/Base' }] }))).toThrow(/TIME ZONE/);
    expect(() => parseManifest(JSON.stringify({ ...base, userSettings: [{ user: 9 }] }))).toThrow(/USER NUMBER/);
    expect(() => parseManifest(JSON.stringify(base))).toThrow(/NOTHING/);
    expect(() => parseManifest(JSON.stringify({ ...base, package: { file: '../evil.deb', sha256: 'a'.repeat(64), version: '1.1.1' } }))).toThrow(/file name/);
  });
  it('compares versions and refuses replays / downgrades / other terminals', () => {
    expect(compareVersions('1.1.1', '1.1.0')).toBe(1);
    expect(compareVersions('1.1.0-beta.5', '1.1.0')).toBe(-1);
    expect(compareVersions('1.2.0', '1.10.0')).toBe(-1);
    const m = parseManifest(JSON.stringify({ ...base, package: { file: 'grayguse_1.1.0_amd64.deb', sha256: 'a'.repeat(64), version: '1.0.9' } }));
    expect(checkApplicable(m, { terminalId: 'T1', version: '1.1.0', applied: [] })).toMatchObject({ ok: false, reason: expect.stringMatching(/DOWNGRADE/) });
    expect(checkApplicable({ ...m, package: undefined, userSettings: [{ user: 1 }] }, { terminalId: 'T1', version: '1.1.0', applied: ['REQ-2026-0001'] })).toMatchObject({ ok: false });
    expect(checkApplicable({ ...m, terminal: 'T2', package: undefined }, { terminalId: 'T1', version: '1.1.0', applied: [] })).toMatchObject({ ok: false, reason: expect.stringMatching(/T2/) });
  });
  it('accepts only update.json signed with the terminal key (Ed25519, as openssl pkeyutl -rawin makes it)', async () => {
    const dir = tmp('ggupd-');
    const upd = path.join(dir, 'GRAYGUSE-UPDATE'); fs.mkdirSync(upd);
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const other = crypto.generateKeyPairSync('ed25519').privateKey;
    fs.writeFileSync(path.join(dir, 'key.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
    process.env.GRAYGUSE_UPDATE_KEY = path.join(dir, 'key.pem');
    process.env.GRAYGUSE_TERMINAL_JSON = path.join(dir, 'terminal.json');
    fs.writeFileSync(process.env.GRAYGUSE_TERMINAL_JSON, JSON.stringify({ terminalId: 'FT1515-0001' }));
    const deb = Buffer.from('fake package');
    fs.writeFileSync(path.join(upd, 'grayguse_1.1.1_amd64.deb'), deb);
    const text = Buffer.from(JSON.stringify({ ...base, terminal: 'FT1515-0001', package: { file: 'grayguse_1.1.1_amd64.deb', sha256: crypto.createHash('sha256').update(deb).digest('hex'), version: '1.1.1' } }));
    fs.writeFileSync(path.join(upd, 'update.json'), text);
    const ctx = { version: '1.1.0', applied: [] };
    expect((await inspectUpdate(upd, ctx)).signature).toBe('missing');
    fs.writeFileSync(path.join(upd, 'update.json.sig'), crypto.sign(null, text, other));
    expect(await inspectUpdate(upd, ctx)).toMatchObject({ signature: 'invalid', applicable: false });
    fs.writeFileSync(path.join(upd, 'update.json.sig'), crypto.sign(null, text, privateKey));
    expect(await inspectUpdate(upd, ctx)).toMatchObject({ signature: 'valid', packageOk: true, applicable: true, reason: 'READY' });
    fs.writeFileSync(path.join(upd, 'grayguse_1.1.1_amd64.deb'), 'tampered');
    expect(await inspectUpdate(upd, ctx)).toMatchObject({ packageOk: false, applicable: false });
  });
});

describe('terminal hardware', () => {
  it('maps the Chromebook top row to F1–F10', () => {
    expect(['BrowserBack', 'BrowserRefresh', 'ZoomToggle', 'ShowAllWindows', 'BrightnessDown', 'BrightnessUp', 'AudioVolumeMute', 'AudioVolumeDown', 'AudioVolumeUp', 'Sleep'].map(topRowKey))
      .toEqual(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10']);
    expect(topRowKey('KeyA')).toBeNull();
  });
  it('keys AIOC on DTR (RTS low) and Digirig on RTS', () => {
    expect(pttSignals('aioc', true)).toEqual({ dataTerminalReady: true, requestToSend: false });
    expect(pttSignals('aioc', false)).toEqual({ dataTerminalReady: false, requestToSend: false });
    expect(pttSignals('rts', true)).toEqual({ requestToSend: true, dataTerminalReady: false });
  });
  it('finds the GPS receiver and never the AIOC cable', () => {
    const d = tmp('ggser-');
    fs.writeFileSync(path.join(d, 'usb-AIOC_All-In-One-Cable_1234-if00'), '');
    expect(findGpsDevice(d)).toBeNull();
    fs.writeFileSync(path.join(d, 'usb-u-blox_AG_-_www.u-blox.com_u-blox_7_-_GPS_GNSS_Receiver-if00'), '');
    expect(findGpsDevice(d)).toMatch(/u-blox_7/);
  });
});
