import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { KdeConnectService, type KdeEvent, type Packet } from '../../src/main/kdeconnect/service';

const until = async (f: () => boolean, label = '', ms = 8000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error(`timeout ${label}`); await new Promise((r) => setTimeout(r, 20)); } };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gg-kde-'));

describe('KDE Connect protocol (two in-process peers)', () => {
  it('discovers, upgrades to TLS, pairs, dials, sends SMS and receives call notices', async () => {
    const base = 40000 + Math.floor(Math.random() * 10000);
    const gg = new KdeConnectService({ dir: tmp(), deviceName: 'GrayGuse', udpPort: base, broadcastPort: base + 1, broadcastTargets: ['127.0.0.1'], tcpPortMin: base + 10, tcpPortMax: base + 19 });
    const phone = new KdeConnectService({ dir: tmp(), deviceName: 'Field Phone', deviceType: 'phone', udpPort: base + 1, broadcastPort: base, broadcastTargets: ['127.0.0.1'], tcpPortMin: base + 20, tcpPortMax: base + 29 });
    const phoneEvents: KdeEvent[] = []; const ggEvents: KdeEvent[] = []; const phonePackets: Packet[] = [];
    phone.on('event', (e) => phoneEvents.push(e)); gg.on('event', (e) => ggEvents.push(e));
    phone.on('packet', (_id, p) => phonePackets.push(p));
    try {
      await phone.start(); await gg.start();
      await until(() => gg.state().devices.some((d) => d.reachable), 'w1');
      const dev = gg.state().devices[0];
      expect(dev).toMatchObject({ name: 'Field Phone', paired: false });
      expect(gg.dial(dev.id, '+61400000000')).toBe(false); // not paired → nothing sent

      expect(gg.requestPair(dev.id)).toBe(true);
      await until(() => phoneEvents.some((e) => e.kind === 'pair-request'), 'w2');
      phone.answerPair(gg.deviceId, true);
      await until(() => gg.state().devices[0].paired, 'w3');

      expect(gg.dial(dev.id, '+61 400 000 000')).toBe(true);
      expect(gg.sendSms(dev.id, '+61400000000', 'RV 0600')).toBe(true);
      await until(() => phonePackets.some((p) => p.type === 'kdeconnect.sms.request') && phonePackets.some((p) => p.type === 'kdeconnect.share.request'), 'w4');
      expect(phonePackets.find((p) => p.type === 'kdeconnect.share.request')?.body).toEqual({ url: 'tel:+61400000000' });
      expect(phonePackets.find((p) => p.type === 'kdeconnect.sms.request')?.body).toMatchObject({ sendSms: true, phoneNumber: '+61400000000', messageBody: 'RV 0600' });

      phone.send(gg.deviceId, 'kdeconnect.telephony', { event: 'ringing', phoneNumber: '+61411111111', contactName: 'Base' });
      phone.send(gg.deviceId, 'kdeconnect.battery', { currentCharge: 77, isCharging: false });
      await until(() => ggEvents.some((e) => e.kind === 'call') && gg.state().devices[0].battery === 77, 'w5');
      expect(ggEvents.find((e) => e.kind === 'call')).toMatchObject({ event: 'ringing', number: '+61411111111', contact: 'Base' });

      // Pairing persists (pinned certificate) across restarts.
      gg.stop();
      const gg2 = new KdeConnectService({ dir: (gg as unknown as { o: { dir: string } }).o.dir, deviceName: 'GrayGuse', udpPort: base, broadcastPort: base + 1, broadcastTargets: ['127.0.0.1'], tcpPortMin: base + 10, tcpPortMax: base + 19 });
      await gg2.start();
      await until(() => gg2.state().devices.some((d) => d.reachable && d.paired), 'w6');
      gg2.stop();
    } finally { gg.stop(); phone.stop(); }
  }, 20000);
});
