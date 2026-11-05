import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, dismissContactsSetup, fpress, launch, openApp, provision, signIn, tempEnv } from './helpers';

test.describe.configure({ timeout: 180_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;
const shot = async (page: Page, n: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); };

test('USB radio interface: audio in, PTT records the transmission and transcribes it on the terminal; FT1515 log', async () => {
  const e = tempEnv();
  // Stand-in for whisper-cli (the real engine is a Windows build): checks it was handed a 16 kHz WAV.
  const fake = path.join(path.dirname(e.dataDir), 'whisper-cli');
  fs.writeFileSync(fake, `#!/usr/bin/env node
const a = process.argv; const f = a[a.indexOf('-f') + 1]; const b = require('fs').readFileSync(f);
if (b.toString('latin1', 0, 4) !== 'RIFF' || b.readUInt32LE(24) !== 16000 || !a.includes('-m')) { process.exit(2); }
console.log('[00:00:00.000 --> 00:00:01.500]   Alpha bravo, radio check, over.');
`, { mode: 0o755 });
  fs.mkdirSync(path.join(e.pcDir, 'tools', 'whisper'), { recursive: true });
  fs.writeFileSync(path.join(e.pcDir, 'tools', 'whisper', 'ggml-base.en.bin'), Buffer.alloc(2_000_000, 1));
  const { app, page } = await launch(e, { GRAYGUSE_FAKE_MEDIA: '1', GRAYGUSE_WHISPER_CLI: fake });
  await provision(page); await signIn(page); await dismissContactsSetup(page);
  await fpress(app, 'F2');
  await openApp(page, 'coms');
  await page.getByTestId('box-UHF').click();
  await page.getByTestId('rio-usb').click();
  await expect(page.getByTestId('rio-speech')).toContainText('READY – ggml-base.en.bin');
  await page.getByTestId('rio-squelch').fill('100'); // the fake input beeps; keep the receiver closed for this test
  await page.getByTestId('rio-connect').click();
  await expect(page.getByTestId('rio-status')).toContainText('AUDIO OK');
  await expect(page.getByTestId('rio-status')).toContainText('PTT'); // OK if the machine has a serial port, N/A otherwise
  await expect(page.getByTestId('radio-live')).toHaveText('USB RADIO – LIVE');

  // Transmit 1.5 s (F4) → transcript line with the channel
  const ptt = page.getByTestId('ptt-button');
  const b = (await ptt.boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down();
  await expect(page.getByTestId('rio-state')).toContainText('TRANSMITTING');
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await expect(page.getByTestId('transcript')).toContainText('Alpha bravo, radio check, over.', { timeout: 30_000 });
  await expect(page.getByTestId('transcript')).toContainText('TX 1.');
  await expect(page.getByTestId('transcript')).toContainText('CH');
  await shot(page, 'b4-radio-usb');
  const log = await page.evaluate(() => (window as unknown as { grayguse: { radioLog: { list(): Promise<Array<{ dir: string; text: string }>> } } }).grayguse.radioLog.list());
  expect(log.at(-1)).toMatchObject({ dir: 'TX', text: 'Alpha bravo, radio check, over.' });

  // F3 disconnects the radio interface
  await fpress(app, 'F3');
  await expect(activeLayer(page).getByTestId('rio-status').first()).toContainText('OFF');
  await fpress(app, 'F3');
  await app.close();
});
