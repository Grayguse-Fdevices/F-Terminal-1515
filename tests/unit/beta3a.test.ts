import { describe, expect, it } from 'vitest';
import { fmtDist, fmtElev, fmtSpeed, fmtTemp, fmtWind, fromSpeed, kmhToKt, mToFt, fmtDuration, fmtVis } from '../../src/core/units';
import { contrastRatio, hexToHsl, hslToHex, sanitiseSchemes, usable } from '../../src/core/colour';
import { sanitiseSettings } from '../../src/core/settings';

describe('units', () => {
  it('formats metric and imperial', () => {
    expect(fmtDist(850, 'metric')).toBe('850 m');
    expect(fmtDist(1609.344, 'imperial')).toBe('1.00 mi');
    expect(fmtDist(100, 'imperial')).toBe('328 ft');
    expect(fmtElev(100, 'imperial')).toBe('328 ft');
    expect(fmtSpeed(16.09344, 'imperial')).toBe('10 mph');
    expect(fromSpeed(10, 'imperial')).toBeCloseTo(16.0934);
    expect(fmtTemp(100, 'imperial')).toBe('212 °F');
    expect(fmtWind(16.09344, 'imperial')).toBe('10 mph');
    expect(fmtVis(16093.44, 'imperial')).toBe('10.0 mi');
    expect(kmhToKt(1.852)).toBeCloseTo(1);
    expect(mToFt(1)).toBeCloseTo(3.28084);
    expect(fmtDuration(95 * 60000)).toBe('1h 35m');
  });
  it('settings default to metric and sanitise', () => {
    expect(sanitiseSettings({}).units).toBe('metric');
    expect(sanitiseSettings({ units: 'imperial' }).units).toBe('imperial');
    expect(sanitiseSettings({ units: 'bogus' }).units).toBe('metric');
  });
});

describe('colour schemes', () => {
  it('computes WCAG contrast and blocks unusable pairs', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21);
    expect(usable('#ffffff', '#000000')).toBe(true);
    expect(usable('#777777', '#888888')).toBe(false);
    expect(usable('#2b3a2b', '#e6e6c8')).toBe(true);
    expect(usable('#ff0000', '#00ff00')).toBe(false);
  });
  it('round-trips HSL and sanitises stored schemes', () => {
    const [h, s, l] = hexToHsl('#3366cc');
    expect(hslToHex(h, s, l)).toBe('#3366cc');
    const r = sanitiseSchemes({ schemes: [{ id: 'a', name: 'Olive', bg: '#2b3a2b', fg: '#e6e6c8' }, { id: 'b', name: 'Bad', bg: '#777777', fg: '#888888' }], active: 'b' });
    expect(r.schemes.map((x) => x.id)).toEqual(['a']);
    expect(r.active).toBeNull();
  });
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UserStore, ALL_RIGHTS } from '../../src/core/auth';
import { GgFs } from '../../src/main/ggfs';
import { ContactsVault } from '../../src/main/contacts';

describe('shared contacts key slots', () => {
  it('admin initialises once; new users get their own slot; every user opens with their own key', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-c-'));
    process.env.GRAYGUSE_PC_DIR = path.join(base, 'PC');
    const g = new GgFs(); await g.init(() => {});
    const users = new UserStore(path.join(base, 'users.json'), { N: 1024, r: 8, p: 1 });
    await users.load();
    await users.addUser('admin', '2222222', 'admin-encryption-key', [ALL_RIGHTS]);
    expect(users.isAdmin(1)).toBe(true);
    const v = new ContactsVault(users, g);
    expect(await v.unlock(1, 'admin-encryption-key')).toBe('not-set-up');
    expect(await users.initShared(1, 'wrong-key-xxxx', 'contacts')).toBe(false);
    expect(await users.initShared(1, 'admin-encryption-key', 'contacts')).toBe(true);
    await expect(users.initShared(1, 'admin-encryption-key', 'contacts')).rejects.toThrow('ALREADY');
    expect(await v.unlock(1, 'admin-encryption-key')).toBe('ok');
    await v.write({ contacts: [{ id: 'c1', name: 'Base Ops', numbers: [{ label: 'mob', number: '+61 400 000 000<script>' }], notes: 'night line' }] });
    const raw = fs.readFileSync(ContactsVault.path(g.root), 'utf8');
    expect(raw).not.toContain('Base Ops');

    // Admin creates user 2, granting the shared key with admin's encryption key.
    const grant = await users.unlockAllShared(1, 'admin-encryption-key');
    await users.addUser('medic', '3333333', 'medic-encryption-key', [], grant!);
    expect(users.isAdmin(2)).toBe(false);
    expect(users.listUsers().map((u) => u.number)).toEqual([1, 2]);
    const v2 = new ContactsVault(users, g);
    expect(await v2.unlock(2, 'admin-encryption-key')).toBe('wrong-key');
    expect(await v2.unlock(2, 'medic-encryption-key')).toBe('ok');
    const doc = await v2.read();
    expect(doc.contacts[0]).toMatchObject({ name: 'Base Ops', notes: 'night line' });
    expect(doc.contacts[0].numbers[0].number).toBe('+61 400 000 000');
    expect(doc.marking).toBe('[SEC=OFFICIAL]');
    delete process.env.GRAYGUSE_PC_DIR;
  });
});

import { migrateFields, sanitiseLog } from '../../src/core/medical';
describe('medical log migration (Beta 2 → Beta 3 simplified forms)', () => {
  it('folds old fields into the new ones without losing data', () => {
    const minor = sanitiseLog({ id: 'abcdef12-0001', type: 'minor', fields: { patient: 'P1', hr: '88', bp: '120/80', avpu: 'A', assessment: 'sprain', notes: 'rest' } })!;
    expect(minor.fields).toEqual({ patient: 'P1', vitals: 'HR 88 · BP 120/80 · AVPU A', notes: 'Assessment: sprain\nrest' });
    const cv = sanitiseLog({ id: 'abcdef12-0002', type: 'casevac', fields: { l1: 'GR', age: '30', time: '0900', mechanism: 'fall', treatmentGiven: 'splint' } })!;
    expect(cv.fields).toEqual({ l1: 'GR', mechanism: 'Age: 30 · Time of injury: 0900\nfall', treatment: 'splint' });
    // migration is idempotent
    expect(migrateFields('casevac', cv.fields).mechanism).toBe(cv.fields.mechanism);
  });
});

import { addPoint, emptyAnn, nextLabel, removePoint, rename, sanitiseAnn, zoomAt } from '../../src/core/annotations';
describe('image annotations', () => {
  it('points, shift-click chains, rename, delete and sanitising', () => {
    let a = emptyAnn('DSC1.jpg');
    let r = addPoint(a, 10, 10, 'p1', 'l1', null); a = r.ann;
    r = addPoint(a, 50, 10, 'p2', 'l2', 'p1'); a = r.ann;           // chain p1 → p2
    r = addPoint(a, 50, 60, 'p3', 'l3', r.pointId); a = r.ann;      // chain continues p2 → p3
    r = addPoint(a, 90, 90, 'p4', 'l4', null); a = r.ann;           // shift released → no line
    expect(a.points.map((p) => p.label)).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(a.lines.map((l) => `${l.a}-${l.b}`)).toEqual(['p1-p2', 'p2-p3']);
    a = rename(a, 'line', 'l2', 'Ridge 120 m');
    expect(a.lines[0].label).toBe('Ridge 120 m');
    a = removePoint(a, 'p2');
    expect(a.lines).toEqual([]);
    expect(nextLabel(a)).toBe('P4'.replace('4', '5'));
    expect(sanitiseAnn({ points: [{ id: 'x', x: 1, y: 2 }], lines: [{ id: 'l', a: 'x', b: 'missing' }] }, 'i').lines).toEqual([]);
  });
  it('zooms about the cursor', () => {
    const v = zoomAt({ s: 1, tx: 0, ty: 0 }, 100, 50, 2);
    expect(v).toEqual({ s: 2, tx: -100, ty: -50 });
  });
});

import { isInsecure, toUrl, SEARCH_URL } from '../../src/core/browserUrl';
import { safeDownloadName, uniquePath } from '../../src/main/browser';
describe('browser address bar and downloads', () => {
  it('maps input to URLs or DuckDuckGo Lite searches and blocks other schemes', () => {
    expect(toUrl('example.com')).toBe('https://example.com/');
    expect(toUrl('http://example.com/a?b=1')).toBe('http://example.com/a?b=1');
    expect(toUrl('bom.gov.au/nsw')).toBe('https://bom.gov.au/nsw');
    expect(toUrl('grafton weather')).toBe(`${SEARCH_URL}grafton%20weather`);
    expect(toUrl('file:///C:/Windows')).toBeNull();
    expect(toUrl('javascript:alert(1)')).toBeNull();
    expect(toUrl('localhost:8080/x')).toBe('https://localhost:8080/x');
    expect(isInsecure('http://a.b')).toBe(true);
    expect(isInsecure('https://a.b')).toBe(false);
  });
  it('sanitises download names and never overwrites', () => {
    expect(safeDownloadName('../..\\evil:name?.exe')).toBe('_.._evil_name_.exe');
    expect(safeDownloadName('CON.txt')).toBe('download');
    const taken = new Set(['/d/a.pdf', '/d/a (2).pdf']);
    expect(uniquePath('/d', 'a.pdf', (p) => taken.has(p))).toBe('/d/a (3).pdf');
  });
});
