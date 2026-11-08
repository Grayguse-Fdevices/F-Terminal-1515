/**
 * USB GPS receiver on the Linux terminal (u-blox 7/8 "VK-162"-type dongles, cdc_acm → /dev/ttyACM*, or
 * USB-serial → /dev/ttyUSB*). Finds the receiver by /dev/serial/by-id name (u-blox / GPS / GNSS), never the
 * AIOC radio cable, and reads NMEA. The grayguse user is in the 'dialout' group (setup script).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { AdapterInfo, GpsFix, GpsProvider } from '../interfaces';
import type { Reading } from '../../core/status';
import { NmeaReader } from '../../core/nmea';
import { SkyTracker, type SkyView } from '../../core/gnss';
import { run } from './exec';

const BY_ID = '/dev/serial/by-id';
export function findGpsDevice(dir = BY_ID): string | null {
  try {
    const names = fs.readdirSync(dir).filter((n) => !/AIOC|All-In-One/i.test(n));
    const pick = names.find((n) => /u-blox|ublox|GPS|GNSS|1546/i.test(n));
    return pick ? path.join(dir, pick) : null;
  } catch { return null; }
}

export class SerialGps implements GpsProvider {
  readonly info: AdapterInfo = { kind: 'hardware', label: 'USB GPS RECEIVER (NMEA)' };
  private reader = new NmeaReader();
  private tracker = new SkyTracker();
  private stream: fs.ReadStream | null = null;
  private dev: string | null = null;
  private buf = '';
  private timer: NodeJS.Timeout | null = null;

  constructor(private log: (m: string) => void, private find = () => process.env.GRAYGUSE_GPS_DEVICE || findGpsDevice()) {}

  start() { if (!this.timer) { void this.ensure(); this.timer = setInterval(() => void this.ensure(), 5000); } }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.close(); }
  private close() { this.stream?.destroy(); this.stream = null; this.dev = null; this.buf = ''; }

  private async ensure() {
    if (this.stream) return;
    const dev = this.find();
    if (!dev) return;
    if (dev.startsWith('/dev/')) await run('stty', ['-F', dev, '9600', 'raw', '-echo'], 5000); // harmless for cdc_acm; needed for USB-serial
    try {
      const s = fs.createReadStream(dev, { encoding: 'ascii', highWaterMark: 256 });
      this.stream = s; this.dev = dev;
      this.log(`gps: reading ${path.basename(dev)}`);
      s.on('data', (d) => this.feed(String(d)));
      s.on('error', (e) => { this.log(`gps: ${e.message}`); this.close(); });
      s.on('close', () => { if (this.stream === s) this.close(); });
    } catch (e) { this.log(`gps: ${String(e)}`); this.close(); }
  }
  feed(text: string) {
    this.buf += text;
    const lines = this.buf.split(/\r?\n/); this.buf = lines.pop() ?? '';
    if (this.buf.length > 1024) this.buf = '';
    for (const l of lines) { this.reader.line(l); this.tracker.line(l); }
  }

  /** Satellites in view for SatSystem (null when no receiver has ever been read). */
  sky(): { connected: boolean; device: string | null; view: SkyView } {
    return { connected: !!this.stream || Date.now() - this.tracker.view.updatedAt < 10_000, device: this.dev ? path.basename(this.dev) : null, view: this.tracker.view };
  }

  async current(): Promise<Reading<GpsFix>> {
    const f = this.reader.fix;
    const fresh = !!f && Date.now() - this.reader.fixAt <= 10_000;
    if (!fresh && !this.dev && !this.stream) return { kind: 'unavailable', reason: 'NO USB GPS RECEIVER FOUND – PLUG IT INTO THE HUB' };
    if (!f || !fresh) return { kind: 'unavailable', reason: 'GPS RECEIVER CONNECTED – NO FIX YET (NEEDS OPEN SKY)' };
    return { kind: 'ok', source: `USB GPS · ${f.sats ?? '?'} sats`, value: { lat: f.lat, lon: f.lon, altM: f.altM, accuracyM: NmeaReader.accuracyM(f), at: this.reader.fixAt } };
  }
}
