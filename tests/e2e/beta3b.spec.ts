import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, fpress, launch, openApp, provision, signIn, tempEnv, TEST_USER, dismissContactsSetup } from './helpers';

test.describe.configure({ timeout: 150_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;

/** Fake signal-cli (same protocol as the real CLI's link + jsonRpc). */
function fakeSignal(dir: string) {
  const f = path.join(dir, 'signal-cli');
  fs.writeFileSync(f, `#!/usr/bin/env node
const fs = require('fs'), path = require('path');
const a = process.argv.slice(2); const cfg = a[a.indexOf('--config') + 1];
if (a.includes('link')) { console.log('sgnl://linkdevice?uuid=TEST&pub_key=KEY');
  setTimeout(() => { fs.mkdirSync(path.join(cfg, 'data'), { recursive: true }); fs.writeFileSync(path.join(cfg, 'data', 'accounts.json'), JSON.stringify({ accounts: [{ number: '+61400000000' }] })); console.log('Associated with: +61400000000'); process.exit(0); }, 1500);
} else { const rl = require('readline').createInterface({ input: process.stdin });
  rl.on('line', (l) => { const m = JSON.parse(l); let r = {}; if (m.method === 'listContacts') r = [{ number: '+61411111111', name: 'Base' }]; if (m.method === 'listGroups') r = [{ id: 'G1', name: 'Patrol' }];
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: r }) + '\\n'); });
  setInterval(() => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', method: 'receive', params: { envelope: { sourceNumber: '+61411111111', sourceName: 'Base', timestamp: Date.now(), dataMessage: { message: 'Radio check' } } } }) + '\\n'), 1500);
}`);
  fs.chmodSync(f, 0o755);
  return f;
}

test('Coms: WLAN/Ethernet/BT placeholders off Windows, Cellular contacts (encrypted, shared), Signal linking + chats, F3 isolation', async () => {
  const e = tempEnv();
  const fakeDir = path.join(path.dirname(e.dataDir), 'fake-bin');
  fs.mkdirSync(fakeDir, { recursive: true });
  const sig = fakeSignal(fakeDir);
  const { app, page } = await launch(e, { GRAYGUSE_SIGNAL_CLI: sig });
  await provision(page);
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await dismissContactsSetup(page, true);
  await fpress(app, 'F2');
  await openApp(page, 'coms');

  await activeLayer(page).getByTestId('conn-wlan').click();
  await expect(page.getByTestId('wlan-linux')).toContainText('LINUX BUILD *');
  await activeLayer(page).getByTestId('conn-ethernet').click();
  await expect(page.getByTestId('coms-ethernet')).toContainText('LINUX BUILD *');
  await activeLayer(page).getByTestId('conn-bluetooth').click();
  await expect(page.getByTestId('bt-err')).toContainText('LINUX BUILD *');

  // Cellular: contacts locked → unlock with own key → add contact → saved encrypted
  await activeLayer(page).getByTestId('conn-cellular').click();
  await page.getByTestId('contacts-key').fill('wrong-key-123');
  await page.getByTestId('contacts-unlock').click();
  await expect(page.getByTestId('contacts-msg')).toContainText('INCORRECT');
  await page.getByTestId('contacts-key').fill(TEST_USER.key);
  await page.getByTestId('contacts-unlock').click();
  await page.getByTestId('contact-new').click();
  await page.getByTestId('contact-name').fill('Base Ops');
  await page.getByTestId('contact-num-0').fill('+61 400 123 456');
  await page.getByTestId('contact-notes').fill('Night duty line');
  await page.getByTestId('contact-save').click();
  await expect(page.getByTestId('contacts-list')).toContainText('Base Ops');
  const vault = fs.readFileSync(path.join(e.pcDir, 'office', 'contacts.ggvault'), 'utf8');
  expect(vault).not.toContain('Base Ops');
  await page.getByTestId('dial-number').fill('+61400123456');
  await page.getByTestId('dial-call').click();
  await expect(page.getByTestId('toast').last()).toContainText('NO PAIRED PHONE');
  await page.getByTestId('kde-toggle').click();
  await expect(page.getByTestId('kde-toggle')).toHaveText('ON');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'b3-cellular.png') });
  await page.getByTestId('kde-toggle').click();

  // Signal: link via QR → forwarding → elect a chat → receive
  await activeLayer(page).getByTestId('conn-signal').click();
  await page.getByTestId('signal-link').click();
  await expect(page.getByTestId('signal-qr').locator('svg')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'b3-signal-qr.png') });
  await expect(page.getByTestId('signal-toggle')).toHaveText('FORWARDING ON', { timeout: 15000 });
  await expect(page.getByTestId('signal-available')).toContainText('Patrol');
  const baseBox = page.getByTestId('signal-available').locator('label', { hasText: 'Base' }).locator('input');
  await baseBox.click();
  await expect(baseBox).toBeChecked();
  await activeLayer(page).locator('.tabs .btn', { hasText: 'Base' }).click();
  await expect(page.getByTestId('signal-chat')).toContainText('Radio check', { timeout: 10000 });

  // F3: isolation report on a non-Windows machine; Signal stops and restarts afterwards
  await fpress(app, 'F3');
  await expect(page.getByTestId('toast').last()).toContainText('ETHERNET: LINUX BUILD *');
  await expect(page.getByTestId('signal-toggle')).toHaveText('FORWARDING OFF');
  await fpress(app, 'F3');
  await expect(page.getByTestId('signal-toggle')).toHaveText('FORWARDING ON', { timeout: 10000 });
  await app.close();
});
