/**
 * Map engine: MapLibre GL with
 *  - offline vector map packs (NAV/maps/*.pmtiles, Protomaps basemap schema) read through IPC range reads,
 *  - built-in low-detail Natural Earth fallback (always available),
 *  - optional terrain (NAV/elevation/terrarium/{z}/{x}/{y}.png) for hillshade + elevation lookups,
 *  - MapProvider interface so other imagery (e.g. state-government aerial imagery) can be added later.
 */
import * as maplibregl from 'maplibre-gl';
// MapLibre 6 runs its tile worker from a separate ES module file; Vite bundles it (with its shared chunk) here.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
maplibregl.setWorkerUrl(workerUrl);
import type { StyleSpecification, LayerSpecification } from 'maplibre-gl';
import { PMTiles, Protocol, type Source, type RangeResponse } from 'pmtiles';
import { layers as pmLayers, namedFlavor } from '@protomaps/basemaps';
import geomagnetism from 'geomagnetism';
import { api } from '../api';
import { fileUrl, joinPath, pcPath } from '../store';
import { GG, type FsEntry } from '../../core/ggpc';
import { terrariumElevation, tilePixel } from '../../core/nav';

let protocol: Protocol | null = null;
function ensureProtocol() {
  if (protocol) return protocol;
  protocol = new Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  return protocol;
}

/** PMTiles source backed by GrayGuse IPC range reads (no web server needed). */
class IpcSource implements Source {
  constructor(private readonly path: string) {}
  getKey() { return `gg/${encodeURIComponent(this.path)}`; }
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const u8 = await api.fs.readRange(this.path, offset, length);
    return { data: u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer };
  }
}

/** Future imagery / alternative map providers implement this. */
export interface MapProvider { id: string; label: string; available(): Promise<boolean>; style(): Promise<StyleSpecification> }

const appBase = () => location.href.replace(/[^/]*$/, '');

export interface MapData { packs: FsEntry[]; dem: { template: string; maxzoom: number; dir: string } | null }

export async function discoverMapData(): Promise<MapData> {
  // GRAYGUSE PC/NAV and GRAYGUSE-MAPS on every removable drive (the F: MAPS drive on the terminal).
  let dirs = { maps: [pcPath(GG.maps)], elevation: [pcPath(GG.elevation)] };
  try { dirs = await api.maps.dataDirs(); } catch { /* older main */ }
  let packs: FsEntry[] = [];
  for (const d of dirs.maps) { try { packs.push(...(await api.fs.list(d)).filter((e) => e.ext === 'pmtiles')); } catch { /* none */ } }
  packs = packs.sort((a, b) => b.size - a.size);
  let dem: MapData['dem'] = null;
  for (const e of dirs.elevation) {
    try {
      const dir = joinPath(e, 'terrarium');
      const meta = await api.fs.readText(joinPath(dir, 'meta.json'));
      if (!meta) continue;
      const m = JSON.parse(meta) as { maxzoom?: number };
      const sep = dir.includes('\\') ? '\\' : '/';
      dem = { template: `${fileUrl(dir + sep)}{z}/{x}/{y}.png`, maxzoom: Math.min(15, Math.max(1, Number(m.maxzoom) || 11)), dir };
      break;
    } catch { /* none */ }
  }
  return { packs, dem };
}

let auBase: Record<string, GeoJSON.FeatureCollection> | null = null;
async function loadAuBase() {
  if (!auBase) auBase = await (await fetch(appBase() + 'maps/au-base.json')).json();
  return auBase!;
}

export async function buildStyle(data: MapData): Promise<{ style: StyleSpecification; detail: string }> {
  const glyphs = appBase() + 'map-assets/fonts/{fontstack}/{range}.pbf';
  const sprite = appBase() + 'map-assets/sprites/dark';
  let style: StyleSpecification;
  let detail: string;
  if (data.packs.length) {
    const p = ensureProtocol();
    const pm = new PMTiles(new IpcSource(data.packs[0].path));
    p.add(pm);
    style = {
      version: 8, glyphs, sprite,
      sources: { protomaps: { type: 'vector', url: `pmtiles://${pm.source.getKey()}`, attribution: '© OpenStreetMap contributors · Protomaps' } },
      layers: pmLayers('protomaps', namedFlavor('dark'), { lang: 'en' }) as LayerSpecification[],
    };
    detail = `MAP PACK: ${data.packs[0].name}`;
  } else {
    const au = await loadAuBase();
    style = {
      version: 8, glyphs,
      sources: { land: { type: 'geojson', data: au.land }, states: { type: 'geojson', data: au.states }, places: { type: 'geojson', data: au.places } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#05080c' } },
        { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#1d1d1d' } },
        { id: 'states', type: 'line', source: 'states', paint: { 'line-color': '#8a8a8a', 'line-width': 1.2, 'line-dasharray': [3, 2] } },
        { id: 'places', type: 'circle', source: 'places', paint: { 'circle-radius': 3, 'circle-color': '#ddd' } },
        { id: 'place-labels', type: 'symbol', source: 'places', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1], 'text-anchor': 'top' }, paint: { 'text-color': '#eee', 'text-halo-color': '#000', 'text-halo-width': 1.2 } },
      ],
    };
    detail = 'LOW-DETAIL BUILT-IN MAP – NO MAP PACK INSTALLED';
  }
  if (data.dem) {
    style.sources.dem = { type: 'raster-dem', tiles: [data.dem.template], tileSize: 256, maxzoom: data.dem.maxzoom, encoding: 'terrarium' };
    const at = Math.min(style.layers.length, Math.max(1, style.layers.findIndex((l) => /water/.test(l.id))));
    style.layers.splice(at < 0 ? 1 : at, 0, { id: 'hillshade', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#000', 'hillshade-highlight-color': '#666' } });
    detail += ' · TERRAIN';
  }
  return { style, detail };
}

/** Overlay sources/layers for routes and POIs (re-added after every style change). */
export function addOverlays(map: maplibregl.Map) {
  const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
  // route line is one feature per leg (property `leg` = index of the waypoint it arrives at) so legs can be right-clicked
  for (const id of ['gg-route', 'gg-route-pts', 'gg-pois']) if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: empty });
  const add = (l: LayerSpecification) => { if (!map.getLayer(l.id)) map.addLayer(l); };
  add({ id: 'gg-route-line', type: 'line', source: 'gg-route', paint: { 'line-color': '#ff00ff', 'line-width': ['case', ['boolean', ['get', 'custom'], false], 5, 3] } });
  add({ id: 'gg-route-pt', type: 'circle', source: 'gg-route-pts', paint: { 'circle-radius': 6, 'circle-color': '#ff00ff', 'circle-stroke-color': '#000', 'circle-stroke-width': 2 } });
  add({ id: 'gg-route-lbl', type: 'symbol', source: 'gg-route-pts', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': 13, 'text-offset': [0, -1.3] }, paint: { 'text-color': '#ff00ff', 'text-halo-color': '#000', 'text-halo-width': 1.5 } });
  add({ id: 'gg-poi', type: 'circle', source: 'gg-pois', paint: { 'circle-radius': 7, 'circle-color': '#00c000', 'circle-stroke-color': '#000', 'circle-stroke-width': 2 } });
  add({ id: 'gg-poi-lbl', type: 'symbol', source: 'gg-pois', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': 13, 'text-offset': [0, 1.2], 'text-anchor': 'top' }, paint: { 'text-color': '#00e000', 'text-halo-color': '#000', 'text-halo-width': 1.5 } });
}

export function declinationAt(lat: number, lon: number, when = new Date()): number {
  try { return geomagnetism.model(when, { allowOutOfBoundsModel: true }).point([lat, lon]).decl; } catch { return 0; }
}

// ---------------------------------------------------------------- elevation
const tileCache = new Map<string, ImageData | null>();
async function terrariumTile(dir: string, z: number, x: number, y: number): Promise<ImageData | null> {
  const k = `${z}/${x}/${y}`;
  if (tileCache.has(k)) return tileCache.get(k)!;
  let img: ImageData | null = null;
  try {
    const sep = dir.includes('\\') ? '\\' : '/';
    const r = await fetch(fileUrl([dir, String(z), String(x), `${y}.png`].join(sep)));
    if (r.ok) {
      const bmp = await createImageBitmap(await r.blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0);
      img = ctx.getImageData(0, 0, bmp.width, bmp.height);
    }
  } catch { img = null; }
  if (tileCache.size > 96) tileCache.delete(tileCache.keys().next().value!);
  tileCache.set(k, img);
  return img;
}

/** Ground elevation (m AMSL): local terrain pack first, then online (Open-Meteo) if permitted, else null. */
export async function groundElevations(points: Array<{ lat: number; lon: number }>, data: MapData | null): Promise<{ values: Array<number | null>; source: string }> {
  const values: Array<number | null> = points.map(() => null);
  let source = 'UNAVAILABLE';
  if (data?.dem) {
    const dir = data.dem.dir;
    for (let i = 0; i < points.length; i++) {
      const { tx, ty, px, py } = tilePixel(points[i].lat, points[i].lon, data.dem.maxzoom);
      const img = await terrariumTile(dir, data.dem.maxzoom, tx, ty);
      if (img) { const o = (py * img.width + px) * 4; values[i] = Math.round(terrariumElevation(img.data[o], img.data[o + 1], img.data[o + 2])); }
    }
    if (values.some((v) => v !== null)) source = 'LOCAL TERRAIN';
  }
  const missing = values.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (missing.length) {
    try {
      const online = await api.nav.elevation(missing.map((i) => points[i]));
      missing.forEach((i, k) => { values[i] = online[k] === null ? null : Math.round(online[k]!); });
      source = source === 'LOCAL TERRAIN' ? 'LOCAL + ONLINE' : 'ONLINE (OPEN-METEO)';
    } catch { /* offline / coms killed */ }
  }
  return { values, source };
}

// ---------------------------------------------------------------- imagery (NSW pack)
export interface ImageryLayerInfo { present: boolean; attribution: string; base: [number, number, number, number] | null; region: [number, number, number, number] | null }
const LABEL_RE = /roads|boundar|places|place-labels|states|pois|label|transit/;

/**
 * Imagery replaces the street map where tiles exist (NSW band); the street map shows elsewhere (QLD) and below zoom 11.
 * hybrid = roads, boundaries and labels drawn on top of the imagery.
 */
export function applyImagery(map: maplibregl.Map, on: boolean, hybrid: boolean, info: ImageryLayerInfo | null) {
  // Needs the style (not all tiles) – the overlay source exists once the style has loaded.
  if (!map.getSource('gg-route')) return;
  const ids = ['gg-img-base', 'gg-img-region'];
  if (!on || !info?.present) { for (const id of ids) if (map.getLayer(id)) map.removeLayer(id); return; }
  const src = (id: string, minzoom: number, maxzoom: number, bounds: [number, number, number, number] | null) => {
    if (!map.getSource(id)) map.addSource(id, { type: 'raster', tiles: ['ggtile://nsw/{z}/{x}/{y}'], tileSize: 256, minzoom, maxzoom, ...(bounds ? { bounds } : {}), attribution: info.attribution });
  };
  src('gg-img-base', 0, 15, info.base);
  src('gg-img-region', 16, 19, info.region);
  const layers = map.getStyle().layers ?? [];
  const firstLabel = hybrid ? layers.find((l) => LABEL_RE.test(l.id) && !l.id.startsWith('gg-'))?.id : undefined;
  const before = firstLabel ?? (map.getLayer('gg-route-line') ? 'gg-route-line' : undefined);
  const add = (id: string, minzoom: number) => {
    if (!map.getLayer(id)) map.addLayer({ id, type: 'raster', source: id, minzoom, paint: { 'raster-fade-duration': 0 } }, before);
    else map.moveLayer(id, before);
  };
  add('gg-img-base', 11);
  add('gg-img-region', 16);
}
