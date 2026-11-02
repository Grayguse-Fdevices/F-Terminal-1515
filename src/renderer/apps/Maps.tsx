/** Maps Offline + Weather: Explore (offline map, POIs), Weather (live/cached), Saved Routes (vertices, ETAs, headings). */
import { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { forward as toMgrs, toPoint as fromMgrs } from 'mgrs';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconCloud, IconMap, IconRoute } from '../components/icons';
import { BigBoxes, ConfirmButton, SubHeader } from '../components/ui';
import { api } from '../api';
import { joinPath, pcPath, useUi } from '../store';
import { uid, useJsonFile } from '../useJsonFile';
import { GG, type FsEntry } from '../../core/ggpc';
import { MOT_LABEL, MOT_SPEED_KMH, computeLegs, fmtDist, fmtHeading, fmtLatLon, sanitiseRoute, toMils, type Mot, type Poi, type Route, type Vertex } from '../../core/nav';
import { safeFileName } from '../../core/notes';
import { SEC_OFFICIAL } from '../../core/security';
import { fmtHhmm, fmtHhmmUtc } from '../../core/time';
import { addOverlays, buildStyle, declinationAt, discoverMapData, groundElevations, type MapData } from './mapEngine';

type View = 'home' | 'explore' | 'weather' | 'routes';
type Mode = 'pan' | 'poi' | 'route';
const START: [number, number] = [151.2093, -33.8688]; // Sydney
const mgrsOf = (lat: number, lon: number) => { try { return toMgrs([lon, lat], 5).replace(/(\d+[A-Z])([A-Z]{2})(\d{5})(\d{5})/, '$1 $2 $3 $4'); } catch { return '—'; } };
const sanitisePois = (v: unknown): { version: 1; pois: Poi[] } => {
  const o = (v && typeof v === 'object' ? v : {}) as { pois?: Poi[] };
  return { version: 1, pois: Array.isArray(o.pois) ? o.pois.filter((p) => p && typeof p.id === 'string' && typeof p.lat === 'number' && typeof p.lon === 'number') : [] };
};
const CARD = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const cardinal = (d: number) => CARD[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
const WMO: Record<number, string> = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, heavy hail' };

interface WeatherView { source: 'live' | 'cache'; fetchedAt: number; lat: number; lon: number; error?: string; current: Record<string, number>; units: Record<string, string>; hourly: Record<string, Array<number | string>> }

function parseLocation(s: string): { lat: number; lon: number } | null {
  const t = s.trim();
  const ll = /^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  if (ll) { const lat = Number(ll[1]), lon = Number(ll[2]); if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon }; }
  try { const [lon, lat] = fromMgrs(t.replace(/\s+/g, '').toUpperCase()); if (Number.isFinite(lat)) return { lat, lon }; } catch { /* not MGRS */ }
  return null;
}

export function Maps({ slots, active }: AppProps) {
  const [view, setView] = useState<View>('home');
  const [mode, setMode] = useState<Mode>('pan');
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [data, setData] = useState<MapData | null>(null);
  const [detail, setDetail] = useState('LOADING MAP…');
  const [cursor, setCursor] = useState<{ lat: number; lon: number } | null>(null);
  const [center, setCenter] = useState({ lat: START[1], lon: START[0], zoom: 6 });
  // POIs
  const pois = useJsonFile(GG.pois, sanitisePois);
  const [poiDraft, setPoiDraft] = useState<{ lat: number; lon: number; name: string; notes: string } | null>(null);
  // Routes
  const [routes, setRoutes] = useState<FsEntry[]>([]);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeFile, setRouteFile] = useState<string | null>(null);
  const [elevSrc, setElevSrc] = useState('');
  // Weather
  const [wx, setWx] = useState<WeatherView | null>(null);
  const [wxErr, setWxErr] = useState('');
  const [wxBusy, setWxBusy] = useState(false);
  const [wxLoc, setWxLoc] = useState('');
  const modeRef = useRef(mode); modeRef.current = mode;
  const viewRef = useRef(view); viewRef.current = view;

  // ---- create the map once (kept alive so position and zoom are preserved)
  useEffect(() => {
    if (!holder.current || mapRef.current) return;
    let cancelled = false;
    (async () => {
      const d = await discoverMapData();
      const { style, detail: det } = await buildStyle(d);
      if (cancelled || !holder.current) return;
      setData(d); setDetail(det);
      const map = new maplibregl.Map({ container: holder.current, style, center: START, zoom: 6, maxZoom: 18, attributionControl: { compact: true }, fadeDuration: 0 });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      map.on('load', () => { addOverlays(map); refreshOverlays(); });
      map.on('mousemove', (e) => setCursor({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
      map.on('moveend', () => { const c = map.getCenter(); setCenter({ lat: c.lat, lon: c.lng, zoom: map.getZoom() }); });
      map.on('click', (e) => onMapClick(e.lngLat.lat, e.lngLat.lng));
      map.on('error', (e) => api.log('warn', `map: ${String(e.error?.message ?? e)}`));
      mapRef.current = map;
    })().catch((e) => {
      const msg = String((e as Error)?.message ?? e);
      api.log('error', `map init: ${msg.slice(0, 500)}`);
      setDetail(/webgl/i.test(msg) ? 'MAP DISPLAY UNAVAILABLE – GRAPHICS (WEBGL) NOT SUPPORTED ON THIS PC' : 'MAP FAILED TO LOAD – SEE LOG');
    });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Resize when the map becomes visible again.
  useEffect(() => { if (active && (view === 'explore' || view === 'routes')) setTimeout(() => mapRef.current?.resize(), 30); }, [active, view]);

  // ---- overlays
  const refreshOverlays = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const r = viewRef.current === 'routes' ? route : null;
    const line: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: r && r.vertices.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r.vertices.map((v) => [v.lon, v.lat]) } }] : [] };
    const pts: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: (r?.vertices ?? []).map((v) => ({ type: 'Feature', properties: { name: v.name }, geometry: { type: 'Point', coordinates: [v.lon, v.lat] } })) };
    const pp: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: pois.data.pois.map((p) => ({ type: 'Feature', properties: { name: p.name }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })) };
    (map.getSource('gg-route') as maplibregl.GeoJSONSource | undefined)?.setData(line);
    (map.getSource('gg-route-pts') as maplibregl.GeoJSONSource | undefined)?.setData(pts);
    (map.getSource('gg-pois') as maplibregl.GeoJSONSource | undefined)?.setData(pp);
  }, [route, pois.data]);
  useEffect(() => { refreshOverlays(); }, [refreshOverlays, view]);

  // ---- clicks (handler reads latest state via refs/setters)
  const routeRef = useRef(route); routeRef.current = route;
  const dataRef = useRef(data); dataRef.current = data;
  const onMapClick = (lat: number, lon: number) => {
    if (modeRef.current === 'poi') setPoiDraft({ lat, lon, name: '', notes: '' });
    else if (modeRef.current === 'route' && routeRef.current) {
      const n = routeRef.current.vertices.length + 1;
      const v: Vertex = { lat, lon, name: `WP${n}`, altAmslM: null, groundElevM: null };
      setRoute({ ...routeRef.current, vertices: [...routeRef.current.vertices, v] });
      void groundElevations([{ lat, lon }], dataRef.current).then(({ values, source }) => {
        setElevSrc(source);
        setRoute((r) => r && { ...r, vertices: r.vertices.map((x) => (x === v || (x.lat === lat && x.lon === lon && x.groundElevM === null) ? { ...x, groundElevM: values[0], altAmslM: x.altAmslM ?? values[0] } : x)) });
      });
    }
  };

  // ---- routes I/O
  const loadRoutes = useCallback(async () => {
    try { setRoutes((await api.fs.list(pcPath(GG.routes))).filter((e) => e.ext === 'json')); } catch { setRoutes([]); }
  }, []);
  useEffect(() => { if (active) void loadRoutes(); }, [active, loadRoutes]);
  const newRoute = () => {
    const now = Date.now();
    setRoute({ id: uid(), name: `ROUTE ${routes.length + 1}`, mot: 'walk', speedKmh: MOT_SPEED_KMH.walk, startTime: now, vertices: [], createdAt: now, updatedAt: now, marking: SEC_OFFICIAL });
    setRouteFile(null); setMode('route'); setView('routes');
  };
  const openRoute = async (e: FsEntry) => {
    try {
      const r = sanitiseRoute(JSON.parse((await api.fs.readText(e.path)) ?? ''));
      if (!r) throw new Error('bad route');
      setRoute(r); setRouteFile(e.path); setMode('pan'); setView('routes');
      if (r.vertices.length) mapRef.current?.fitBounds(r.vertices.reduce((b, v) => b.extend([v.lon, v.lat]), new maplibregl.LngLatBounds([r.vertices[0].lon, r.vertices[0].lat], [r.vertices[0].lon, r.vertices[0].lat])), { padding: 80, maxZoom: 14 });
    } catch { useUi.getState().toast('ROUTE FILE DAMAGED', 'error'); }
  };
  const saveRoute = async () => {
    if (!route) return;
    const target = joinPath(pcPath(GG.routes), `${safeFileName(route.name)}.json`);
    if (target !== routeFile && routes.some((r) => r.path === target)) { useUi.getState().toast('A ROUTE WITH THAT NAME EXISTS', 'warn'); return; }
    await api.fs.writeText(target, JSON.stringify({ ...route, updatedAt: Date.now(), marking: SEC_OFFICIAL }, null, 1));
    if (routeFile && routeFile !== target) await api.fs.remove(routeFile).catch(() => {});
    setRouteFile(target); void loadRoutes();
    useUi.getState().toast(`ROUTE SAVED: ${route.name}`, 'info');
  };
  const deleteRoute = async () => {
    if (routeFile) await api.fs.remove(routeFile).catch(() => {});
    setRoute(null); setRouteFile(null); setMode('pan'); void loadRoutes();
  };
  const updV = (i: number, p: Partial<Vertex>) => route && setRoute({ ...route, vertices: route.vertices.map((v, k) => (k === i ? { ...v, ...p } : v)) });

  // ---- POIs
  const savePoi = async () => {
    if (!poiDraft) return;
    const { values } = await groundElevations([poiDraft], data);
    const p: Poi = { id: uid(), name: poiDraft.name.trim() || `POI ${pois.data.pois.length + 1}`, lat: poiDraft.lat, lon: poiDraft.lon, notes: poiDraft.notes, groundElevM: values[0], createdAt: Date.now() };
    pois.save({ version: 1, pois: [...pois.data.pois, p] });
    setPoiDraft(null);
    useUi.getState().toast(`POI RECORDED: ${p.name}`, 'info');
  };

  // ---- weather
  const fetchWeather = async (loc?: { lat: number; lon: number }) => {
    const l = loc ?? (wxLoc ? parseLocation(wxLoc) : { lat: center.lat, lon: center.lon });
    if (!l) { setWxErr('ENTER LAT,LON OR MGRS'); return; }
    setWxBusy(true); setWxErr('');
    try {
      const r = await api.nav.weather(l.lat, l.lon);
      const d = r.data as { current?: Record<string, number>; current_units?: Record<string, string>; hourly?: Record<string, Array<number | string>> };
      setWx({ source: r.source, fetchedAt: r.fetchedAt, lat: r.lat, lon: r.lon, error: r.error, current: d.current ?? {}, units: d.current_units ?? {}, hourly: d.hourly ?? {} });
    } catch (e) { setWxErr(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
    setWxBusy(false);
  };

  // ---------------------------------------------------------------- UI pieces
  const legs = route ? computeLegs(route, declinationAt) : [];
  const decl = declinationAt(center.lat, center.lon);
  const readout = cursor ?? { lat: center.lat, lon: center.lon };
  const toolbar = (
    <div className="map-bar">
      {view === 'explore' && (['pan', 'poi'] as Mode[]).map((m) => <button key={m} className={`btn${mode === m ? ' sel' : ''}`} onClick={() => setMode(m)} data-testid={`mode-${m}`}>{m === 'pan' ? 'PAN' : 'ADD POI'}</button>)}
      {view === 'routes' && route && <button className={`btn${mode === 'route' ? ' sel' : ''}`} onClick={() => setMode(mode === 'route' ? 'pan' : 'route')} data-testid="mode-route">{mode === 'route' ? 'ADDING WAYPOINTS' : 'ADD WAYPOINTS'}</button>}
      <span className="map-readout" data-testid="map-readout">{mgrsOf(readout.lat, readout.lon)} · {fmtLatLon(readout.lat, readout.lon)}</span>
      <span className="grow" />
      <span className="map-detail">{detail}</span>
    </div>
  );

  const routeTable = route && (
    <div className="route-panel" data-testid="route-panel">
      <div className="row">
        <input className="field" style={{ width: '22rem' }} value={route.name} onChange={(e) => setRoute({ ...route, name: e.target.value.slice(0, 60) })} data-testid="route-name" />
        <select className="field" style={{ width: '20rem' }} value={route.mot} onChange={(e) => { const mot = e.target.value as Mot; setRoute({ ...route, mot, speedKmh: MOT_SPEED_KMH[mot] }); }} data-testid="route-mot">
          {(Object.keys(MOT_LABEL) as Mot[]).map((m) => <option key={m} value={m}>{MOT_LABEL[m]}</option>)}
        </select>
        <label className="row">km/h <input className="field" style={{ width: '6rem' }} type="number" min={0.5} max={150} step={0.5} value={route.speedKmh} onChange={(e) => setRoute({ ...route, speedKmh: Math.max(0.5, Number(e.target.value) || 0.5) })} /></label>
        <label className="row">START <input className="field" style={{ width: '7rem' }} value={fmtHhmm(new Date(route.startTime))}
          onChange={(e) => { const m = /^(\d{2})(\d{2})$/.exec(e.target.value); if (m && +m[1] < 24 && +m[2] < 60) { const d = new Date(route.startTime); d.setHours(+m[1], +m[2], 0, 0); setRoute({ ...route, startTime: d.getTime() }); } }} /></label>
        <span className="grow" />
        <button className="btn" disabled={!route.vertices.length} onClick={() => setRoute({ ...route, vertices: route.vertices.slice(0, -1) })}>UNDO WP</button>
        <button className="btn sel" onClick={() => void saveRoute()} data-testid="route-save">SAVE</button>
        <ConfirmButton label="DELETE" confirmLabel="CONFIRM DELETE" onConfirm={() => void deleteRoute()} />
      </div>
      <table className="route-table">
        <thead><tr><th>#</th><th>NAME</th><th>MGRS</th><th>LAT / LON</th><th>GROUND m</th><th>ALT AMSL m</th><th>LEG</th><th>HDG °T</th><th>HDG °M</th><th>MILS M</th><th>ETA</th></tr></thead>
        <tbody>
          {route.vertices.map((v, i) => {
            const l = legs[i];
            return (
              <tr key={i} data-testid="route-row">
                <td>{i + 1}</td>
                <td><input className="field" value={v.name} onChange={(e) => updV(i, { name: e.target.value.slice(0, 20) })} /></td>
                <td>{mgrsOf(v.lat, v.lon)}</td>
                <td>{v.lat.toFixed(5)}, {v.lon.toFixed(5)}</td>
                <td>{v.groundElevM ?? '—'}</td>
                <td><input className="field" style={{ width: '6.5rem' }} type="number" value={v.altAmslM ?? ''} onChange={(e) => updV(i, { altAmslM: e.target.value === '' ? null : Number(e.target.value) })} /></td>
                <td>{i ? fmtDist(l.distanceM) : 'START'}</td>
                <td>{fmtHeading(l.headingTrue)}</td>
                <td>{fmtHeading(l.headingMag)}</td>
                <td>{l.headingMag === null ? '—' : toMils(l.headingMag)}</td>
                <td>{fmtHhmm(new Date(l.eta))} ({fmtHhmmUtc(new Date(l.eta))}Z)</td>
              </tr>
            );
          })}
          {!route.vertices.length && <tr><td colSpan={11} className="c-grey">Press ADD WAYPOINTS, then click the map.</td></tr>}
        </tbody>
      </table>
      {route.vertices.length > 1 && <div className="c-grey small">TOTAL {fmtDist(legs[legs.length - 1].cumulativeM)} · ARRIVE {fmtHhmm(new Date(legs[legs.length - 1].eta))} · {MOT_LABEL[route.mot]} {route.speedKmh} km/h + climb allowance · ELEVATION: {elevSrc || '—'}</div>}
    </div>
  );

  const cur = wx?.current ?? {};
  const age = wx ? Math.round((Date.now() - wx.fetchedAt) / 60000) : 0;
  const weatherMain = (
    <div className="main-body" data-testid="maps-weather">
      <SubHeader back="MAPS" onBack={() => setView('home')} title="Weather" />
      <div className="row">
        <input className="field" style={{ width: '34rem' }} placeholder={`Map centre ${center.lat.toFixed(3)}, ${center.lon.toFixed(3)} – or lat,lon / MGRS`} value={wxLoc} onChange={(e) => setWxLoc(e.target.value)} data-testid="wx-loc" />
        <select className="field" style={{ width: '18rem' }} value="" onChange={(e) => { const p = pois.data.pois.find((x) => x.id === e.target.value); if (p) { setWxLoc(`${p.lat.toFixed(5)},${p.lon.toFixed(5)}`); void fetchWeather(p); } }}>
          <option value="">POI…</option>{pois.data.pois.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="btn sel" onClick={() => void fetchWeather()} disabled={wxBusy} data-testid="wx-fetch">{wxBusy ? 'FETCHING…' : 'GET WEATHER'}</button>
      </div>
      {wxErr && <div className="msg-err" data-testid="wx-err">{wxErr}</div>}
      {wx && (
        <>
          <div className={wx.source === 'live' && age < 60 ? 'wx-banner live' : 'wx-banner stale'} data-testid="wx-source">
            {wx.source === 'live' ? `CURRENT · FETCHED ${fmtHhmmUtc(new Date(wx.fetchedAt))}Z` : `CACHED – ${age >= 60 ? 'STALE' : 'OFFLINE'} · ${age} MIN OLD · ${wx.error ?? ''}`} · {fmtLatLon(wx.lat, wx.lon)}
          </div>
          <div className="wx-grid">
            {[
              ['Conditions', WMO[cur.weather_code] ?? '—'],
              ['Temperature', `${cur.temperature_2m ?? '—'} °C (feels ${cur.apparent_temperature ?? '—'})`],
              ['Wind', cur.wind_speed_10m !== undefined ? `${Math.round(cur.wind_speed_10m)} km/h from ${Math.round(cur.wind_direction_10m)}°T ${cardinal(cur.wind_direction_10m)}` : '—'],
              ['Gusts', cur.wind_gusts_10m !== undefined ? `${Math.round(cur.wind_gusts_10m)} km/h` : '—'],
              ['Visibility', cur.visibility !== undefined ? `${(cur.visibility / 1000).toFixed(1)} km` : '—'],
              ['Humidity', `${cur.relative_humidity_2m ?? '—'} %`],
              ['Dew point', `${cur.dew_point_2m ?? '—'} °C`],
              ['Pressure (MSL)', `${cur.pressure_msl ?? '—'} hPa`],
              ['Cloud cover', `${cur.cloud_cover ?? '—'} %`],
              ['Precipitation', `${cur.precipitation ?? '—'} mm`],
            ].map(([k, v]) => <div key={k} className="wx-cell"><span>{k}</span><b>{v}</b></div>)}
          </div>
          <table className="route-table wx-hourly">
            <thead><tr><th>LOCAL</th><th>TEMP °C</th><th>WIND km/h</th><th>DIR</th><th>GUST</th><th>VIS km</th><th>HUM %</th><th>RAIN %</th><th>CLOUD %</th></tr></thead>
            <tbody>{(wx.hourly.time ?? []).slice(0, 24).map((t, i) => (
              <tr key={String(t)}><td>{String(t).slice(11, 16).replace(':', '')}</td><td>{wx.hourly.temperature_2m?.[i]}</td><td>{wx.hourly.wind_speed_10m?.[i]}</td><td>{cardinal(Number(wx.hourly.wind_direction_10m?.[i] ?? 0))}</td>
                <td>{wx.hourly.wind_gusts_10m?.[i]}</td><td>{wx.hourly.visibility?.[i] !== undefined ? (Number(wx.hourly.visibility[i]) / 1000).toFixed(1) : '—'}</td><td>{wx.hourly.relative_humidity_2m?.[i]}</td><td>{wx.hourly.precipitation_probability?.[i]}</td><td>{wx.hourly.cloud_cover?.[i]}</td></tr>))}</tbody>
          </table>
        </>
      )}
      {!wx && !wxErr && <p className="c-grey">Weather needs internet. When offline, the last fetched report is shown and marked CACHED.</p>}
    </div>
  );

  const showMap = view === 'explore' || view === 'routes';
  const main = (
    <div className="maps-main" data-testid="app-maps">
      <div className="map-area" style={{ visibility: showMap ? 'visible' : 'hidden' }}>
        <SubHeader back="MAPS" onBack={() => { setMode('pan'); setView('home'); }} title={view === 'routes' ? 'Saved Routes' : 'Explore'} right={view === 'routes' ? <button className="btn" onClick={newRoute} data-testid="route-new">NEW ROUTE</button> : undefined} />
        {toolbar}
        <div className={`map-holder${view === 'routes' && route ? ' with-panel' : ''}${mode !== 'pan' ? ' picking' : ''}`} ref={holder} data-testid="map" />
        {view === 'routes' && routeTable}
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
            { id: 'explore', label: 'Explore', icon: <IconMap />, onClick: () => { setMode('pan'); setView('explore'); } },
            { id: 'weather', label: 'Weather', icon: <IconCloud />, onClick: () => { setView('weather'); if (!wx) void fetchWeather(); } },
            { id: 'routes', label: 'Saved routes', icon: <IconRoute />, onClick: () => { setMode('pan'); setView('routes'); } },
          ]} />
          <p className="c-grey small">{detail}</p>
        </div>
      )}
      {view === 'weather' && <div className="over">{weatherMain}</div>}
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
          <tr><th>Zoom</th><td>{center.zoom.toFixed(1)}</td></tr>
        </tbody></table>
        <h3>Saved routes</h3>
        <div className="saved-list" data-testid="routes-list">
          {routes.map((r) => <button key={r.path} className={`linkish saved-item${r.path === routeFile ? ' cur' : ''}`} onClick={() => void openRoute(r)}>{r.name.replace(/\.json$/, '')}</button>)}
          {!routes.length && <span className="c-grey">None</span>}
        </div>
        <h3>POIs</h3>
        <div className="saved-list" data-testid="poi-list">
          {pois.data.pois.map((p) => (
            <div key={p.id} className="saved-item">
              <button className="linkish" onClick={() => { setView('explore'); mapRef.current?.flyTo({ center: [p.lon, p.lat], zoom: Math.max(12, mapRef.current.getZoom()) }); }}>
                <b>{p.name}</b><br /><span className="c-grey">{mgrsOf(p.lat, p.lon)} · {p.groundElevM ?? '—'} m</span>{p.notes && <><br />{p.notes}</>}</button>
              <ConfirmButton className="btn ghost" label="✕" confirmLabel="?" onConfirm={() => pois.save({ version: 1, pois: pois.data.pois.filter((x) => x.id !== p.id) })} />
            </div>
          ))}
          {!pois.data.pois.length && <span className="c-grey">None – use ADD POI in Explore</span>}
        </div>
      </>}
      bottom={<div>
        {view === 'routes' ? 'Routes: ETAs use the selected movement type (walk 5, run 10, camo 1.5, vehicle 40 km/h – editable) plus climb time on foot. Headings: true, magnetic (WMM declination) and NATO mils.'
          : view === 'weather' ? 'Weather source: Open-Meteo. CURRENT = fetched now; CACHED = last saved report (offline or coms killed). Times in local time unless marked Z.'
          : 'Offline maps: GRAYGUSE PC › NAV › maps (*.pmtiles). Terrain: NAV › elevation. Run NAV › maps › BUILD-MAP-PACK.cmd once while online to download the NSW + QLD pack.'}
      </div>}
    />
  );
}
