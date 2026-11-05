import { test, expect, _electron as electron, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { activeLayer, fpress, openApp, ready, tempEnv } from './helpers';
import { terrain } from './fixtures';

test.describe.configure({ timeout: 180_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;
const shot = async (page: Page, n: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); };

test('Beta 4: map search (place, GR, lat/long), MSG notices with sender, battery warnings + critical sleep countdown, browser disclaimer', async () => {
  const e = tempEnv();
  terrain(e.pcDir, 100);
  const { app, page } = await ready(e);

  // ---- Map search
  await openApp(page, 'maps');
  await page.getByTestId('box-explore').click();
  await expect(page.getByTestId('map').locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('map-search').fill('Wollongbar');
  await expect(page.getByTestId('map-search-results')).toContainText('NSW');
  await page.getByTestId('map-search').press('Enter');
  await expect(page.getByTestId('search-pin')).toContainText('Wollongbar');
  await expect.poll(async () => page.getByTestId('map-readout').textContent(), { timeout: 20_000 }).toContain('28.8182');
  await fpress(app, 'F2'); // normal colours for the screenshot
  await shot(page, 'b4-map-search');
  await page.getByTestId('map-search').fill('56J NP 04739 06837');
  await page.getByTestId('map-search').press('Enter');
  await expect(page.getByTestId('search-pin')).toContainText('56J NP 04739 06837');
  await page.getByTestId('map-search').fill('-33.8688, 151.2093');
  await page.getByTestId('map-search').press('Enter');
  await expect(page.getByTestId('search-pin')).toContainText('-33.86880, 151.20930');

  // ---- MSG notices (events pushed from the main process exactly as the services do)
  const send = (ch: string, payload: unknown) => app.evaluate(({ BrowserWindow }, [c, p]) => BrowserWindow.getAllWindows()[0].webContents.send(c as string, p), [ch, payload] as const);
  await send('gg:signal-message', { chatId: '+61400000001', from: '+61400000001', fromName: 'Bravo Two', text: 'hi', at: Date.now(), outgoing: false });
  await expect(page.getByTestId('toast').filter({ hasText: 'SIGNAL APP MSG: Bravo Two' })).toBeVisible();
  await expect(page.getByTestId('toast').filter({ hasText: 'SIGNAL APP MSG: Bravo Two' })).toContainText('MSG- SIGNAL APP MSG');
  await send('gg:signal-call', { from: '+61400000001', fromName: 'Bravo Two' });
  await expect(page.getByTestId('toast').filter({ hasText: 'SIGNAL APP CALL: Bravo Two' })).toBeVisible();
  await send('gg:kde-event', { kind: 'call', event: 'ringing', number: '0400 111 222', contact: 'Charlie', cancelled: false });
  await expect(page.getByTestId('toast').filter({ hasText: 'INCOMING CALL CELL: Charlie' })).toBeVisible();
  await send('gg:kde-event', { kind: 'sms', messages: [{ address: '0400 333 444', body: 'x', date: Date.now(), incoming: true, thread: 1 }] });
  await expect(page.getByTestId('toast').filter({ hasText: 'CELLULAR MSG: 0400 333 444' })).toBeVisible();
  await shot(page, 'b4-messages');

  // ---- Battery
  const batt = (level: number, charging = false) => send('gg:battery-override', { level, charging });
  await batt(0.24);
  await expect(page.getByTestId('toast').filter({ hasText: 'TERMINAL BATTERY LOW – 25 %' })).toBeVisible();
  await batt(0.05);
  await expect(page.getByTestId('battery-critical')).toContainText('TERMINAL BATTERY CRITICAL - SLEEPING');
  const c0 = Number(await page.getByTestId('battery-countdown').textContent());
  expect(c0).toBeGreaterThanOrEqual(14);
  await expect.poll(async () => Number(await page.getByTestId('battery-countdown').textContent())).toBeLessThan(c0);
  await shot(page, 'b4-battery-critical');
  await page.getByTestId('battery-cancel').click();
  await expect(page.getByTestId('battery-critical')).toHaveCount(0);
  await expect(page.getByTestId('toast').filter({ hasText: 'SLEEP CANCELLED' })).toBeVisible();
  // Medical Logs open → sleep held instead of countdown
  await batt(1, true);
  await openApp(page, 'medical');
  await batt(0.04);
  await expect(page.getByTestId('toast').filter({ hasText: 'SLEEP HELD (MEDICAL LOGGING)' })).toBeVisible();
  await expect(page.getByTestId('battery-critical')).toHaveCount(0);
  await batt(1, true);

  // ---- Browser start page
  await openApp(page, 'browser');
  await expect(page.getByTestId('br-disclaimer')).toHaveText('INSECURE DURING OPS – NOT FOR OPERATIONAL USE');
  await expect(page.getByTestId('br-start-search')).toBeVisible();
  await expect(activeLayer(page).getByTestId('br-start')).not.toContainText('Private browsing');
  await shot(page, 'b4-browser-start');
  await app.close();
});

test('GrayGuse and the Imagery Downloader run at the same time', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e);
  const env = { ...process.env, GG_IMAGERY_FOLDER: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gg-dl-')), 'nsw') } as Record<string, string>;
  delete env.NODE_OPTIONS;
  const dl = await electron.launch({ args: ['dist/downloader/main.js', '--no-sandbox'], env });
  const dp = await dl.firstWindow();
  await expect(dp.locator('#areas')).toContainText('3,374,993');
  const ident = await dl.evaluate(({ app: a }) => ({ name: a.getName(), data: a.getPath('userData') }));
  expect(ident.name).toBe('GrayGuse Imagery Downloader');
  expect(ident.data).toMatch(/GrayGuse Imagery Downloader$/);
  await expect(page.getByTestId('landing')).toBeVisible();
  await openApp(page, 'office');
  await dl.close();
  await app.close();
});
