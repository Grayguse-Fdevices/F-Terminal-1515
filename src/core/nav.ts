/** Navigation maths: distances, bearings, ETAs, MGRS helpers, route model. */
export type Mot = 'walk' | 'run' | 'camo' | 'vehicle';
/** Default planning speeds (km/h). Camo = slow & quiet movement. Editable per route. */
export const MOT_SPEED_KMH: Record<Mot, number> = { walk: 5, run: 10, camo: 1.5, vehicle: 40 };
export const MOT_LABEL: Record<Mot, string> = { walk: 'WALK', run: 'RUN', camo: 'CAMO (SLOW & QUIET)', vehicle: 'VEHICLE' };
/** Added time per 100 m of ascent (Naismith-style) for foot movement; vehicles ignore climb. */
export const CLIMB_MIN_PER_100M: Record<Mot, number> = { walk: 10, run: 6, camo: 15, vehicle: 0 };

export interface Vertex { lat: number; lon: number; name: string; altAmslM: number | null; groundElevM: number | null }
export interface Route { id: string; name: string; mot: Mot; speedKmh: number; startTime: number; vertices: Vertex[]; createdAt: number; updatedAt: number; marking: string }
export interface Poi { id: string; name: string; lat: number; lon: number; notes: string; groundElevM: number | null; createdAt: number }

const R = 6371008.8; // mean Earth radius (m)
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial great-circle bearing, degrees true 0–360. */
export function bearingTrue(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Magnetic = true − declination (declination east positive). */
export const toMagnetic = (trueDeg: number, declination: number) => (((trueDeg - declination) % 360) + 360) % 360;
/** NATO mils (6400). */
export const toMils = (d: number) => Math.round((d * 6400) / 360) % 6400;

export interface LegCalc { index: number; distanceM: number; cumulativeM: number; headingTrue: number | null; headingMag: number | null; climbM: number; legMs: number; eta: number }

/** Per-vertex leg data; vertex 0 is the start (ETA = start time). */
export function computeLegs(route: Route, declinationAt: (lat: number, lon: number) => number): LegCalc[] {
  const out: LegCalc[] = [];
  let cum = 0;
  let t = route.startTime;
  const speed = Math.max(0.1, route.speedKmh) / 3.6; // m/s
  route.vertices.forEach((v, i) => {
    if (i === 0) { out.push({ index: 0, distanceM: 0, cumulativeM: 0, headingTrue: null, headingMag: null, climbM: 0, legMs: 0, eta: t }); return; }
    const p = route.vertices[i - 1];
    const d = haversineM(p, v);
    const ht = bearingTrue(p, v);
    const hm = toMagnetic(ht, declinationAt(p.lat, p.lon));
    const climb = p.groundElevM !== null && v.groundElevM !== null ? Math.max(0, v.groundElevM - p.groundElevM) : 0;
    const legMs = (d / speed) * 1000 + (climb / 100) * CLIMB_MIN_PER_100M[route.mot] * 60_000;
    cum += d; t += legMs;
    out.push({ index: i, distanceM: d, cumulativeM: cum, headingTrue: ht, headingMag: hm, climbM: climb, legMs, eta: t });
  });
  return out;
}

export const fmtLatLon = (lat: number, lon: number) => `${Math.abs(lat).toFixed(5)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(lon).toFixed(5)}°${lon < 0 ? 'W' : 'E'}`;
export const fmtDist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);
export const fmtHeading = (d: number | null) => (d === null ? '—' : `${String(Math.round(d) % 360).padStart(3, '0')}°`);

/** Terrarium-encoded elevation (AWS Terrain Tiles / Mapzen): (R*256 + G + B/256) − 32768 metres. */
export const terrariumElevation = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;

/** Slippy-map tile + pixel for lat/lon at zoom z (256 px tiles). */
export function tilePixel(lat: number, lon: number, z: number) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const latR = rad(Math.max(-85.0511, Math.min(85.0511, lat)));
  const y = ((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2) * n;
  const tx = Math.floor(x), ty = Math.floor(y);
  return { tx, ty, px: Math.min(255, Math.floor((x - tx) * 256)), py: Math.min(255, Math.floor((y - ty) * 256)) };
}

export function sanitiseRoute(v: unknown): Route | null {
  const o = v as Route;
  if (!o || typeof o.id !== 'string' || !Array.isArray(o.vertices)) return null;
  const mot: Mot = (['walk', 'run', 'camo', 'vehicle'] as const).includes(o.mot) ? o.mot : 'walk';
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  return {
    id: o.id, name: String(o.name ?? 'Route').slice(0, 80), mot, speedKmh: num(o.speedKmh) ?? MOT_SPEED_KMH[mot], startTime: num(o.startTime) ?? Date.now(),
    vertices: o.vertices.filter((x) => num(x?.lat) !== null && num(x?.lon) !== null).map((x, i) => ({ lat: x.lat, lon: x.lon, name: String(x.name ?? `WP${i + 1}`).slice(0, 40), altAmslM: num(x.altAmslM), groundElevM: num(x.groundElevM) })),
    createdAt: num(o.createdAt) ?? Date.now(), updatedAt: num(o.updatedAt) ?? Date.now(), marking: '[SEC=OFFICIAL]',
  };
}
