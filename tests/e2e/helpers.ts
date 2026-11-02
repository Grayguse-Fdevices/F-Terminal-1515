import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Test-only credentials. Real credentials are never placed in the repository.
export const TEST_USER = { username: 'tester', password: '135790', key: 'test-encryption-key' };

export function tempDataDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'grayguse-e2e-'));
}

export async function launch(dataDir: string): Promise<{ app: ElectronApplication; page: Page }> {
  const env = { ...process.env, GRAYGUSE_DATA_DIR: dataDir, GRAYGUSE_WINDOW_SIZE: '1600x1000' } as Record<string, string>;
  delete env.NODE_OPTIONS; // Electron rejects some Node options set in CI shells
  const app = await electron.launch({ args: ['.', '--windowed', '--no-sandbox'], env });
  const page = await app.firstWindow();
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
