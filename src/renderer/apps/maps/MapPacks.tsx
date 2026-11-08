/**
 * Maps › Map packs. Everyone sees what is installed. The administrator also gets the built-in map installer:
 * street map + terrain for an area, and the NSW aerial imagery – saved to the F: MAPS drive (terminal), another
 * removable drive, or GRAYGUSE PC. Packs prepared on another GrayGuse are used by plugging that drive in.
 */
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { SubHeader } from '../../components/ui';
import { tileCount } from '../../../core/mapAreas';
import type { ImageryInfo, ImageryProgress, MapPackProgress } from '../../../core/ipcContract';
import type { MapData } from '../mapEngine';

const fmtB = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${(b / 1e6).toFixed(1)} MB`);
const join = (dir: string, ...p: string[]) => [dir.replace(/[\\/]+$/, ''), ...p].join(dir.includes('\\') ? '\\' : '/');

export function MapPacks(p: { onBack: () => void; imagery: ImageryInfo | null; setImagery: (i: ImageryInfo) => void; prog: ImageryProgress | null; data: MapData | null; viewBbox: () => [number, number, number, number] | null }) {
  const session = useUi((s) => s.session);
  const toast = useUi((s) => s.toast);
  const isAdmin = !!session?.rights.includes('*');
  const [targets, setTargets] = useState<Awaited<ReturnType<typeof api.maps.packTargets>> | null>(null);
  const [target, setTarget] = useState('');
  const [area, setArea] = useState('NSW-QLD');
  const [mapZ, setMapZ] = useState(15);
  const [demZ, setDemZ] = useState(11);
  const [doMap, setDoMap] = useState(true);
  const [doDem, setDoDem] = useState(true);
  const [pack, setPack] = useState<MapPackProgress | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    void api.maps.packTargets().then((t) => { setTargets(t); setTarget((x) => x || t.preferred); }).catch(() => setTargets(null));
    void api.maps.packState().then(setPack).catch(() => {});
    return api.maps.onPackProgress(setPack);
  }, [isAdmin]);
  const running = !!pack && ['lookup', 'map', 'terrain'].includes(pack.phase);
  const areaDef = targets?.areas.find((a) => a.id === area);
  const bbox = area === 'VIEW' ? p.viewBbox() : areaDef?.bbox ?? null;
  const tiles = bbox ? tileCount(bbox, demZ) : 0;
  const tgt = targets?.targets.find((t) => t.path === target);
  const err = (e: unknown) => toast(String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'warn', 6000);

  const run = () => {
    if (!bbox || !target) return;
    void api.maps.packRun({ area: area === 'VIEW' ? 'VIEW' : area, bbox: area === 'VIEW' ? bbox : undefined, target, map: doMap, terrain: doDem, mapMaxZoom: mapZ, terrainMaxZoom: demZ })
      .then((r) => toast(r.detail, r.phase === 'done' ? 'info' : 'warn', 6000)).catch(err);
  };
  const imageryTo = async () => {
    if (!tgt) return;
    p.setImagery(await api.maps.setImageryDir(tgt.pc ? join(tgt.path, 'NAV', 'NSW-IMAGERY') : join(tgt.path, 'GRAYGUSE-MAPS', 'NSW-IMAGERY')));
  };
  const img = p.imagery, prog = p.prog;

  return (
    <div className="main-body" data-testid="maps-packs">
      <SubHeader back="MAPS" onBack={p.onBack} title="Map packs" />
      <h3>Installed</h3>
      <ul data-testid="packs-installed">
        <li>Street map: {p.data?.packs.length ? p.data.packs.map((x) => x.name).join(', ') : 'NONE – built-in low-detail map only'}</li>
        <li>Terrain: {p.data?.dem ? `zoom 0–${p.data.dem.maxzoom}` : 'NONE (elevations online when available)'}</li>
        <li data-testid="img-status">NSW imagery: {!img?.configured && !img?.present ? 'NONE' : img?.present ? `FOUND · updated ${img.updatedAt?.slice(0, 10) ?? 'unknown'} · ${img.dir}` : `NO TILES YET · ${img?.dir}`}</li>
      </ul>
      <p className="small">Maps are read from GRAYGUSE PC and from the GRAYGUSE-MAPS folder of any inserted drive (the F: MAPS drive on the terminal). Re-open Maps after inserting a drive.</p>

      {!isAdmin ? <p className="tag amber" data-testid="packs-admin-only">MAP DOWNLOADS ARE MADE BY THE ADMINISTRATOR</p> : (
        <>
          <h3>Map installer (administrator)</h3>
          <div className="sys-grid">
            <span>Save to</span>
            <select className="field" value={target} onChange={(e) => setTarget(e.target.value)} data-testid="pack-target">
              {targets?.targets.map((t) => <option key={t.path} value={t.path}>{t.label}</option>)}
            </select>
            <span>Area</span>
            <select className="field" value={area} onChange={(e) => setArea(e.target.value)} data-testid="pack-area">
              {targets?.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              <option value="VIEW">Current map view (Explore)</option>
            </select>
            <span>Street map</span>
            <div className="row"><label><input type="checkbox" checked={doMap} onChange={(e) => setDoMap(e.target.checked)} /> include, detail to zoom</label>
              <select className="field" style={{ width: '6rem' }} value={mapZ} onChange={(e) => setMapZ(Number(e.target.value))}>{[12, 13, 14, 15].map((z) => <option key={z}>{z}</option>)}</select></div>
            <span>Terrain</span>
            <div className="row"><label><input type="checkbox" checked={doDem} onChange={(e) => setDoDem(e.target.checked)} /> include, detail to zoom</label>
              <select className="field" style={{ width: '6rem' }} value={demZ} onChange={(e) => setDemZ(Number(e.target.value))}>{[9, 10, 11, 12].map((z) => <option key={z}>{z}</option>)}</select>
              <span className="small">{tiles.toLocaleString()} terrain tiles</span></div>
          </div>
          {tgt?.pc && area !== 'VIEW' && <p className="c-red small">GRAYGUSE PC has little space on the terminal – use the F: MAPS drive for whole states.</p>}
          <div className="row">
            <button className="btn sel" disabled={running || !bbox || (!doMap && !doDem)} onClick={run} data-testid="pack-run">DOWNLOAD / RESUME</button>
            <button className="btn" disabled={!running} onClick={() => void api.maps.packStop()} data-testid="pack-stop">STOP</button>
          </div>
          {pack && pack.phase !== 'idle' && (
            <div className="img-prog" data-testid="pack-progress">
              <div className="bar"><i style={{ width: `${pack.total ? (pack.done / pack.total) * 100 : running ? 50 : 100}%` }} /></div>
              <span>{pack.detail}{pack.total ? ` · ${pack.done.toLocaleString()} / ${pack.total.toLocaleString()}` : ''}{pack.bytes ? ` · ${fmtB(pack.bytes)}` : ''}</span>
            </div>
          )}

          <h3>NSW aerial imagery (administrator)</h3>
          <div className="row">
            <button className="btn" disabled={!tgt} onClick={() => void imageryTo()} data-testid="img-to-target">USE “SAVE TO” DRIVE FOR IMAGERY</button>
            <span className="small" data-testid="img-dir">{img?.dir || 'NO FOLDER SET'}</span>
          </div>
          <ul className="small">{img?.areas.map((a) => <li key={a.name}>{a.name === 'REGION' ? 'High detail (Grafton → border)' : 'Base (NSW, 250 km inland)'} · {a.detail} · {a.tiles.toLocaleString()} tiles</li>)}</ul>
          <div className="row">
            <button className="btn" disabled={!img?.configured || prog?.phase === 'running'} onClick={() => void api.maps.imageryDownload({ areas: ['REGION', 'BASE'], test: true, update: false }).catch(err)}>TEST</button>
            <button className="btn sel" disabled={!img?.configured || prog?.phase === 'running'} data-testid="img-download" onClick={() => void api.maps.imageryDownload({ areas: ['REGION', 'BASE'], test: false, update: false }).then(async () => p.setImagery(await api.maps.imagery())).catch(err)}>DOWNLOAD / RESUME</button>
            <button className="btn" disabled={!img?.configured || prog?.phase === 'running'} onClick={() => void api.maps.imageryDownload({ areas: ['REGION', 'BASE'], test: false, update: true }).catch(err)}>UPDATE (&gt;180 DAYS)</button>
            <button className="btn" disabled={prog?.phase !== 'running'} onClick={() => void api.maps.imageryStop()}>STOP</button>
          </div>
          {prog && (
            <div className="img-prog" data-testid="img-progress">
              <div className="bar"><i style={{ width: `${prog.total ? (prog.processed / prog.total) * 100 : 0}%` }} /></div>
              <span>{prog.message} · {prog.processed.toLocaleString()} / {prog.total.toLocaleString()} · {fmtB(prog.bytes)} · {prog.rate.toFixed(1)} tiles/s · {prog.mode} {prog.parallel}×</span>
            </div>
          )}
          <p className="small">Downloads need internet and can take many hours (imagery 55–110 GB, needs a 128 GB drive). F3 stops them; press DOWNLOAD / RESUME later to continue. A Windows PC with the GrayGuse Windows Test Environment can prepare the same drive faster.</p>
        </>
      )}
      <p className="small c-grey">Imagery: {img?.attribution ?? '© State of New South Wales (Spatial Services)'} · CC BY 4.0. Street map © OpenStreetMap contributors (ODbL), Protomaps. Terrain: AWS Terrain Tiles / Mapzen.</p>
    </div>
  );
}
