/** NMEA 0183 parsing for USB GPS receivers (u-blox etc.): RMC + GGA, checksum verified. Pure, unit-tested. */
export interface NmeaFix { lat: number; lon: number; altM: number | null; sats: number | null; hdop: number | null; quality: number; speedKn: number | null; courseDeg: number | null }

export function nmeaChecksumOk(line: string): boolean {
  const m = /^\$([^*]+)\*([0-9A-Fa-f]{2})\s*$/.exec(line);
  if (!m) return false;
  let c = 0; for (const ch of m[1]) c ^= ch.charCodeAt(0);
  return c === parseInt(m[2], 16);
}
const coord = (v: string, hemi: string, degDigits: number) => {
  if (!v || !hemi) return null;
  const d = Number(v.slice(0, degDigits)), mins = Number(v.slice(degDigits));
  if (!Number.isFinite(d) || !Number.isFinite(mins)) return null;
  const x = d + mins / 60;
  return hemi === 'S' || hemi === 'W' ? -x : x;
};
const num = (v: string | undefined) => (v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Feed sentences one by one; keeps the latest fix (GGA gives altitude/satellites, RMC validity/speed). */
export class NmeaReader {
  fix: NmeaFix | null = null;
  fixAt = 0;
  private gga: Partial<NmeaFix> = {};
  constructor(private now = () => Date.now()) {}

  /** Returns true when the line updated the fix. */
  line(raw: string): boolean {
    const l = raw.trim();
    if (!nmeaChecksumOk(l)) return false;
    const f = l.slice(1, l.indexOf('*')).split(',');
    const type = f[0].slice(2);
    if (type === 'GGA') {
      const quality = Number(f[6]) || 0;
      const lat = coord(f[2], f[3], 2), lon = coord(f[4], f[5], 3);
      this.gga = { altM: num(f[9]), sats: num(f[7]), hdop: num(f[8]), quality };
      if (quality > 0 && lat !== null && lon !== null) {
        this.fix = { lat, lon, speedKn: this.fix?.speedKn ?? null, courseDeg: this.fix?.courseDeg ?? null, altM: this.gga.altM ?? null, sats: this.gga.sats ?? null, hdop: this.gga.hdop ?? null, quality };
        this.fixAt = this.now(); return true;
      }
      if (quality === 0) this.fix = null;
      return false;
    }
    if (type === 'RMC') {
      if (f[2] !== 'A') { this.fix = null; return false; }
      const lat = coord(f[3], f[4], 2), lon = coord(f[5], f[6], 3);
      if (lat === null || lon === null) return false;
      this.fix = { lat, lon, speedKn: num(f[7]), courseDeg: num(f[8]), altM: this.gga.altM ?? null, sats: this.gga.sats ?? null, hdop: this.gga.hdop ?? null, quality: this.gga.quality || 1 };
      this.fixAt = this.now(); return true;
    }
    return false;
  }
  /** Rough horizontal accuracy from HDOP (u-blox CEP ≈ 2.5 m × HDOP). */
  static accuracyM(f: NmeaFix) { return f.hdop !== null ? Math.round(f.hdop * 2.5 * 10) / 10 : null; }
}
