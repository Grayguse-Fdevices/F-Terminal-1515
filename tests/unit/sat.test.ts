import { describe, expect, it } from 'vitest';
import { SkyTracker, constellationOf } from '../../src/core/gnss';
import { parseTles, predictPasses } from '../../src/core/passes';
import { SdrReceiver } from '../../src/main/sdr';

const cs = (b: string) => { let c = 0; for (const ch of b) c ^= ch.charCodeAt(0); return '$' + b + '*' + c.toString(16).toUpperCase().padStart(2, '0'); };

describe('GNSS sky view', () => {
  it('reads GSV/GSA from a multi-GNSS u-blox receiver', () => {
    let t = 1000;
    const k = new SkyTracker(() => t);
    for (const l of [
      'GPGSV,2,1,05,02,45,120,42,05,30,230,38,13,70,010,45,15,10,300,22',
      'GPGSV,2,2,05,46,40,050,35',
      'GLGSV,1,1,02,65,55,090,40,72,15,200,',
      'GAGSV,1,1,01,301,60,180,44,7',
      'GNGSA,A,3,02,05,13,,,,,,,,,,1.6,0.9,1.3,1',
      'GNGSA,A,3,65,,,,,,,,,,,,1.6,0.9,1.3,2',
      'GNRMC,012346.00,A,2851.9720,S,15302.9160,E,3.5,90.0,081126,,,A',
      'GNGGA,012346.00,2851.9720,S,15302.9160,E,1,08,0.9,152.3,M,30.0,M,,',
    ]) expect(k.line(cs(l))).toBe(true);
    const v = k.view;
    expect(v.fixMode).toBe('3D'); expect(v.hdop).toBe(0.9);
    expect(v.utc).toBe('2026-11-08T01:23:46Z');
    expect(v.lat).toBeCloseTo(-28.8662, 3); expect(v.altM).toBe(152.3);
    const c = SkyTracker.counts(v);
    expect(c.GPS).toEqual({ inView: 4, used: 3 });
    expect(c.SBAS).toEqual({ inView: 1, used: 0 });
    expect(c.GLONASS).toEqual({ inView: 2, used: 1 });
    expect(c.Galileo).toEqual({ inView: 1, used: 0 });
    expect(v.sats.find((s) => s.prn === 72)?.snr).toBeNull();
    t += 20_000; k.line(cs('GPGSV,1,1,01,02,45,120,42'));
    expect(k.view.sats.length).toBe(1); // stale satellites drop out
  });
  it('maps PRNs to constellations', () => {
    expect(constellationOf('GN', 7)).toBe('GPS');
    expect(constellationOf('GN', 70)).toBe('GLONASS');
    expect(constellationOf('GB', 12)).toBe('BeiDou');
    expect(constellationOf('GN', 5, '3')).toBe('Galileo');
  });
});

describe('weather-satellite passes', () => {
  it('predicts passes from a TLE (SGP4)', () => {
    const tles = parseTles(`ISS (ZARYA)\n1 25544U 98067A   19156.50900463  .00003075  00000-0  59442-4 0  9992\n2 25544  51.6433  59.2583 0008217  16.4489 347.6017 15.51174618173442\n`);
    expect(tles).toHaveLength(1);
    const passes = predictPasses(tles[0], { lat: -33.87, lon: 151.21 }, Date.UTC(2019, 5, 5, 12), 24, 10);
    expect(passes.length).toBeGreaterThan(0);
    for (const p of passes) { expect(p.los).toBeGreaterThan(p.aos); expect(p.maxElevation).toBeGreaterThanOrEqual(10); expect(p.maxElevation).toBeLessThanOrEqual(90); }
  });
});

describe('SDR decoders', () => {
  it('collects ships from AIS-catcher JSON', () => {
    const r = new SdrReceiver({ pcRoot: () => '/nonexistent', log: () => {}, changed: () => {}, position: () => null, fetchText: async () => '' });
    r.onAis(JSON.stringify({ mmsi: 503123456, lat: -28.86, lon: 153.6, speed: 12.3, course: 181.2 }));
    r.onAis(JSON.stringify({ mmsi: 503123456, shipname: 'SOUTHERN STAR@@@' }));
    r.onAis('not json');
    r.onAis(JSON.stringify({ mmsi: 503000001, lat: 91, lon: 181, speed: 102.3 }));
    const ships = (r as unknown as { ships: Map<number, { name: string | null; lat: number | null; speedKn: number | null }> }).ships;
    expect(ships.get(503123456)).toMatchObject({ name: 'SOUTHERN STAR', lat: -28.86, speedKn: 12.3 });
    expect(ships.get(503000001)).toMatchObject({ lat: null, speedKn: null });
  });
});
