/** Network control (WLAN, Ethernet, Bluetooth devices, machine-wide isolation). Windows via helper; other OS = placeholders. */
import { buildProfileXml, locationBlocked, parseInterfaces, parseNetworks, parseProfiles, type BtDevice, type EthernetAdapter, type IpInfo, type WlanInterface, type WlanNetwork } from '../core/net';

export interface Result { ok: boolean; detail: string }
export interface WlanAdapterInfo { name: string; mac: string; status: string; linkSpeed: string; ip: IpInfo | null }
export interface WlanStatus { iface: WlanInterface | null; adapter: WlanAdapterInfo | null; blocked: boolean; error?: string }

export interface NetworkControl {
  readonly supported: boolean;
  readonly label: string;
  wlanStatus(): Promise<WlanStatus>;
  wlanNetworks(): Promise<{ networks: WlanNetwork[]; blocked: boolean; error?: string }>;
  wlanProfiles(): Promise<string[]>;
  wlanConnect(profile: string, ssid: string): Promise<Result>;
  wlanAdd(ssid: string, password: string, authentication: string): Promise<Result>;
  wlanRemove(profile: string): Promise<Result>;
  ethernet(): Promise<EthernetAdapter[] | null>;
  btDevices(paired: boolean): Promise<BtDevice[]>;
  btPair(id: string, pair: boolean): Promise<Result>;
  isolationInstalled(): Promise<boolean>;
  runIsolation(mode: 'Isolate' | 'Restore'): Promise<Result>;
}

type Call = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
const err = (e: unknown) => String((e as Error)?.message ?? e);
export const TASK_ISOLATE = '\\GrayGuse\\Isolate';
export const TASK_RESTORE = '\\GrayGuse\\Restore';

export class WindowsNetworkControl implements NetworkControl {
  readonly supported = true;
  readonly label = 'WINDOWS (netsh / NetAdapter / WinRT)';
  constructor(private readonly call: Call) {}

  async wlanStatus(): Promise<WlanStatus> {
    try {
      const r = (await this.call('wlanInterfaces')) as { text: string; adapter: WlanAdapterInfo | null };
      if (locationBlocked(r.text)) return { iface: null, adapter: r.adapter, blocked: true };
      return { iface: parseInterfaces(r.text)[0] ?? null, adapter: r.adapter, blocked: false };
    } catch (e) { return { iface: null, adapter: null, blocked: false, error: err(e) }; }
  }
  async wlanNetworks() {
    try {
      const r = (await this.call('wlanNetworks')) as { text: string };
      if (locationBlocked(r.text)) return { networks: [], blocked: true };
      return { networks: parseNetworks(r.text), blocked: false };
    } catch (e) { return { networks: [], blocked: false, error: err(e) }; }
  }
  async wlanProfiles() {
    try { return parseProfiles(((await this.call('wlanProfiles')) as { text: string }).text); } catch { return []; }
  }
  private async result(cmd: string, args: Record<string, unknown>): Promise<Result> {
    try { return (await this.call(cmd, args)) as Result; } catch (e) { return { ok: false, detail: err(e) }; }
  }
  wlanConnect(profile: string, ssid: string) { return this.result('wlanConnectTo', { profile, ssid }); }
  async wlanAdd(ssid: string, password: string, authentication: string) {
    let xml: string;
    try { xml = buildProfileXml(ssid, password, authentication); } catch (e) { return { ok: false, detail: err(e) }; }
    const r = await this.result('wlanAddProfile', { xml });
    return r.ok ? this.wlanConnect(ssid, ssid) : r;
  }
  wlanRemove(profile: string) { return this.result('wlanDeleteProfile', { profile }); }
  async ethernet() {
    try { return ((await this.call('ethernet')) as { adapters: EthernetAdapter[] }).adapters ?? []; } catch { return null; }
  }
  async btDevices(paired: boolean) {
    return ((await this.call('btDevices', { paired })) as { devices: BtDevice[] }).devices ?? [];
  }
  btPair(id: string, pair: boolean) { return this.result(pair ? 'btPair' : 'btUnpair', { id }); }
  async isolationInstalled() {
    try { return ((await this.call('queryTask', { task: TASK_ISOLATE })) as { ok: boolean }).ok; } catch { return false; }
  }
  runIsolation(mode: 'Isolate' | 'Restore') { return this.result('runTask', { task: mode === 'Isolate' ? TASK_ISOLATE : TASK_RESTORE }); }
}

/** Placeholder until the Linux build (NetworkManager / BlueZ / rfkill). Never pretends to work. */
export class PlaceholderNetworkControl implements NetworkControl {
  readonly supported = false;
  readonly label = 'LINUX BUILD * (NetworkManager, BlueZ, rfkill)';
  private no = async (): Promise<Result> => ({ ok: false, detail: 'LINUX BUILD *' });
  async wlanStatus(): Promise<WlanStatus> { return { iface: null, adapter: null, blocked: false, error: 'LINUX BUILD *' }; }
  async wlanNetworks() { return { networks: [], blocked: false, error: 'LINUX BUILD *' }; }
  async wlanProfiles() { return []; }
  wlanConnect = this.no; wlanAdd = this.no; wlanRemove = this.no;
  async ethernet() { return null; }
  async btDevices(): Promise<BtDevice[]> { throw new Error('LINUX BUILD *'); }
  btPair = this.no;
  async isolationInstalled() { return false; }
  runIsolation = this.no;
}
