import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { activeLayer, fdown, fup, openApp, ready, tempEnv, TEST_USER } from './helpers';
import { fakeLlm, pdf, png, terrain } from './fixtures';

test.describe.configure({ timeout: 150_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;
const shot = async (page: import('@playwright/test').Page, name: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `b2-${name}.png`) }); };

test('Coms: radio types, channel entry, PTT WAIT/tail, Morse loopback + translate, export/update note', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e);
  await openApp(page, 'coms');
  await expect(page.getByTestId('coms-select')).toBeVisible();
  await expect(page.getByTestId('ptt-button')).toHaveCount(0); // no PTT on the radio-type screen
  await page.getByTestId('box-UHF').click();

  const tune = page.getByTestId('tune');
  await expect(tune).toHaveValue('CH11');
  await tune.fill('5'); await tune.press('Enter');
  await expect(tune).toHaveValue('CH05');
  await expect(page.getByTestId('chan-info')).toHaveClass(/emergency/);
  await expect(page.getByTestId('chan-info')).toContainText('476.5250 MHz');
  await expect(page.getByTestId('coms-help')).toContainText('CH05');
  await page.getByTestId('tune-up').click();
  await expect(tune).toHaveValue('CH06');
  await tune.fill('81'); await tune.press('Enter');
  await expect(tune).toHaveValue('CH06'); // out of range rejected
  await tune.fill('5'); await tune.press('Enter');
  await expect(page.getByTestId('ind-UHF')).toContainText('CH05');

  // F4: WAIT (green/magenta) for 0.5 s → ACTIVE → 0.3 s tail after release
  await fdown(app, 'F4');
  await expect(page.getByTestId('ptt-wait')).toBeVisible();
  await expect(page.getByTestId('ptt-wait')).toHaveClass(/msg-info/);
  await expect(page.getByTestId('ptt-button')).toHaveText('PTT ACTIVE');
  await expect(page.getByTestId('ptt-wait')).toBeHidden();
  await fup(app, 'F4');
  await expect(page.getByTestId('flag-ptt')).toBeVisible(); // tail still transmitting
  await expect(page.getByTestId('ptt-button')).toHaveText('PUSH TO TALK (F4)');
  await shot(page, 'coms-uhf');

  // Morse → simulated loopback → translate
  await page.getByTestId('morse-input').fill('TESTING ON CHANNEL 5');
  await page.getByTestId('morse-tx').click();
  await expect(page.getByTestId('transcript')).toContainText('- . ... - .. -. --.', { timeout: 40_000 });
  await page.getByTestId('translate-morse').click();
  await expect(page.getByTestId('transcript')).toContainText('= TESTING ON CHANNEL 5');

  // Export to a new Office note, then update it
  await expect(page.getByTestId('update-note')).toHaveCount(0);
  await page.getByTestId('export-note').click();
  await expect(page.getByTestId('update-note')).toBeVisible();
  const notesDir = path.join(e.pcDir, 'office', 'notes');
  const files = fs.readdirSync(notesDir);
  expect(files).toHaveLength(1);
  expect(files[0]).toMatch(/^UHF-CH05-\d{2}[A-Z]{3}\d{4}-\d{4}Z-USER1\.txt$/);
  const note = fs.readFileSync(path.join(notesDir, files[0]), 'utf8');
  expect(note.startsWith('[SEC=OFFICIAL]')).toBe(true);
  expect(note).toContain('TESTING ON CHANNEL 5');
  await page.getByTestId('update-note').click();
  await expect(page.getByTestId('toast').last()).toContainText('NOTE UPDATED');
  expect(fs.readdirSync(notesDir)).toHaveLength(1);

  // VHF in MHz, receive-only entries refuse PTT; HF in kHz
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-VHF').click();
  await expect(tune).toHaveValue('156.800');
  await expect(page.getByTestId('chan-info')).toContainText('Distress, Safety and Calling');
  await tune.fill('161.55'); await tune.press('Enter');
  await expect(page.getByTestId('chan-info')).toContainText('receive only');
  await expect(page.getByTestId('ptt-button')).toBeDisabled();
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-HF').click();
  await expect(tune).toHaveValue('8291.0');
  await expect(page.getByTestId('chan-list')).toContainText('4125 kHz');
  await shot(page, 'coms-hf');

  // Office shows the exported note
  await openApp(page, 'office');
  await expect(page.getByTestId('notes-list')).toContainText('UHF-CH05');
  await app.close();
});

test('Office: notes, scientific calculator, timers on the banner, calendar', async () => {
  const e = tempEnv();
  const { app, page } = await ready(e);
  await openApp(page, 'office');
  await page.getByTestId('box-notes').click();
  await page.getByTestId('note-title').fill('Patrol plan');
  await page.getByTestId('note-body').fill('Depart 0500.');
  await page.getByTestId('note-save').click();
  await expect(page.getByTestId('notes-list')).toContainText('Patrol plan');
  const n = fs.readFileSync(path.join(e.pcDir, 'office', 'notes', 'Patrol plan.txt'), 'utf8');
  expect(n).toMatch(/^\[SEC=OFFICIAL\]\nTITLE: Patrol plan\nCREATED: \d{2}[A-Z]{3}\d{4} \d{4}Z/);

  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-calc').click();
  await page.getByTestId('calc-expr').fill('2*sin(30)+sqrt(16)');
  await page.getByTestId('calc-eq').click();
  await expect(page.getByTestId('calc-result')).toHaveText('5');
  await page.getByTestId('calc-name').fill('Check');
  await page.getByTestId('calc-save').click();
  await expect(page.getByTestId('saved-calcs')).toContainText('Check');
  await page.getByTestId('calc-expr').fill('1/0');
  await page.getByTestId('calc-eq').click();
  await expect(page.getByTestId('calc-result')).toContainText('Division by zero');

  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-time').click();
  await page.getByTestId('timer-name').fill('H-Hour');
  await page.getByTestId('timer-kind-countdown').click();
  await page.getByTestId('timer-m').fill('5');
  await page.getByTestId('timer-add').click();
  await page.getByTestId('timer-start').first().click();
  await expect(page.getByTestId('banner-timer')).toContainText('H-Hour');
  await expect(page.getByTestId('banner-timer')).toContainText('04min');
  await page.getByTestId('timer-name').fill('Stopwatch A');
  await page.getByTestId('timer-kind-stopwatch').click();
  await page.getByTestId('timer-add').click();
  await expect(page.getByTestId('timer-row')).toHaveCount(2);
  const timersFile = path.join(e.pcDir, 'office', 'timers.json');
  await expect.poll(() => (fs.existsSync(timersFile) ? JSON.parse(fs.readFileSync(timersFile, 'utf8')).timers.length : 0)).toBe(2);

  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-calendar').click();
  const title = await page.getByTestId('cal-title').textContent();
  for (let i = 0; i < 70; i++) await page.getByTestId('cal-next').click({ force: true }).catch(() => {});
  await expect(page.getByTestId('cal-next')).toBeDisabled();
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-calendar').click();
  expect(title).toBeTruthy();
  await page.getByTestId('ev-title').fill('Resupply');
  await page.getByTestId('ev-time').fill('0800');
  await page.getByTestId('ev-add').click();
  await expect.poll(() => fs.readFileSync(path.join(e.pcDir, 'office', 'calendar.json'), 'utf8')).toContain('Resupply');
  await shot(page, 'office-calendar');
  await app.close();
});

test('Lookup files/articles/LLM, Medical (encrypted), Image import + edit', async () => {
  const e = tempEnv();
  fs.mkdirSync(path.join(e.pcDir, 'articles'), { recursive: true });
  fs.writeFileSync(path.join(e.pcDir, 'articles', 'Water purification.pdf'), pdf('Boil water for one minute'));
  fs.mkdirSync(path.join(e.pcDir, 'medical', 'Med Info'), { recursive: true });
  fs.writeFileSync(path.join(e.pcDir, 'medical', 'Med Info', 'Tourniquet.pdf'), pdf('Tourniquet guide'));
  fs.writeFileSync(path.join(e.extraRoot, 'DSC0001.png'), png(64, 48, (x, y) => [x * 4, y * 5, 120]));
  fakeLlm(e.aiDir);
  const { app, page } = await ready(e);

  // ---- Lookup
  await openApp(page, 'lookup');
  await page.getByTestId('box-files').click();
  for (const f of ['downloads', 'use grayguse', 'RATEL', 'NAV', 'medical', 'photos', 'videos', 'procedures', 'survival', 'office', 'articles']) {
    await expect(page.getByTestId(`tile-${f}`)).toBeVisible();
  }
  const cols = await page.locator('[data-testid="fb-files"] .fb-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(5);
  await shot(page, 'lookup-files');
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-articles').click();
  await page.getByTestId('tile-Water purification.pdf').click();
  await expect(page.getByTestId('pdf-host').locator('canvas')).toHaveCount(1);
  await activeLayer(page).getByTestId('subback').click();
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-llm').click();
  await expect(page.getByTestId('llm-model')).toHaveValue('qwen3-8b-q4_k_m.gguf');
  await page.getByTestId('llm-start').click();
  await expect(page.getByTestId('llm-phase')).toContainText('RUNNING', { timeout: 30_000 });
  await page.getByTestId('llm-input').fill('How do I stop bleeding?');
  await page.getByTestId('llm-send').click();
  await expect(page.getByTestId('chat')).toContainText('Apply direct pressure.');
  await expect(page.getByTestId('chat')).not.toContainText('<think>');
  await shot(page, 'lookup-llm');
  await activeLayer(page).getByTestId('llm-stop').click();
  await expect(page.getByTestId('llm-phase')).toContainText('READY');

  // ---- Medical
  await openApp(page, 'medical');
  await expect(page.getByTestId('med-locked')).toBeVisible();
  await page.getByTestId('med-key').fill('not-the-key');
  await page.getByTestId('med-unlock').click();
  await expect(page.getByTestId('med-key-err')).toContainText('INCORRECT ENCRYPTION KEY');
  await page.getByTestId('med-key').fill(TEST_USER.key);
  await page.getByTestId('med-unlock').click();
  await page.getByTestId('box-casevac').click();
  await expect(page.getByTestId('med-editor')).toContainText('[SEC=OFFICIAL - SENSITIVE MEDICAL DATA]');
  await page.getByTestId('med-title').fill('Casualty Bravo');
  await page.getByTestId('med-l1').fill('56H LH 34368 50948');
  await page.getByTestId('med-injuries').fill('GSW left thigh');
  await page.getByTestId('med-save').click();
  await expect(page.getByTestId('med-list')).toContainText('Casualty Bravo');
  const logs = fs.readdirSync(path.join(e.pcDir, 'medical', 'logs'));
  expect(logs).toHaveLength(1);
  const enc = fs.readFileSync(path.join(e.pcDir, 'medical', 'logs', logs[0]), 'utf8');
  expect(enc).not.toContain('Bravo'); expect(enc).not.toContain('thigh');
  await page.getByTestId('med-export').click();
  await expect.poll(() => fs.readdirSync(path.join(e.pcDir, 'medical', 'exports')).length, { timeout: 20_000 }).toBe(1);
  const pdfName = fs.readdirSync(path.join(e.pcDir, 'medical', 'exports'))[0];
  expect(fs.readFileSync(path.join(e.pcDir, 'medical', 'exports', pdfName)).subarray(0, 5).toString()).toBe('%PDF-');
  await shot(page, 'medical-casevac');
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-medinfo').click();
  await expect(page.getByTestId('tile-Tourniquet.pdf')).toBeVisible();
  // leaving the app locks it
  await openApp(page, 'office');
  await openApp(page, 'medical');
  await expect(page.getByTestId('med-locked')).toBeVisible();

  // ---- Image Analyse
  await openApp(page, 'image');
  await page.getByTestId('box-import').click();
  await expect(page.getByTestId('media-SDCARD')).toBeVisible();
  await page.getByTestId('tile-DSC0001.png').click();
  await page.getByTestId('imp-local').click();
  await expect(page.getByTestId('toast').last()).toContainText('IMPORTED 1 FILE');
  expect(fs.existsSync(path.join(e.pcDir, 'photos', 'DSC0001.png'))).toBe(true);
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-images').click();
  await page.getByTestId('tile-DSC0001.png').click();
  await expect(page.getByTestId('image-view')).toBeVisible();
  await page.getByTestId('img-edit').click();
  await expect(page.getByTestId('edit-canvas')).toBeVisible();
  await page.getByTestId('rot-right').click();
  await expect.poll(() => page.getByTestId('edit-canvas').evaluate((c: HTMLCanvasElement) => `${c.width}x${c.height}`)).toBe('48x64');
  await page.getByTestId('exp-fmt').selectOption('image/png');
  await page.getByTestId('exp-save').click();
  await expect.poll(() => fs.readdirSync(path.join(e.pcDir, 'photos', 'edited')).length).toBe(1);
  const out = path.join(e.pcDir, 'photos', 'edited', fs.readdirSync(path.join(e.pcDir, 'photos', 'edited'))[0]);
  const ihdr = fs.readFileSync(out);
  expect([ihdr.readUInt32BE(16), ihdr.readUInt32BE(20)]).toEqual([48, 64]);
  await shot(page, 'image-edit');
  await app.close();
});

test('Maps: explore, POIs with elevation, routes with ETA/headings, weather offline handling', async () => {
  const e = tempEnv();
  terrain(e.pcDir, 123);
  const { app, page } = await ready(e);
  await openApp(page, 'maps');
  await expect(page.getByTestId('maps-home')).toContainText('TERRAIN');
  await page.getByTestId('box-explore').click();
  const map = page.getByTestId('map');
  await expect(map.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('map-readout')).toContainText('56J');
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByTestId('poi-name').fill('RV ALPHA');
  await page.getByTestId('poi-save').click();
  await expect(page.getByTestId('poi-list')).toContainText('RV ALPHA');
  await expect(page.getByTestId('poi-list')).toContainText('123 m');
  await shot(page, 'maps-explore');

  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-routes').click();
  await page.getByTestId('route-new').click();
  await page.getByTestId('route-mot').selectOption('camo');
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.2);
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.3);
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.4);
  await expect(page.getByTestId('route-row')).toHaveCount(3);
  await expect(page.getByTestId('route-row').nth(1)).toContainText('°');
  await expect(page.getByTestId('route-row').nth(2)).toContainText('123');
  await page.getByTestId('route-name').fill('NIGHT MOVE');
  await page.getByTestId('route-save').click();
  await expect(page.getByTestId('routes-list')).toContainText('NIGHT MOVE');
  const r = JSON.parse(fs.readFileSync(path.join(e.pcDir, 'NAV', 'routes', 'NIGHT MOVE.json'), 'utf8'));
  expect(r.mot).toBe('camo'); expect(r.speedKmh).toBe(1.5); expect(r.vertices).toHaveLength(3); expect(r.marking).toBe('[SEC=OFFICIAL]');
  await shot(page, 'maps-route');

  // Weather: no internet in the test environment → clear error, no fake data
  await activeLayer(page).getByTestId('subback').click();
  await page.getByTestId('box-weather').click();
  await expect(page.getByTestId('wx-err')).toContainText('WEATHER UNAVAILABLE', { timeout: 30_000 });
  await app.close();
});
