/** Status bar + Night/Quiet/F3 radio control on the Linux terminal: PipeWire (wpctl), brightnessctl, NetworkManager, rfkill. */
import type { AdapterInfo, RadioSwitchResult, SystemStatusProvider } from '../interfaces';
import { unavailable, type Reading, type SystemSnapshot } from '../../core/status';
import { parseBrightnessctl, parseNmDevices, parseNmWifiList, parseRfkill, parseWpctlVolume } from '../../core/linuxParse';
import { run } from './exec';
import { runRoot } from '../../main/linux/terminal';

const SINK = '@DEFAULT_AUDIO_SINK@';

export class LinuxStatusProvider implements SystemStatusProvider {
  readonly info: AdapterInfo = { kind: 'hardware', label: 'LINUX (PipeWire · brightnessctl · NetworkManager · rfkill)' };

  private async volume(): Promise<Reading<{ level: number; muted: boolean }>> {
    const r = await run('wpctl', ['get-volume', SINK]);
    const v = r.code === 0 ? parseWpctlVolume(r.out) : null;
    return v ? { kind: 'ok', value: v, source: 'PipeWire' } : unavailable(`Volume unavailable: ${r.err.trim().slice(0, 80) || 'wpctl'}`);
  }
  private async brightness(): Promise<Reading<{ level: number }>> {
    const r = await run('brightnessctl', ['-m', '-c', 'backlight']);
    const b = r.code === 0 ? parseBrightnessctl(r.out) : null;
    return b ? { kind: 'ok', value: b, source: 'brightnessctl' } : unavailable('Brightness unavailable');
  }
  private async rfkill() { const r = await run('rfkill', ['-J', '-o', 'TYPE,SOFT,HARD']); return r.code === 0 ? parseRfkill(r.out) : null; }

  async snapshot(): Promise<SystemSnapshot> {
    const [volume, brightness, rf, wifiList, devs] = await Promise.all([
      this.volume(), this.brightness(), this.rfkill(),
      run('nmcli', ['-t', '-f', 'IN-USE,SSID,SECURITY,SIGNAL,CHAN,BSSID', 'device', 'wifi', 'list', '--rescan', 'no']),
      run('nmcli', ['-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device']),
    ]);
    const wlanBlocked = rf?.some((d) => d.type === 'wlan' && (d.soft || d.hard));
    const btDev = rf?.filter((d) => d.type === 'bluetooth') ?? [];
    const hasWifi = devs.code === 0 && parseNmDevices(devs.out).some((d) => d.type === 'wifi');
    const active = wifiList.code === 0 ? parseNmWifiList(wifiList.out).find((n) => n.inUse) : undefined;
    const wifi: SystemSnapshot['wifi'] = !hasWifi ? unavailable('No WLAN adapter')
      : wlanBlocked ? { kind: 'off', source: 'rfkill' }
        : active ? { kind: 'ok', value: { ssid: active.ssid, signal: active.signal }, source: 'NetworkManager' } : { kind: 'off', source: 'NetworkManager' };
    const bluetooth: SystemSnapshot['bluetooth'] = !btDev.length ? unavailable('No Bluetooth adapter')
      : btDev.every((d) => d.soft || d.hard) ? { kind: 'off', source: 'rfkill' } : { kind: 'ok', value: { on: true }, source: 'rfkill' };
    return { volume, wifi, bluetooth, brightness, takenAt: Date.now() };
  }

  async setVolume(level: number) {
    await run('wpctl', ['set-volume', SINK, (Math.max(0, Math.min(100, level)) / 100).toFixed(2)]);
    return this.volume();
  }
  async setMute(muted: boolean) { return (await run('wpctl', ['set-mute', SINK, muted ? '1' : '0'])).code === 0; }
  async setBrightness(level: number) {
    await run('brightnessctl', ['-q', '-c', 'backlight', 'set', `${Math.max(1, Math.min(100, Math.round(level)))}%`]);
    return this.brightness();
  }
  async setRadio(kind: 'WiFi' | 'Bluetooth', on: boolean): Promise<RadioSwitchResult> {
    if (kind === 'WiFi') {
      const r = await run('nmcli', ['radio', 'wifi', on ? 'on' : 'off']);
      return r.code === 0 ? { ok: true, detail: `WLAN ${on ? 'ON' : 'OFF'}` } : { ok: false, detail: r.err.trim() || 'nmcli failed' };
    }
    const r = await runRoot(['radio', 'bluetooth', on ? 'on' : 'off']);
    return r.code === 0 ? { ok: true, detail: `BT ${on ? 'ON' : 'OFF'}` } : { ok: false, detail: r.err.trim() || 'rfkill failed' };
  }
  async wifiDisconnect() {
    const devs = parseNmDevices((await run('nmcli', ['-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device'])).out);
    const w = devs.find((d) => d.type === 'wifi' && d.connection);
    if (!w) return { ok: false, profile: null, detail: 'NOT CONNECTED' };
    const r = await run('nmcli', ['device', 'disconnect', w.device]);
    return { ok: r.code === 0, profile: w.connection, detail: r.code === 0 ? 'DISCONNECTED' : r.err.trim() };
  }
  async wifiConnect(profile: string) {
    const r = await run('nmcli', ['connection', 'up', 'id', profile], 45_000);
    return { ok: r.code === 0, detail: r.code === 0 ? 'CONNECTED' : r.err.trim() };
  }
  dispose() {}
}
