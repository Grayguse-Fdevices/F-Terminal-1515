/**
 * Map search: place name (offline Australian gazetteer, GeoNames ≥ 1000 people), latitude/longitude
 * (decimal or degrees-minutes-seconds) or grid reference (full MGRS, or a short GR in the map centre's square).
 */
import { forward as toMgrs, toPoint as fromMgrs } from 'mgrs';
import GAZ from './data/gazetteer-au.json';

export interface SearchHit { kind: 'place' | 'latlon' | 'gr'; label: string; detail: string; lat: number; lon: number }
type Row = [string, string, number, number, number];
const rows = GAZ as Row[];
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const index = rows.map((r) => norm(r[0]));

/** Decimal or DMS latitude/longitude. Accepts "-28.82, 153.40", "28.82S 153.40E", 28°49'05"S 153°23'49"E. */
export function parseLatLon(input: string): { lat: number; lon: number } | null {
  const t = input.trim().toUpperCase().replace(/[′’]/g, "'").replace(/[″”]/g, '"');
  const part = String.raw`(-?\d+(?:\.\d+)?)\s*°?\s*(?:(\d+(?:\.\d+)?)\s*'\s*)?(?:(\d+(?:\.\d+)?)\s*"\s*)?([NSEW])?`;
  const m = new RegExp(String.raw`^${part}\s*[,;\s]\s*${part}$`).exec(t);
  if (!m) return null;
  const val = (d: string, mi?: string, se?: string) => { const v = Math.abs(+d) + (mi ? +mi / 60 : 0) + (se ? +se / 3600 : 0); return d.startsWith('-') ? -v : v; };
  let a = val(m[1], m[2], m[3]), b = val(m[5], m[6], m[7]);
  const ha = m[4], hb = m[8];
  if (ha === 'E' || ha === 'W' || hb === 'N' || hb === 'S') { [a, b] = [b, a]; }
  const hLat = ha === 'N' || ha === 'S' ? ha : hb === 'N' || hb === 'S' ? hb : undefined;
  const hLon = ha === 'E' || ha === 'W' ? ha : hb === 'E' || hb === 'W' ? hb : undefined;
  if (hLat === 'S') a = -Math.abs(a); if (hLat === 'N') a = Math.abs(a);
  if (hLon === 'W') b = -Math.abs(b); if (hLon === 'E') b = Math.abs(b);
  if (!(Math.abs(a) <= 90 && Math.abs(b) <= 180)) return null;
  return { lat: a, lon: b };
}

/** Full MGRS (56J NP 04739 06837) or a short GR (NP 047 068 / 047068) taken in the map centre's zone/square. */
export function parseGr(input: string, centre?: { lat: number; lon: number }): { lat: number; lon: number; mgrs: string } | null {
  const t = input.toUpperCase().replace(/\s+/g, '');
  let full: string | null = null;
  if (/^\d{1,2}[C-X][A-Z]{2}(\d\d)*$/.test(t)) full = t;
  else if (centre && (/^[A-Z]{2}(\d\d){2,5}$/.test(t) || /^(\d\d){2,5}$/.test(t))) {
    let ref: string;
    try { ref = toMgrs([centre.lon, centre.lat], 1); } catch { return null; }
    const head = ref.slice(0, ref.length - 2); // zone + band + square
    full = /^[A-Z]/.test(t) ? head.slice(0, head.length - 2) + t : head + t;
  }
  if (!full) return null;
  const digits = full.replace(/^\d{1,2}[C-X][A-Z]{2}/, '');
  if (digits.length % 2) return null;
  try {
    // Use the centre of the referenced square so short references land in the middle of their box.
    const half = digits.length / 2;
    const pad = (s: string) => (s + '5').padEnd(5, '0').slice(0, 5);
    const precise = full.slice(0, full.length - digits.length) + (half >= 5 ? digits : pad(digits.slice(0, half)) + pad(digits.slice(half)));
    const [lon, lat] = fromMgrs(precise);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return { lat, lon, mgrs: full.replace(/^(\d{1,2}[C-X])([A-Z]{2})(\d*)$/, (_m, z, sq, d) => `${z} ${sq} ${d.slice(0, d.length / 2)} ${d.slice(d.length / 2)}`.trim()) };
  } catch { return null; }
}

export function searchPlaces(q: string, limit = 8): SearchHit[] {
  const n = norm(q);
  if (n.length < 2) return [];
  const out: Array<[number, Row]> = [];
  for (let i = 0; i < rows.length; i++) {
    const s = index[i];
    const rank = s === n ? 0 : s.startsWith(n) ? 1 : s.includes(` ${n}`) ? 2 : s.includes(n) ? 3 : -1;
    if (rank >= 0) out.push([rank, rows[i]]);
  }
  out.sort((a, b) => a[0] - b[0] || b[1][4] - a[1][4]);
  return out.slice(0, limit).map(([, r]) => ({ kind: 'place', label: r[0], detail: `${r[1]} · pop ${r[4].toLocaleString('en-AU')}`, lat: r[2], lon: r[3] }));
}

/** One entry point for the search box: coordinates first, then GR, then names. */
export function mapSearch(q: string, centre?: { lat: number; lon: number }): SearchHit[] {
  const ll = parseLatLon(q);
  if (ll) return [{ kind: 'latlon', label: `${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)}`, detail: 'LAT / LONG', ...ll }];
  const gr = parseGr(q, centre);
  if (gr) return [{ kind: 'gr', label: gr.mgrs, detail: 'GRID REFERENCE', lat: gr.lat, lon: gr.lon }];
  return searchPlaces(q);
}
