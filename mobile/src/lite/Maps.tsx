/// <reference types="geojson" />
/**
 * Lite › Maps Offline. Map pack (.pmtiles, e.g. on the micro-SD card) chosen once per session, otherwise the
 * built-in low-detail Australia map. Phone GPS position with grid reference, search by place / GR / lat-long.
 * (Android does not let other apps read Google Maps' offline areas, so those cannot be used.)
 */
import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { FileSource, PMTiles, Protocol } from 'pmtiles';
import { layers as pmLayers, namedFlavor } from '@protomaps/basemaps';
import { forward as toMgrs } from 'mgrs';
import { mapSearch, type SearchHit } from '@core/placeSearch';
import { storage } from '../shared/platform';
import { toast } from '../shared/Shell';

maplibregl.setWorkerUrl(workerUrl);
const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);
const START: [number, number] = [153.0486, -28.8662];
const gr = (lat: number, lon: number) => { try { return toMgrs([lon, lat], 5).replace(/^(\d+[A-Z])([A-Z]{2})(\d{5})(\d{5})$/, '$1 $2 $3 $4'); } catch { return '—'; } };

async function baseStyle(pack: File | null): Promise<{ style: maplibregl.StyleSpecification; detail: string }> {
  const glyphs = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}map-assets/fonts/{fontstack}/{range}.pbf`;
  if (pack) {
    const pm = new PMTiles(new FileSource(pack));
    protocol.add(pm);
    return {
      style: { version: 8, glyphs, sprite: glyphs.replace(/fonts\/.*$/, 'sprites/dark'), sources: { protomaps: { type: 'vector', url: `pmtiles://${pm.source.getKey()}`, attribution: '© OpenStreetMap contributors · Protomaps' } }, layers: pmLayers('protomaps', namedFlavor('dark'), { lang: 'en' }) as maplibregl.LayerSpecification[] },
      detail: `MAP PACK: ${pack.name}`,
    };
  }
  const au = await (await fetch('maps/au-base.json')).json() as Record<string, GeoJSON.FeatureCollection>;
  return {
    style: { version: 8, glyphs, sources: { land: { type: 'geojson', data: au.land }, states: { type: 'geojson', data: au.states }, places: { type: 'geojson', data: au.places } }, layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#05080c' } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#1d1d1d' } },
      { id: 'states', type: 'line', source: 'states', paint: { 'line-color': '#8a8a8a', 'line-width': 1.2, 'line-dasharray': [3, 2] } },
      { id: 'places', type: 'circle', source: 'places', paint: { 'circle-radius': 3, 'circle-color': '#ddd' } },
      { id: 'place-labels', type: 'symbol', source: 'places', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-offset': [0, 1], 'text-anchor': 'top' }, paint: { 'text-color': '#eee', 'text-halo-color': '#000', 'text-halo-width': 1.2 } },
    ] },
    detail: 'BUILT-IN LOW-DETAIL MAP – CHOOSE A MAP PACK FOR DETAIL',
  };
}

export function useMaps(active: boolean) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const me = useRef<maplibregl.Marker | null>(null);
  const pin = useRef<maplibregl.Marker | null>(null);
  const [detail, setDetail] = useState('');
  const [centre, setCentre] = useState({ lat: START[1], lon: START[0] });
  const [gps, setGps] = useState<{ lat: number; lon: number; acc: number } | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const build = async (pack: File | null) => {
    if (!holder.current) return;
    const { style, detail: d } = await baseStyle(pack);
    setDetail(d);
    if (!map.current) {
      const saved = await storage.getJson<{ lat: number; lon: number; zoom: number } | null>('map-view', null);
      const m = new maplibregl.Map({ container: holder.current, style, center: saved ? [saved.lon, saved.lat] : START, zoom: saved?.zoom ?? 8, attributionControl: { compact: true } });
      m.on('moveend', () => { const c = m.getCenter(); setCentre({ lat: c.lat, lon: c.lng }); void storage.setJson('map-view', { lat: c.lat, lon: c.lng, zoom: m.getZoom() }); });
      new ResizeObserver(() => m.resize()).observe(holder.current);
      map.current = m;
    } else map.current.setStyle(style);
  };
  useEffect(() => { if (active && !map.current) void build(null); }, [active]);
  useEffect(() => {
    if (!active || !('geolocation' in navigator)) return;
    const id = navigator.geolocation.watchPosition((p) => setGps({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), () => setGps(null), { enableHighAccuracy: true, maximumAge: 5000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);
  useEffect(() => {
    if (!map.current || !gps) return;
    if (!me.current) { const el = document.createElement('div'); el.className = 'me-dot'; me.current = new maplibregl.Marker({ element: el }).setLngLat([gps.lon, gps.lat]).addTo(map.current); }
    else me.current.setLngLat([gps.lon, gps.lat]);
  }, [gps]);
  const go = (h: SearchHit) => {
    const m = map.current; if (!m) return;
    pin.current?.remove();
    const el = document.createElement('div'); el.className = 'search-pin'; el.innerHTML = `<i></i><span>${h.label.replace(/[<>&]/g, '')}</span>`;
    pin.current = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([h.lon, h.lat]).addTo(m);
    m.flyTo({ center: [h.lon, h.lat], zoom: h.kind === 'place' ? 12 : 15, duration: 1200 });
    setHits([]); setQ(h.label);
  };

  const main = (
    <div className="lmap">
      <div className="lmap-bar">
        <input className="field" placeholder="Place, lat/long or GR" value={q} onChange={(e) => { setQ(e.target.value); setHits(e.target.value.trim().length >= 2 ? mapSearch(e.target.value, centre) : []); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { if (hits[0]) go(hits[0]); else toast('NO MATCH', 'warn'); } }} data-testid="lmap-search" />
        {hits.length > 0 && <ul className="lmap-hits">{hits.map((h, i) => <li key={i}><button onClick={() => go(h)}>{h.label} <span>{h.detail}</span></button></li>)}</ul>}
      </div>
      <div className="lmap-holder" ref={holder} data-testid="lmap" />
      <div className="lmap-cross" />
      <div className="lmap-readout" data-testid="lmap-readout">{gr(centre.lat, centre.lon)} · {centre.lat.toFixed(5)}, {centre.lon.toFixed(5)}</div>
    </div>
  );
  const side = (
    <>
      <h3>Position (phone GPS)</h3>
      {gps ? <><p><b>{gr(gps.lat, gps.lon)}</b><br />{gps.lat.toFixed(5)}, {gps.lon.toFixed(5)} ±{Math.round(gps.acc)} m</p>
        <button className="btn red" onClick={() => map.current?.flyTo({ center: [gps.lon, gps.lat], zoom: 15 })}>CENTRE ON ME</button></> : <p className="small">No GPS fix (allow location for GrayGuse Lite).</p>}
      <h3>Map</h3>
      <p className="small">{detail}</p>
      <input ref={fileInput} type="file" accept=".pmtiles,application/octet-stream" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void build(f); }} />
      <button className="btn" onClick={() => fileInput.current?.click()} data-testid="lmap-pack">CHOOSE MAP PACK (SD CARD)</button>
      <p className="small">Copy the terminal's map pack (GRAYGUSE PC › NAV › maps › *.pmtiles) to the micro-SD card, then choose it here.</p>
    </>
  );
  return { main, side };
}
