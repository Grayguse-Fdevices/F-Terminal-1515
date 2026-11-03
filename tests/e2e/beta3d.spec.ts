import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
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
