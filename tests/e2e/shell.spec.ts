import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fdown, fpress, fup, launch, provision, signIn, tempDataDir, TEST_USER } from './helpers';

const SHOTS = process.env.GRAYGUSE_SHOTS; // optional screenshot output directory

test('startup → provisioning → sign-in errors → landing → navigation, state, F-keys, sign-out', async () => {
  const dir = tempDataDir();
  const { app, page } = await launch(dir);

  // Boots in Night mode, shows the boot splash then provisioning (no users yet).
  await expect(page.getByTestId('root')).toHaveAttribute('data-night', 'true');
  await expect(page.getByTestId('headphones')).toBeVisible();
  await expect(page.getByTestId('headphones')).toBeHidden({ timeout: 4000 });
  await provision(page);

  // Users file never contains plaintext credentials.
  const raw = fs.readFileSync(path.join(dir, 'users.json'), 'utf8');
  for (const secret of Object.values(TEST_USER)) expect(raw).not.toContain(secret);

  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'signin.png') });

  // Unknown user / wrong password messages and remaining attempts.
  await signIn(page, 'nobody', 'whatever');
  await expect(page.getByTestId('signin-msg')).toContainText('USER NOT FOUND');
  await expect(page.getByTestId('signin-msg')).toContainText('2 ATTEMPTS REMAINING');
  await signIn(page, TEST_USER.username, 'wrong-password');
  await expect(page.getByTestId('signin-msg')).toContainText('INCORRECT PASSWORD');
  await expect(page.getByTestId('signin-msg')).toContainText('1 ATTEMPT REMAINING');

  // F2 works on the sign-in screen (Night off) – successful sign-in resets the counter.
  await fpress(app, 'F2');
  await expect(page.getByTestId('root')).toHaveAttribute('data-night', 'false');
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(page.getByTestId('signed-in-as')).toHaveText('Signed in: User 1');
  await expect(page.locator('body')).not.toContainText(TEST_USER.username);

  // Status bar: no platform adapter on Linux → readings shown as unavailable, never invented.
  await expect(page.getByTestId('ind-VOL')).toContainText('—');
  await expect(page.getByTestId('ind-UAV')).toContainText('N/A');
  await expect(page.getByTestId('ind-SAT')).toContainText('N/A');
  await page.waitForTimeout(400);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'landing-day.png') });

  // Launcher navigation + state preservation across apps.
  await page.getByTestId('launch-medical').click();
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'medical');
  await page.getByTestId('notes-medical').fill('casualty 1 stable');
  await page.locator('.app-layer[data-active="true"] [data-testid="home"]').click();
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'landing');

  // F-key navigation works even while a text field has focus.
  await page.getByTestId('launch-office').click();
  await page.getByTestId('notes-office').fill('draft');
  await page.getByTestId('notes-office').focus();
  await fpress(app, 'F5');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'uav');
  await fpress(app, 'F6');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'maps');
  await fpress(app, 'F7');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'lookup');
  await fpress(app, 'F8');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'office');
  await expect(page.getByTestId('notes-office')).toHaveValue('draft');
  await page.locator('.app-layer[data-active="true"] [data-testid="home"]').click();
  await page.getByTestId('launch-medical').click();
  await expect(page.getByTestId('notes-medical')).toHaveValue('casualty 1 stable');

  // F4 PTT without a channel → refused; select simulated channel → press/release registered.
  await fdown(app, 'F4');
  await expect(page.getByTestId('toast').last()).toContainText('NO CHANNEL SET');
  await fup(app, 'F4');
  await page.locator('.app-layer[data-active="true"] [data-testid="home"]').click();
  await page.getByTestId('launch-coms').click();
  await page.getByTestId('channel-input').fill('11');
  await page.getByTestId('channel-apply').click();
  await expect(page.getByTestId('coms-selected')).toHaveText('UHF CH11');
  await fdown(app, 'F4');
  await expect(page.getByTestId('flag-ptt')).toBeVisible();
  await expect(page.getByTestId('ind-UHF')).toContainText('PTT CH11');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'coms-ptt.png') });
  await fup(app, 'F4');
  await expect(page.getByTestId('flag-ptt')).toBeHidden();

  // F3 coms kill blocks PTT; pressing again restores.
  await fpress(app, 'F3');
  await expect(page.getByTestId('flag-comskill')).toBeVisible();
  await fdown(app, 'F4');
  await expect(page.getByTestId('flag-ptt')).toBeHidden();
  await fup(app, 'F4');
  await fpress(app, 'F3');
  await expect(page.getByTestId('flag-comskill')).toBeHidden();

  // F1 Quiet: blackout; other keys ignored except F1/F3/F12; F1 restores.
  await fpress(app, 'F1');
  await expect(page.getByTestId('quiet')).toBeVisible();
  await fpress(app, 'F5');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'coms');
  await fpress(app, 'F1');
  await expect(page.getByTestId('quiet')).toBeHidden();

  // F2 Night on: red filter + 2 s headphones message.
  await fpress(app, 'F2');
  await expect(page.getByTestId('root')).toHaveAttribute('data-night', 'true');
  await expect(page.getByTestId('headphones')).toBeVisible();
  await page.locator('.app-layer[data-active="true"] [data-testid="home"]').click();
  await page.waitForTimeout(2300);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'landing-night.png') });
  await fpress(app, 'F2');

  // F9 unassigned → message; assign via SysFunc Admin → opens app; persists to settings.json.
  await fpress(app, 'F9');
  await expect(page.getByTestId('toast').last()).toContainText('UNASSIGNED');
  await page.getByTestId('launch-sysfunc').click();
  await page.getByTestId('userkey-1').selectOption('open-app:image');
  await page.locator('.app-layer[data-active="true"] [data-testid="home"]').click();
  await fpress(app, 'F9');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'image');
  expect(JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).userKeys['1']).toEqual({ type: 'open-app', app: 'image' });

  // F12 press → sign-out confirmation; F12 again confirms.
  await fpress(app, 'F12');
  await expect(page.getByTestId('dialog-signout')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialog-signout')).toBeHidden();
  await fpress(app, 'F12');
  await fpress(app, 'F12');
  await expect(page.getByTestId('signin')).toBeVisible();

  // State is cleared on sign-out (new session starts fresh).
  await signIn(page);
  await page.getByTestId('launch-medical').click();
  await expect(page.getByTestId('notes-medical')).toHaveValue('');

  // Clean shutdown.
  await app.close();
});

test('F12 held for 5 s opens the zeroise screen; confirming signs out without deleting data', async () => {
  const dir = tempDataDir();
  const { app, page } = await launch(dir);
  await provision(page);
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await fdown(app, 'F12');
  await page.waitForTimeout(5300);
  await expect(page.getByTestId('dialog-zeroise')).toBeVisible();
  await fup(app, 'F12');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'zeroise.png') });
  await fpress(app, 'F12');
  await expect(page.getByTestId('signin')).toBeVisible();
  expect(fs.existsSync(path.join(dir, 'users.json'))).toBe(true);
  await app.close();
});

test('three failed sign-in attempts terminate GrayGuse; restart resets the counter', async () => {
  const dir = tempDataDir();
  let { app, page } = await launch(dir);
  await provision(page);
  const exited = new Promise<void>((r) => app.process().on('exit', () => r()));
  await signIn(page, 'intruder', 'x');
  await signIn(page, 'intruder', 'x');
  await signIn(page, TEST_USER.username, 'bad');
  await expect(page.getByTestId('signin-msg')).toContainText('TERMINATING');
  await exited;

  ({ app, page } = await launch(dir));
  await page.getByTestId('signin').waitFor();
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await app.close();
});

test('corrupted user database disables sign-in instead of re-provisioning', async () => {
  const dir = tempDataDir();
  fs.writeFileSync(path.join(dir, 'users.json'), '{ not json');
  const { app, page } = await launch(dir);
  await expect(page.getByTestId('corrupt')).toBeVisible();
  await app.close();
});
