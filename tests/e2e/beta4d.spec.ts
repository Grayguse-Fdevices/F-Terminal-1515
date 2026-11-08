import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import { dismissContactsSetup, fpress, launch, openApp, provision, signIn, tempEnv, TEST_USER } from './helpers';
import { PhoneClient } from './companionClient';
import { openEnvelope, sealEnvelope, unwrapDataKey, type Envelope } from '../../src/core/companion/crypto';
import type { VaultRecord } from '../../src/core/companion/protocol';

test.describe.configure({ timeout: 240_000 });
const SHOTS = process.env.GRAYGUSE_SHOTS;
const shot = async (page: Page, n: string) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); };

async function pairPhone(page: Page, app: 'lite' | 'ft1515', name: string) {
  await page.getByTestId('comp-pair').click();
  const p = JSON.parse((await page.getByTestId('comp-pair-payload').textContent())!);
  const c = new PhoneClient(p.host, p.port, p.fp);
  await c.open();
  c.send({ t: 'pair', code: p.code, deviceId: `${app}-device-1`, name, app, v: 1 });
  const r = await c.next('paired');
  return { c, token: String(r.token), p };
}

test('Companion link: Lite pairs by QR, FT1515 refused, live overview for signed-in users, encrypted medical sync both ways, remove, F3', async () => {
  const e = tempEnv();
  const { app, page } = await launch(e, { GRAYGUSE_UAV_HOST: '127.0.0.1' });
  await provision(page); await signIn(page); await dismissContactsSetup(page);
  await fpress(app, 'F2');

  // A medical log written on the terminal
  await openApp(page, 'medical');
  await page.getByTestId('med-key').fill(TEST_USER.key);
  await page.getByTestId('med-unlock').click();
  await page.getByTestId('box-casevac').click();
  await page.getByTestId('med-title').fill('Casualty Bravo');
  await page.getByTestId('med-injuries').fill('GSW left thigh');
  await page.getByTestId('med-save').click();
  await expect(page.getByTestId('med-list')).toContainText('Casualty Bravo');

  // 26.1.1: the separate FT1515 app is retired – pairing it is refused
  await openApp(page, 'sysfunc');
  await page.getByTestId('sys-sec-companions').click();
  await page.getByTestId('comp-pair').click();
  const pf = JSON.parse((await page.getByTestId('comp-pair-payload').textContent())!);
  const old = new PhoneClient(pf.host, pf.port, pf.fp); await old.open();
  old.send({ t: 'pair', code: pf.code, deviceId: 'ft1515-device-1', name: 'Pixel FT1515', app: 'ft1515', v: 1 });
  await expect.poll(() => old.closed()).toBe(true);

  // Pair GrayGuse Terminal Lite (second phone first: subscribed but not signed in → no overview yet)
  const other = await pairPhone(page, 'lite', 'Phone Two');
  await expect(page.getByTestId('comp-devices')).toContainText('Phone Two');
  await expect(page.getByTestId('comp-devices')).toContainText('ONLINE');
  await shot(page, 'b4-companions');
  other.c.send({ t: 'subscribe' });
  // The code is single-use
  const p2 = other.p; const reuse = new PhoneClient(p2.host, p2.port, p2.fp); await reuse.open();
  reuse.send({ t: 'pair', code: p2.code, deviceId: 'x', name: 'Intruder', app: 'lite', v: 1 });
  await expect.poll(() => reuse.closed()).toBe(true);
  // Reconnect with the device token (no code needed)
  other.c.close();
  const again = new PhoneClient(other.p.host, other.p.port, other.p.fp); await again.open();
  again.send({ t: 'auth', deviceId: 'lite-device-1', token: other.token, app: 'lite', v: 1 });
  expect((await again.next('hello')).app).toBe('lite');
  again.close();

  // Pair Lite and sign in as the same user
  const lite = await pairPhone(page, 'lite', 'Phone Lite');
  lite.c.send({ t: 'subscribe' });
  lite.c.send({ t: 'user-auth', username: TEST_USER.username, password: 'wrong-pass' });
  expect(await lite.c.next('user')).toMatchObject({ ok: false, error: 'INCORRECT PASSWORD', attemptsLeft: 2 });
  lite.c.send({ t: 'user-auth', username: TEST_USER.username, password: TEST_USER.password });
  const u = await lite.c.next('user');
  expect(u.ok).toBe(true);
  // Signed in → the live terminal overview (formerly FT1515), listing the connected phones
  const ov = (await lite.c.next('overview')).d as Record<string, unknown> & { phones: Array<{ name: string; user: number | null; you: boolean }> };
  expect(ov).toMatchObject({ terminal: 'GrayGuse F-Terminal', signedIn: true, comsKilled: false });
  expect(ov.phones).toContainEqual({ name: 'Phone Lite', user: Number(u.userNumber), you: true });
  const owner = Number(u.userNumber);
  const key = (await unwrapDataKey(u.vault as VaultRecord, TEST_USER.key))!;
  expect(key).not.toBeNull();
  // Pull the terminal's log and read it on the phone
  lite.c.send({ t: 'med-list' });
  const items = (await lite.c.next('med-list')).items as Array<{ id: string; mtime: number }>;
  expect(items).toHaveLength(1);
  lite.c.send({ t: 'med-get', id: items[0].id });
  const got = await lite.c.next('med-env');
  const log = await openEnvelope<{ title: string; fields: Record<string, string> }>(key, owner, items[0].id, got.env as Envelope);
  expect(log?.title).toBe('Casualty Bravo');
  // Push a log written on the phone; the terminal shows it
  const id = 'lite0001-phone-log';
  const now = Date.now();
  const phoneLog = { ...log, id, title: 'Phone Charlie', created: now, updated: now };
  lite.c.send({ t: 'med-put', id, env: await sealEnvelope(key, owner, id, phoneLog), mtime: now });
  expect((await lite.c.next('med-put-ok')).id).toBe(id);
  await openApp(page, 'medical');
  await page.getByTestId('med-key').fill(TEST_USER.key);
  await page.getByTestId('med-unlock').click();
  await expect(page.getByTestId('med-list')).toContainText('Phone Charlie');
  // An envelope for another owner is refused
  lite.c.send({ t: 'med-put', id: 'lite0002-bad-owner', env: { ...(await sealEnvelope(key, owner, 'lite0002-bad-owner', phoneLog)), owner: owner + 1 }, mtime: now });
  expect((await lite.c.next('error')).text).toBe('INVALID LOG ENVELOPE');

  // F3 disconnects all phones; remove a device
  await fpress(app, 'F3');
  await expect.poll(() => lite.c.closed(), { timeout: 15_000 }).toBe(true);
  await fpress(app, 'F3');
  await openApp(page, 'sysfunc');
  page.on('dialog', (d) => void d.accept());
  await page.getByTestId('comp-remove').first().click();
  await expect(page.getByTestId('comp-devices')).not.toContainText('Phone Two');
  await app.close();
});
