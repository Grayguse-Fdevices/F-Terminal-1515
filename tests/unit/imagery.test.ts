import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { iterateTiles, probeService, runDownload, tilePath, type AreasDoc, type Fetch, type Progress } from '../../src/main/imagery/downloader';

const SVC = 'https://example.test/arcgis/rest/services/public/NSW_Imagery/MapServer';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const serviceJson = (opts: { wkid?: number; maxLevel?: number } = {}) => ({
  tileInfo: {
    rows: 256, cols: 256, format: 'MIXED', origin: { x: -20037508.342787, y: 20037508.342787 },
    spatialReference: { wkid: opts.wkid ?? 102100, latestWkid: opts.wkid === undefined ? 3857 : opts.wkid },
    lods: Array.from({ length: (opts.maxLevel ?? 20) + 1 }, (_, l) => ({ level: l, resolution: 156543.03392804097 / 2 ** l })),
  },
});
const doc: AreasDoc = {
  pack: 'nsw-imagery', version: 1, source: 's', attribution: '© test', licence: 'CC BY 4.0', coverage: {},
  areas: [
    { name: 'REGION', detail: '0.25 m', tiles: 6, levels: [{ z: 19, tiles: 6, rows: [[100, 10, 12], [101, 10, 11, 20, 20]] }] },
    { name: 'BASE', detail: '4 m', tiles: 2, levels: [{ z: 15, tiles: 2, rows: [[7, 3, 4]] }] },
  ],
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gg-img-'));
/** Fake clock: sleep advances virtual time instantly. */
const clock = () => { let t = Date.now(); return { now: () => t, sleep: async (ms: number) => { t += ms; await Promise.resolve(); } }; };

function server(handler: (level: number, y: number, x: number, n: number) => { status: number; body?: Buffer; headers?: Record<string, string> }) {
  let n = 0;
  const calls: string[] = [];
  const f: Fetch = async (url) => {
    if (url.endsWith('?f=json')) return new Response(JSON.stringify(serviceJson()), { status: 200, headers: { 'content-type': 'application/json' } });
    const m = /\/tile\/(\d+)\/(\d+)\/(\d+)$/.exec(url)!;
    calls.push(url);
    const r = handler(+m[1], +m[2], +m[3], n++);
    return new Response(r.body ? new Uint8Array(r.body) : null, { status: r.status, headers: r.headers });
  };
  return { f, calls };
}

describe('imagery downloader', () => {
  it('maps zoom levels from the service description and rejects other projections', async () => {
    const info = await probeService(SVC, async () => new Response(JSON.stringify(serviceJson({ maxLevel: 19 }))));
    expect(info.levelForZ.get(19)).toBe(19);
    expect(info.maxZ).toBe(19);
    await expect(probeService(SVC, async () => new Response(JSON.stringify(serviceJson({ wkid: 4326 }))))).rejects.toThrow('Unsupported projection');
    await expect(probeService(SVC, async () => { throw new Error('offline'); })).rejects.toThrow('Cannot reach');
  });

  it('iterates spans lazily and exactly', () => {
    expect([...iterateTiles(doc, ['REGION'])].map((t) => `${t.z}/${t.x}/${t.y}`)).toEqual(['19/10/100', '19/11/100', '19/12/100', '19/10/101', '19/11/101', '19/20/101']);
  });

  it('downloads everything, writes metadata, resumes and updates', async () => {
    const dir = tmp();
    const s = server((l, y, x) => ({ status: 200, body: x === 20 ? PNG : JPEG, headers: { 'content-type': x === 20 ? 'image/png' : 'image/jpeg' } }));
    const c = clock();
    const r = await runDownload({ outDir: dir, doc, areas: ['REGION', 'BASE'], fetchFn: s.f, serviceUrl: SVC, ...c });
    expect(r).toMatchObject({ phase: 'done', total: 8, downloaded: 8, skipped: 0, failed: 0 });
    expect(s.calls[0]).toBe(`${SVC}/tile/19/100/10`); // ArcGIS order: level/row/col
    expect(fs.existsSync(tilePath(dir, { z: 19, x: 20, y: 101 }, 'png'))).toBe(true);
    expect(fs.readFileSync(tilePath(dir, { z: 15, x: 3, y: 7 }, 'jpg'))).toEqual(JPEG);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    expect(meta).toMatchObject({ attribution: '© test', scheme: 'xyz', maxzoom: 19 });
    expect(fs.readdirSync(path.join(dir, 'tiles', '19', '10')).filter((f) => f.endsWith('.part'))).toEqual([]);

    const again = await runDownload({ outDir: dir, doc, areas: ['REGION', 'BASE'], fetchFn: s.f, serviceUrl: SVC, ...c });
    expect(again).toMatchObject({ phase: 'done', downloaded: 0, skipped: 8 });

    const old = tilePath(dir, { z: 19, x: 10, y: 100 }, 'jpg');
    const past = new Date(Date.now() - 400 * 86_400_000);
    fs.utimesSync(old, past, past);
    const upd = await runDownload({ outDir: dir, doc, areas: ['REGION'], fetchFn: s.f, serviceUrl: SVC, updateOlderThanDays: 180, ...c });
    expect(upd).toMatchObject({ downloaded: 1, skipped: 5 });
  });

  it('records missing tiles and retries bad content before failing', async () => {
    const dir = tmp();
    const s = server((l, y, x) => (x === 11 ? { status: 404 } : x === 12 ? { status: 200, body: Buffer.from('<html>error</html>'), headers: { 'content-type': 'text/html' } } : { status: 200, body: JPEG }));
    const r = await runDownload({ outDir: dir, doc, areas: ['REGION'], fetchFn: s.f, serviceUrl: SVC, startParallel: 4, ...clock() });
    expect(r).toMatchObject({ phase: 'done', missing: 2, failed: 1, downloaded: 3 });
    expect(fs.readFileSync(path.join(dir, 'missing.txt'), 'utf8').trim().split('\n').sort()).toEqual(['19/11/100', '19/11/101']);
    expect(fs.readFileSync(path.join(dir, 'failed.txt'), 'utf8')).toContain('19/12/100 bad content (text/html)');
    expect(s.calls.filter((u) => u.endsWith('/100/12'))).toHaveLength(8);
  });

  it('falls back from fast to slow under throttling, honours Retry-After, and still completes', async () => {
    const dir = tmp();
    const states: Progress[] = [];
    const s = server((l, y, x, n) => (n < 30 ? { status: 429, headers: { 'retry-after': '2' } } : { status: 200, body: JPEG }));
    const r = await runDownload({ outDir: dir, doc, areas: ['REGION', 'BASE'], fetchFn: s.f, serviceUrl: SVC, startParallel: 8, onProgress: (p) => states.push(p), ...clock() });
    expect(r).toMatchObject({ phase: 'done', downloaded: 8, failed: 0 });
    expect(states.some((p) => p.mode === 'SLOW' && p.parallel === 1 && p.delayMs >= 500)).toBe(true);
    // The first burst (8 in-flight failures) cut parallelism once, not eight times.
    expect(states.find((p) => p.parallel < 8)?.parallel).toBe(4);
  });

  it('speeds back up after a run of successes', async () => {
    const big: AreasDoc = { ...doc, areas: [{ name: 'BASE', detail: '4 m', tiles: 900, levels: [{ z: 15, tiles: 900, rows: Array.from({ length: 30 }, (_, i) => [i, 0, 29]) }] }] };
    const states: Progress[] = [];
    const s = server((l, y, x, n) => (n < 2 ? { status: 503 } : { status: 200, body: JPEG }));
    const r = await runDownload({ outDir: tmp(), doc: big, areas: ['BASE'], fetchFn: s.f, serviceUrl: SVC, startParallel: 2, onProgress: (p) => states.push(p), ...clock() });
    expect(r.phase).toBe('done');
    expect(r.parallel).toBeGreaterThan(1);
  });

  it('stops cleanly when aborted and reports a clear error when the service is unreachable', async () => {
    const ctl = new AbortController();
    ctl.abort();
    const s = server(() => ({ status: 200, body: JPEG }));
    const stopped = await runDownload({ outDir: tmp(), doc, areas: ['REGION'], fetchFn: s.f, serviceUrl: SVC, signal: ctl.signal, ...clock() });
    expect(stopped.phase).toBe('stopped');
    const down = await runDownload({ outDir: tmp(), doc, areas: ['REGION'], fetchFn: async () => { throw new Error('ENOTFOUND'); }, serviceUrl: SVC, ...clock() });
    expect(down).toMatchObject({ phase: 'error' });
    expect(down.message).toContain('Cannot reach the imagery service');
  });

  it('the shipped area file has the expected tile counts', () => {
    const real = JSON.parse(fs.readFileSync('tools/nsw-imagery/nsw-areas.json', 'utf8')) as AreasDoc;
    const region = real.areas.find((a) => a.name === 'REGION')!;
    const base = real.areas.find((a) => a.name === 'BASE')!;
    expect(region.levels.map((l) => l.z)).toEqual([16, 17, 18, 19]);
    expect(base.levels.map((l) => l.z)).toEqual(Array.from({ length: 16 }, (_, i) => i));
    let n = 0; for (const _ of iterateTiles(real, ['BASE'])) n++;
    expect(n).toBe(base.tiles);
    expect(region.tiles + base.tiles).toBe(3_700_864);
  });
});
