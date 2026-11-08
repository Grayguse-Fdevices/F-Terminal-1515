import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Test-only credentials. Real credentials are never placed in the repository.
export const TEST_USER = { username: 'tester', password: '135790', key: 'test-encryption-key' };

export interface Env { dataDir: string; pcDir: string; extraRoot: string; aiDir: string }
export function tempEnv(): Env {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'grayguse-e2e-'));
  const env = { dataDir: path.join(base, 'data'), pcDir: path.join(base, 'GRAYGUSE PC'), extraRoot: path.join(base, 'SDCARD'), aiDir: path.join(base, 'AIUSB', 'GRAYGUSE_AI') };
  fs.mkdirSync(env.dataDir, { recursive: true });
  fs.mkdirSync(env.extraRoot, { recursive: true });
  return env;
}
/** Back-compat for older tests. */
export const tempDataDir = () => tempEnv();

export async function launch(e: Env, extra: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const env = { ...process.env, GRAYGUSE_DATA_DIR: e.dataDir, GRAYGUSE_PC_DIR: e.pcDir, GRAYGUSE_EXTRA_ROOTS: e.extraRoot, GRAYGUSE_AI_PATHS: e.aiDir, GRAYGUSE_WINDOW_SIZE: '1600x1000', GRAYGUSE_SOFTWARE_GL: '1', ...extra } as Record<string, string>;
  delete env.NODE_OPTIONS;
  const app = await electron.launch({ args: ['.', '--windowed', '--no-sandbox'], env });
  const page = await app.firstWindow();
  page.on('pageerror', (err) => console.error('PAGE ERROR:', err.message));
  return { app, page };
}

export async function provision(page: Page) {
  await page.getByTestId('provision').waitFor();
  await page.getByTestId('prov-username').fill(TEST_USER.username);
  await page.getByTestId('prov-password').fill(TEST_USER.password);
  await page.getByTestId('prov-password2').fill(TEST_USER.password);
  await page.getByTestId('prov-key').fill(TEST_USER.key);
  await page.getByTestId('prov-key2').fill(TEST_USER.key);
  await page.getByTestId('prov-submit').click();
  await page.getByTestId('signin').waitFor();
}

export async function signIn(page: Page, username = TEST_USER.username, password = TEST_USER.password) {
  await page.getByTestId('username').fill(username);
  await page.getByTestId('password').fill(password);
  await page.getByTestId('password').press('Enter');
}

/** After the admin signs in, Beta 3 asks once to set up shared contacts – choose LATER (or set it up). */
export async function dismissContactsSetup(page: Page, setUp = false) {
  // 26.1.1: a fresh installation first shows the administrator's drive assignment page.
  const drives = page.getByTestId('dialog-drives');
  try { await drives.waitFor({ timeout: 4000 }); await page.getByTestId('drives-finish').click(); await expect(drives).toBeHidden(); } catch { /* not shown */ }
  const d = page.getByTestId('dialog-contacts-setup');
  try { await d.waitFor({ timeout: 4000 }); } catch { return; }
  if (setUp) { await page.getByTestId('contacts-setup-key').fill(TEST_USER.key); await page.getByTestId('contacts-setup-ok').click(); }
  else await page.getByTestId('contacts-setup-later').click();
  await expect(d).toBeHidden();
}

export async function ready(e: Env, opts: { setUpContacts?: boolean; extra?: Record<string, string> } = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const r = await launch(e, opts.extra);
  await provision(r.page);
  await signIn(r.page);
  await expect(r.page.getByTestId('landing')).toBeVisible();
  await dismissContactsSetup(r.page, opts.setUpContacts);
  return r;
}

/** Locator scoped to the active app's layers (inactive apps stay mounted but hidden). */
export const activeLayer = (page: Page) => page.locator('.app-layer[data-active="true"]');
export const goHome = (page: Page) => activeLayer(page).getByTestId('home').click();
export const openApp = async (page: Page, id: string) => {
  if ((await page.getByTestId('shell').getAttribute('data-active-app')) !== 'landing') await goHome(page);
  await page.getByTestId(`launch-${id}`).click();
  await expect(page.getByTestId('shell')).toHaveAttribute('data-active-app', id);
};

/**
 * Inject F-keys through Electron's native input path (webContents.sendInputEvent), which —
 * unlike Playwright's CDP keyboard — passes through `before-input-event` like real hardware keys.
 */
export async function fkey(app: ElectronApplication, key: string, type: 'keyDown' | 'keyUp') {
  await app.evaluate(({ BrowserWindow }, a) => {
    BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({ type: a.type, keyCode: a.key });
  }, { key, type });
}
export const fdown = (app: ElectronApplication, k: string) => fkey(app, k, 'keyDown');
export const fup = (app: ElectronApplication, k: string) => fkey(app, k, 'keyUp');
export async function fpress(app: ElectronApplication, k: string) { await fdown(app, k); await fup(app, k); }
