import { test, expect, chromium, type Page } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { dismissContactsSetup, fpress, launch, openApp, provision, signIn, tempEnv, TEST_USER } from './helpers';

test.describe.configure({ timeout: 300_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;
const shot = async (page: Page, n: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); };
const MOBILE = path.resolve('mobile/dist');
test.skip(!fs.existsSync(path.join(MOBILE, 'lite', 'index.html')), 'build the phone apps first (cd mobile && npm run build)');

function serve(dir: string): Promise<{ url: string; close: () => void }> {
  const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.pbf': 'application/x-protobuf' };
  const srv = http.createServer((req, res) => {
    const f = path.join(dir, decodeURIComponent(new URL(req.url!, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${(srv.address() as { port: number }).port}/`, close: () => srv.close() })));
}
async function pairCode(page: Page) {
  await page.getByTestId('comp-pair').click();
  return (await page.getByTestId('comp-pair-payload').textContent())!;
}

test('GrayGuse Terminal Lite 26.1.1: pairs, signs in via the terminal, syncs encrypted medical logs, terminal overview from TERMINAL ONLINE', async () => {
  const e = tempEnv();
  const { app, page } = await launch(e, { GRAYGUSE_UAV_HOST: '127.0.0.1' });
  await provision(page); await signIn(page); await dismissContactsSetup(page);
  await fpress(app, 'F2');
  await openApp(page, 'medical');
  await page.getByTestId('med-key').fill(TEST_USER.key); await page.getByTestId('med-unlock').click();
  await page.getByTestId('box-casevac').click();
  await page.getByTestId('med-title').fill('Casualty Bravo'); await page.getByTestId('med-save').click();
  await expect(page.getByTestId('med-list')).toContainText('Casualty Bravo');
  await openApp(page, 'sysfunc'); await page.getByTestId('sys-sec-companions').click();

  const lite = await serve(path.join(MOBILE, 'lite'));
  const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, ignoreHTTPSErrors: true, hasTouch: true });
  try {
    // ---- GrayGuse Terminal Lite
    const ph = await ctx.newPage();
    let code = await pairCode(page);
    ph.on('dialog', (d) => void (d.type() === 'prompt' ? d.accept(code) : d.accept()));
    await ph.goto(lite.url);
    await expect(ph.getByTestId('lite-signin')).toBeVisible();
    await expect(ph.locator('.gg')).toHaveClass(/night/); // starts in Night
    await shot(ph, 'b4-lite-signin');
    await ph.getByTestId('lite-pair').click();
    await expect(ph.getByTestId('m-link')).toContainText('TERMINAL ONLINE', { timeout: 15_000 });
    await expect(page.getByTestId('comp-devices')).toContainText('TERMINAL LITE');
    await ph.getByTestId('lite-user').fill(TEST_USER.username);
    await ph.getByTestId('lite-pass').fill('wrong');
    await ph.getByTestId('lite-signin-btn').click();
    await expect(ph.getByTestId('lite-err')).toContainText('INCORRECT PASSWORD');
    await ph.getByTestId('lite-pass').fill(TEST_USER.password);
    await ph.getByTestId('lite-signin-btn').click();
    await expect(ph.getByTestId('lite-landing')).toBeVisible({ timeout: 20_000 });
    await ph.getByTestId('fn-night').click(); // normal colours for the screenshots
    await shot(ph, 'b4-lite-landing');
    // Medical: unlock, sync pulls the terminal's log, a phone log is pushed
    await ph.getByTestId('fn-medical').click();
    await ph.getByTestId('lm-key').fill(TEST_USER.key); await ph.getByTestId('lm-unlock').click();
    await expect(ph.getByTestId('lm-list')).toBeVisible({ timeout: 30_000 });
    await ph.getByTestId('lm-sync').click();
    await expect(ph.getByTestId('lm-list')).toContainText('Casualty Bravo', { timeout: 20_000 });
    await ph.getByTestId('lm-new-minor').click();
    await ph.getByTestId('lm-title').fill('Phone Delta'); await ph.getByTestId('lm-complaint').fill('Sprained ankle');
    await ph.getByTestId('lm-save').click();
    await ph.getByTestId('lm-sync').click();
    await expect(ph.getByTestId('m-toast').filter({ hasText: '1 TO TERMINAL' })).toBeVisible({ timeout: 20_000 });
    await shot(ph, 'b4-lite-medical');
    await openApp(page, 'medical');
    await page.getByTestId('med-key').fill(TEST_USER.key); await page.getByTestId('med-unlock').click();
    await expect(page.getByTestId('med-list')).toContainText('Phone Delta');
    // Other Lite apps open
    await ph.getByTestId('fn-maps').click();
    await expect(ph.getByTestId('lmap').locator('canvas')).toBeVisible({ timeout: 20_000 });
    await ph.getByTestId('lmap-search').fill('Wollongbar'); await ph.getByTestId('lmap-search').press('Enter');
    await expect.poll(async () => ph.getByTestId('lmap-readout').textContent(), { timeout: 15_000 }).toContain('-28.81');
    await shot(ph, 'b4-lite-maps');
    await ph.getByTestId('fn-uav').click();
    await expect(ph.getByTestId('luav')).toContainText('PREVIEW – DJI NEEDS THE ANDROID APP');
    await shot(ph, 'b4-lite-uav');
    await ph.getByTestId('fn-office').click();
    await ph.getByTestId('lo-calc').click();
    await ph.getByTestId('lo-calc-input').fill('2*(3+4)'); await ph.getByTestId('lo-calc-input').press('Enter');
    await expect(ph.getByTestId('lo-calc-input')).toHaveValue('14');
    await shot(ph, 'b4-lite-office');
    await ph.getByTestId('fn-maps').click(); await ph.waitForTimeout(2500); await shot(ph, 'b4-lite-maps');

    // ---- Terminal overview inside Lite (formerly the FT1515 app): TERMINAL ONLINE › live feed
    await ph.getByTestId('m-link').click();
    await expect(ph.getByTestId('ft-overview')).toBeVisible({ timeout: 15_000 });
    await expect(ph.getByTestId('ov-phones')).toContainText('(this phone)');
    await openApp(page, 'coms'); await page.getByTestId('box-UHF').click();
    await expect.poll(async () => ph.getByTestId('ft-channel').textContent(), { timeout: 15_000 }).toContain('CH');
    await shot(ph, 'm2-lite-terminal');
    // Zeroise on the phone: hold 3 s, confirm → signed out, pairing gone
    const z = ph.getByTestId('fn-zeroise'); const b = (await z.boundingBox())!;
    await ph.mouse.move(b.x + 10, b.y + 10); await ph.mouse.down(); await ph.waitForTimeout(3300); await ph.mouse.up();
    await ph.getByTestId('m-zeroise-confirm').click();
    await expect(ph.getByTestId('lite-signin')).toBeVisible();
    await expect(ph.getByTestId('lite-pair')).toBeVisible();
  } finally {
    await browser.close(); lite.close();
    await app.close();
  }
});
