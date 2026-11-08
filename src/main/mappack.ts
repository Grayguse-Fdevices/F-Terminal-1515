/**
 * Built-in map installer (administrator only) – replaces BUILD-MAP-PACK and the separate Imagery Downloader.
 *  Street map: extracts an area from the latest Protomaps OpenStreetMap build with go-pmtiles (bundled), written to
 *              <target>/GRAYGUSE-MAPS/maps/<AREA>.pmtiles
 *  Terrain:    Terrarium elevation tiles (AWS Terrain Tiles) to <target>/GRAYGUSE-MAPS/elevation/terrarium/{z}/{x}/{y}.png
 * <target> is the F: MAPS drive (terminal), another removable drive or GRAYGUSE PC/NAV. Resumable: re-running skips what
 * exists. F3 (isolation) stops it; run again to resume.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { MAP_AREAS, tileRange, type MapArea } from '../core/mapAreas';

export interface MapPackProgress { phase: 'idle' | 'lookup' | 'map' | 'terrain' | 'done' | 'error' | 'stopped'; detail: string; done: number; total: number; bytes: number }
export interface MapPackJob { area: string; bbox?: [number, number, number, number]; target: string; map: boolean; terrain: boolean; mapMaxZoom: number; terrainMaxZoom: number }

const TERRAIN_URL = process.env.GG_TERRAIN_URL ?? 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const BUILDS_URL = process.env.GG_PROTOMAPS_BUILDS ?? 'https://build-metadata.protomaps.dev/builds.json';

export function mapsFolder(target: string, isPc: boolean) { return isPc ? path.join(target, 'NAV') : path.join(target, 'GRAYGUSE-MAPS'); }

export class MapPackBuilder {
  private proc: ChildProcess | null = null;
  private abort: AbortController | null = null;
  state: MapPackProgress = { phase: 'idle', detail: '', done: 0, total: 0, bytes: 0 };
  constructor(private o: { pmtilesExe: () => string | null; fetch: (url: string, init?: RequestInit) => Promise<Response>; log: (m: string) => void; progress: (p: MapPackProgress) => void; pcRoot: () => string }) {}

  get running() { return !!this.abort; }
  private set(p: Partial<MapPackProgress>) { this.state = { ...this.state, ...p }; this.o.progress(this.state); }

  stop() { this.abort?.abort(); this.proc?.kill(); }

  async run(job: MapPackJob): Promise<MapPackProgress> {
    if (this.abort) throw new Error('MAP INSTALLER ALREADY RUNNING');
    const area: MapArea | undefined = job.bbox ? { id: job.area || 'VIEW', name: 'Current map view', bbox: job.bbox } : MAP_AREAS.find((a) => a.id === job.area);
    if (!area) throw new Error('UNKNOWN AREA');
    const isPc = path.resolve(job.target) === path.resolve(this.o.pcRoot());
    const base = mapsFolder(job.target, isPc);
    this.abort = new AbortController();
    const signal = this.abort.signal;
    this.set({ phase: 'lookup', detail: `PREPARING ${area.name.toUpperCase()}`, done: 0, total: 0, bytes: 0 });
    try {
      if (job.map) await this.extract(area, path.join(base, 'maps'), job.mapMaxZoom, signal);
      if (job.terrain) await this.terrain(area, path.join(base, 'elevation', 'terrarium'), job.terrainMaxZoom, signal);
      this.set({ phase: 'done', detail: `${area.name.toUpperCase()} INSTALLED IN ${base}` });
    } catch (e) {
      this.set(signal.aborted ? { phase: 'stopped', detail: 'STOPPED – RUN AGAIN TO RESUME' } : { phase: 'error', detail: String((e as Error).message ?? e) });
    } finally { this.abort = null; this.proc = null; }
    return this.state;
  }

  private async latestBuild(signal: AbortSignal): Promise<string> {
    if (process.env.GG_PROTOMAPS_URL) return process.env.GG_PROTOMAPS_URL;
    const r = await this.o.fetch(BUILDS_URL, { signal });
    if (!r.ok) throw new Error(`PROTOMAPS BUILD LIST: HTTP ${r.status}`);
    const builds = (await r.json()) as Array<{ key: string }>;
    const key = builds.map((b) => b.key).filter((k) => /^\d{8}\.pmtiles$/.test(k)).sort().pop();
    if (!key) throw new Error('NO PROTOMAPS BUILD FOUND');
    return `https://build.protomaps.com/${key}`;
  }

  private async extract(area: MapArea, dir: string, maxZoom: number, signal: AbortSignal) {
    const exe = this.o.pmtilesExe();
    if (!exe) throw new Error('MAP TOOL (pmtiles) MISSING – REINSTALL GRAYGUSE');
    const url = await this.latestBuild(signal);
    fs.mkdirSync(dir, { recursive: true });
    const out = path.join(dir, `${area.id}.pmtiles`), tmp = `${out}.partial`;
    this.set({ phase: 'map', detail: `STREET MAP ${area.name.toUpperCase()} (ZOOM 0–${maxZoom}) – FROM ${path.basename(url)}`, done: 0, total: 0 });
    const [w, s, e, n] = area.bbox;
    await new Promise<void>((resolve, reject) => {
      const p = spawn(exe, ['extract', url, tmp, `--bbox=${w},${s},${e},${n}`, `--maxzoom=${maxZoom}`, '--download-threads=4'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      this.proc = p;
      let tail = '';
      const sizeTimer = setInterval(() => { try { this.set({ bytes: fs.statSync(tmp).size }); } catch { /* not yet */ } }, 1000);
      p.stderr?.on('data', (d) => { tail = (tail + String(d)).slice(-400); });
      p.stdout?.on('data', (d) => { tail = (tail + String(d)).slice(-400); });
      const end = (err?: Error) => { clearInterval(sizeTimer); signal.removeEventListener('abort', onAbort); if (err) reject(err); else resolve(); };
      const onAbort = () => p.kill();
      signal.addEventListener('abort', onAbort);
      p.on('error', (er) => end(er));
      p.on('exit', (code) => (code === 0 ? end() : end(new Error(signal.aborted ? 'STOPPED' : `STREET MAP FAILED (${code}) ${tail.split('\n').filter(Boolean).pop() ?? ''}`.trim()))));
    });
    fs.renameSync(tmp, out);
    this.o.log(`map pack ${out} (${fs.statSync(out).size} bytes)`);
  }

  private async terrain(area: MapArea, dir: string, maxZoom: number, signal: AbortSignal) {
    const jobs: Array<[number, number, number]> = [];
    for (let z = 0; z <= maxZoom; z++) {
      const r = tileRange(area.bbox, z);
      for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) jobs.push([z, x, y]);
    }
    let done = 0, failed = 0, bytes = 0, i = 0;
    this.set({ phase: 'terrain', detail: `TERRAIN ${area.name.toUpperCase()} (ZOOM 0–${maxZoom})`, done, total: jobs.length, bytes });
    let last = 0;
    const worker = async () => {
      while (i < jobs.length && !signal.aborted) {
        const [z, x, y] = jobs[i++];
        const file = path.join(dir, String(z), String(x), `${y}.png`);
        if (!fs.existsSync(file)) {
          try {
            const r = await this.o.fetch(TERRAIN_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), { signal });
            if (!r.ok) throw new Error(String(r.status));
            const buf = Buffer.from(await r.arrayBuffer());
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(`${file}.part`, buf); fs.renameSync(`${file}.part`, file);
            bytes += buf.length;
          } catch { if (signal.aborted) return; failed++; }
        }
        done++;
        if (Date.now() - last > 500) { last = Date.now(); this.set({ done, bytes }); }
      }
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    if (signal.aborted) throw new Error('STOPPED');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ maxzoom: maxZoom, encoding: 'terrarium' }));
    this.set({ done, bytes, detail: failed ? `TERRAIN DONE – ${failed} TILES FAILED (RUN AGAIN TO RETRY)` : 'TERRAIN DONE' });
  }
}
