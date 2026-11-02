/** Used where no platform adapter exists (e.g. Linux dev machine): every reading is 'unavailable'. */
import type { AdapterInfo, SystemStatusProvider } from './interfaces';
import { unavailable, type SystemSnapshot } from '../core/status';

export class UnavailableStatusProvider implements SystemStatusProvider {
  readonly info: AdapterInfo = { kind: 'none', label: 'NO SYSTEM STATUS ADAPTER FOR THIS PLATFORM' };
  constructor(private readonly reason = 'No status adapter for this platform') {}
  async snapshot(): Promise<SystemSnapshot> {
    const r = unavailable(this.reason);
    return { volume: r, wifi: r, bluetooth: r, brightness: r, takenAt: Date.now() };
  }
  async setVolume() { return unavailable(this.reason); }
  async setMute() { return false; }
  async setBrightness() { return unavailable(this.reason); }
  async setRadio() { return { ok: false, detail: 'NOT SUPPORTED ON THIS PLATFORM' }; }
  async wifiDisconnect() { return { ok: false, profile: null, detail: 'NOT SUPPORTED ON THIS PLATFORM' }; }
  async wifiConnect() { return { ok: false, detail: 'NOT SUPPORTED ON THIS PLATFORM' }; }
  dispose() {}
}
