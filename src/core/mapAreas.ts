/** Areas offered by the built-in map installer (lon/lat bounding boxes, west,south,east,north). Pure. */
export interface MapArea { id: string; name: string; bbox: [number, number, number, number] }

export const MAP_AREAS: MapArea[] = [
  { id: 'NSW-QLD', name: 'NSW + QLD', bbox: [137.9, -37.6, 153.7, -9.0] },
  { id: 'NSW-ACT', name: 'NSW + ACT', bbox: [140.9, -37.6, 153.7, -28.1] },
  { id: 'QLD', name: 'Queensland', bbox: [137.9, -29.2, 153.6, -9.0] },
  { id: 'VIC', name: 'Victoria', bbox: [140.9, -39.2, 150.0, -33.9] },
  { id: 'TAS', name: 'Tasmania', bbox: [143.8, -43.7, 148.5, -39.5] },
  { id: 'SA', name: 'South Australia', bbox: [129.0, -38.1, 141.0, -25.9] },
  { id: 'WA', name: 'Western Australia', bbox: [112.9, -35.2, 129.0, -13.6] },
  { id: 'NT', name: 'Northern Territory', bbox: [129.0, -26.0, 138.0, -10.9] },
  { id: 'AUS', name: 'All of Australia', bbox: [112.9, -43.7, 153.7, -9.0] },
];

/** Slippy-map tile range covering a bbox at zoom z. */
export function tileRange(b: [number, number, number, number], z: number) {
  const n = 2 ** z;
  const tx = (lon: number) => Math.min(n - 1, Math.max(0, Math.floor(((lon + 180) / 360) * n)));
  const ty = (lat: number) => { const r = (lat * Math.PI) / 180; return Math.min(n - 1, Math.max(0, Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n))); };
  return { x0: tx(b[0]), x1: tx(b[2]), y0: ty(b[3]), y1: ty(b[1]) };
}
export function tileCount(b: [number, number, number, number], maxZoom: number) {
  let t = 0;
  for (let z = 0; z <= maxZoom; z++) { const r = tileRange(b, z); t += (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1); }
  return t;
}
