import { describe, expect, it } from 'vitest';
import { fmtDate, fmtDurationHm, fmtHhmm, fmtUtcOffset } from '../../src/core/time';
import { gradeSignal, nightTarget } from '../../src/core/status';
import { sanitiseSettings, DEFAULT_SETTINGS } from '../../src/core/settings';
import { sanitiseUserKeys } from '../../src/core/userKeys';
import { SimulatedRadio, MockUavLink } from '../../src/hal/mock/mockDevices';
import { UnavailableStatusProvider } from '../../src/hal/unavailableStatus';

describe('time formatting', () => {
  it('formats military date/time', () => {
    const d = new Date(2026, 9, 5, 21, 5);
    expect(fmtDate(d)).toBe('05OCT2026');
    expect(fmtHhmm(d)).toBe('2105');
    expect(fmtDurationHm(24 * 60_000)).toBe('24min');
    expect(fmtDurationHm((31 * 60 + 50) * 60_000)).toBe('31hr 50min');
    expect(fmtUtcOffset(d)).toMatch(/^[+-]\d+(:\d\d)?$/);
  });
});

describe('status helpers', () => {
  it('grades signal strength', () => {
    expect(gradeSignal(90)).toBe('S'); expect(gradeSignal(50)).toBe('M'); expect(gradeSignal(10)).toBe('W');
  });
  it('night mode only ever lowers values', () => {
    expect(nightTarget(80, 50)).toBe(50);
    expect(nightTarget(30, 50)).toBeNull();
    expect(nightTarget(50, 50)).toBeNull();
  });
  it('unavailable provider never invents readings', async () => {
    const s = await new UnavailableStatusProvider('test').snapshot();
    for (const r of [s.volume, s.wifi, s.bluetooth, s.brightness]) expect(r.kind).toBe('unavailable');
  });
});

describe('settings', () => {
  it('sanitises garbage to defaults', () => {
    expect(sanitiseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitiseSettings({ nightOnStartup: 'yes', nightVolumeCap: 900 })).toEqual(DEFAULT_SETTINGS);
  });
  it('accepts valid user keys and rejects invalid ones', () => {
    expect(sanitiseUserKeys({ 1: { type: 'open-app', app: 'maps' }, 2: { type: 'open-app', app: 'bogus' }, 3: { type: 'toggle-night' } }))
      .toEqual({ 1: { type: 'open-app', app: 'maps' }, 2: { type: 'none' }, 3: { type: 'toggle-night' } });
  });
});

describe('mock hardware is clearly simulated', () => {
  it('radio never reports a hardware connection and records PTT press/release', async () => {
    const r = new SimulatedRadio();
    expect(r.info.kind).toBe('simulated');
    expect(r.state()).not.toBe('connected');
    await r.select({ band: 'UHF', label: 'UHF CH11', token: 'CH11', short: 'CH11', mhz: 476.675, emergency: false, noVoice: false });
    await r.pttDown(); expect(r.isKeyed).toBe(true);
    await r.pttUp(); expect(r.isKeyed).toBe(false);
  });
  it('UAV hold is never acknowledged without hardware', async () => {
    const u = new MockUavLink();
    expect((await u.holdPosition()).acknowledged).toBe(false);
    expect(u.telemetry().kind).toBe('no-integration');
  });
});
