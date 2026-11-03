import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SignalService, type SignalMessage } from '../../src/main/signal/service';

const until = async (f: () => boolean, label: string, ms = 8000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error(`timeout ${label}`); await new Promise((r) => setTimeout(r, 20)); } };

/** Fake signal-cli implementing `link` and `jsonRpc` like the real CLI. */
function fakeCli(dir: string): string {
  const f = path.join(dir, 'signal-cli');
  fs.writeFileSync(f, `#!/usr/bin/env node
const fs = require('fs'), path = require('path');
const a = process.argv.slice(2); const cfg = a[a.indexOf('--config') + 1];
if (a.includes('link')) {
  console.log('sgnl://linkdevice?uuid=TEST&pub_key=KEY');
  setTimeout(() => { fs.mkdirSync(path.join(cfg, 'data'), { recursive: true }); fs.writeFileSync(path.join(cfg, 'data', 'accounts.json'), JSON.stringify({ accounts: [{ number: '+61400000000' }] })); console.log('Associated with: +61400000000'); process.exit(0); }, 200);
} else if (a.includes('jsonRpc')) {
  const rl = require('readline').createInterface({ input: process.stdin });
  rl.on('line', (l) => { const m = JSON.parse(l); let result = {};
    if (m.method === 'listContacts') result = [{ number: '+61411111111', name: 'Base' }, { number: '+61422222222', name: 'Other' }];
    if (m.method === 'listGroups') result = [{ id: 'GRP1', name: 'Patrol' }];
    if (m.method === 'send') result = { timestamp: 1 };
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\\n'); });
  setTimeout(() => {
    const n = (src, msg, g) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', method: 'receive', params: { envelope: { sourceNumber: src, sourceName: 'Base', timestamp: 5, dataMessage: { message: msg, ...(g ? { groupInfo: { groupId: g } } : {}) } } } }) + '\\n');
    n('+61411111111', 'Radio check'); n('+61422222222', 'not elected'); n('+61411111111', 'Group hello', 'GRP1');
  }, 600);
}
`);
  fs.chmodSync(f, 0o755);
  return f;
}

describe('Signal via signal-cli', () => {
  it('links, lists chats, forwards only elected chats, sends', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-sig-'));
    const exe = fakeCli(dir);
    const svc = new SignalService(path.join(dir, 'cfg'), () => exe);
    const got: SignalMessage[] = [];
    svc.on('message', (m) => got.push(m));
    expect(svc.state()).toMatchObject({ linked: false, exe });
    const uris: string[] = [];
    svc.on('state', (s) => { if (s.linkUri) uris.push(s.linkUri); });
    svc.link();
    await until(() => svc.state().running, 'running');
    expect(uris[0]).toMatch(/^sgnl:\/\/linkdevice/);
    expect(svc.state()).toMatchObject({ linked: true, account: '+61400000000' });
    await until(() => svc.state().available.length === 3, 'chats');
    svc.setElected([{ id: '+61411111111', name: 'Base', group: false }, { id: 'group:GRP1', name: 'Patrol', group: true }]);
    await until(() => got.length >= 2, 'messages');
    expect(got.map((m) => `${m.chatId}:${m.text}`)).toEqual(['+61411111111:Radio check', 'group:GRP1:Group hello']);
    await svc.send('group:GRP1', 'Moving now');
    expect(svc.history('group:GRP1').map((m) => m.text)).toEqual(['Group hello', 'Moving now']);
    await expect(svc.send('+61422222222', 'x')).rejects.toThrow('NOT ELECTED');
    svc.stop();
  }, 15000);
});
