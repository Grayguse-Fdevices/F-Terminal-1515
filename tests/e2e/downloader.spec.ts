import { test, expect, _electron as electron } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);

test('standalone imagery downloader: TEST downloads 125 tiles through throttling', async () => {
  test.setTimeout(120_000);
  let n = 0;
  const srv = http.createServer((req, res) => {
    if (req.url!.includes('?f=json')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ tileInfo: { rows: 256, cols: 256, format: 'JPEG', origin: { x: -20037508.342787, y: 20037508.342787 }, spatialReference: { wkid: 102100, latestWkid: 3857 }, lods: Array.from({ length: 21 }, (_, l) => ({ level: l, resolution: 156543.03392804097 / 2 ** l })) } }));
      return;
    }
    if (n++ < 6) { res.writeHead(503, { 'retry-after': '1' }); res.end(); return; }
    res.writeHead(200, { 'content-type': 'image/jpeg' }); res.end(JPEG);
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const port = (srv.address() as { port: number }).port;
  const folder = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gg-dl-')), 'nsw-imagery');
  const env = { ...process.env, GG_IMAGERY_SERVICE: `http://127.0.0.1:${port}/arcgis/rest/services/public/NSW_Imagery/MapServer`, GG_IMAGERY_FOLDER: folder } as Record<string, string>;
  delete env.NODE_OPTIONS;
  const app = await electron.launch({ args: ['dist/downloader/main.js', '--no-sandbox'], env });
  const page = await app.firstWindow();
  await expect(page.locator('#folder')).toHaveValue(folder);
  await expect(page.locator('#areas')).toContainText('3,374,993');
  await page.locator('#test').click();
  await expect(page.locator('#msg')).toContainText('TEST OK', { timeout: 60_000 });
  await expect(page.locator('#log')).toContainText('HTTP 503 → parallel 16');
  const files = fs.readdirSync(path.join(folder, 'tiles', '19'), { recursive: true }).filter((f) => String(f).endsWith('.jpg'));
  expect(files).toHaveLength(100);
  expect(JSON.parse(fs.readFileSync(path.join(folder, 'meta.json'), 'utf8')).attribution).toContain('State of New South Wales');
  if (process.env.GRAYGUSE_SHOTS) await page.screenshot({ path: path.join(process.env.GRAYGUSE_SHOTS, 'downloader.png') });
  await app.close();
  srv.close();
});
