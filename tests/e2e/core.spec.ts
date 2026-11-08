import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, dismissContactsSetup, fdown, fpress, fup, goHome, launch, openApp, provision, ready, signIn, tempEnv, TEST_USER } from './helpers';

test.describe.configure({ timeout: 120_000 });

test('startup, sign-in, status bar, navigation, state, F-keys, sign-out', async () => {
  const e = tempEnv();
  const { app, page } = await launch(e);

  await expect(page.getByTestId('root')).toHaveAttribute('data-night', 'true');
  await expect(page.getByTestId('headphones')).toBeVisible();
  await expect(page.getByTestId('headphones')).toBeHidden({ timeout: 4000 });
  await provision(page);

  const raw = fs.readFileSync(path.join(e.dataDir, 'users.json'), 'utf8');
  for (const secret of Object.values(TEST_USER)) expect(raw).not.toContain(secret);
  // GRAYGUSE PC created with the full folder set.
  for (const f of ['downloads', 'use grayguse', 'RATEL', 'NAV', 'medical', 'photos', 'videos', 'procedures', 'survival', 'office', 'articles']) {
    expect(fs.existsSync(path.join(e.pcDir, f))).toBe(true);
  }
  expect(fs.existsSync(path.join(e.pcDir, 'NAV', 'maps', 'BUILD-MAP-PACK.cmd'))).toBe(false); // 26.1.1: map installer is built in

  await signIn(page, 'nobody', 'whatever');
  await expect(page.getByTestId('signin-msg')).toContainText('USER NOT FOUND');
  await expect(page.getByTestId('signin-msg')).toContainText('2 ATTEMPTS REMAINING');
  await signIn(page, TEST_USER.username, 'wrong-password');
  await expect(page.getByTestId('signin-msg')).toContainText('INCORRECT PASSWORD');

  await fpress(app, 'F2');
  await expect(page.getByTestId('root')).toHaveAttribute('data-night', 'false');
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await dismissContactsSetup(page);
  await expect(page.getByTestId('signed-in-as')).toHaveText('Signed in: User 1');
  await expect(page.locator('body')).not.toContainText(TEST_USER.username);

  // Status bar
  await expect(page.getByTestId('ind-VOL')).toContainText('—');
  await expect(page.getByTestId('ind-UAV')).toContainText('N/A');
  await expect(page.getByTestId('clock')).toContainText('hrs (');
  await expect(page.getByTestId('utc')).toContainText('ZULU');
  await expect(page.getByTestId('banner-timer')).toContainText('Timer (Office)');
  await expect(page.locator('.sb-session .bang')).toHaveCount(0);

  // BACK button, state preservation and F-key navigation from a focused text field
  await openApp(page, 'office');
  await page.getByTestId('box-notes').click();
  await page.getByTestId('note-title').fill('draft title');
  await page.getByTestId('note-body').focus();
  await expect(activeLayer(page).getByTestId('home')).toHaveText(/BACK/);
  await fpress(app, 'F5');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'uav');
  await fpress(app, 'F6');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'maps');
  await fpress(app, 'F7');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'lookup');
  await fpress(app, 'F8');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'office');
  await expect(page.getByTestId('note-title')).toHaveValue('draft title');

  // F9 unassigned → info message; assign in SysFunc Admin → persists
  await fpress(app, 'F9');
  await expect(page.getByTestId('toast').last()).toHaveAttribute('data-kind', 'info');
  await openApp(page, 'sysfunc');
  await activeLayer(page).getByTestId('sys-sec-keys').click();
  await page.getByTestId('userkey-1').selectOption('open-app:image');
  await goHome(page);
  await fpress(app, 'F9');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'image');
  expect(JSON.parse(fs.readFileSync(path.join(e.dataDir, 'settings.json'), 'utf8')).userKeys['1']).toEqual({ type: 'open-app', app: 'image' });

  // F3 kills GrayGuse connections (radios not controllable on Linux test machine) and toggles back
  await fpress(app, 'F3');
  await expect(page.getByTestId('flag-comskill')).toBeVisible();
  await expect(page.getByTestId('toast').last()).toContainText('COMS KILLED');
  await expect(page.getByTestId('toast').last()).toContainText('WLAN');
  await fpress(app, 'F3');
  await expect(page.getByTestId('flag-comskill')).toBeHidden();

  // F1 quiet: only F1/F3/F10 act
  await fpress(app, 'F1');
  await expect(page.getByTestId('quiet')).toBeVisible();
  await fpress(app, 'F5');
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', 'image');
  await fpress(app, 'F1');
  await expect(page.getByTestId('quiet')).toBeHidden();

  // Night on → 2 s message in the info (green/magenta) style
  await fpress(app, 'F2');
  await expect(page.getByTestId('headphones')).toHaveClass(/msg-info/);
  await fpress(app, 'F2');

  // F10 press → sign out confirm; F10 again confirms; state cleared
  await fpress(app, 'F10');
  await expect(page.getByTestId('dialog-signout')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialog-signout')).toBeHidden();
  await fpress(app, 'F10');
  await fpress(app, 'F10');
  await expect(page.getByTestId('signin')).toBeVisible();
  await signIn(page);
  await dismissContactsSetup(page);
  await openApp(page, 'office');
  await expect(page.getByTestId('office-home')).toBeVisible();
  await app.close();
});

test('F10 held 3 s → zeroise screen (beta: sign-out only)', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e);
  await fdown(app, 'F10');
  await page.waitForTimeout(3300);
  await expect(page.getByTestId('dialog-zeroise')).toBeVisible();
  await fup(app, 'F10');
  await fpress(app, 'F10');
  await expect(page.getByTestId('signin')).toBeVisible();
  expect(fs.existsSync(path.join(e.dataDir, 'users.json'))).toBe(true);
  await app.close();
});

test('three failed sign-ins terminate GrayGuse; restart resets the counter', async () => {
  const e = tempEnv();
  let { app, page } = await launch(e);
  await provision(page);
  const exited = new Promise<void>((r) => app.process().on('exit', () => r()));
  await signIn(page, 'intruder', 'x');
  await signIn(page, 'intruder', 'x');
  await signIn(page, TEST_USER.username, 'bad');
  await expect(page.getByTestId('signin-msg')).toContainText('TERMINATING');
  await exited;
  ({ app, page } = await launch(e));
  await page.getByTestId('signin').waitFor();
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await app.close();
});

test('corrupted user database disables sign-in', async () => {
  const e = tempEnv();
  fs.writeFileSync(path.join(e.dataDir, 'users.json'), '{ not json');
  const { app, page } = await launch(e);
  await expect(page.getByTestId('corrupt')).toBeVisible();
  await app.close();
});
