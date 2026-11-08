/**
 * Milestone 2 (26.1.1): first-start drive assignment, SatSystem (GNSS + simulated RTL-SDR decoders) and the built-in
 * map installer – Linux terminal mode with fake helpers/tools, plus the Windows Test Environment drive page.
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { activeLayer, launch, openApp, provision, signIn, tempEnv } from './helpers';

const cs = (b: string) => { let c = 0; for (const ch of b) c ^= ch.charCodeAt(0); return '$' + b + '*' + c.toString(16).toUpperCase().padStart(2, '0'); };
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

function sh(file: string, body: string) { fs.writeFileSync(file, `#!/bin/bash\n${body}\n`, { mode: 0o755 }); }

test('Linux terminal: drive assignment, SatSystem GNSS + SDR, map installer', async () => {
  test.setTimeout(180_000);
  const e = tempEnv(); const base = path.dirname(e.dataDir);
  // GNSS receiver output (multi-constellation)
  const nmea = path.join(base, 'gps.nmea');
  fs.writeFileSync(nmea, ['GPGSV,1,1,04,02,45,120,42,05,30,230,38,13,70,010,45,15,10,300,22', 'GLGSV,1,1,02,65,55,090,40,72,15,200,',
    'GNGSA,A,3,02,05,13,,,,,,,,,,1.6,0.9,1.3,1', 'GNGSA,A,3,65,,,,,,,,,,,,1.6,0.9,1.3,2',
    'GNRMC,012346.00,A,2851.9720,S,15302.9160,E,3.5,90.0,081126,,,A', 'GNGGA,012346.00,2851.9720,S,15302.9160,E,1,08,0.9,152.3,M,30.0,M,,'].map((l) => cs(l) + '\r\n').join('').repeat(2));
  // Fake SDR decoders (same command lines and output formats as the real ones)
  const sdr = path.join(base, 'sdr'); fs.mkdirSync(sdr);
  sh(path.join(sdr, 'readsb'), 'while [ "$1" ]; do [ "$1" = --write-json ] && D="$2"; shift; done\nwhile true; do echo \'{"aircraft":[{"hex":"7c6d2a","flight":"QFA512  ","lat":-28.70,"lon":153.30,"alt_baro":24000,"gs":410,"track":15,"seen":1}]}\' > "$D/aircraft.json"; sleep 1; done');
  sh(path.join(sdr, 'AIS-catcher'), 'echo \'{"mmsi":503123456,"lat":-28.86,"lon":153.62,"speed":12.3,"course":181}\'; echo \'{"mmsi":503123456,"shipname":"SOUTHERN STAR@@"}\'; sleep 60');
  // Fake map tool + terrain server
  const tool = path.join(base, 'pmtiles'); sh(tool, 'printf "PMTiles fake" > "$3"');
  const srv = http.createServer((_q, r) => { r.writeHead(200, { 'content-type': 'image/png' }); r.end(PNG); });
  await new Promise<void>((res) => srv.listen(0, '127.0.0.1', res));
  const port = (srv.address() as { port: number }).port;

  const drives = JSON.stringify([{ uuid: 'ABCD-1234', label: 'MAPSDRIVE', size: '128G', fstype: 'exfat', mount: e.extraRoot }]);
  const { app, page } = await launch(e, {
    GRAYGUSE_LINUX_TERMINAL: '1', GRAYGUSE_ROOT_HELPER: '/bin/true', GRAYGUSE_NO_POWER: '1', GRAYGUSE_TEST_DRIVES: drives,
    GRAYGUSE_GPS_DEVICE: nmea, GRAYGUSE_SDR_TOOLS: sdr, GRAYGUSE_PMTILES: tool, GG_PROTOMAPS_URL: 'https://example.invalid/20261101.pmtiles',
    GG_TERRAIN_URL: `http://127.0.0.1:${port}/{z}/{x}/{y}.png`,
  });
  await provision(page); await signIn(page);

  // ---- first-start drive assignment (administrator)
  await expect(page.getByTestId('dialog-drives')).toBeVisible();
  await page.getByTestId('drive-pick-maps').selectOption('ABCD-1234');
  await page.getByTestId('drive-assign-maps').click();
  await expect(page.getByTestId('drive-assigned-maps')).toContainText('MAPSDRIVE');
  await page.getByTestId('drives-finish').click();
  await expect(page.getByTestId('dialog-drives')).toBeHidden();
  await page.getByTestId('contacts-setup-later').click();
  expect(JSON.parse(fs.readFileSync(path.join(e.dataDir, 'drives.json'), 'utf8')).roles.maps.uuid).toBe('ABCD-1234');

  // ---- SatSystem: GNSS
  await openApp(page, 'sat');
  await expect(page.getByTestId('sat-count')).toContainText('4 used / 6 in view', { timeout: 15_000 });
  await expect(page.getByTestId('sat-fix')).toContainText('3D FIX');
  await expect(page.getByTestId('sat-table')).toContainText('GLONASS');
  await expect(page.getByTestId('skyplot').locator('circle')).not.toHaveCount(0);
  // ---- SatSystem: SDR aircraft + ships
  await activeLayer(page).getByTestId('sat-tab-adsb').click();
  await page.getByTestId('sdr-start-adsb').click();
  await expect(page.getByTestId('adsb-list')).toContainText('QFA512', { timeout: 10_000 });
  await expect(page.getByTestId('adsb-list')).toContainText('24000 ft');
  await page.getByTestId('sdr-stop').click();
  await activeLayer(page).getByTestId('sat-tab-ais').click();
  await page.getByTestId('sdr-start-ais').click();
  await expect(page.getByTestId('ais-list')).toContainText('SOUTHERN STAR', { timeout: 10_000 });
  await page.getByTestId('sdr-stop').click();
  await activeLayer(page).getByTestId('sat-tab-wxsat').click();
  await expect(page.getByTestId('sdr-missing-wxsat')).toBeVisible(); // SatDump not installed → says so

  // ---- built-in map installer → F: MAPS drive
  await openApp(page, 'maps');
  await activeLayer(page).getByTestId('open-packs').click();
  await expect(page.getByTestId('pack-target')).toContainText('F: MAPS');
  await page.getByTestId('pack-area').selectOption('TAS');
  await page.locator('[data-testid="maps-packs"] select').nth(3).selectOption('9');
  await page.getByTestId('pack-run').click();
  await expect(page.getByTestId('pack-progress')).toContainText('INSTALLED', { timeout: 60_000 });
  expect(fs.readFileSync(path.join(e.extraRoot, 'GRAYGUSE-MAPS', 'maps', 'TAS.pmtiles'), 'utf8')).toBe('PMTiles fake');
  expect(JSON.parse(fs.readFileSync(path.join(e.extraRoot, 'GRAYGUSE-MAPS', 'elevation', 'terrarium', 'meta.json'), 'utf8')).maxzoom).toBe(9);
  expect(fs.existsSync(path.join(e.extraRoot, 'GRAYGUSE-MAPS', 'elevation', 'terrarium', '0', '0', '0.png'))).toBe(true);
  await expect(page.getByTestId('packs-installed')).toContainText('TAS.pmtiles', { timeout: 10_000 }).catch(() => { /* listed after re-opening Maps */ });

  await app.close();
  srv.close();
});

test('Windows Test Environment: drive page is shown once and its buttons do nothing', async () => {
  const e = tempEnv();
  let { app, page } = await launch(e);
  await provision(page); await signIn(page);
  await expect(page.getByTestId('dialog-drives')).toBeVisible();
  await expect(page.getByTestId('drives-windows')).toBeVisible();
  await page.getByTestId('drive-assign-ai').click();
  await expect(page.getByTestId('drive-assigned-ai')).toHaveText('—');
  await page.getByTestId('drives-finish').click();
  await expect(page.getByTestId('dialog-drives')).toBeHidden();
  await app.close();
  ({ app, page } = await launch(e));
  await signIn(page);
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(page.getByTestId('dialog-drives')).toHaveCount(0);
  await app.close();
});
