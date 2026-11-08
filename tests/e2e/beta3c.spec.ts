import { test, expect } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, fpress, openApp, ready, tempEnv } from './helpers';
import { png, terrain } from './fixtures';

test.describe.configure({ timeout: 180_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;

test('Maps: GR grid + rulers, compass, click = POI, route stops/leg speed via right-click, totals, imperial, imagery pack', async () => {
  const e = tempEnv();
  terrain(e.pcDir, 120);
  // Fake ArcGIS imagery service for the pack manager TEST download
  const tile = png(256, 256, (x, y) => [40 + (x % 32), 90 + (y % 32), 40]);
  const srv = http.createServer((req, res) => {
    if (req.url!.includes('?f=json')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ tileInfo: { rows: 256, cols: 256, format: 'PNG', origin: { x: -20037508.342787, y: 20037508.342787 }, spatialReference: { wkid: 102100, latestWkid: 3857 }, lods: Array.from({ length: 21 }, (_, l) => ({ level: l, resolution: 156543.03392804097 / 2 ** l })) } })); return; }
    res.writeHead(200, { 'content-type': 'image/png' }); res.end(tile);
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  process.env.GG_IMAGERY_SERVICE = `http://127.0.0.1:${(srv.address() as { port: number }).port}/MapServer`;
  const { app, page } = await ready(e);
  delete process.env.GG_IMAGERY_SERVICE;
  await fpress(app, 'F2');
  await openApp(page, 'maps');
  await expect(page.getByTestId('box-explore')).toContainText('Explore and POIs');
  await expect(page.getByTestId('box-routes')).toContainText('Routes');

  // Imagery pack: set folder, TEST download (125 tiles around Casino) through the shared engine
  await page.getByTestId('open-packs').click();
  // 26.1.1: the administrator sends imagery to a chosen drive (here the test "SD card")
  await page.getByTestId('pack-target').selectOption(e.extraRoot);
  await page.getByTestId('img-to-target').click();
  const imgDir = path.join(e.extraRoot, 'GRAYGUSE-MAPS', 'NSW-IMAGERY');
  await expect(page.getByTestId('img-dir')).toContainText('NSW-IMAGERY');
  await expect(page.getByTestId('img-status')).toContainText('NO TILES');
  await activeLayer(page).getByRole('button', { name: 'TEST' }).click();
  await expect(page.getByTestId('img-progress')).toContainText('Finished', { timeout: 60_000 });
  expect(fs.readdirSync(path.join(imgDir, 'tiles', '19'), { recursive: true }).filter((f) => String(f).endsWith('.png'))).toHaveLength(100);
  srv.close();
  await activeLayer(page).getByTestId('subback').filter({ visible: true }).click();

  // Explore: grid rulers drawn, compass shown, a plain click records a POI
  await page.getByTestId('box-explore').click();
  const map = page.getByTestId('map');
  await expect(map.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => page.getByTestId('grid-canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, 30).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 180) n++; return n;
  })).toBeGreaterThan(20);
  await expect(page.getByTestId('compass')).toContainText('000°');
  await expect(page.getByTestId('grid-toggle')).toHaveText('GRID: GR');
  await page.getByTestId('grid-toggle').click();
  await expect(page.getByTestId('grid-toggle')).toHaveText('GRID: LAT/LONG');
  await page.getByTestId('grid-toggle').click();
  await expect(page.getByTestId('grid-toggle')).toHaveText('GRID: OFF');
  await page.getByTestId('grid-toggle').click();
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByTestId('poi-name').fill('LZ EAGLE');
  await page.getByTestId('poi-save').click();
  await expect(page.getByTestId('poi-list')).toContainText('LZ EAGLE');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'b3-maps-explore.png') });

  // Routes: three waypoints, right-click waypoint → stop 15 min; right-click leg → 2 km/h
  await activeLayer(page).getByTestId('subback').filter({ visible: true }).click();
  await page.getByTestId('box-routes').click();
  await page.getByTestId('route-new').click();
  // Measure the map on this screen (the Routes toolbar differs from Explore's), once its canvas has
  // caught up with the panel size (the route table shrinks the map).
  await expect.poll(() => map.evaluate((el) => {
    const c = el.querySelector('canvas.maplibregl-canvas') as HTMLCanvasElement | null;
    return !!c && Math.abs(c.clientHeight - el.clientHeight) < 2 && Math.abs(c.clientWidth - el.clientWidth) < 2;
  }), { timeout: 15_000 }).toBe(true);
  const rb = (await map.boundingBox())!;
  const pts = [[0.25, 0.3], [0.55, 0.4], [0.75, 0.55]].map(([fx, fy]) => [rb.x + rb.width * fx, rb.y + rb.height * fy]);
  for (const [x, y] of pts) await page.mouse.click(x, y);
  await expect(page.getByTestId('route-row')).toHaveCount(3);
  await page.getByTestId('mode-route').click(); // stop adding
  let mb = (await map.boundingBox())!; // map shrinks when the table opens – recompute positions
  // MapLibre keeps the centre and zoom when the container shrinks, so points shift by the change in centre position.
  const scale = (p: number[]) => [p[0] - (rb.x + rb.width / 2) + (mb.x + mb.width / 2), p[1] - (rb.y + rb.height / 2) + (mb.y + mb.height / 2)];
  // Software GL under load can take a moment to settle after the resize: retry the right-click until the menu opens.
  await expect(async () => {
    mb = (await map.boundingBox())!;
    const [x2, y2] = scale(pts[1]);
    await page.mouse.click(x2, y2, { button: 'right' });
    await expect(page.getByTestId('map-ctx')).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  await page.getByTestId('ctx-stop').fill('15');
  await page.getByTestId('ctx-ok').click();
  await expect(page.getByTestId('stop-1')).toHaveValue('15');
  const [x2, y2] = scale(pts[1]), [x3, y3] = scale(pts[2]);
  await expect(async () => {
    await page.mouse.click((x2 + x3) / 2, (y2 + y3) / 2, { button: 'right' });
    await expect(page.getByTestId('ctx-speed')).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  await page.getByTestId('ctx-speed').fill('2');
  await page.getByTestId('ctx-ok').click();
  await expect(page.getByTestId('route-totals')).toContainText('DURATION');
  await expect(page.getByTestId('route-totals')).toContainText('stops 0h 15m');
  await expect(page.getByTestId('route-totals')).toContainText('GAIN');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'b3-maps-route.png') });
  await page.getByTestId('route-name').fill('RECON');
  await page.getByTestId('route-save').click();
  const routeFile = path.join(e.pcDir, 'NAV', 'routes', 'RECON.json');
  await expect.poll(() => fs.existsSync(routeFile)).toBe(true);
  const saved = JSON.parse(fs.readFileSync(routeFile, 'utf8'));
  expect(saved.vertices[1].stopMin).toBe(15);
  expect(saved.vertices[2].legSpeedKmh).toBe(2);

  // Imperial units from SysFunc
  await openApp(page, 'sysfunc');
  await activeLayer(page).getByTestId('sys-sec-units').click();
  await page.getByTestId('units-imperial').click();
  await openApp(page, 'maps');
  await expect(page.getByTestId('route-totals')).toContainText(' mi');
  await expect(page.getByTestId('poi-list')).toContainText(' ft');
  await app.close();
});
