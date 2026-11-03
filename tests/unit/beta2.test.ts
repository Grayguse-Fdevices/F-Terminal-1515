import { describe, expect, it, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decodeMorse, encodeMorse, looksLikeMorse, morseTimeline, unitMs } from '../../src/core/morse';
import { PttMachine, type PttState } from '../../src/core/ptt';
import { evaluate, formatResult } from '../../src/core/calc';
import { UHF_CHANNELS, uhfChannel } from '../../src/core/radio/uhf';
import { VHF_ENTRIES, vhfFind, vhfTuneMhz } from '../../src/core/radio/vhf';
import { hfPreset, clampHf } from '../../src/core/radio/hf';
import { wavelengthM } from '../../src/core/radio/common';
import { hfSelection, noteName, uhfSelection, vhfSelection } from '../../src/renderer/apps/comsModel';
import { parseNote, safeFileName, serialiseNote } from '../../src/core/notes';
import { SEC_MEDICAL, SEC_OFFICIAL } from '../../src/core/security';
import { displayMs, isFinished, lap, newTimer, pause, sanitiseTimerFile, start } from '../../src/core/timers';
import { bearingTrue, computeLegs, haversineM, profileGainLoss, routeTotals, samplePoints, terrariumElevation, tilePixel, toMagnetic, toMils, type Route } from '../../src/core/nav';
import { findEmbeddedJpeg } from '../../src/core/raw';
import { clampMonth, monthGrid, sanitiseCal } from '../../src/core/calendar';
import { logToHtml, newLog, sanitiseLog } from '../../src/core/medical';
import { splitThinking } from '../../src/core/llm';
import { kindOf } from '../../src/core/ggpc';
import { GgFs } from '../../src/main/ggfs';
import { UserStore, ALL_RIGHTS } from '../../src/core/auth';
import { MedicalVault, MED_IDLE_MS } from '../../src/main/medical';

afterEach(() => vi.useRealTimers());

describe('morse', () => {
  it('round-trips a message', () => {
    const { morse, unsupported } = encodeMorse('Testing on channel 5');
    expect(morse).toBe('- . ... - .. -. --. / --- -. / -.-. .... .- -. -. . .-.. / .....');
    expect(unsupported).toEqual([]);
    expect(decodeMorse(morse)).toBe('TESTING ON CHANNEL 5');
    expect(looksLikeMorse(morse)).toBe(true);
    expect(looksLikeMorse('HELLO')).toBe(false);
  });
  it('reports unsupported characters and builds standard timing', () => {
    expect(encodeMorse('A#B').unsupported).toEqual(['#']);
    expect(morseTimeline('.- / -')).toEqual([[true, 1], [false, 1], [true, 3], [false, 7], [true, 3]]);
    expect(unitMs(20)).toBe(60);
  });
});

describe('PTT state machine', () => {
  const setup = () => {
    vi.useFakeTimers();
    const states: PttState[] = []; const keys: boolean[] = [];
    const m = new PttMachine((s) => states.push(s), (k) => keys.push(k), { setTimeout, clearTimeout } as never);
    return { m, states, keys };
  };
  it('WAIT 500 ms then ACTIVE; 300 ms tail after release', () => {
    const { m, states, keys } = setup();
    m.press(); expect(m.state).toBe('wait'); expect(keys).toEqual([true]);
    vi.advanceTimersByTime(499); expect(m.state).toBe('wait');
    vi.advanceTimersByTime(1); expect(m.state).toBe('active');
    m.release(); expect(m.state).toBe('tail'); expect(keys).toEqual([true]);
    vi.advanceTimersByTime(299); expect(m.state).toBe('tail');
    vi.advanceTimersByTime(1); expect(m.state).toBe('idle'); expect(keys).toEqual([true, false]);
    expect(states).toEqual(['wait', 'active', 'tail', 'idle']);
  });
  it('release during WAIT unkeys immediately; press during tail resumes', () => {
    const { m, keys } = setup();
    m.press(); m.release(); expect(m.state).toBe('idle'); expect(keys).toEqual([true, false]);
    m.press(); vi.advanceTimersByTime(500); m.release(); vi.advanceTimersByTime(100); m.press();
    expect(m.state).toBe('active'); vi.advanceTimersByTime(1000); expect(m.state).toBe('active');
    m.abort(); expect(m.state).toBe('idle');
  });
});

describe('scientific calculator', () => {
  const ev = (s: string, mode: 'DEG' | 'RAD' = 'DEG') => evaluate(s, mode);
  it('evaluates', () => {
    expect(ev('2*sin(30)')).toBeCloseTo(1);
    expect(ev('cos(pi)', 'RAD')).toBeCloseTo(-1);
    expect(ev('-2^2')).toBe(-4);
    expect(ev('2^-1')).toBe(0.5);
    expect(ev('2^3^2')).toBe(512);
    expect(ev('5!')).toBe(120);
    expect(ev('2pi')).toBeCloseTo(2 * Math.PI);
    expect(ev('sqrt(16)+log(1000)')).toBe(7);
    expect(ev('10 % 4')).toBe(2);
    expect(ev('1.5e3')).toBe(1500);
    expect(ev('ans*2'.replace('ans', '3'))).toBe(6);
    expect(evaluate('ans+1', 'DEG', 41)).toBe(42);
    expect(formatResult(0.1 + 0.2)).toBe('0.3');
  });
  it('rejects bad input', () => {
    expect(() => ev('1/0')).toThrow('Division by zero');
    expect(() => ev('sqrt(-1)')).toThrow();
    expect(() => ev('2+')).toThrow();
    expect(() => ev('alert(1)')).toThrow();
    expect(() => ev('3.5!')).toThrow();
  });
});

describe('radio channel tables', () => {
  it('UHF has 80 channels, CH5/CH35 emergency, correct frequencies', () => {
    expect(UHF_CHANNELS).toHaveLength(80);
    expect(UHF_CHANNELS.map((c) => c.ch)).toEqual(Array.from({ length: 80 }, (_, i) => i + 1));
    expect(UHF_CHANNELS.filter((c) => c.emergency).map((c) => c.ch)).toEqual([5, 35]);
    expect(uhfChannel(40)?.mhz).toBe(477.4);
    expect(uhfChannel(41)?.mhz).toBe(476.4375);
    expect(uhfChannel(22)?.noVoice).toBe(true);
    expect(uhfChannel(9)?.noVoice).toBe(false);
  });
  it('VHF plan and lookups', () => {
    expect(VHF_ENTRIES).toHaveLength(74); // every row of the supplied plan
    expect(vhfFind(156.8).designator).toBe('16');
    expect(vhfFind(156.8).emergency).toBe(true);
    expect(vhfFind(156.81).designator).toBe('16'); // nearest
    const rx = VHF_ENTRIES.find((e) => e.designator === '2019')!;
    expect(rx.ship).toBeNull(); expect(rx.noVoice).toBe(true); expect(vhfTuneMhz(rx)).toBe(161.55);
    expect(VHF_ENTRIES.find((e) => e.designator === '70')!.noVoice).toBe(true);
    expect(VHF_ENTRIES.filter((e) => e.emergency).map((e) => e.designator).sort()).toEqual(['06', '13', '16', '21^', '22^', '67', '70', '80^', '81^', '82^']);
  });
  it('HF, wavelengths and selections', () => {
    expect(hfPreset(8291)?.emergency).toBe(true);
    expect(clampHf(100)).toBe(1600);
    expect(wavelengthM(476.425)).toBeCloseTo(0.6292, 3);
    expect(uhfSelection(5)).toMatchObject({ label: 'UHF CH05', token: 'CH05', emergency: true });
    expect(vhfSelection(VHF_ENTRIES.findIndex((e) => e.designator === '80^')).token).toBe('CH80');
    expect(hfSelection(8291, 'USB').token).toBe('8291KHZ');
    expect(noteName(uhfSelection(1), '07SEP2026', '0506', 'USER1')).toBe('UHF-CH01-07SEP2026-0506Z-USER1');
  });
});

describe('notes', () => {
  it('serialises with the marking and parses back', () => {
    const t = serialiseNote({ marking: SEC_OFFICIAL, title: 'T', created: '02NOV2026 0310Z', updated: 'x', user: 'USER1', body: 'line1\n----\nline3' });
    expect(t.startsWith('[SEC=OFFICIAL]\n')).toBe(true);
    const n = parseNote(t, 'f');
    expect(n).toMatchObject({ title: 'T', user: 'USER1', body: 'line1\n----\nline3', marking: SEC_OFFICIAL });
    expect(safeFileName('../a:b*?"<>|c')).toBe('_a_b______c');
    expect(safeFileName('...')).toBe('untitled');
  });
});

describe('timers', () => {
  it('stopwatch, countdown, laps, pause', () => {
    let s = newTimer('a', 'Run', 'stopwatch', 0, 0);
    s = start(s, 1000); expect(displayMs(s, 6000)).toBe(5000);
    s = lap(s, 6000); s = pause(s, 7000); expect(displayMs(s, 99999)).toBe(6000); expect(s.laps).toEqual([5000]);
    let c = start(newTimer('b', 'CD', 'countdown', 10_000, 0), 0);
    expect(displayMs(c, 4000)).toBe(6000); expect(isFinished(c, 10_000)).toBe(true); expect(displayMs(c, 20_000)).toBe(0);
    c = pause(c, 3000); expect(isFinished(c, 99999)).toBe(false);
    expect(sanitiseTimerFile({ bannerId: 'zzz', timers: [s, { bad: 1 }] })).toEqual({ version: 1, bannerId: null, timers: [s] });
  });
});

describe('navigation', () => {
  const syd = { lat: -33.8688, lon: 151.2093 }, mel = { lat: -37.8136, lon: 144.9631 };
  it('distance, bearing, magnetic, mils, terrarium, tiles', () => {
    expect(haversineM(syd, mel) / 1000).toBeCloseTo(713.4, 0);
    expect(bearingTrue(syd, mel)).toBeCloseTo(230.28, 1); // cross-checked independently
    expect(toMagnetic(10, 12.5)).toBeCloseTo(357.5);
    expect(toMils(90)).toBe(1600);
    expect(terrariumElevation(128, 0, 0)).toBe(0);
    expect(terrariumElevation(128, 100, 128)).toBe(100.5);
    expect(tilePixel(0, 0, 1)).toMatchObject({ tx: 1, ty: 1, px: 0, py: 0 });
  });
  it('route legs with ETA and climb allowance', () => {
    const r: Route = { id: 'r', name: 'R', mot: 'walk', speedKmh: 5, startTime: 0, createdAt: 0, updatedAt: 0, marking: SEC_OFFICIAL,
      vertices: [{ lat: 0, lon: 0, name: 'A', altAmslM: null, groundElevM: 0 }, { lat: 0, lon: 0.0449661, name: 'B', altAmslM: null, groundElevM: 100 }] };
    const legs = computeLegs(r, () => 0);
    expect(legs[1].distanceM).toBeCloseTo(5000, -1);
    expect(legs[1].headingTrue).toBeCloseTo(90, 3);
    // 5 km at 5 km/h = 60 min, + 100 m climb x 10 min/100 m = 70 min
    expect(legs[1].eta / 60000).toBeCloseTo(70, 0);
  });
  it('stops, per-leg speeds, gain/descent and totals', () => {
    const r: Route = { id: 'r', name: 'R', mot: 'walk', speedKmh: 5, startTime: 0, createdAt: 0, updatedAt: 0, marking: SEC_OFFICIAL,
      vertices: [
        { lat: 0, lon: 0, name: 'A', altAmslM: null, groundElevM: 100 },
        { lat: 0, lon: 0.0449661, name: 'B', altAmslM: null, groundElevM: 100, stopMin: 30, legGainM: 50, legLossM: 50 },
        { lat: 0, lon: 0.0899322, name: 'C', altAmslM: null, groundElevM: 40, legSpeedKmh: 10 },
      ] };
    const legs = computeLegs(r, () => 0);
    // A→B: 60 min + 50 m climb (5 min) = 65; stop 30; B→C at 10 km/h = 30 min, descent only
    expect(legs[1].eta / 60000).toBeCloseTo(65, 0);
    expect(legs[1].depart / 60000).toBeCloseTo(95, 0);
    expect(legs[2].speedKmh).toBe(10);
    expect(legs[2].eta / 60000).toBeCloseTo(125, 0);
    const t = routeTotals(r, legs);
    expect(t.durationMs / 60000).toBeCloseTo(125, 0);
    expect(t.gainM).toBe(50);
    expect(t.lossM).toBe(50 + 60);
    expect(t.stopsMs).toBe(30 * 60000);
    expect(profileGainLoss([100, 110, 105, 130, null, 120])).toEqual({ gain: 35, loss: 15 });
    expect(samplePoints({ lat: 0, lon: 0 }, { lat: 0, lon: 0.0089932 }, 100).length).toBe(11);
  });
});

describe('RAW embedded preview', () => {
  it('finds the largest complete JPEG inside a container', () => {
    const jpeg = (w: number, h: number, payload: number) => [0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, ...Array(payload).fill(0x55), 0xff, 0x00, 0x12, 0xff, 0xd9];
    const buf = new Uint8Array([1, 2, 3, ...jpeg(160, 120, 10), 9, 9, ...jpeg(6000, 4000, 50), 7]);
    const j = findEmbeddedJpeg(buf)!;
    expect(j).toMatchObject({ width: 6000, height: 4000 });
    expect(buf[j.start]).toBe(0xff); expect(buf[j.end - 1]).toBe(0xd9);
    expect(findEmbeddedJpeg(new Uint8Array([0, 1, 2]))).toBeNull();
    expect(kindOf('IMG_1.CR3', false)).toBe('raw');
  });
});

describe('calendar', () => {
  it('limits navigation to ±5 years and builds a Monday-first grid', () => {
    const today = new Date(2026, 10, 2);
    const cur = 2026 * 12 + 10;
    expect(clampMonth(cur + 100, today)).toBe(cur + 60);
    expect(clampMonth(cur - 100, today)).toBe(cur - 60);
    const g = monthGrid(2026, 10);
    expect(g).toHaveLength(42); expect(g[0].getDay()).toBe(1);
    expect(sanitiseCal({ events: [{ id: 'a', date: '2026-11-02', title: 'x' }, { id: 'b', date: 'bad', title: 'y' }] }).events).toHaveLength(1);
  });
});

describe('medical model & llm helpers', () => {
  it('sanitises logs, forces the medical marking and escapes HTML', () => {
    const l = sanitiseLog({ ...newLog('abcdef12-0000', 'casevac', 'USER1', 1), marking: 'X', fields: { l1: '<b>56H</b>', bogus: 'x' } })!;
    expect(l.marking).toBe(SEC_MEDICAL);
    expect(l.fields).toEqual({ l1: '<b>56H</b>' });
    const html = logToHtml(l, '', 'now');
    expect(html).toContain('&lt;b&gt;56H&lt;/b&gt;');
    expect(html).toContain(SEC_MEDICAL);
    expect(sanitiseLog({ id: '../x', type: 'minor' })).toBeNull();
  });
  it('splits Qwen thinking blocks', () => {
    expect(splitThinking('<think>hmm</think>\n\nAnswer')).toEqual({ reasoning: 'hmm', answer: 'Answer' });
    expect(splitThinking('<think>partial')).toEqual({ reasoning: 'partial', answer: '' });
    expect(splitThinking('plain')).toEqual({ reasoning: '', answer: 'plain' });
  });
});

describe('GRAYGUSE PC file service', () => {
  it('creates folders and confines access', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-fs-'));
    process.env.GRAYGUSE_PC_DIR = path.join(base, 'GRAYGUSE PC');
    process.env.GRAYGUSE_EXTRA_ROOTS = path.join(base, 'SD');
    fs.mkdirSync(path.join(base, 'SD'));
    fs.writeFileSync(path.join(base, 'SD', 'a.jpg'), 'x');
    const g = new GgFs();
    await g.init(() => {});
    expect(fs.existsSync(path.join(base, 'GRAYGUSE PC', 'medical', 'Med Info'))).toBe(true);
    expect(fs.existsSync(path.join(base, 'GRAYGUSE PC', 'use grayguse'))).toBe(true);
    expect(() => g.check(path.join(base, 'GRAYGUSE PC', '..', 'secret'))).toThrow();
    expect(() => g.check('/etc/passwd')).toThrow();
    expect(() => g.check(path.join(base, 'SD', 'a.jpg'), { write: true })).toThrow('only allowed inside GRAYGUSE PC');
    const copied = await g.copyInto(path.join(base, 'SD', 'a.jpg'), path.join(base, 'GRAYGUSE PC', 'photos'));
    const copied2 = await g.copyInto(path.join(base, 'SD', 'a.jpg'), path.join(base, 'GRAYGUSE PC', 'photos'));
    expect(path.basename(copied)).toBe('a.jpg'); expect(path.basename(copied2)).toBe('a (2).jpg');
    expect((await g.search('a ('))[0].name).toBe('a (2).jpg');
    await expect(g.remove(path.join(base, 'GRAYGUSE PC'))).rejects.toThrow();
    delete process.env.GRAYGUSE_PC_DIR; delete process.env.GRAYGUSE_EXTRA_ROOTS;
  });
});

describe('medical vault', () => {
  it('encrypts logs, needs the right key and auto-locks', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-med-'));
    process.env.GRAYGUSE_PC_DIR = path.join(base, 'PC');
    const g = new GgFs(); await g.init(() => {});
    const users = new UserStore(path.join(base, 'users.json'), { N: 1024, r: 8, p: 1 });
    await users.load();
    await users.addUser('tester', '135790', 'test-encryption-key', [ALL_RIGHTS]);
    let now = 1_000_000;
    const v = new MedicalVault(users, g, () => now);
    expect(await v.unlock(1, 'wrong-key-123')).toBe(false);
    await expect(v.list()).rejects.toThrow('LOCKED');
    expect(await v.unlock(1, 'test-encryption-key')).toBe(true);
    const log = { ...newLog('abcdef12-3456', 'minor', 'USER1', now), title: 'Casualty Alpha', fields: { complaint: 'ankle sprain' } };
    await v.save(log);
    const raw = fs.readFileSync(path.join(base, 'PC', 'medical', 'logs', 'abcdef12-3456.gglog'), 'utf8');
    expect(raw).not.toContain('Casualty'); expect(raw).not.toContain('ankle');
    expect((await v.list()).map((l) => l.title)).toEqual(['Casualty Alpha']);
    expect((await v.get('abcdef12-3456'))?.fields.complaint).toBe('ankle sprain');
    now += MED_IDLE_MS + 1;
    expect(v.isUnlocked()).toBe(false);
    delete process.env.GRAYGUSE_PC_DIR;
  });
});
