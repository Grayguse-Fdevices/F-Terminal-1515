import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { activeLayer, openApp, ready, tempEnv } from './helpers';
import { png } from './fixtures';

test.describe.configure({ timeout: 180_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;
const shot = async (page: Page, n: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); };

test('UAV connect placeholder and single-column medical forms', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e);
  await openApp(page, 'uav');
  await expect(page.getByTestId('uav-connect')).toBeVisible();
  await page.getByTestId('uav-connect').click();
  await expect(page.getByTestId('uav-status')).toContainText(/LINK:\s*NOT CONNECTED/);
  await expect(page.getByTestId('uav-status')).toContainText(/WARNING:\s*PLACEHOLDER INFO/);
  await expect(page.locator('.app-layer[data-active="true"]').filter({ hasText: 'kt' }).first()).toBeVisible();
  await expect(page.locator('.app-layer[data-active="true"]').filter({ hasText: 'hPa' }).first()).toBeVisible();
  await shot(page, 'uav-connect');
  await app.close();
});

test('Image Analyse: removable media import, edit-first queue, annotations with Shift chains', async () => {
  const e = tempEnv();
  fs.writeFileSync(path.join(e.extraRoot, 'IMG_A.png'), png(200, 100, (x, y) => [x, y * 2, 90]));
  fs.writeFileSync(path.join(e.extraRoot, 'IMG_B.png'), png(80, 60, (x) => [200, x * 3, 30]));
  fs.writeFileSync(path.join(e.extraRoot, 'IMG_C.png'), png(50, 50, () => [10, 10, 10]));
  const { app, page } = await ready(e);
  await openApp(page, 'image');
  await page.getByTestId('box-import').click();
  await expect(page.getByTestId('media-SDCARD')).toBeVisible();

  // Edit first: queue of 3, COMPLETE one (rotated), then SAVE ALL for the rest
  for (const n of ['IMG_A.png', 'IMG_B.png', 'IMG_C.png']) await page.getByTestId(`tile-${n}`).click();
  await page.getByTestId('imp-edit').click();
  await expect(page.getByTestId('img-editor')).toContainText('QUEUE 1/3');
  await page.getByTestId('rot-right').click();
  await page.getByTestId('exp-fmt').selectOption('image/png');
  await page.getByTestId('q-complete').click();
  await expect(page.getByTestId('img-editor')).toContainText('QUEUE 2/3');
  const edited = path.join(e.pcDir, 'photos', 'edited');
  await expect.poll(() => fs.readdirSync(edited).length).toBe(1);
  const first = fs.readFileSync(path.join(edited, fs.readdirSync(edited)[0]));
  expect([first.readUInt32BE(16), first.readUInt32BE(20)]).toEqual([100, 200]);
  await shot(page, 'image-queue');
  await page.getByTestId('q-saveall').click();
  await expect(page.getByTestId('toast').last()).toContainText('EDIT QUEUE DONE');
  await expect.poll(() => fs.readdirSync(edited).length).toBe(3);
  expect(fs.readdirSync(edited).some((n) => n.startsWith('IMG_C'))).toBe(true);

  // Import to local drive
  await page.getByTestId('box-import').click();
  await page.getByTestId('tile-IMG_A.png').click();
  await page.getByTestId('imp-local').click();
  await expect.poll(() => fs.existsSync(path.join(e.pcDir, 'photos', 'IMG_A.png'))).toBe(true);
  await activeLayer(page).getByTestId('subback').click();

  // Preview + annotations
  await page.getByTestId('box-images').click();
  await page.getByTestId('tile-IMG_A.png').click();
  const stage = page.getByTestId('ann-stage');
  await expect(page.getByTestId('image-view')).toBeVisible();
  await expect(page.getByTestId('ann-svg')).toBeAttached();
  const svgBox = async () => (await page.getByTestId('ann-svg').boundingBox())!;
  const at = async (fx: number, fy: number) => { const b = await svgBox(); return { x: b.x + b.width * fx, y: b.y + b.height * fy }; };
  // wheel zoom in changes scale
  const before = (await svgBox()).width;
  const c = await at(0.5, 0.5);
  await page.mouse.move(c.x, c.y);
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => (await svgBox()).width).toBeGreaterThan(before * 1.3);
  await page.getByTestId('ann-fit').click();
  // single dot
  let p = await at(0.1, 0.2); await page.mouse.click(p.x, p.y);
  // Shift chain of three dots → two lines, then release Shift
  await page.keyboard.down('Shift');
  for (const [fx, fy] of [[0.4, 0.2], [0.6, 0.6], [0.9, 0.8]]) { p = await at(fx, fy); await page.mouse.click(p.x, p.y); }
  await page.keyboard.up('Shift');
  // after release, a shift-click starts a new chain (no line yet)
  await page.keyboard.down('Shift'); p = await at(0.2, 0.9); await page.mouse.click(p.x, p.y); await page.keyboard.up('Shift');
  await expect(page.getByTestId('ann-count')).toContainText('5 DOTS · 2 LINES');
  // right-click a dot → rename
  p = await at(0.1, 0.2);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.getByTestId('ann-name').fill('Antenna');
  await page.getByTestId('ann-ok').click();
  // right-click the middle of the first line → name it
  const a = await at(0.4, 0.2), b = await at(0.6, 0.6);
  await page.mouse.click((a.x + b.x) / 2, (a.y + b.y) / 2, { button: 'right' });
  await expect(page.getByTestId('ann-menu')).toContainText('NAME LINE');
  await page.getByTestId('ann-name').fill('Cable run');
  await page.getByTestId('ann-ok').click();
  await expect(stage).toContainText('Antenna');
  await expect(stage).toContainText('Cable run');
  const side = path.join(e.pcDir, 'photos', 'IMG_A.png.ggann.json');
  await expect.poll(() => fs.existsSync(side) && JSON.parse(fs.readFileSync(side, 'utf8')).lines.length).toBe(2);
  const saved = JSON.parse(fs.readFileSync(side, 'utf8'));
  expect(saved.points.map((q: { label: string }) => q.label)).toContain('Antenna');
  expect(saved.points[0].x).toBeGreaterThan(10); expect(saved.points[0].x).toBeLessThan(30);
  await shot(page, 'image-annotate');
  // export annotated copy
  const n0 = fs.readdirSync(edited).length;
  await page.getByTestId('ann-export').click();
  await expect.poll(() => fs.readdirSync(edited).filter((n) => n.includes('annotated')).length).toBe(1);
  expect(fs.readdirSync(edited).length).toBe(n0 + 1);
  // reopening restores marks
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('tile-IMG_A.png').click();
  await expect(page.getByTestId('ann-count')).toContainText('5 DOTS · 2 LINES');
  await app.close();
});

test('Image import shows NO REMOVABLE MEDIA FOUND without media', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e, { extra: { GRAYGUSE_EXTRA_ROOTS: '' } });
  await openApp(page, 'image');
  await page.getByTestId('box-import').click();
  await expect(page.getByTestId('no-media')).toContainText('NO REMOVABLE MEDIA FOUND');
  await app.close();
});

test('Internet Browser: tabs, insecure warning, blocked camera/pop-ups/file:, downloads, F3 kill, close wipes', async () => {
  const e = tempEnv();
  const srv = http.createServer((req, res) => {
    const html = (t: string, body = '') => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<!doctype html><title>${t}</title><body>${body}</body>`); };
    if (req.url === '/') return html('GG Test Page', '<a id="l" href="/two" target="_blank">two</a><script>document.cookie="gg=1"</script>');
    if (req.url === '/two') return html('Second Page');
    if (req.url === '/cam') return html('CAM', '<script>navigator.mediaDevices.getUserMedia({video:true}).then(()=>document.title="CAM:GRANTED",e=>document.title="CAM:"+e.name)</script>');
    if (req.url === '/geo') return html('GEO', '<script>navigator.geolocation.getCurrentPosition(()=>document.title="GEO:GRANTED",e=>document.title="GEO:DENIED"+e.code)</script>');
    if (req.url === '/popup') return html('POPUP', '<script>window.open("/two","x","width=300")</script>');
    if (req.url === '/file.bin') { res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="report.bin"' }); res.end(Buffer.alloc(5000, 7)); return; }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  const { app, page } = await ready(e);
  await openApp(page, 'browser');
  await expect(page.getByTestId('br-start')).toBeVisible();
  const go = async (u: string) => { await page.getByTestId('br-addr').fill(u); await page.getByTestId('br-addr').press('Enter'); };
  const guestEval = (js: string) => app.evaluate(async ({ webContents }, code) => {
    const g = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && !w.isDestroyed() && w.getURL().includes('127.0.0.1'));
    return g ? g.executeJavaScript(code, true) : null;
  }, js);

  // file: and other schemes are refused
  await go('file:///etc/passwd');
  await expect(page.getByTestId('toast').last()).toContainText('ADDRESS NOT ALLOWED');

  await go(`${base}/`);
  await expect(page.getByTestId('br-tab').first()).toContainText('GG Test Page', { timeout: 20_000 });
  await expect(page.getByTestId('br-insecure')).toContainText('NOT SECURE');
  await expect(page.getByTestId('br-lock')).toHaveText('NOT SECURE');
  await shot(page, 'browser-insecure');

  // target=_blank link → new tab
  await guestEval('document.getElementById("l").click()');
  await expect(page.getByTestId('br-tab')).toHaveCount(2);
  await expect(page.getByTestId('br-tab').nth(1)).toContainText('Second Page', { timeout: 20_000 });

  // camera + location denied
  await go(`${base}/cam`);
  await expect(page.getByTestId('br-tab').nth(1)).toContainText(/CAM:(NotAllowedError|NotFoundError|NotReadableError)/, { timeout: 20_000 });
  await expect(page.getByTestId('br-tab').nth(1)).not.toContainText('GRANTED');
  await go(`${base}/geo`);
  await expect(page.getByTestId('br-tab').nth(1)).toContainText('GEO:DENIED', { timeout: 20_000 });

  // scripted pop-up blocked
  await go(`${base}/popup`);
  await expect(page.getByTestId('toast').filter({ hasText: 'POP-UP BLOCKED' }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('br-tab')).toHaveCount(2);

  // download → GRAYGUSE PC/downloads
  await go(`${base}/file.bin`);
  await expect.poll(() => fs.existsSync(path.join(e.pcDir, 'downloads', 'report.bin')) && fs.statSync(path.join(e.pcDir, 'downloads', 'report.bin')).size, { timeout: 20_000 }).toBe(5000);
  await expect(page.getByTestId('br-downloads')).toContainText('report.bin');

  // F3 kill from the browser: overlay, loads blocked (even localhost), restore
  await page.getByTestId('br-kill').click();
  await expect(page.getByTestId('br-killed')).toBeVisible();
  const blocked = await app.evaluate(async ({ webContents }) => {
    const g = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && !w.isDestroyed());
    try { await g!.loadURL('http://127.0.0.1:9/'); return 'loaded'; } catch (err) { return String(err); }
  });
  expect(blocked).toMatch(/ERR_BLOCKED_BY_CLIENT|ERR_ABORTED|ERR_FAILED/);
  await shot(page, 'browser-killed');
  await page.getByTestId('br-kill').click();
  await expect(page.getByTestId('br-killed')).toHaveCount(0);

  // tab limit
  for (let i = 0; i < 8; i++) await page.getByTestId('br-newtab').click();
  await expect(page.getByTestId('br-tab')).toHaveCount(10);
  await expect(page.getByTestId('br-newtab')).toBeDisabled();

  // CLOSE BROWSER: one empty tab, cookies wiped
  const cookiesBefore = await app.evaluate(async ({ session }) => (await session.fromPartition('gg-browser').cookies.get({})).length);
  expect(cookiesBefore).toBeGreaterThan(0);
  await page.getByTestId('br-close').click();
  await expect(page.getByTestId('br-tab')).toHaveCount(1);
  await expect(page.getByTestId('br-start')).toBeVisible();
  await expect.poll(() => app.evaluate(async ({ session }) => (await session.fromPartition('gg-browser').cookies.get({})).length)).toBe(0);
  await app.close();
  srv.close();
});
