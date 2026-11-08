// Screenshots for the user handbook. Runs only with GRAYGUSE_SHOTS set.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, dismissContactsSetup, fdown, fpress, fup, launch, openApp, signIn, tempEnv, TEST_USER } from './helpers';
const SHOTS = process.env.GRAYGUSE_SHOTS;
test.skip(!SHOTS, 'handbook screenshots only');
test.describe.configure({ timeout: 240_000 });

test('handbook screenshots', async () => {
  const e = tempEnv();
  // 1.1 handbook: the Linux terminal build (root helper replaced by a no-op; nothing is changed on this machine).
  const cs = (b: string) => { let c = 0; for (const ch of b) c ^= ch.charCodeAt(0); return '$' + b + '*' + c.toString(16).toUpperCase().padStart(2, '0'); };
  const nmea = path.join(e.dataDir, '..', 'gps.nmea');
  fs.writeFileSync(nmea, ['GPGSV,3,1,10,02,45,120,42,05,30,230,38,13,70,010,45,15,10,300,22', 'GPGSV,3,2,10,18,25,160,33,20,62,280,41,24,08,045,18,29,52,330,39', 'GPGSV,3,3,10,46,40,050,35,50,38,060,33',
    'GLGSV,1,1,03,65,55,090,40,72,15,200,28,81,33,140,36', 'GAGSV,1,1,03,301,60,180,44,305,22,250,31,313,48,100,40', 'GBGSV,1,1,02,206,35,210,34,211,18,330,27',
    'GNGSA,A,3,02,05,13,18,20,29,,,,,,,1.4,0.8,1.1,1', 'GNGSA,A,3,65,81,,,,,,,,,,,1.4,0.8,1.1,2', 'GNGSA,A,3,301,313,,,,,,,,,,,1.4,0.8,1.1,3',
    'GNRMC,012346.00,A,2851.9720,S,15302.9160,E,0.2,0.0,081126,,,A', 'GNGGA,012346.00,2851.9720,S,15302.9160,E,1,10,0.8,152.3,M,30.0,M,,'].map((l) => cs(l) + '\r\n').join('').repeat(3));
  const drives = JSON.stringify([{ uuid: 'A1B2-C3D4', label: 'AI-STICK', size: '64G', fstype: 'exfat', mount: e.extraRoot }, { uuid: '5E6F-7A8B', label: 'CAMERA-SD', size: '32G', fstype: 'vfat', mount: null }, { uuid: '9C0D-1E2F', label: 'MAPS-SSD', size: '256G', fstype: 'exfat', mount: null }]);
  // 26.1.1 handbook: the Linux terminal build (root helper replaced by a no-op; nothing is changed on this machine).
  const { app, page } = await launch(e, { GRAYGUSE_LINUX_TERMINAL: '1', GRAYGUSE_ROOT_HELPER: '/bin/true', GRAYGUSE_NO_POWER: '1', GRAYGUSE_GPS_DEVICE: nmea, GRAYGUSE_TEST_DRIVES: drives });
  const shot = (n: string) => page.screenshot({ path: path.join(SHOTS!, `m-${n}.png`) });
  await page.getByTestId('provision').waitFor();
  await page.waitForTimeout(600); await shot('provision');
  await page.getByTestId('prov-username').fill(TEST_USER.username);
  await page.getByTestId('prov-password').fill(TEST_USER.password);
  await page.getByTestId('prov-password2').fill(TEST_USER.password);
  await page.getByTestId('prov-key').fill(TEST_USER.key);
  await page.getByTestId('prov-key2').fill(TEST_USER.key);
  await page.getByTestId('prov-submit').click();
  await page.getByTestId('signin').waitFor();
  await page.waitForTimeout(600); await shot('signin');
  await page.getByTestId('username').fill('nobody');
  await page.getByTestId('password').fill('wrong');
  await page.getByTestId('password').press('Enter');
  await page.waitForTimeout(500); await shot('signin-error');
  await signIn(page);
  await expect(page.getByTestId('dialog-drives')).toBeVisible();
  for (const [r, u] of [['ai', 'A1B2-C3D4'], ['image', '5E6F-7A8B'], ['maps', '9C0D-1E2F']]) { await page.getByTestId(`drive-pick-${r}`).selectOption(u); await page.getByTestId(`drive-assign-${r}`).click(); }
  await page.waitForTimeout(600); await shot('drives');
  await page.getByTestId('drives-finish').click();
  await expect(page.getByTestId('landing')).toBeVisible();
  await page.waitForTimeout(800); await shot('night-landing');
  await dismissContactsSetup(page, false);
  await fpress(app, 'F2'); await page.waitForTimeout(800); await shot('landing');
  await openApp(page, 'sysfunc'); await page.waitForTimeout(500); await shot('sysfunc-system');
  for (const s of ['display', 'keys', 'users', 'maint', 'info']) { await page.getByTestId(`sys-sec-${s}`).click(); await page.waitForTimeout(400); await shot(`sysfunc-${s}`); }
  await openApp(page, 'sat'); await expect(page.getByTestId('sat-fix')).toContainText('3D FIX', { timeout: 15_000 }); await page.waitForTimeout(600); await shot('satsystem');
  await activeLayer(page).getByTestId('sat-tab-adsb').click(); await page.waitForTimeout(600); await shot('satsystem-sdr');
  await openApp(page, 'maps'); await activeLayer(page).getByTestId('open-packs').click(); await page.waitForTimeout(800); await shot('map-packs'); await activeLayer(page).getByTestId('maps-packs').getByTestId('subback').click();
  await openApp(page, 'coms'); await page.waitForTimeout(400); await shot('coms-select');
  for (const c of ['wlan', 'ethernet', 'bluetooth']) { await activeLayer(page).getByTestId(`conn-${c}`).click(); await page.waitForTimeout(1500); await shot(`coms-${c}`); }
  await openApp(page, 'lookup'); await page.waitForTimeout(400); await shot('lookup');
  await openApp(page, 'office'); await page.waitForTimeout(400); await shot('office');
  await openApp(page, 'image'); await page.waitForTimeout(400); await shot('image-home');
  await openApp(page, 'medical'); await page.waitForTimeout(400); await shot('medical-locked');
  await openApp(page, 'maps'); await page.waitForTimeout(800); await shot('maps-home');
  await openApp(page, 'browser'); await page.waitForTimeout(400); await shot('browser-start');
  await fpress(app, 'F3'); await page.waitForTimeout(1500); await shot('f3-killed'); await fpress(app, 'F3'); await page.waitForTimeout(1500);
  await fpress(app, 'F1'); await page.waitForTimeout(600); await shot('quiet'); await fpress(app, 'F1'); await page.waitForTimeout(400);
  await fpress(app, 'F10'); await page.waitForTimeout(500); await shot('f10-signout'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await fdown(app, 'F10'); await page.waitForTimeout(3400); await shot('f10-zeroise'); await fup(app, 'F10');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await fpress(app, 'F10'); await page.waitForTimeout(300); await fpress(app, 'F10'); await page.getByTestId('signin').waitFor();
  await fdown(app, 'F10'); await page.waitForTimeout(3400); await fup(app, 'F10'); await page.waitForTimeout(300); await shot('zeroise-signin');
  await app.close();
});
