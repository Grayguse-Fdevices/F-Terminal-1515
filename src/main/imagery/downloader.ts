/**
 * NSW imagery pack downloader (shared by the standalone downloader and GrayGuse Maps › Map packs).
 *
 * - Source: ArcGIS cached map service (NSW Spatial Services "NSW_Imagery"), Web Mercator tiles.
 * - Output: <outDir>/tiles/{z}/{x}/{y}.jpg|png  (plain files: resumable, portable to Linux, readable by GrayGuse).
 * - Speed: starts fast (32 parallel requests, up to 64); on throttling/errors halves parallelism (at most once per 2 s),
 *   and at one request adds a growing gap ("slow and easy"). Every 300 successes it speeds back up.
 * - Resume: existing tiles are skipped. Update: tiles older than N days are downloaded again.
 * No Electron imports: fetch and file system are plain Node so this is unit-testable.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

export interface AreaLevel { z: number; tiles: number; rows: number[][] }
export interface Area { name: 'REGION' | 'BASE'; detail: string; tiles: number; levels: AreaLevel[] }
export interface AreasDoc { pack: string; version: number; source: string; attribution: string; licence: string; areas: Area[]; coverage: unknown }

export interface ServiceInfo { levelForZ: Map<number, number>; format: string; maxZ: number }
export type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<Response>;

export const DEFAULT_SERVICE = 'https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer';
const WEBMERC_RES0 = 156543.03392804097;
const USER_AGENT = 'GrayGuse-F-Terminal/0.3 (offline map cache, non-commercial)';

export class ServiceError extends Error {}

/** Reads the service description and maps slippy zoom levels to the service's LOD numbers. */
export async function probeService(serviceUrl: string, fetchFn: Fetch, signal?: AbortSignal): Promise<ServiceInfo> {
  let j: { tileInfo?: { rows?: number; cols?: number; format?: string; origin?: { x: number; y: number }; spatialReference?: { wkid?: number; latestWkid?: number }; lods?: Array<{ level: number; resolution: number }> }; spatialReference?: { wkid?: number; latestWkid?: number } };
  try {
    const r = await fetchFn(`${serviceUrl}?f=json`, { signal, headers: { 'user-agent': USER_AGENT } });
    if (!r.ok) throw new ServiceError(`Imagery service answered HTTP ${r.status}`);
    j = await r.json();
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    throw new ServiceError(`Cannot reach the imagery service: ${(e as Error).message}`);
  }
  const ti = j.tileInfo;
  if (!ti?.lods?.length) throw new ServiceError('Imagery service has no tile cache description');
  const sr = ti.spatialReference ?? j.spatialReference ?? {};
  const wkid = sr.latestWkid ?? sr.wkid;
  if (wkid !== 3857 && wkid !== 102100) throw new ServiceError(`Unsupported projection (WKID ${wkid})`);
  if ((ti.rows ?? 256) !== 256 || (ti.cols ?? 256) !== 256) throw new ServiceError('Unsupported tile size');
  if (ti.origin && (Math.abs(ti.origin.x + 20037508.342787) > 1 || Math.abs(ti.origin.y - 20037508.342787) > 1)) throw new ServiceError('Unsupported tiling origin');
  const levelForZ = new Map<number, number>();
  for (let z = 0; z <= 23; z++) {
    const target = WEBMERC_RES0 / 2 ** z;
    const lod = ti.lods.find((l) => Math.abs(l.resolution - target) / target < 0.01);
    if (lod) levelForZ.set(z, lod.level);
  }
  return { levelForZ, format: String(ti.format ?? 'unknown'), maxZ: Math.max(...levelForZ.keys()) };
}

export interface Tile { z: number; x: number; y: number; tries: number }

/** Lazily walks the row spans of the selected areas (never materialises millions of tiles). */
export function* iterateTiles(doc: AreasDoc, areaNames: Array<Area['name']>): Generator<Tile> {
  for (const name of areaNames) {
    const area = doc.areas.find((a) => a.name === name);
    if (!area) continue;
    for (const lvl of area.levels) {
      for (const row of lvl.rows) {
        const y = row[0];
        for (let i = 1; i + 1 < row.length; i += 2) for (let x = row[i]; x <= row[i + 1]; x++) yield { z: lvl.z, x, y, tries: 0 };
      }
    }
  }
}

/** Small test set: 10×10 tiles at z19 and 5×5 at z15 around Casino. */
export function* testTiles(): Generator<Tile> {
  const at = (lat: number, lon: number, z: number) => {
    const n = 2 ** z, r = (lat * Math.PI) / 180;
    return { x: Math.floor(((lon + 180) / 360) * n), y: Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n) };
  };
  for (const [z, size] of [[19, 10], [15, 5]] as const) {
    const c = at(-28.8662, 153.0486, z);
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) yield { z, x: c.x + dx, y: c.y + dy, tries: 0 };
  }
}

export const tilePath = (outDir: string, t: { z: number; x: number; y: number }, ext: string) => path.join(outDir, 'tiles', String(t.z), String(t.x), `${t.y}.${ext}`);

export interface Progress {
  phase: 'probing' | 'running' | 'paused' | 'done' | 'stopped' | 'error';
  total: number; processed: number; downloaded: number; skipped: number; missing: number; failed: number;
  bytes: number; rate: number; parallel: number; delayMs: number; mode: 'FAST' | 'SLOW'; etaSec: number | null; z: number | null; message: string;
}

export interface RunOptions {
  outDir: string;
  doc: AreasDoc;
  areas: Array<Area['name']>;
  fetchFn: Fetch;
  serviceUrl?: string;
  test?: boolean;
  /** Re-download tiles older than this many days (update mode). */
  updateOlderThanDays?: number;
  startParallel?: number;
  maxParallel?: number;
  signal?: AbortSignal;
  onProgress?: (p: Progress) => void;
  log?: (m: string) => void;
  /** Injected for tests. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const THROTTLE = new Set([403, 408, 429, 500, 502, 503, 504, 509]);

export async function runDownload(o: RunOptions): Promise<Progress> {
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const log = o.log ?? (() => {});
  const serviceUrl = o.serviceUrl ?? DEFAULT_SERVICE;
  const maxPar = o.maxParallel ?? 64;
  const p: Progress = { phase: 'probing', total: 0, processed: 0, downloaded: 0, skipped: 0, missing: 0, failed: 0, bytes: 0, rate: 0, parallel: o.startParallel ?? 32, delayMs: 0, mode: 'FAST', etaSec: null, z: null, message: 'Checking imagery service…' };
  const emit = () => o.onProgress?.({ ...p });
  emit();

  await fsp.mkdir(path.join(o.outDir, 'tiles'), { recursive: true });
  let info: ServiceInfo;
  try { info = await probeService(serviceUrl, o.fetchFn, o.signal); }
  catch (e) { p.phase = 'error'; p.message = (e as Error).message; emit(); log(`ERROR ${p.message}`); return p; }
  log(`service ok: format ${info.format}, max zoom ${info.maxZ}`);

  const areaTotal = o.test ? 125 : o.areas.reduce((s, n) => s + (o.doc.areas.find((a) => a.name === n)?.levels.filter((l) => info.levelForZ.has(l.z)).reduce((t, l) => t + l.tiles, 0) ?? 0), 0);
  const skippedLevels = o.test ? [] : o.areas.flatMap((n) => o.doc.areas.find((a) => a.name === n)?.levels.filter((l) => !info.levelForZ.has(l.z)).map((l) => l.z) ?? []);
  if (skippedLevels.length) log(`service has no level for zoom ${skippedLevels.join(', ')} – skipped`);
  p.total = areaTotal;
  await fsp.writeFile(path.join(o.outDir, 'meta.json'), JSON.stringify({
    pack: o.doc.pack, version: o.doc.version, source: o.doc.source, attribution: o.doc.attribution, licence: o.doc.licence,
    serviceUrl, format: info.format, scheme: 'xyz', minzoom: 0, maxzoom: Math.min(19, info.maxZ),
    areas: o.doc.areas.map((a) => ({ name: a.name, detail: a.detail, zooms: a.levels.map((l) => l.z) })), updatedAt: new Date(now()).toISOString(),
  }, null, 1));
  await fsp.writeFile(path.join(o.outDir, 'coverage.json'), JSON.stringify(o.doc.coverage));

  const source = o.test ? testTiles() : iterateTiles(o.doc, o.areas);
  const filtered = function* (): Generator<Tile> { for (const t of source) if (info.levelForZ.has(t.z)) yield t; }();
  const retry: Tile[] = [];
  const cutoff = o.updateOlderThanDays !== undefined ? now() - o.updateOlderThanDays * 86_400_000 : null;
  const madeDirs = new Set<string>();
  const missingLog = fs.createWriteStream(path.join(o.outDir, 'missing.txt'), { flags: 'a' });
  const failedLog = fs.createWriteStream(path.join(o.outDir, 'failed.txt'), { flags: 'a' });

  let streak = 0, consecutiveProblems = 0, pauseUntil = 0, lastSuccess = now(), lastCut = -Infinity;
  const window: Array<[number, number]> = [];
  let lastEmit = 0;
  const inflight = new Set<Promise<void>>();
  let exhausted = false;

  const existing = (t: Tile): boolean => {
    for (const ext of ['jpg', 'png']) {
      const f = tilePath(o.outDir, t, ext);
      try {
        const st = fs.statSync(f);
        if (cutoff === null || st.mtimeMs >= cutoff) return true;
      } catch { /* not there */ }
    }
    return false;
  };

  const problem = (t: Tile, why: string, retryAfterSec: number | null) => {
    streak = 0;
    consecutiveProblems++;
    const before = `${p.parallel}/${p.delayMs}`;
    // One slowdown per 2 s: a burst of failures from requests already in flight counts as one event.
    if (now() - lastCut >= 2000) {
      lastCut = now();
      if (p.parallel > 1) p.parallel = Math.max(1, Math.floor(p.parallel / 2));
      else p.delayMs = Math.min(8000, p.delayMs ? p.delayMs * 2 : 500);
    }
    p.mode = p.delayMs > 0 ? 'SLOW' : 'FAST';
    const wait = retryAfterSec !== null ? retryAfterSec * 1000 : Math.min(60_000, 1000 * consecutiveProblems);
    pauseUntil = Math.max(pauseUntil, now() + wait);
    if (before !== `${p.parallel}/${p.delayMs}`) log(`${why} → parallel ${p.parallel}, delay ${p.delayMs} ms (${p.mode})`);
    if (++t.tries < 8) retry.push(t);
    else { p.failed++; p.processed++; failedLog.write(`${t.z}/${t.x}/${t.y} ${why}\n`); }
  };

  const fetchTile = async (t: Tile) => {
    const level = info.levelForZ.get(t.z)!;
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    o.signal?.addEventListener('abort', onAbort);
    const timer = setTimeout(() => ctl.abort(), 45_000);
    try {
      const r = await o.fetchFn(`${serviceUrl}/tile/${level}/${t.y}/${t.x}`, { signal: ctl.signal, headers: { 'user-agent': USER_AGENT } });
      if (r.status === 200) {
        const ct = (r.headers.get('content-type') ?? '').toLowerCase();
        const buf = Buffer.from(await r.arrayBuffer());
        const isJpg = buf[0] === 0xff && buf[1] === 0xd8, isPng = buf[0] === 0x89 && buf[1] === 0x50;
        if (!isJpg && !isPng) { problem(t, `bad content (${ct || 'unknown'})`, null); return; }
        const ext = isJpg ? 'jpg' : 'png';
        const dir = path.join(o.outDir, 'tiles', String(t.z), String(t.x));
        if (!madeDirs.has(dir)) { await fsp.mkdir(dir, { recursive: true }); madeDirs.add(dir); }
        const f = path.join(dir, `${t.y}.${ext}`);
        await fsp.writeFile(`${f}.part`, buf);
        await fsp.rename(`${f}.part`, f);
        const other = path.join(dir, `${t.y}.${isJpg ? 'png' : 'jpg'}`);
        if (cutoff !== null) await fsp.rm(other, { force: true });
        p.downloaded++; p.processed++; p.bytes += buf.length;
        window.push([now(), 1]);
        streak++; consecutiveProblems = 0; lastSuccess = now();
        if (streak >= 300) {
          streak = 0;
          if (p.delayMs > 0) { p.delayMs = p.delayMs > 250 ? Math.floor(p.delayMs / 2) : 0; }
          else if (p.parallel < maxPar) p.parallel = Math.min(maxPar, Math.ceil(p.parallel * 1.5));
          p.mode = p.delayMs > 0 ? 'SLOW' : 'FAST';
        }
      } else if (r.status === 404) {
        await r.arrayBuffer().catch(() => null);
        p.missing++; p.processed++; missingLog.write(`${t.z}/${t.x}/${t.y}\n`);
        consecutiveProblems = 0; lastSuccess = now(); // the service is answering
      } else if (THROTTLE.has(r.status)) {
        await r.arrayBuffer().catch(() => null);
        const ra = Number(r.headers.get('retry-after'));
        problem(t, `HTTP ${r.status}`, Number.isFinite(ra) && ra > 0 ? Math.min(600, ra) : null);
      } else {
        await r.arrayBuffer().catch(() => null);
        p.failed++; p.processed++; failedLog.write(`${t.z}/${t.x}/${t.y} HTTP ${r.status}\n`);
      }
    } catch (e) {
      if (o.signal?.aborted) { retry.push(t); return; }
      problem(t, `network: ${(e as Error).name === 'AbortError' ? 'timeout' : (e as Error).message}`, null);
    } finally {
      clearTimeout(timer);
      o.signal?.removeEventListener('abort', onAbort);
    }
  };

  /** Next tile to fetch; 'busy' after checking a batch of already-present tiles (keeps progress responsive). */
  const next = (): Tile | null | 'busy' => {
    if (retry.length) return retry.shift()!;
    if (exhausted) return null;
    for (let checked = 0; checked < 5000; checked++) {
      const r = filtered.next();
      if (r.done) { exhausted = true; return null; }
      const t = r.value;
      if (existing(t)) { p.skipped++; p.processed++; continue; }
      return t;
    }
    lastSuccess = now();
    return 'busy';
  };

  p.phase = 'running';
  p.message = o.test ? 'Test download (125 tiles around Casino)…' : 'Downloading…';
  emit();
  try {
    while (!o.signal?.aborted) {
      const t0 = now();
      if (pauseUntil > t0) { await sleep(Math.min(1000, pauseUntil - t0)); }
      else {
        while (inflight.size < p.parallel && pauseUntil <= now()) {
          const t = next();
          if (!t || t === 'busy') break;
          p.z = t.z;
          const pr = fetchTile(t).finally(() => inflight.delete(pr));
          inflight.add(pr);
          if (p.delayMs > 0) { await sleep(p.delayMs); break; }
        }
        if (!inflight.size && exhausted && !retry.length) break;
        if (inflight.size) {
          // Real-time heartbeat (not the injectable clock) so progress updates while requests are in flight.
          let h: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([...inflight, new Promise<void>((r) => { h = setTimeout(r, 1000); })]);
          clearTimeout(h);
        }
        else if (retry.length && pauseUntil <= now()) continue;
      }
      if ((now() - lastSuccess > 15 * 60_000 && p.downloaded + p.skipped + p.missing === 0) || now() - lastSuccess > 30 * 60_000) {
        p.phase = 'error'; p.message = 'Imagery service not responding – stopped. Start again later to resume.'; log(p.message);
        break;
      }
      const tn = now();
      while (window.length && window[0][0] < tn - 15_000) window.shift();
      p.rate = window.length / 15;
      p.etaSec = p.rate > 0 ? Math.round((p.total - p.processed) / p.rate) : null;
      if (tn - lastEmit > 500) { lastEmit = tn; emit(); }
    }
    await Promise.allSettled([...inflight]);
  } finally {
    missingLog.end(); failedLog.end();
  }
  if (p.phase === 'running') {
    p.phase = o.signal?.aborted ? 'stopped' : 'done';
    p.message = p.phase === 'done'
      ? `Finished: ${p.downloaded.toLocaleString()} downloaded, ${p.skipped.toLocaleString()} already present, ${p.missing.toLocaleString()} not available, ${p.failed.toLocaleString()} failed.`
      : 'Stopped. Start again to resume where it left off.';
  }
  p.etaSec = null;
  log(`${p.phase}: ${p.message}`);
  emit();
  return p;
}
