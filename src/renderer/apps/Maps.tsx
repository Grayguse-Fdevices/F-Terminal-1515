/// <reference types="geojson" />
/**
 * Maps Offline + Weather: Explore and POIs (click = record POI), Weather (live/cached, GPS/sensor ready),
 * Routes (waypoints, stops, per-leg speeds, ETAs, terrain gain/descent), Map packs (imagery + street).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { forward as toMgrs, toPoint as fromMgrs } from 'mgrs';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconCloud, IconMap, IconRoute } from '../components/icons';
import { BigBoxes, ConfirmButton, SubHeader } from '../components/ui';
import { api } from '../api';
import { joinPath, pcPath, useUi } from '../store';
import { uid, useJsonFile } from '../useJsonFile';
import { GG, type FsEntry } from '../../core/ggpc';
import { MOT_LABEL, MOT_SPEED_KMH, computeLegs, fmtHeading, fmtLatLon, profileGainLoss, routeTotals, samplePoints, sanitiseRoute, toMils, type Mot, type Poi, type Route, type Vertex } from '../../core/nav';
import { safeFileName } from '../../core/notes';
import { SEC_OFFICIAL } from '../../core/security';
import { fmtHhmm, fmtHhmmUtc } from '../../core/time';
import { elevUnit, fmtDist, fmtDuration, fmtElev, fmtPrecip, fmtPressure, fmtTemp, fmtVis, fmtWind, fromElev, fromSpeed, speedUnit, toElev, toSpeed } from '../../core/units';
import type { ImageryInfo, ImageryProgress } from '../../core/ipcContract';
import { addOverlays, applyImagery, buildStyle, declinationAt, discoverMapData, groundElevations, type ImageryLayerInfo, type MapData } from './mapEngine';
import { drawGrid, type GridMode } from './maps/gridOverlay';
import { Compass } from './maps/Compass';
import { MapSearch } from './maps/MapSearch';
import type { SearchHit } from '../../core/placeSearch';

type View = 'home' | 'explore' | 'weather' | 'routes' | 'packs';
const START: [number, number] = [153.0486, -28.8662]; // Casino
const mgrsOf = (lat: number, lon: number) => { try { return toMgrs([lon, lat], 5).replace(/(\d+[A-Z])([A-Z]{2})(\d{5})(\d{5})/, '$1 $2 $3 $4'); } catch { return '—'; } };
const sanitisePois = (v: unknown): { version: 1; pois: Poi[] } => {
  const o = (v && typeof v === 'object' ? v : {}) as { pois?: Poi[] };
  return { version: 1, pois: Array.isArray(o.pois) ? o.pois.filter((p) => p && typeof p.id === 'string' && typeof p.lat === 'number' && typeof p.lon === 'number') : [] };
};
const CARD = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const cardinal = (d: number) => CARD[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
const WMO: Record<number, string> = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, heavy hail' };
interface WeatherView { source: 'live' | 'cache'; fetchedAt: number; lat: number; lon: number; error?: string; current: Record<string, number>; hourly: Record<string, Array<number | string>> }
interface Ctx { kind: 'vertex' | 'leg'; index: number; x: number; y: number }

function parseLocation(s: string): { lat: number; lon: number } | null {
  const t = s.trim();
  const ll = /^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  if (ll) { const lat = Number(ll[1]), lon = Number(ll[2]); if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon }; }
  try { const [lon, lat] = fromMgrs(t.replace(/\s+/g, '').toUpperCase()); if (Number.isFinite(lat)) return { lat, lon }; } catch { /* not MGRS */ }
  return null;
}
const fmtB = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${(b / 1e6).toFixed(1)} MB`);

export function Maps({ slots, active }: AppProps) {
  const [view, setView] = useState<View>('home');
  const units = useUi((s) => s.settings.units);
  const holder = useRef<HTMLDivElement>(null);
  const gridCanvas = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [data, setData] = useState<MapData | null>(null);
  const [detail, setDetail] = useState('LOADING MAP…');
  const [cursor, setCursor] = useState<{ lat: number; lon: number } | null>(null);
  const [center, setCenter] = useState({ lat: START[1], lon: START[0], zoom: 9 });
  const [bearing, setBearing] = useState(0);
  const [grid, setGrid] = useState<GridMode>('gr');
  const [base, setBase] = useState<'street' | 'imagery'>('imagery');
  const [hybrid, setHybrid] = useState(false);
  const [imagery, setImagery] = useState<ImageryInfo | null>(null);
  const [routeMode, setRouteMode] = useState(false);
  const pois = useJsonFile(GG.pois, sanitisePois);
  const [poiDraft, setPoiDraft] = useState<{ lat: number; lon: number; name: string; notes: string } | null>(null);
  const [routes, setRoutes] = useState<FsEntry[]>([]);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeFile, setRouteFile] = useState<string | null>(null);
  const [elevSrc, setElevSrc] = useState('');
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [searchPin, setSearchPin] = useState<SearchHit | null>(null);
  // Search result marker (a DOM marker, so it never depends on the map style being loaded).
  useEffect(() => {
    const m = mapRef.current; if (!m || !searchPin) return;
    const el = document.createElement('div'); el.className = 'search-pin'; el.dataset.testid = 'search-pin';
    el.innerHTML = `<i></i><span>${searchPin.label.replace(/[<>&]/g, '')}</span>`;
    const mk = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([searchPin.lon, searchPin.lat]).addTo(m);
    return () => { mk.remove(); };
  }, [searchPin]);
  const [ctxVal, setCtxVal] = useState({ name: '', stop: '', speed: '' });
  const [wx, setWx] = useState<WeatherView | null>(null);
  const [wxErr, setWxErr] = useState('');
  const [wxBusy, setWxBusy] = useState(false);
  const [wxLoc, setWxLoc] = useState('');
  const [gpsState, setGpsState] = useState('');
  const [gpsFix, setGpsFix] = useState<{ lat: number; lon: number; acc: number | null; source: string } | null>(null);
  const gpsMarker = useRef<maplibregl.Marker | null>(null);
  const [sensor, setSensor] = useState('');
  const [prog, setProg] = useState<ImageryProgress | null>(null);
  const viewRef = useRef(view); viewRef.current = view;
  const routeModeRef = useRef(routeMode); routeModeRef.current = routeMode;
  const routeRef = useRef(route); routeRef.current = route;
  const dataRef = useRef(data); dataRef.current = data;
  const gridRef = useRef(grid); gridRef.current = grid;
  const toast = useUi.getState().toast;

  const imageryLayerInfo = (i: ImageryInfo | null): ImageryLayerInfo | null => i && ({
    present: i.present, attribution: i.attribution, base: i.areas.find((a) => a.name === 'BASE')?.bbox ?? null, region: i.areas.find((a) => a.name === 'REGION')?.bbox ?? null,
  });

  // ---- create the map once (kept alive so position and zoom are preserved)
  useEffect(() => {
    if (!holder.current || mapRef.current) return;
    let cancelled = false;
    (async () => {
      const [d, img] = await Promise.all([discoverMapData(), api.maps.imagery().catch(() => null)]);
      const { style, detail: det } = await buildStyle(d);
      if (cancelled || !holder.current) return;
      setData(d); setImagery(img);
      setDetail(`${det}${img?.present ? ' · NSW IMAGERY' : ''}`);
      const map = new maplibregl.Map({ container: holder.current, style, center: START, zoom: 9, maxZoom: 19, attributionControl: { compact: true }, fadeDuration: 0 });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      // Keep the map's drawing size in step with its panel (route table opening/closing, window resizes),
      // otherwise clicks would land away from the pointer until the next resize.
      const ro = new ResizeObserver(() => { if (holder.current && holder.current.clientWidth > 0 && holder.current.clientHeight > 0) map.resize(); });
      ro.observe(holder.current);
      map.once('remove', () => ro.disconnect());
      map.addControl(new maplibregl.ScaleControl({ unit: useUi.getState().settings.units === 'imperial' ? 'imperial' : 'metric' }), 'bottom-left');
      let raf = 0;
      const redraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (gridCanvas.current) drawGrid(map, gridCanvas.current, gridRef.current); }); };
      map.on('load', () => { addOverlays(map); applyImagery(map, true, false, imageryLayerInfo(img)); refreshOverlays(); redraw(); });
      map.on('move', redraw); map.on('resize', redraw);
      map.on('rotate', () => setBearing(map.getBearing()));
      map.on('mousemove', (e) => setCursor({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
      map.on('moveend', () => { const c = map.getCenter(); setCenter({ lat: c.lat, lon: c.lng, zoom: map.getZoom() }); });
      map.on('click', (e) => onMapClick(e.lngLat.lat, e.lngLat.lng));
      map.on('contextmenu', 'gg-route-pt', (e) => { const f = e.features?.[0]; if (f && viewRef.current === 'routes') openCtx('vertex', Number(f.properties?.i), e.point); });
      map.on('contextmenu', 'gg-route-line', (e) => { const f = e.features?.[0]; if (f && viewRef.current === 'routes' && !map.queryRenderedFeatures(e.point, { layers: ['gg-route-pt'] }).length) openCtx('leg', Number(f.properties?.leg), e.point); });
      map.on('error', (e) => api.log('warn', `map: ${String(e.error?.message ?? e)}`));
      mapRef.current = map;
    })().catch((e) => {
      const msg = String((e as Error)?.message ?? e);
      api.log('error', `map init: ${msg.slice(0, 500)}`);
      setDetail(/webgl/i.test(msg) ? 'MAP DISPLAY UNAVAILABLE – GRAPHICS (WEBGL) NOT SUPPORTED ON THIS PC' : 'MAP FAILED TO LOAD – SEE LOG');
    });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const m = mapRef.current; if (m && gridCanvas.current) drawGrid(m, gridCanvas.current, grid); }, [grid]);
  useEffect(() => { const m = mapRef.current; if (m) applyImagery(m, base === 'imagery', hybrid, imageryLayerInfo(imagery)); }, [base, hybrid, imagery]);
  useEffect(() => { if (active && (view === 'explore' || view === 'routes')) setTimeout(() => mapRef.current?.resize(), 30); setCtx(null); }, [active, view]);
  useEffect(() => api.maps.onImageryProgress(setProg), []);
  // GPS receiver: polled every 2 s while Maps is open; position dot on the map.
  useEffect(() => {
    if (!active) return;
    const poll = () => void api.maps.gps().then((g) => {
      if (g.kind === 'ok' || g.kind === 'simulated') {
        setGpsFix({ lat: g.value.lat, lon: g.value.lon, acc: g.value.accuracyM, source: g.kind === 'simulated' ? `SIMULATED – ${g.source}` : g.source });
        setGpsState(`${g.value.lat.toFixed(5)}, ${g.value.lon.toFixed(5)}`);
      } else { setGpsFix(null); setGpsState('reason' in g ? g.reason : 'NO RECEIVER'); }
    }).catch(() => { setGpsFix(null); setGpsState('NO RECEIVER'); });
    poll();
    const t = setInterval(poll, 2000);
    return () => clearInterval(t);
  }, [active]);
  useEffect(() => {
    const m = mapRef.current; if (!m || !gpsFix) { gpsMarker.current?.remove(); gpsMarker.current = null; return; }
    if (!gpsMarker.current) { const el = document.createElement('div'); el.className = 'gps-dot'; el.dataset.testid = 'gps-dot'; gpsMarker.current = new maplibregl.Marker({ element: el }).setLngLat([gpsFix.lon, gpsFix.lat]).addTo(m); }
    else gpsMarker.current.setLngLat([gpsFix.lon, gpsFix.lat]);
  }, [gpsFix]);
  useEffect(() => {
    if (!active) return;
    void api.maps.sensor().then((s) => setSensor(s.kind === 'ok' ? `${fmtPressure(s.value.pressureHpa ?? undefined)} · ${fmtTemp(s.value.temperatureC ?? undefined, units)}` : 'NO SENSOR CONNECTED'));
  }, [active, units]);

  // ---- overlays: route as one feature per leg; waypoints; POIs
  const refreshOverlays = useCallback(() => {
    const map = mapRef.current;
    // Only the overlay sources are needed (isStyleLoaded() is also false while tiles are still loading).
    if (!map || !map.getSource('gg-route')) return;
    const r = viewRef.current === 'routes' ? routeRef.current : null;
    const legs: GeoJSON.Feature[] = (r?.vertices ?? []).slice(1).map((v, k) => ({ type: 'Feature', properties: { leg: k + 1, custom: !!v.legSpeedKmh }, geometry: { type: 'LineString', coordinates: [[r!.vertices[k].lon, r!.vertices[k].lat], [v.lon, v.lat]] } }));
    const pts: GeoJSON.Feature[] = (r?.vertices ?? []).map((v, i) => ({ type: 'Feature', properties: { i, name: v.stopMin ? `${v.name} (STOP ${v.stopMin} MIN)` : v.name }, geometry: { type: 'Point', coordinates: [v.lon, v.lat] } }));
    const pp: GeoJSON.Feature[] = pois.data.pois.map((p) => ({ type: 'Feature', properties: { name: p.name }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }));
    (map.getSource('gg-route') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: legs });
    (map.getSource('gg-route-pts') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: pts });
    (map.getSource('gg-pois') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: pp });
  }, [pois.data]);
  useEffect(() => { refreshOverlays(); }, [refreshOverlays, view, route]);

  // ---- terrain gain/descent along each new leg
  useEffect(() => {
    const r = route;
    if (!r) return;
    const i = r.vertices.findIndex((v, k) => k > 0 && v.legGainM === undefined);
    if (i < 0) return;
    let cancelled = false;
    void (async () => {
      const a = r.vertices[i - 1], b = r.vertices[i];
      const { values } = await groundElevations(samplePoints(a, b), dataRef.current);
      const gl = profileGainLoss(values);
      if (cancelled) return;
      setRoute((cur) => cur && { ...cur, vertices: cur.vertices.map((v, k) => (k === i && v.lat === b.lat && v.lon === b.lon ? { ...v, legGainM: gl?.gain ?? null, legLossM: gl?.loss ?? null } : v)) });
    })();
    return () => { cancelled = true; };
  }, [route]);

  const onMapClick = (lat: number, lon: number) => {
    setCtx(null);
    if (viewRef.current === 'explore') setPoiDraft({ lat, lon, name: '', notes: '' });
    else if (viewRef.current === 'routes' && routeModeRef.current && routeRef.current) {
      const n = routeRef.current.vertices.length + 1;
      const v: Vertex = { lat, lon, name: `WP${n}`, altAmslM: null, groundElevM: null };
      setRoute({ ...routeRef.current, vertices: [...routeRef.current.vertices, v] });
      void groundElevations([{ lat, lon }], dataRef.current).then(({ values, source }) => {
        setElevSrc(source);
        setRoute((r) => r && { ...r, vertices: r.vertices.map((x) => (x.lat === lat && x.lon === lon && x.groundElevM === null ? { ...x, groundElevM: values[0], altAmslM: x.altAmslM ?? values[0] } : x)) });
      });
    }
  };
  const openCtx = (kind: Ctx['kind'], index: number, p: { x: number; y: number }) => {
    const v = routeRef.current?.vertices[index];
    if (!v) return;
    setCtxVal({ name: v.name, stop: String(v.stopMin ?? 0), speed: v.legSpeedKmh ? String(+toSpeed(v.legSpeedKmh, useUi.getState().settings.units).toFixed(1)) : '' });
    setCtx({ kind, index, x: p.x, y: p.y });
  };
  const updV = (i: number, p: Partial<Vertex>) => route && setRoute({ ...route, vertices: route.vertices.map((v, k) => (k === i ? { ...v, ...p } : v)) });

  // ---- routes I/O
  const loadRoutes = useCallback(async () => {
    try { setRoutes((await api.fs.list(pcPath(GG.routes))).filter((e) => e.ext === 'json')); } catch { setRoutes([]); }
  }, []);
  useEffect(() => { if (active) void loadRoutes(); }, [active, loadRoutes]);
  const newRoute = () => {
    const now = Date.now();
    setRoute({ id: uid(), name: `ROUTE ${routes.length + 1}`, mot: 'walk', speedKmh: MOT_SPEED_KMH.walk, startTime: now, vertices: [], createdAt: now, updatedAt: now, marking: SEC_OFFICIAL });
    setRouteFile(null); setRouteMode(true); setView('routes');
  };
  const openRoute = async (e: FsEntry) => {
    try {
      const r = sanitiseRoute(JSON.parse((await api.fs.readText(e.path)) ?? ''));
      if (!r) throw new Error('bad route');
      setRoute(r); setRouteFile(e.path); setRouteMode(false); setView('routes');
      if (r.vertices.length) mapRef.current?.fitBounds(r.vertices.reduce((b, v) => b.extend([v.lon, v.lat]), new maplibregl.LngLatBounds([r.vertices[0].lon, r.vertices[0].lat], [r.vertices[0].lon, r.vertices[0].lat])), { padding: 80, maxZoom: 14 });
    } catch { toast('ROUTE FILE DAMAGED', 'error'); }
  };
  const saveRoute = async () => {
    if (!route) return;
    const target = joinPath(pcPath(GG.routes), `${safeFileName(route.name)}.json`);
    if (target !== routeFile && routes.some((r) => r.path === target)) { toast('A ROUTE WITH THAT NAME EXISTS', 'warn'); return; }
    await api.fs.writeText(target, JSON.stringify({ ...route, updatedAt: Date.now(), marking: SEC_OFFICIAL }, null, 1));
    if (routeFile && routeFile !== target) await api.fs.remove(routeFile).catch(() => {});
    setRouteFile(target); void loadRoutes();
    toast(`ROUTE SAVED: ${route.name}`);
  };
  const deleteRoute = async () => {
    if (routeFile) await api.fs.remove(routeFile).catch(() => {});
    setRoute(null); setRouteFile(null); setRouteMode(false); void loadRoutes();
  };

  // ---- POIs
  const savePoi = async () => {
    if (!poiDraft) return;
    const { values } = await groundElevations([poiDraft], data);
    const p: Poi = { id: uid(), name: poiDraft.name.trim() || `POI ${pois.data.pois.length + 1}`, lat: poiDraft.lat, lon: poiDraft.lon, notes: poiDraft.notes, groundElevM: values[0], createdAt: Date.now() };
    pois.save({ version: 1, pois: [...pois.data.pois, p] });
    setPoiDraft(null);
    toast(`POI RECORDED: ${p.name}`);
  };

  // ---- weather
  const fetchWeather = async (loc?: { lat: number; lon: number }) => {
    const l = loc ?? (wxLoc ? parseLocation(wxLoc) : { lat: center.lat, lon: center.lon });
    if (!l) { setWxErr('ENTER LAT,LON OR MGRS'); return; }
    setWxBusy(true); setWxErr('');
    try {
      const r = await api.nav.weather(l.lat, l.lon);
      const d = r.data as { current?: Record<string, number>; hourly?: Record<string, Array<number | string>> };
      setWx({ source: r.source, fetchedAt: r.fetchedAt, lat: r.lat, lon: r.lon, error: r.error, current: d.current ?? {}, hourly: d.hourly ?? {} });
    } catch (e) { setWxErr(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
    setWxBusy(false);
  };

  // ---------------------------------------------------------------- UI
  const legs = route ? computeLegs(route, declinationAt) : [];
  const totals = route ? routeTotals(route, legs) : null;
  const decl = declinationAt(center.lat, center.lon);
  const readout = cursor ?? { lat: center.lat, lon: center.lon };
  const su = speedUnit(units), eu = elevUnit(units);

  const toolbar = (
    <div className="map-bar">
      {view === 'routes' && route && <button className={`btn${routeMode ? ' sel' : ''}`} onClick={() => setRouteMode(!routeMode)} data-testid="mode-route">{routeMode ? 'ADDING WAYPOINTS' : 'ADD WAYPOINTS'}</button>}
      <button className="btn" onClick={() => setGrid(grid === 'gr' ? 'latlon' : grid === 'latlon' ? 'off' : 'gr')} data-testid="grid-toggle">GRID: {grid === 'gr' ? 'GR' : grid === 'latlon' ? 'LAT/LONG' : 'OFF'}</button>
      {imagery?.present && <>
        <button className="btn" onClick={() => setBase(base === 'imagery' ? 'street' : 'imagery')} data-testid="base-toggle">{base === 'imagery' ? 'IMAGERY' : 'STREET'}</button>
        {base === 'imagery' && <button className={`btn${hybrid ? ' sel' : ''}`} onClick={() => setHybrid(!hybrid)} data-testid="hybrid-toggle">HYBRID</button>}
      </>}
      <MapSearch onGo={(h) => { const m = mapRef.current; if (!m) return; setSearchPin(h); m.flyTo({ center: [h.lon, h.lat], zoom: h.kind === 'place' ? 13 : 15, duration: 1500 }); }}
        centre={() => { const c = mapRef.current?.getCenter(); return c ? { lat: c.lat, lon: c.lng } : undefined; }} />
      {gpsFix
        ? <button className="btn" data-testid="gps-centre" title={gpsFix.source} onClick={() => mapRef.current?.flyTo({ center: [gpsFix.lon, gpsFix.lat], zoom: Math.max(14, mapRef.current.getZoom()), duration: 1200 })}>ME: {mgrsOf(gpsFix.lat, gpsFix.lon)}{gpsFix.acc !== null ? ` ±${Math.round(gpsFix.acc)} m` : ''}</button>
        : <span className="map-gps-off" data-testid="gps-off">GPS: {gpsState || '—'}</span>}
      <span className="map-readout" data-testid="map-readout">{mgrsOf(readout.lat, readout.lon)} · {fmtLatLon(readout.lat, readout.lon)}</span>
      <span className="grow" />
      <span className="map-detail">{view === 'explore' ? 'CLICK MAP = RECORD POI · ' : view === 'routes' ? 'RIGHT-CLICK WAYPOINT/LEG = STOP/SPEED · ' : ''}{detail}</span>
    </div>
  );

  const ctxMenu = ctx && route && (
    <div className="map-ctx" style={{ left: (holder.current?.parentElement?.offsetLeft ?? 0) + Math.min(ctx.x + 12, (holder.current?.clientWidth ?? 600) - 320), top: (holder.current?.parentElement?.offsetTop ?? 0) + Math.min(ctx.y + 12, Math.max(0, (holder.current?.clientHeight ?? 400) - 220)) }} data-testid="map-ctx" onClick={(e) => e.stopPropagation()}>
      {ctx.kind === 'vertex' ? (
        <>
          <b>{route.vertices[ctx.index]?.name}</b>
          <label>Name <input className="field" value={ctxVal.name} onChange={(e) => setCtxVal({ ...ctxVal, name: e.target.value })} /></label>
          <label>Stop (min) <input className="field" type="number" min={0} value={ctxVal.stop} onChange={(e) => setCtxVal({ ...ctxVal, stop: e.target.value })} data-testid="ctx-stop" /></label>
          <span className="row">
            <button className="btn sel" data-testid="ctx-ok" onClick={() => { updV(ctx.index, { name: ctxVal.name.slice(0, 20) || route.vertices[ctx.index].name, stopMin: Math.max(0, Number(ctxVal.stop) || 0) }); setCtx(null); }}>SET</button>
            <button className="btn" onClick={() => { setRoute({ ...route, vertices: route.vertices.filter((_, k) => k !== ctx.index).map((v, k) => (k === ctx.index ? { ...v, legGainM: undefined, legLossM: undefined } : v)) }); setCtx(null); }}>DELETE WP</button>
            <button className="btn" onClick={() => setCtx(null)}>✕</button>
          </span>
        </>
      ) : (
        <>
          <b>LEG {route.vertices[ctx.index - 1]?.name} → {route.vertices[ctx.index]?.name}</b>
          <label>Speed ({su}) <input className="field" type="number" min={0.5} step={0.5} value={ctxVal.speed} placeholder={`${+toSpeed(route.speedKmh, units).toFixed(1)} (route)`} onChange={(e) => setCtxVal({ ...ctxVal, speed: e.target.value })} data-testid="ctx-speed" /></label>
          <span className="row">
            <button className="btn sel" data-testid="ctx-ok" onClick={() => { const v = Number(ctxVal.speed); updV(ctx.index, { legSpeedKmh: v > 0 ? fromSpeed(v, units) : null }); setCtx(null); }}>SET</button>
            <button className="btn" onClick={() => { updV(ctx.index, { legSpeedKmh: null }); setCtx(null); }}>ROUTE SPEED</button>
            <button className="btn" onClick={() => setCtx(null)}>✕</button>
          </span>
        </>
      )}
    </div>
  );

  const routeTable = route && (
    <div className="route-panel" data-testid="route-panel">
      <div className="row">
        <input className="field" style={{ width: '20rem' }} value={route.name} onChange={(e) => setRoute({ ...route, name: e.target.value.slice(0, 60) })} data-testid="route-name" />
        <select className="field" style={{ width: '19rem' }} value={route.mot} onChange={(e) => { const mot = e.target.value as Mot; setRoute({ ...route, mot, speedKmh: MOT_SPEED_KMH[mot] }); }} data-testid="route-mot">
          {(Object.keys(MOT_LABEL) as Mot[]).map((m) => <option key={m} value={m}>{MOT_LABEL[m]}</option>)}
        </select>
        <label className="row">{su} <input className="field" style={{ width: '6rem' }} type="number" min={0.5} max={150} step={0.5} value={+toSpeed(route.speedKmh, units).toFixed(1)} onChange={(e) => setRoute({ ...route, speedKmh: Math.max(0.5, fromSpeed(Number(e.target.value) || 0.5, units)) })} /></label>
        <label className="row">START <input className="field" style={{ width: '7rem' }} value={fmtHhmm(new Date(route.startTime))}
          onChange={(e) => { const m = /^(\d{2})(\d{2})$/.exec(e.target.value); if (m && +m[1] < 24 && +m[2] < 60) { const d = new Date(route.startTime); d.setHours(+m[1], +m[2], 0, 0); setRoute({ ...route, startTime: d.getTime() }); } }} /></label>
        <span className="grow" />
        <button className="btn" disabled={!route.vertices.length} onClick={() => setRoute({ ...route, vertices: route.vertices.slice(0, -1) })}>UNDO WP</button>
        <button className="btn sel" onClick={() => void saveRoute()} data-testid="route-save">SAVE</button>
        <ConfirmButton label="DELETE" confirmLabel="CONFIRM DELETE" onConfirm={() => void deleteRoute()} />
      </div>
      {totals && route.vertices.length > 1 && (
        <div className="route-totals" data-testid="route-totals">
          <span>DISTANCE <b>{fmtDist(totals.distanceM, units)}</b></span>
          <span>DURATION <b>{fmtDuration(totals.durationMs)}</b>{totals.stopsMs ? ` (stops ${fmtDuration(totals.stopsMs)})` : ''}</span>
          <span>GAIN <b>{fmtElev(totals.gainM, units)}</b></span>
          <span>DESCENT <b>{fmtElev(totals.lossM, units)}</b></span>
          <span>ARRIVE <b>{fmtHhmm(new Date(legs[legs.length - 1].eta))}</b></span>
        </div>
      )}
      <table className="route-table">
        <thead><tr><th>#</th><th>NAME</th><th>MGRS</th><th>LAT / LON</th><th>GROUND {eu}</th><th>ALT AMSL {eu}</th><th>LEG</th><th>SPEED {su}</th><th>HDG °T</th><th>HDG °M</th><th>MILS M</th><th>ARRIVE</th><th>STOP min</th><th>DEPART</th></tr></thead>
        <tbody>
          {route.vertices.map((v, i) => {
            const l = legs[i];
            return (
              <tr key={i} data-testid="route-row">
                <td>{i + 1}</td>
                <td><input className="field" value={v.name} onChange={(e) => updV(i, { name: e.target.value.slice(0, 20) })} /></td>
                <td>{mgrsOf(v.lat, v.lon)}</td>
                <td>{v.lat.toFixed(5)}, {v.lon.toFixed(5)}</td>
                <td>{v.groundElevM === null ? '—' : Math.round(toElev(v.groundElevM, units))}</td>
                <td><input className="field" style={{ width: '6.5rem' }} type="number" value={v.altAmslM === null ? '' : Math.round(toElev(v.altAmslM, units))} onChange={(e) => updV(i, { altAmslM: e.target.value === '' ? null : fromElev(Number(e.target.value), units) })} /></td>
                <td>{i ? fmtDist(l.distanceM, units) : 'START'}</td>
                <td>{i ? <input className="field" style={{ width: '6rem' }} type="number" min={0} step={0.5} placeholder={String(+toSpeed(route.speedKmh, units).toFixed(1))} value={v.legSpeedKmh ? +toSpeed(v.legSpeedKmh, units).toFixed(1) : ''} onChange={(e) => updV(i, { legSpeedKmh: Number(e.target.value) > 0 ? fromSpeed(Number(e.target.value), units) : null })} /> : ''}</td>
                <td>{fmtHeading(l.headingTrue)}</td>
                <td>{fmtHeading(l.headingMag)}</td>
                <td>{l.headingMag === null ? '—' : toMils(l.headingMag)}</td>
                <td>{fmtHhmm(new Date(l.eta))} ({fmtHhmmUtc(new Date(l.eta))}Z)</td>
                <td><input className="field" style={{ width: '5.5rem' }} type="number" min={0} value={v.stopMin ?? 0} onChange={(e) => updV(i, { stopMin: Math.max(0, Number(e.target.value) || 0) })} data-testid={`stop-${i}`} /></td>
                <td>{fmtHhmm(new Date(l.depart))}</td>
              </tr>
            );
          })}
          {!route.vertices.length && <tr><td colSpan={14} className="c-grey">Press ADD WAYPOINTS, then click the map.</td></tr>}
        </tbody>
      </table>
      <div className="c-grey small">{MOT_LABEL[route.mot]} · climb allowance on foot · gain/descent sampled along each leg · ELEVATION: {elevSrc || '—'}</div>
    </div>
  );

  const cur = wx?.current ?? {};
  const age = wx ? Math.round((Date.now() - wx.fetchedAt) / 60000) : 0;
  const weatherMain = (
    <div className="main-body" data-testid="maps-weather">
      <SubHeader back="MAPS" onBack={() => setView('home')} title="Weather" />
      <div className="row">
        <select className="field" style={{ width: '16rem' }} defaultValue="centre" onChange={(e) => { if (e.target.value === 'centre') setWxLoc(''); }} data-testid="wx-source">
          <option value="centre">MAP CENTRE</option>
          <option value="gps" disabled>GPS – {gpsState || 'NO RECEIVER'}</option>
          <option value="manual">MANUAL / POI</option>
        </select>
        <input className="field" style={{ width: '30rem' }} placeholder={`${center.lat.toFixed(3)}, ${center.lon.toFixed(3)} – or lat,lon / MGRS`} value={wxLoc} onChange={(e) => setWxLoc(e.target.value)} data-testid="wx-loc" />
        <select className="field" style={{ width: '16rem' }} value="" onChange={(e) => { const p = pois.data.pois.find((x) => x.id === e.target.value); if (p) { setWxLoc(`${p.lat.toFixed(5)},${p.lon.toFixed(5)}`); void fetchWeather(p); } }}>
          <option value="">POI…</option>{pois.data.pois.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="btn sel" onClick={() => void fetchWeather()} disabled={wxBusy} data-testid="wx-fetch">{wxBusy ? 'FETCHING…' : 'GET WEATHER'}</button>
      </div>
      <div className="wx-sensor" data-testid="wx-sensor"><b>LOCAL SENSOR</b> {sensor || '—'}</div>
      {wxErr && <div className="msg-err" data-testid="wx-err">{wxErr}</div>}
      {wx && (
        <>
          <div className={wx.source === 'live' && age < 60 ? 'wx-banner live' : 'wx-banner stale'} data-testid="wx-source-banner">
            {wx.source === 'live' ? `CURRENT · FETCHED ${fmtHhmmUtc(new Date(wx.fetchedAt))}Z` : `CACHED – ${age >= 60 ? 'STALE' : 'OFFLINE'} · ${age} MIN OLD · ${wx.error ?? ''}`} · {fmtLatLon(wx.lat, wx.lon)}
          </div>
          <div className="wx-grid">
            {[
              ['Conditions', WMO[cur.weather_code] ?? '—'],
              ['Temperature', `${fmtTemp(cur.temperature_2m, units)} (feels ${fmtTemp(cur.apparent_temperature, units)})`],
              ['Wind', cur.wind_speed_10m !== undefined ? `${fmtWind(cur.wind_speed_10m, units)} from ${Math.round(cur.wind_direction_10m)}°T ${cardinal(cur.wind_direction_10m)}` : '—'],
              ['Gusts', fmtWind(cur.wind_gusts_10m, units)],
              ['Visibility', fmtVis(cur.visibility, units)],
              ['Humidity', `${cur.relative_humidity_2m ?? '—'} %`],
              ['Dew point', fmtTemp(cur.dew_point_2m, units)],
              ['Pressure (MSL)', fmtPressure(cur.pressure_msl)],
              ['Cloud cover', `${cur.cloud_cover ?? '—'} %`],
              ['Precipitation', fmtPrecip(cur.precipitation, units)],
            ].map(([k, v]) => <div key={k} className="wx-cell"><span>{k}</span><b>{v}</b></div>)}
          </div>
          <table className="route-table wx-hourly">
            <thead><tr><th>LOCAL</th><th>TEMP</th><th>WIND</th><th>DIR</th><th>GUST</th><th>VIS</th><th>HUM %</th><th>RAIN %</th><th>CLOUD %</th></tr></thead>
            <tbody>{(wx.hourly.time ?? []).slice(0, 24).map((t, i) => (
              <tr key={String(t)}><td>{String(t).slice(11, 16).replace(':', '')}</td><td>{fmtTemp(wx.hourly.temperature_2m?.[i] as number | undefined, units)}</td><td>{fmtWind(wx.hourly.wind_speed_10m?.[i] as number | undefined, units)}</td>
                <td>{cardinal(Number(wx.hourly.wind_direction_10m?.[i] ?? 0))}</td><td>{fmtWind(wx.hourly.wind_gusts_10m?.[i] as number | undefined, units)}</td>
                <td>{fmtVis(wx.hourly.visibility?.[i] as number | undefined, units)}</td><td>{wx.hourly.relative_humidity_2m?.[i]}</td><td>{wx.hourly.precipitation_probability?.[i]}</td><td>{wx.hourly.cloud_cover?.[i]}</td></tr>))}</tbody>
          </table>
        </>
      )}
      {!wx && !wxErr && <p className="c-grey">Weather needs internet. When offline, the last fetched report is shown and marked CACHED.</p>}
    </div>
  );

  const packsMain = (
    <div className="main-body" data-testid="maps-packs">
      <SubHeader back="MAPS" onBack={() => setView('home')} title="Map packs" />
      <h3>NSW aerial imagery</h3>
      <div className="row">
        <input className="field" style={{ width: '44rem' }} defaultValue={imagery?.dir ?? ''} key={imagery?.dir} placeholder="Folder, e.g. D:\GRAYGUSE MAPS\nsw-imagery"
          onBlur={async (e) => { if (e.target.value.trim() !== (imagery?.dir ?? '')) setImagery(await api.maps.setImageryDir(e.target.value)); }} data-testid="img-dir" />
        <button className="btn" onClick={async () => setImagery(await api.maps.chooseImageryDir())}>BROWSE…</button>
      </div>
      <p data-testid="img-status">{!imagery?.configured ? 'NO FOLDER SET' : imagery.present ? `PACK FOUND · updated ${imagery.updatedAt?.slice(0, 10) ?? 'unknown'}` : 'NO TILES IN THIS FOLDER YET'}{imagery?.present && ' · restart Maps view to apply a new folder'}</p>
      <ul className="small">{imagery?.areas.map((a) => <li key={a.name}>{a.name === 'REGION' ? 'High detail (Grafton → border)' : 'Base (NSW, 250 km inland)'} · {a.detail} · {a.tiles.toLocaleString()} tiles</li>)}</ul>
      <div className="row">
        <button className="btn" disabled={!imagery?.configured || prog?.phase === 'running'} onClick={() => void api.maps.imageryDownload({ areas: ['REGION', 'BASE'], test: true, update: false }).catch((e) => toast(String(e), 'warn'))}>TEST</button>
        <button className="btn sel" disabled={!imagery?.configured || prog?.phase === 'running'} data-testid="img-download" onClick={() => void api.maps.imageryDownload({ areas: ['REGION', 'BASE'], test: false, update: false }).then(async () => setImagery(await api.maps.imagery())).catch((e) => toast(String(e), 'warn'))}>DOWNLOAD / RESUME</button>
        <button className="btn" disabled={!imagery?.configured || prog?.phase === 'running'} onClick={() => void api.maps.imageryDownload({ areas: ['REGION', 'BASE'], test: false, update: true }).catch((e) => toast(String(e), 'warn'))}>UPDATE (&gt;180 DAYS)</button>
        <button className="btn" disabled={prog?.phase !== 'running'} onClick={() => void api.maps.imageryStop()}>STOP</button>
      </div>
      {prog && (
        <div className="img-prog" data-testid="img-progress">
          <div className="bar"><i style={{ width: `${prog.total ? (prog.processed / prog.total) * 100 : 0}%` }} /></div>
          <span>{prog.message} · {prog.processed.toLocaleString()} / {prog.total.toLocaleString()} · {fmtB(prog.bytes)} · {prog.rate.toFixed(1)} tiles/s · {prog.mode} {prog.parallel}×</span>
        </div>
      )}
      <h3>Street map (NSW + QLD)</h3>
      <p>{data?.packs.length ? `INSTALLED: ${data.packs.map((p) => p.name).join(', ')}` : 'NOT INSTALLED – run GRAYGUSE PC › NAV › maps › BUILD-MAP-PACK.cmd while online.'}</p>
      <p className="small c-grey">Imagery: {imagery?.attribution ?? '© State of New South Wales (Spatial Services)'} · CC BY 4.0. Shown instead of the street map within NSW from zoom 11; QLD stays street map.</p>
    </div>
  );

  const showMap = view === 'explore' || view === 'routes';
  const main = (
    <div className="maps-main" data-testid="app-maps">
      <div className="map-area" style={{ visibility: showMap ? 'inherit' : 'hidden' }}>
        <SubHeader back="MAPS" onBack={() => { setRouteMode(false); setView('home'); }} title={view === 'routes' ? 'Routes' : 'Explore and POIs'} right={view === 'routes' ? <button className="btn" onClick={newRoute} data-testid="route-new">NEW ROUTE</button> : undefined} />
        {toolbar}
        <div className={`map-wrap${view === 'routes' && route ? ' with-panel' : ''}`}>
          <div className={`map-holder${view === 'explore' || routeMode ? ' picking' : ''}`} ref={holder} data-testid="map" onContextMenu={(e) => e.preventDefault()} />
          <canvas className="grid-canvas" ref={gridCanvas} data-testid="grid-canvas" />
          <Compass bearing={bearing} onReset={() => mapRef.current?.resetNorth()} />
        </div>
        {view === 'routes' && routeTable}
        {ctxMenu}
        {poiDraft && view === 'explore' && (
          <div className="poi-form" data-testid="poi-form">
            <b>NEW POI</b> {mgrsOf(poiDraft.lat, poiDraft.lon)}
            <input className="field" placeholder="Name" value={poiDraft.name} onChange={(e) => setPoiDraft({ ...poiDraft, name: e.target.value })} autoFocus data-testid="poi-name" />
            <input className="field" placeholder="Notes" value={poiDraft.notes} onChange={(e) => setPoiDraft({ ...poiDraft, notes: e.target.value })} />
            <span className="row"><button className="btn sel" onClick={() => void savePoi()} data-testid="poi-save">RECORD</button><button className="btn" onClick={() => setPoiDraft(null)}>CANCEL</button></span>
          </div>
        )}
      </div>
      {view === 'home' && (
        <div className="main-body over" data-testid="maps-home">
          <h1><IconMap />Maps Offline + Weather</h1>
          <BigBoxes items={[
            { id: 'explore', label: 'Explore and POIs', icon: <IconMap />, onClick: () => setView('explore') },
            { id: 'weather', label: 'Weather', icon: <IconCloud />, onClick: () => { setView('weather'); if (!wx) void fetchWeather(); } },
            { id: 'routes', label: 'Routes', icon: <IconRoute />, onClick: () => setView('routes') },
          ]} />
          <div className="row" style={{ marginTop: '1.4rem' }}><button className="btn" onClick={() => setView('packs')} data-testid="open-packs">MAP PACKS</button><span className="c-grey small">{detail}</span></div>
        </div>
      )}
      {view === 'weather' && <div className="over">{weatherMain}</div>}
      {view === 'packs' && <div className="over">{packsMain}</div>}
    </div>
  );

  return (
    <AppFrame slots={slots} title="Maps" icon={<IconMap />} main={main}
      side={<>
        <h3>Position</h3>
        <table className="kv small"><tbody>
          <tr><th>MGRS</th><td>{mgrsOf(readout.lat, readout.lon)}</td></tr>
          <tr><th>Lat/Lon</th><td>{fmtLatLon(readout.lat, readout.lon)}</td></tr>
          <tr><th>Mag. decl.</th><td>{decl >= 0 ? `${decl.toFixed(1)}° E` : `${(-decl).toFixed(1)}° W`} (WMM)</td></tr>
          <tr><th>GPS</th><td data-testid="gps-state">{gpsState || '—'}</td></tr>
          <tr><th>Zoom</th><td>{center.zoom.toFixed(1)}</td></tr>
        </tbody></table>
        <h3>Routes</h3>
        <div className="saved-list" data-testid="routes-list">
          {routes.map((r) => <button key={r.path} className={`linkish saved-item${r.path === routeFile ? ' cur' : ''}`} onClick={() => void openRoute(r)}>{r.name.replace(/\.json$/, '')}</button>)}
          {!routes.length && <span className="c-grey">None</span>}
        </div>
        <h3>POIs</h3>
        <div className="saved-list" data-testid="poi-list">
          {pois.data.pois.map((p) => (
            <div key={p.id} className="saved-item">
              <button className="linkish" onClick={() => { setView('explore'); mapRef.current?.flyTo({ center: [p.lon, p.lat], zoom: Math.max(12, mapRef.current.getZoom()) }); }}>
                <b>{p.name}</b><br /><span className="c-grey">{mgrsOf(p.lat, p.lon)} · {fmtElev(p.groundElevM, units)}</span>{p.notes && <><br />{p.notes}</>}</button>
              <ConfirmButton className="btn ghost" label="✕" confirmLabel="?" onConfirm={() => pois.save({ version: 1, pois: pois.data.pois.filter((x) => x.id !== p.id) })} />
            </div>
          ))}
          {!pois.data.pois.length && <span className="c-grey">None – click the map in Explore and POIs</span>}
        </div>
      </>}
      bottom={<div>
        {view === 'routes' ? 'Right-click a waypoint to add a stop or rename it; right-click a leg to set its speed. Duration includes stops; gain/descent come from terrain along each leg. Headings: true, magnetic (WMM) and mils.'
          : view === 'weather' ? 'Weather: Open-Meteo. CURRENT = fetched now; CACHED = last saved report. GPS and on-board sensors are used automatically once fitted.'
          : view === 'packs' ? 'Map packs are stored outside GrayGuse if you choose (e.g. a separate drive). Downloads resume where they stopped; F3 stops them.'
          : 'GRID: GR (MGRS) rulers, LAT/LONG or OFF. Click the compass rose to face north. Click the map to record a POI.'}
      </div>}
    />
  );
}
