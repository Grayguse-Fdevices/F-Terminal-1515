import { describe, expect, it } from 'vitest';
import { fmtDms, gridLabel, gridValues, pickDegStep, pickSpacing, utmConverter, utmZone } from '../../src/core/grid';
import { forward } from 'mgrs';

describe('map grid', () => {
  it('UTM matches MGRS for Casino', () => {
    const lat = -28.8662, lon = 153.0486;
    expect(utmZone(lon)).toBe(56);
    const c = utmConverter(lon, lat);
    const [e, n] = c.toUtm(lon, lat);
    const m = forward([lon, lat], 5); // e.g. 56JNP0505...
    const mE = Number(m.slice(5, 10)), mN = Number(m.slice(10, 15));
    expect(Math.round(e) % 100000).toBeCloseTo(mE, -1);
    expect(Math.round(n) % 100000).toBeCloseTo(mN, -1);
    const [lo, la] = c.toLonLat(e, n);
    expect(lo).toBeCloseTo(lon, 6); expect(la).toBeCloseTo(lat, 6);
  });
  it('spacing, labels and graticule', () => {
    expect(pickSpacing(8000)).toBe(1000);
    expect(pickSpacing(400_000)).toBe(100_000);
    expect(gridLabel(512_345, 1000)).toBe('12');
    expect(gridLabel(512_345, 100)).toBe('123');
    expect(gridValues(1500, 4100, 1000)).toEqual([2000, 3000, 4000]);
    expect(pickDegStep(3)).toBe(0.5);
    expect(fmtDms(-28.75, true, 0.25)).toBe("28°45'S");
    expect(fmtDms(153, false, 1)).toBe('153°E');
  });
});
