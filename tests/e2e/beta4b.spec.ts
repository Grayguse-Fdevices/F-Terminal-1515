import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import { fdown, fpress, fup, launch, openApp, provision, signIn, tempEnv, dismissContactsSetup } from './helpers';
import { createRequire } from 'node:module';
// Plain CommonJS tool shared with users (also runnable from the command line).
const { startSimBridge } = createRequire(__filename)('../../tools/uav-sim/bridge-sim.cjs');

test.describe.configure({ timeout: 180_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;
const shot = async (page: Page, n: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); };
type Msg = { t: string; [k: string]: unknown };

test('UAV Cockpit: pair the bridge by code, keyboard flight (WASD/arrows/Q/E/G/R/T), units, F1 hold, F3 cuts the link', async () => {
  const e = tempEnv();
  const { app, page } = await launch(e, { GRAYGUSE_UAV_HOST: '127.0.0.1' });
  await provision(page); await signIn(page); await dismissContactsSetup(page);
  await fpress(app, 'F2'); // normal colours
  page.on('dialog', (d) => void d.accept());
  await openApp(page, 'uav');
  await page.getByTestId('uav-connect').click();
  await expect(page.getByTestId('uav-pairing')).toBeVisible();
  await expect(page.locator('.uav-qr svg')).toBeVisible();
  await shot(page, 'b4-uav-pairing');
  const pairing = JSON.parse((await page.getByTestId('uav-pair-payload').textContent())!);
  expect(pairing).toMatchObject({ app: 'grayguse-uav', host: '127.0.0.1' });
  expect(pairing.fp).toMatch(/^[0-9a-f]{64}$/);

  // A wrong token is refused
  const bad = startSimBridge({ ...pairing, token: 'wrong' });
  await expect.poll(() => bad.ws.readyState).toBe(3);

  const jpeg = Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d')!; x.fillStyle = '#2a4a2a'; x.fillRect(0, 0, 320, 180); x.fillStyle = '#fff'; x.fillText('SIM VIDEO', 120, 90); return c.toDataURL('image/jpeg'); })).split(',')[1], 'base64');
  const got: Msg[] = [];
  const sim = startSimBridge(pairing, { frame: jpeg, onMessage: (m: Msg) => got.push(m) });
  await expect(page.getByTestId('uav-status')).toContainText('SIMULATED DJI Mini 4 Pro (SIMULATED)');
  await expect(page.getByTestId('app-uav')).toContainText('SIMULATED BRIDGE – NOT A REAL AIRCRAFT');
  await expect(page.getByTestId('uav-video')).toBeVisible();
  await expect(page.getByTestId('uav-status')).toContainText('P-GPS (SIM)'.slice(0, 0) + 'LANDED (SIM)');
  await expect(page.getByTestId('app-uav')).toContainText('GS kt');

  // Keyboard control is off until switched on: keys do nothing
  await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w');
  expect(got.filter((m) => m.t === 'stick')).toHaveLength(0);
  await page.getByTestId('uav-kbd').click();
  await page.getByTestId('uav-takeoff').click();
  await expect.poll(() => got.some((m) => m.t === 'cmd' && m.cmd === 'takeoff')).toBe(true);
  await expect.poll(() => got.filter((m) => m.t === 'stick').length).toBeGreaterThan(3);

  // W + D at 30 % → Q twice → 50 %
  await page.keyboard.down('w'); await page.keyboard.down('d');
  await expect.poll(() => { const s = got.filter((m) => m.t === 'stick').pop(); return s && [s.pitch, s.roll]; }).toEqual([0.3, 0.3]);
  await page.keyboard.press('q'); await page.keyboard.press('q');
  await expect.poll(() => { const s = got.filter((m) => m.t === 'stick').pop(); return s && [s.pitch, s.roll]; }).toEqual([0.5, 0.5]);
  await expect(page.locator('.uav-key.down')).toHaveCount(2);
  await expect(page.getByTestId('hud-cmd')).toHaveText('FWD + RIGHT · 50 %');
  await expect.poll(async () => Number(await page.getByTestId('hud-gs').textContent())).toBeGreaterThan(5);
  await page.keyboard.down('ArrowUp'); await page.keyboard.down('ArrowLeft');
  await expect.poll(() => { const s = got.filter((m) => m.t === 'stick').pop(); return s && [s.throttle, s.yaw]; }).toEqual([0.5, -0.5]);
  await shot(page, 'b4-uav-flying');
  await page.keyboard.up('ArrowUp'); await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('w'); await page.keyboard.up('d');
  await expect.poll(() => { const s = got.filter((m) => m.t === 'stick').pop(); return s && [s.pitch, s.roll, s.yaw, s.throttle]; }).toEqual([0, 0, 0, 0]);
  await expect(page.getByTestId('hud-cmd')).toHaveText('HOVER');

  // E lowers speed; G → arrows pan the camera
  await page.keyboard.press('e');
  await page.keyboard.press('g');
  await expect(page.getByTestId('uav-legend')).toContainText('CAM L');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(() => { const g = got.filter((m) => m.t === 'gimbal').pop(); return g && g.pan; }).toBe(-1);
  await page.keyboard.up('ArrowLeft');
  expect(got.filter((m) => m.t === 'stick').pop()!.yaw).toBe(0);

  // R → IR camera, T twice → drop
  await page.keyboard.press('r');
  await expect.poll(() => got.some((m) => m.t === 'camera' && m.source === 'ir')).toBe(true);
  await page.keyboard.press('t');
  await expect(page.getByTestId('uav-drop-armed')).toBeVisible();
  await page.keyboard.press('t');
  await expect.poll(() => got.some((m) => m.t === 'drop')).toBe(true);
  await expect(page.getByTestId('toast').filter({ hasText: 'PAYLOAD RELEASED (SIMULATED)' })).toBeVisible();

  // Units: metric
  await page.getByTestId('uav-units-metric').click();
  await expect(page.getByTestId('app-uav')).toContainText('GS km/h');
  await expect(page.getByTestId('app-uav')).toContainText('ALT m');
  await shot(page, 'b4-uav-metric-ir');

  // F1 Quiet → HOLD sent to the aircraft
  await fpress(app, 'F1');
  await expect.poll(() => got.some((m) => m.t === 'cmd' && m.cmd === 'hold')).toBe(true);
  await fpress(app, 'F1');

  // F3 → link cut; restore
  await fpress(app, 'F3');
  await expect.poll(() => sim.ws.readyState, { timeout: 15_000 }).toBe(3);
  await expect(page.getByTestId('uav-connect')).toBeVisible({ timeout: 15_000 });
  await fpress(app, 'F3');
  sim.close();
  void fdown; void fup;
  await app.close();
});
