/**
 * GrayGuse 1.1 Linux terminal mode with a FAKE root helper (records what it was asked to do; erases nothing).
 * Covers: Disk Passphrase zeroise from the sign-in screen, F3 isolation through the helper, signed USB update
 * (per-user time zone), maintenance section, Chromebook top-row aliases.
 */
import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, dismissContactsSetup, fdown, fpress, fup, launch, openApp, provision, signIn, tempEnv, TEST_USER } from './helpers';

const DISK = 'correct disk passphrase';

function fakeHelper(dir: string) {
  const log = path.join(dir, 'helper.log');
  const script = path.join(dir, 'gg-root-fake.sh');
  fs.writeFileSync(script, `#!/bin/bash
echo "$*" >> "${log}"
case "$1" in
  verify-disk-passphrase) read -r p; [ "$p" = "${DISK}" ] && exit 0; exit 2 ;;
  zeroise|isolate|restore|timezone|radio|maintenance) exit 0 ;;
  *) echo "unknown $1" >&2; exit 64 ;;
esac
`, { mode: 0o755 });
  return { script, log, read: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '') };
}

function linuxEnv(base: string, helper: string) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(path.join(base, 'update-key.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
  fs.writeFileSync(path.join(base, 'terminal.json'), JSON.stringify({ terminalId: 'FT1515-TEST' }));
  return {
    privateKey,
    extra: { GRAYGUSE_LINUX_TERMINAL: '1', GRAYGUSE_ROOT_HELPER: helper, GRAYGUSE_NO_POWER: '1', GRAYGUSE_UPDATE_KEY: path.join(base, 'update-key.pem'), GRAYGUSE_TERMINAL_JSON: path.join(base, 'terminal.json') },
  };
}

test('Linux terminal: zeroise from the sign-in screen needs the Disk Passphrase', async () => {
  const e = tempEnv(); const base = path.dirname(e.dataDir);
  const h = fakeHelper(base); const L = linuxEnv(base, h.script);
  const { app, page } = await launch(e, L.extra);
  await provision(page);
  await fdown(app, 'F10'); await page.waitForTimeout(3300); await fup(app, 'F10');
  await expect(page.getByTestId('dialog-zeroise')).toBeVisible();
  await expect(page.getByTestId('zeroise-label')).toHaveText('ZEROISE – ERASE THIS TERMINAL');
  await page.getByTestId('zeroise-passphrase').fill('wrong one');
  await page.getByTestId('confirm-zeroise').click();
  await expect(page.getByTestId('zeroise-error')).toContainText(/DISK PASSPHRASE/i);
  expect(h.read()).not.toMatch(/^zeroise/m);
  await page.getByTestId('zeroise-passphrase').fill(DISK);
  await page.getByTestId('confirm-zeroise').click();
  await expect(page.getByTestId('zeroised')).toBeVisible();
  await expect.poll(h.read).toMatch(/^zeroise$/m);
  expect(h.read()).not.toContain(DISK); // passphrase only on stdin, never in arguments
  await app.close();
});

test('Linux terminal: F3 via helper, top-row keys, signed time-zone update, maintenance', async () => {
  const e = tempEnv(); const base = path.dirname(e.dataDir);
  const h = fakeHelper(base); const L = linuxEnv(base, h.script);
  // A signed settings-only update on the "SD card"
  const upd = path.join(e.extraRoot, 'GRAYGUSE-UPDATE'); fs.mkdirSync(upd, { recursive: true });
  const text = Buffer.from(JSON.stringify({ format: 'grayguse-update/1', id: 'REQ-2026-0007', created: '2026-11-08T09:00+11:00', terminal: 'FT1515-TEST', description: 'User 1 to Perth time', userSettings: [{ user: 1, timeZone: 'Australia/Perth' }] }));
  fs.writeFileSync(path.join(upd, 'update.json'), text);
  fs.writeFileSync(path.join(upd, 'update.json.sig'), crypto.sign(null, text, L.privateKey));

  const cs = (b: string) => { let c = 0; for (const ch of b) c ^= ch.charCodeAt(0); return '$' + b + '*' + c.toString(16).toUpperCase().padStart(2, '0'); };
  const nmea = path.join(base, 'gps.nmea');
  fs.writeFileSync(nmea, (cs('GPGGA,012345.00,2851.9720,S,15302.9160,E,1,08,0.9,152.3,M,30.0,M,,') + '\r\n').repeat(3));
  const { app, page } = await launch(e, { ...L.extra, GRAYGUSE_GPS_DEVICE: nmea });
  await provision(page); await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await dismissContactsSetup(page);

  await fpress(app, 'F3');
  await expect.poll(h.read).toMatch(/^isolate$/m);
  await fpress(app, 'F3');
  await expect.poll(h.read).toMatch(/^restore$/m);

  // Top-row fallback: "back" key = F1 (quiet) when keyd is not running
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({ type: 'keyDown', keyCode: 'BrowserBack' }); BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({ type: 'keyUp', keyCode: 'BrowserBack' }); });

  // USB GPS: position button and dot in Maps
  await openApp(page, 'maps');
  await page.getByTestId('box-explore').click();
  await expect(page.getByTestId('gps-centre')).toContainText('56J', { timeout: 15000 });
  await expect(page.getByTestId('gps-dot')).toBeVisible();

  await openApp(page, 'sysfunc');
  await expect(page.getByTestId('exit-grayguse')).toHaveText('RESTART GRAYGUSE');
  await activeLayer(page).getByTestId('sys-sec-maint').click();
  await expect(page.getByTestId('maint-info')).toContainText('FT1515-TEST');
  await expect(page.getByTestId('maint-info')).toContainText('INSTALLED');
  await page.getByTestId('maint-scan').click();
  await expect(page.getByTestId('maint-found')).toContainText('REQ-2026-0007');
  await expect(page.getByTestId('maint-found')).toContainText('SIGNED ✓');
  await page.getByTestId('maint-apply').click(); await page.getByTestId('maint-apply').click();
  await expect(page.getByTestId('maint-msg')).toContainText('REQ-2026-0007 APPLIED');
  await expect(page.getByTestId('maint-info')).toContainText('User 1: Australia/Perth');
  await expect.poll(h.read).toMatch(/^timezone Australia\/Perth$/m);
  await expect(page.getByTestId('maint-found')).toContainText('ALREADY APPLIED');

  // Maintenance console needs the admin credentials again
  await page.getByTestId('maint-user').fill(TEST_USER.username);
  await page.getByTestId('maint-pass').fill('wrong');
  await page.getByTestId('maint-console').click();
  await expect(page.getByTestId('maint-msg')).toContainText('INCORRECT');
  await page.getByTestId('maint-user').fill(TEST_USER.username);
  await page.getByTestId('maint-pass').fill(TEST_USER.password);
  await page.getByTestId('maint-console').click();
  await expect(page.getByTestId('maint-msg')).toContainText('CTRL+ALT+F2');
  await expect.poll(h.read).toMatch(/^maintenance$/m);

  // Tampered update is refused
  fs.writeFileSync(path.join(upd, 'update.json'), text.toString().replace('REQ-2026-0007', 'REQ-2026-0008'));
  await page.getByTestId('maint-scan').click();
  await expect(page.getByTestId('maint-found')).toContainText('BAD SIGNATURE');
  await app.close();
});
