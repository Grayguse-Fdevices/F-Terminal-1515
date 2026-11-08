/** Satellite pass prediction (SGP4 via satellite.js) for SatSystem's weather-satellite receiver. Pure. */
import * as sat from 'satellite.js';

export interface Tle { name: string; line1: string; line2: string }
export interface Pass { name: string; aos: number; los: number; maxElevation: number; maxAt: number; aosAzimuth: number; losAzimuth: number }

/** Weather satellites receivable with an RTL-SDR and a V-dipole/QFH antenna (Meteor-M LRPT, 137 MHz). */
export const WX_SATS: Array<{ name: string; norad: number; freqMHz: number; pipeline: string }> = [
  { name: 'METEOR-M2 3', norad: 57166, freqMHz: 137.9, pipeline: 'meteor_m2-x_lrpt' },
  { name: 'METEOR-M2 4', norad: 59051, freqMHz: 137.9, pipeline: 'meteor_m2-x_lrpt' },
];

/** Parse a 3-line TLE text (name, line 1, line 2) – Celestrak format. */
export function parseTles(text: string): Tle[] {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const out: Tle[] = [];
  for (let i = 0; i + 2 < lines.length + 1; i++) {
    if (lines[i + 1]?.startsWith('1 ') && lines[i + 2]?.startsWith('2 ')) { out.push({ name: lines[i].trim(), line1: lines[i + 1], line2: lines[i + 2] }); i += 2; }
  }
  return out;
}
export const noradOf = (t: Tle) => Number(t.line1.slice(2, 7));

const DEG = 180 / Math.PI;
function lookAt(rec: sat.SatRec, when: Date, obs: { lat: number; lon: number; altM: number }) {
  const pv = sat.propagate(rec, when);
  if (!pv || typeof pv.position === 'boolean' || !pv.position) return null;
  const gmst = sat.gstime(when);
  const ecf = sat.eciToEcf(pv.position, gmst);
  const look = sat.ecfToLookAngles({ latitude: obs.lat / DEG, longitude: obs.lon / DEG, height: obs.altM / 1000 }, ecf);
  return { el: look.elevation * DEG, az: ((look.azimuth * DEG) + 360) % 360 };
}

/** Passes above minElevation within the next `hours`, 20 s steps refined to the second. */
export function predictPasses(tle: Tle, obs: { lat: number; lon: number; altM?: number }, from: number, hours = 24, minElevation = 15): Pass[] {
  const rec = sat.twoline2satrec(tle.line1, tle.line2);
  const o = { lat: obs.lat, lon: obs.lon, altM: obs.altM ?? 0 };
  const out: Pass[] = [];
  let cur: Pass | null = null;
  const end = from + hours * 3600_000;
  for (let t = from; t <= end; t += 20_000) {
    const l = lookAt(rec, new Date(t), o);
    if (!l) continue;
    if (l.el > 0) {
      if (!cur) cur = { name: tle.name, aos: t, los: t, maxElevation: l.el, maxAt: t, aosAzimuth: l.az, losAzimuth: l.az };
      cur.los = t; cur.losAzimuth = l.az;
      if (l.el > cur.maxElevation) { cur.maxElevation = l.el; cur.maxAt = t; }
    } else if (cur) {
      if (cur.maxElevation >= minElevation) out.push({ ...cur, maxElevation: Math.round(cur.maxElevation) });
      cur = null;
    }
  }
  if (cur && cur.maxElevation >= minElevation) out.push({ ...cur, maxElevation: Math.round(cur.maxElevation) });
  return out;
}
