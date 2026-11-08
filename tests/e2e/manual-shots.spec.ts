// Screenshots for the user handbook. Runs only with GRAYGUSE_SHOTS set.
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { activeLayer, dismissContactsSetup, fdown, fpress, fup, launch, openApp, signIn, tempEnv, TEST_USER } from './helpers';
const SHOTS = process.env.GRAYGUSE_SHOTS;
test.skip(!SHOTS, 'handbook screenshots only');
test.describe.configure({ timeout: 240_000 });

test('handbook screenshots', async () => {
  const e = tempEnv();
  // 1.1 handbook: the Linux terminal build (root helper replaced by a no-op; nothing is changed on this machine).
  const { app, page } = await launch(e, { GRAYGUSE_LINUX_TERMINAL: '1', GRAYGUSE_ROOT_HELPER: '/bin/true', GRAYGUSE_NO_POWER: '1' });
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
  await expect(page.getByTestId('landing')).toBeVisible();
  await page.waitForTimeout(800); await shot('night-landing');
  await dismissContactsSetup(page, false);
  await fpress(app, 'F2'); await page.waitForTimeout(800); await shot('landing');
  await openApp(page, 'sysfunc'); await page.waitForTimeout(500); await shot('sysfunc-system');
  for (const s of ['display', 'keys', 'users', 'maint', 'info']) { await page.getByTestId(`sys-sec-${s}`).click(); await page.waitForTimeout(400); await shot(`sysfunc-${s}`); }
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
