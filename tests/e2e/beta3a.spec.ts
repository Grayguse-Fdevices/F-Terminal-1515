import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, fdown, fpress, fup, goHome, openApp, ready, signIn, tempEnv, TEST_USER } from './helpers';

test.describe.configure({ timeout: 150_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;

test('PTD, no overlap, red Medical, countdown ACK + flashing banner, F10 3 s siren label, held error tone', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e);
  await fpress(app, 'F2'); // day mode for clearer assertions
  await expect(page.getByTestId('launch-medical')).toHaveClass(/c-red/);

  // PTD: after BACK the last app stays in the big screen; side shows launcher; bottom shows landing text.
  await openApp(page, 'maps');
  await page.getByTestId('box-explore').click();
  await goHome(page);
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'landing');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-ptd', 'maps');
  await expect(page.getByTestId('launcher')).toBeVisible();
  await expect(page.getByTestId('landing')).toBeHidden();
  await expect(page.locator('.panel-bottom')).toContainText('PRESS RED BUTTON TO SIGN OUT');
  // Launch another app → it replaces the PTD and Maps no longer draws over it (overlap bug).
  await page.getByTestId('launch-office').click();
  await expect(page.getByTestId('shell')).toHaveAttribute('data-ptd', 'office');
  const mapVisible = await page.locator('[data-app="maps"] .map-area').evaluate((el) => getComputedStyle(el).visibility);
  expect(mapVisible).toBe('hidden');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'b3-office-over-maps.png') });

  // Countdown on the banner → persistent alert with ACK + flashing banner.
  await page.getByTestId('box-time').click();
  await page.getByTestId('timer-name').fill('Since landing');
  await page.getByTestId('timer-kind-countdown').click();
  await page.getByTestId('timer-m').fill('0');
  await page.getByTestId('timer-s').fill('2');
  await page.getByTestId('timer-add').click();
  await page.getByTestId('timer-start').first().click();
  await expect(page.getByTestId('cd-alert-banner')).toBeVisible({ timeout: 6000 });
  await expect(page.getByTestId('banner-timer')).toHaveClass(/flash/);
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('cd-alert-banner')).toBeVisible(); // persists
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'b3-countdown-alert.png') });
  await page.getByTestId('cd-ack').click();
  await expect(page.getByTestId('cd-alert-banner')).toBeHidden();
  await expect(page.getByTestId('banner-timer')).not.toHaveClass(/flash/);
  // A second countdown NOT on the banner → corner alert.
  await page.getByTestId('timer-name').fill('Brew');
  await page.getByTestId('timer-add').click();
  await page.getByTestId('timer-start').last().click();
  await expect(page.getByTestId('cd-alert-corner')).toBeVisible({ timeout: 6000 });
  await page.getByTestId('cd-ack').click();

  // F4 with no channel: warning shown while held (error tone held until release).
  await fdown(app, 'F4');
  await expect(page.getByTestId('toast').last()).toContainText('NO CHANNEL SET');
  await fup(app, 'F4');

  // F10 held 3 s → zeroise with flashing label
  await fdown(app, 'F10');
  await page.waitForTimeout(3300);
  await fup(app, 'F10');
  await expect(page.getByTestId('zeroise-label')).toHaveClass(/flash-red/);
  await page.keyboard.press('Escape');
  await app.close();
});

test('SysFunc: units, colour scheme per user, users (admin only), shared contacts, power confirm', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e, { setUpContacts: true });
  await fpress(app, 'F2');
  await openApp(page, 'sysfunc');
  await expect(page.getByTestId('sys-system')).toBeVisible();
  await expect(page.getByTestId('sys-brightness')).toBeDisabled(); // no adapter on the test machine → * placeholder
  await page.getByTestId('sys-shutdown').click();
  await expect(page.getByTestId('sys-shutdown')).toHaveText('CONFIRM SHUT DOWN'); // not pressed twice → nothing happens

  // Units
  await activeLayer(page).getByTestId('sys-sec-units').click();
  await page.getByTestId('units-imperial').click();
  await expect.poll(() => JSON.parse(fs.readFileSync(path.join(e.dataDir, 'settings.json'), 'utf8')).units).toBe('imperial');

  // Colour scheme: unusable pair blocked, usable pair saved & applied to the white regions only
  await activeLayer(page).getByTestId('sys-sec-display').click();
  await page.getByTestId('cw-bg-hex').fill('#777777');
  await page.getByTestId('cw-fg-hex').fill('#888888');
  await page.getByTestId('scheme-name').fill('Bad');
  await expect(page.getByTestId('cw-ratio')).toContainText('TOO LOW');
  await expect(page.getByTestId('scheme-save')).toBeDisabled();
  await page.getByTestId('cw-bg-hex').fill('#2b3a2b');
  await page.getByTestId('cw-fg-hex').fill('#e6e6c8');
  await page.getByTestId('scheme-name').fill('Olive');
  await page.getByTestId('scheme-save').click();
  await expect(page.getByTestId('scheme-list')).toContainText('Olive');
  await expect.poll(() => page.locator('.panel-side').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(43, 58, 43)');
  expect(await page.locator('.panel-main').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 0, 0)');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'b3-scheme.png') });

  // Users: admin creates user 2 (granting shared contacts)
  await activeLayer(page).getByTestId('sys-sec-users').click();
  await expect(page.getByTestId('sys-users')).toContainText('SET UP');
  for (const [k, v] of [['u', 'medic'], ['p', '246802'], ['p2', '246802'], ['k', 'medic-encryption-key'], ['k2', 'medic-encryption-key'], ['admin', TEST_USER.key]]) await page.getByTestId(`nu-${k}`).fill(v);
  await page.getByTestId('nu-create').click();
  await expect(page.getByTestId('sys-users')).toContainText('User 2');

  // Sign out → scheme reset; user 2 signs in: default colours, no Users management
  await fpress(app, 'F10'); await fpress(app, 'F10');
  await expect(page.getByTestId('signin')).toBeVisible();
  await signIn(page, 'medic', '246802');
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(page.getByTestId('dialog-contacts-setup')).toHaveCount(0);
  expect(await page.locator('.panel-side').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)');
  await openApp(page, 'sysfunc');
  await activeLayer(page).getByTestId('sys-sec-users').click();
  await expect(activeLayer(page).locator('.main-body').first()).toBeVisible();
  await expect(page.locator('[data-app="sysfunc"]').first()).toBeVisible();
  await expect(page.getByText('Only the administrator can manage users.')).toBeVisible();
  // Admin's scheme restored at admin sign-in
  await fpress(app, 'F10'); await fpress(app, 'F10');
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect.poll(() => page.locator('.panel-side').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(43, 58, 43)');
  await app.close();
});
