/** Map grid maths: UTM/MGRS grid lines and lat/long graticule, independent of the renderer. */
import proj4 from 'proj4';

export const utmZone = (lon: number) => Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
export function utmDef(zone: number, south: boolean) { return `+proj=utm +zone=${zone} ${south ? '+south ' : ''}+datum=WGS84 +units=m +no_defs`; }
export function utmConverter(lon: number, lat: number) {
  const zone = utmZone(lon); const south = lat < 0;
  const p = proj4('EPSG:4326', utmDef(zone, south));
  return { zone, south, toUtm: (lo: number, la: number) => p.forward([lo, la]) as [number, number], toLonLat: (e: number, n: number) => p.inverse([e, n]) as [number, number] };
}

/** Grid spacing so that roughly 4–10 lines cross the view. */
export function pickSpacing(spanM: number): number {
  for (const s of [100_000, 10_000, 1_000, 100, 10]) if (spanM / s >= 3.5) return s;
  return 10;
}
/** Grid-line label: km mod 100 (2 digits) for ≥1 km lines, hectometres (3 digits) for 100 m, metres (4) for 10 m. */
export function gridLabel(v: number, spacing: number): string {
  if (spacing >= 1000) return String(Math.floor(v / 1000) % 100).padStart(2, '0');
  if (spacing >= 100) return String(Math.floor(v / 100) % 1000).padStart(3, '0');
  return String(Math.floor(v / 10) % 10000).padStart(4, '0');
}
export function gridValues(min: number, max: number, s: number): number[] {
  const out: number[] = [];
  for (let v = Math.ceil(min / s) * s; v <= max && out.length < 200; v += s) out.push(v);
  return out;
}

/** Graticule step in degrees for a span in degrees. */
export function pickDegStep(spanDeg: number): number {
  const steps = [10, 5, 2, 1, 0.5, 0.25, 10 / 60, 5 / 60, 2 / 60, 1 / 60, 30 / 3600, 15 / 3600, 5 / 3600, 1 / 3600];
  for (const s of steps) if (spanDeg / s >= 3.5) return s;
  return 1 / 3600;
}
export function fmtDms(v: number, lat: boolean, step: number): string {
  const h = lat ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E');
  const a = Math.abs(v) + 1e-9;
  const d = Math.floor(a); const mf = (a - d) * 60; const m = Math.floor(mf); const s = Math.round((mf - m) * 60);
  if (step >= 1) return `${d}°${h}`;
  if (step >= 1 / 60) return `${d}°${String(m).padStart(2, '0')}'${h}`;
  return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}"${h}`;
}
