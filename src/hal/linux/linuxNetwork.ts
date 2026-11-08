/** Network control on the Linux terminal: NetworkManager (nmcli), BlueZ (bluetoothctl), isolation via the root helper. */
import fs from 'node:fs';
import type { NetworkControl, Result, WlanStatus } from '../network';
import type { BtDevice, EthernetAdapter } from '../../core/net';
import { nmIpInfo, nmWlanInterface, parseBtctlDevices, parseNmDevices, parseNmShow, parseNmWifiList, parseNmWifiProfiles, parseRfkill } from '../../core/linuxParse';
import { run } from './exec';
import { ROOT_HELPER, runRoot } from '../../main/linux/terminal';

const WIFI_FIELDS = ['-t', '-f', 'IN-USE,SSID,SECURITY,SIGNAL,CHAN,BSSID', 'device', 'wifi', 'list'];
const fail = (r: { err: string; out: string }, d = 'FAILED') => (r.err.trim() || r.out.trim() || d).split('\n')[0].slice(0, 160);

export class LinuxNetworkControl implements NetworkControl {
  readonly supported = true;
  readonly label = 'LINUX (NetworkManager / BlueZ / rfkill)';

  private async devices() { return parseNmDevices((await run('nmcli', ['-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device'])).out); }
  private async wlanBlocked() {
    const r = await run('rfkill', ['-J', '-o', 'TYPE,SOFT,HARD']);
    return r.code === 0 && parseRfkill(r.out).some((d) => d.type === 'wlan' && (d.soft || d.hard));
  }

  async wlanStatus(): Promise<WlanStatus> {
    try {
      const dev = (await this.devices()).find((d) => d.type === 'wifi');
      if (!dev) return { iface: null, adapter: null, blocked: false, error: 'NO WLAN ADAPTER' };
      const [show, list] = await Promise.all([run('nmcli', ['-t', 'device', 'show', dev.device]), run('nmcli', [...WIFI_FIELDS, '--rescan', 'no'])]);
      const m = parseNmShow(show.out);
      const active = parseNmWifiList(list.out).find((n) => n.inUse);
      return {
        iface: nmWlanInterface(dev.device, m, active),
        adapter: { name: dev.device, mac: m.get('GENERAL.HWADDR')?.[0] ?? '', status: dev.state, linkSpeed: '', ip: nmIpInfo(m) },
        blocked: false,
      };
    } catch (e) { return { iface: null, adapter: null, blocked: false, error: String((e as Error).message) }; }
  }
  async wlanNetworks() {
    if (await this.wlanBlocked()) return { networks: [], blocked: false, error: 'WLAN RADIO OFF' };
    const r = await run('nmcli', [...WIFI_FIELDS, '--rescan', 'auto'], 30_000);
    return r.code === 0 ? { networks: parseNmWifiList(r.out).map(({ inUse: _i, ...n }) => n), blocked: false } : { networks: [], blocked: false, error: fail(r) };
  }
  async wlanProfiles() { return parseNmWifiProfiles((await run('nmcli', ['-t', '-f', 'NAME,TYPE', 'connection', 'show'])).out); }
  async wlanConnect(profile: string): Promise<Result> {
    const r = await run('nmcli', ['connection', 'up', 'id', profile], 45_000);
    return r.code === 0 ? { ok: true, detail: `CONNECTED: ${profile}` } : { ok: false, detail: fail(r) };
  }
  async wlanAdd(ssid: string, password: string, authentication: string): Promise<Result> {
    if (!ssid || ssid.length > 32) return { ok: false, detail: 'SSID MUST BE 1–32 CHARACTERS' };
    const open = /open/i.test(authentication);
    if (!open && (password.length < 8 || password.length > 63)) return { ok: false, detail: 'PASSWORD MUST BE 8–63 CHARACTERS' };
    const r = await run('nmcli', ['device', 'wifi', 'connect', ssid, ...(open ? [] : ['password', password])], 60_000);
    return r.code === 0 ? { ok: true, detail: `CONNECTED: ${ssid}` } : { ok: false, detail: fail(r) };
  }
  async wlanRemove(profile: string): Promise<Result> {
    const r = await run('nmcli', ['connection', 'delete', 'id', profile]);
    return r.code === 0 ? { ok: true, detail: `REMOVED: ${profile}` } : { ok: false, detail: fail(r) };
  }
  async ethernet(): Promise<EthernetAdapter[] | null> {
    try {
      const out: EthernetAdapter[] = [];
      for (const d of (await this.devices()).filter((x) => x.type === 'ethernet')) {
        const m = parseNmShow((await run('nmcli', ['-t', 'device', 'show', d.device])).out);
        const num = (f: string) => { try { return Number(fs.readFileSync(`/sys/class/net/${d.device}/statistics/${f}`, 'utf8')) || 0; } catch { return 0; } };
        let speed = ''; try { const s = Number(fs.readFileSync(`/sys/class/net/${d.device}/speed`, 'utf8')); if (s > 0) speed = `${s} Mbps`; } catch { /* down */ }
        out.push({ name: d.device, description: m.get('GENERAL.VENDOR')?.[0] ?? 'Ethernet', status: d.state, linkSpeed: speed, mac: m.get('GENERAL.HWADDR')?.[0] ?? '', rxBytes: num('rx_bytes'), txBytes: num('tx_bytes'), ip: nmIpInfo(m) });
      }
      return out;
    } catch { return null; }
  }
  async btDevices(paired: boolean): Promise<BtDevice[]> {
    if (paired) {
      const r = await run('bluetoothctl', ['devices', 'Paired']);
      if (r.code !== 0) throw new Error(fail(r, 'BLUETOOTH UNAVAILABLE'));
      return parseBtctlDevices(r.out, true);
    }
    await run('bluetoothctl', ['--timeout', '8', 'scan', 'on'], 15_000);
    const [all, pairedList] = await Promise.all([run('bluetoothctl', ['devices']), run('bluetoothctl', ['devices', 'Paired'])]);
    if (all.code !== 0) throw new Error(fail(all, 'BLUETOOTH UNAVAILABLE'));
    const have = new Set(parseBtctlDevices(pairedList.out, true).map((d) => d.id));
    return parseBtctlDevices(all.out, false).filter((d) => !have.has(d.id));
  }
  async btPair(id: string, pair: boolean): Promise<Result> {
    if (!/^[0-9A-F:]{17}$/i.test(id)) return { ok: false, detail: 'BAD DEVICE ADDRESS' };
    if (!pair) { const r = await run('bluetoothctl', ['remove', id]); return r.code === 0 ? { ok: true, detail: 'REMOVED' } : { ok: false, detail: fail(r) }; }
    const r = await run('bluetoothctl', ['--timeout', '25', 'pair', id], 35_000);
    if (r.code !== 0 && !/already|successful/i.test(r.out)) return { ok: false, detail: fail(r) };
    await run('bluetoothctl', ['trust', id]);
    return { ok: true, detail: 'PAIRED' };
  }
  async isolationInstalled() { return !!process.env.GRAYGUSE_ROOT_HELPER || fs.existsSync(ROOT_HELPER); }
  async runIsolation(mode: 'Isolate' | 'Restore'): Promise<Result> {
    const r = await runRoot([mode === 'Isolate' ? 'isolate' : 'restore'], undefined, 30_000);
    return r.code === 0 ? { ok: true, detail: mode === 'Isolate' ? 'ALL RADIOS AND NETWORKS OFF' : 'NETWORKS RESTORED' } : { ok: false, detail: fail(r, 'HELPER FAILED') };
  }
}
