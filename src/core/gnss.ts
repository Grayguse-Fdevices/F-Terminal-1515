/**
 * GNSS satellite view for SatSystem, built from NMEA 0183 (u-blox 7/8/M8/M10 and most USB receivers):
 *  GSV – satellites in view (PRN, elevation, azimuth, C/N0), per constellation (talker GP/GL/GA/GB/BD/GQ/GN)
 *  GSA – satellites used in the fix, fix mode, PDOP/HDOP/VDOP
 *  RMC/GGA – UTC time, position, speed, course, altitude (also fed to the position reader).
 * Pure and unit-tested; the serial readers feed lines into it.
 */
import { nmeaChecksumOk } from './nmea';

export type Constellation = 'GPS' | 'GLONASS' | 'Galileo' | 'BeiDou' | 'QZSS' | 'SBAS' | 'NavIC' | 'Other';
export interface SatInfo { system: Constellation; prn: number; elevation: number | null; azimuth: number | null; snr: number | null; used: boolean; seenAt: number }
export interface SkyView {
  sats: SatInfo[];
  fixMode: 'none' | '2D' | '3D';
  pdop: number | null; hdop: number | null; vdop: number | null;
  utc: string | null;
  lat: number | null; lon: number | null; altM: number | null; speedKn: number | null; courseDeg: number | null;
  receiver: string | null;
  updatedAt: number;
}

const TALKER: Record<string, Constellation> = { GP: 'GPS', GL: 'GLONASS', GA: 'Galileo', GB: 'BeiDou', BD: 'BeiDou', GQ: 'QZSS', QZ: 'QZSS', GI: 'NavIC' };
/** NMEA 4.11 system IDs (GSA/GSV last field). */
const SYSID: Record<string, Constellation> = { '1': 'GPS', '2': 'GLONASS', '3': 'Galileo', '4': 'BeiDou', '5': 'QZSS', '6': 'NavIC' };

/** Constellation from talker + PRN (NMEA numbering: 1–32 GPS, 33–64 SBAS, 65–96 GLONASS, 193–202 QZSS, 201–237/401+ BeiDou, 301+ Galileo). */
export function constellationOf(talker: string, prn: number, sysId?: string): Constellation {
  if (sysId && SYSID[sysId]) return prn >= 33 && prn <= 64 && SYSID[sysId] === 'GPS' ? 'SBAS' : SYSID[sysId];
  if (TALKER[talker]) return prn >= 33 && prn <= 64 && talker === 'GP' ? 'SBAS' : TALKER[talker];
  if (prn >= 1 && prn <= 32) return 'GPS';
  if (prn >= 33 && prn <= 64) return 'SBAS';
  if (prn >= 65 && prn <= 96) return 'GLONASS';
  if (prn >= 193 && prn <= 200) return 'QZSS';
  if (prn >= 201 && prn <= 263) return 'BeiDou';
  if (prn >= 301 && prn <= 336) return 'Galileo';
  if (prn >= 401 && prn <= 463) return 'BeiDou';
  return 'Other';
}

const n = (v: string | undefined) => (v === undefined || v.trim() === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const coord = (v: string, hemi: string, deg: number) => {
  if (!v || !hemi) return null;
  const x = Number(v.slice(0, deg)) + Number(v.slice(deg)) / 60;
  return Number.isFinite(x) ? (hemi === 'S' || hemi === 'W' ? -x : x) : null;
};

export class SkyTracker {
  private sats = new Map<string, SatInfo>();
  /** Satellites used, per constellation (GSA arrives once per system on multi-GNSS receivers). */
  private used = new Map<Constellation | 'ANY', { prns: Set<number>; at: number }>();
  view: SkyView = { sats: [], fixMode: 'none', pdop: null, hdop: null, vdop: null, utc: null, lat: null, lon: null, altM: null, speedKn: null, courseDeg: null, receiver: null, updatedAt: 0 };
  constructor(private now = () => Date.now(), private staleMs = 15_000) {}

  line(raw: string): boolean {
    const l = raw.trim();
    if (!nmeaChecksumOk(l)) {
      // u-blox identifies itself in $GPTXT (checksum-verified too); anything else that fails is ignored.
      return false;
    }
    const f = l.slice(1, l.indexOf('*')).split(',');
    const talker = f[0].slice(0, 2), type = f[0].slice(2);
    const t = this.now();
    if (type === 'GSV') {
      // $xxGSV,total,msg,inView,{prn,el,az,snr}x4[,signalId]
      const rest = f.slice(4);
      if (rest.length % 4 === 1) rest.pop(); // NMEA 4.10+ signal ID
      for (let i = 0; i + 3 < rest.length + 1 && i < rest.length; i += 4) {
        const prn = n(rest[i]);
        if (prn === null) continue;
        const system = constellationOf(talker, prn);
        const key = `${system}:${prn}`;
        const prev = this.sats.get(key);
        const snr = n(rest[i + 3]);
        this.sats.set(key, { system, prn, elevation: n(rest[i + 1]), azimuth: n(rest[i + 2]), snr: snr ?? (prev && t - prev.seenAt < 3000 ? prev.snr : null), used: prev?.used ?? false, seenAt: t });
      }
    } else if (type === 'GSA') {
      // $xxGSA,mode,fix,prn x12,pdop,hdop,vdop[,sysId]
      const fix = f[2] === '3' ? '3D' : f[2] === '2' ? '2D' : 'none';
      const prns = new Set(f.slice(3, 15).map((x) => n(x)).filter((x): x is number => x !== null));
      const sysId = f[18];
      const system: Constellation | 'ANY' = sysId && SYSID[sysId] ? SYSID[sysId] : TALKER[talker] ?? 'ANY';
      this.used.set(system, { prns, at: t });
      this.view.fixMode = fix; this.view.pdop = n(f[15]); this.view.hdop = n(f[16]); this.view.vdop = n(f[17]);
    } else if (type === 'RMC') {
      const tm = f[1], d = f[9];
      if (tm && d && d.length === 6) this.view.utc = `20${d.slice(4, 6)}-${d.slice(2, 4)}-${d.slice(0, 2)}T${tm.slice(0, 2)}:${tm.slice(2, 4)}:${tm.slice(4, 6)}Z`;
      if (f[2] === 'A') {
        this.view.lat = coord(f[3], f[4], 2); this.view.lon = coord(f[5], f[6], 3);
        this.view.speedKn = n(f[7]); this.view.courseDeg = n(f[8]);
      } else { this.view.lat = null; this.view.lon = null; }
    } else if (type === 'GGA') {
      if (Number(f[6]) > 0) { this.view.altM = n(f[9]); this.view.lat = coord(f[2], f[3], 2) ?? this.view.lat; this.view.lon = coord(f[4], f[5], 3) ?? this.view.lon; }
    } else if (type === 'TXT') {
      const m = /(u-blox|ublox)[^*]*/i.exec(f.slice(4).join(','));
      if (m && !this.view.receiver) this.view.receiver = m[0].trim().slice(0, 60);
      return false;
    } else return false;
    this.rebuild(t);
    return true;
  }

  private rebuild(t: number) {
    for (const [k, s] of this.sats) if (t - s.seenAt > this.staleMs) this.sats.delete(k);
    for (const [k, u] of this.used) if (t - u.at > this.staleMs) this.used.delete(k);
    const any = this.used.get('ANY');
    for (const s of this.sats.values()) {
      const u = this.used.get(s.system);
      s.used = !!(u?.prns.has(s.prn) || any?.prns.has(s.prn));
    }
    const order: Constellation[] = ['GPS', 'GLONASS', 'Galileo', 'BeiDou', 'QZSS', 'SBAS', 'NavIC', 'Other'];
    this.view.sats = [...this.sats.values()].sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system) || a.prn - b.prn);
    this.view.updatedAt = t;
  }

  /** Summary counts per constellation. */
  static counts(v: SkyView) {
    const out: Record<string, { inView: number; used: number }> = {};
    for (const s of v.sats) { const c = (out[s.system] ??= { inView: 0, used: 0 }); c.inView++; if (s.used) c.used++; }
    return out;
  }
}
