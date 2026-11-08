/**
 * USB GPS receiver on Windows (Test Environment): a PowerShell helper finds the receiver's COM port (u-blox VID 1546
 * or a name containing GPS/GNSS – never the AIOC radio cable, VID 1209) and streams its NMEA lines to GrayGuse.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import type { AdapterInfo, GpsFix, GpsProvider } from '../interfaces';
import type { Reading } from '../../core/status';
import { NmeaReader } from '../../core/nmea';
import { SkyTracker } from '../../core/gnss';

export class WindowsGps implements GpsProvider {
  readonly info: AdapterInfo = { kind: 'hardware', label: 'USB GPS RECEIVER (NMEA, COM port)' };
  private reader = new NmeaReader();
  private tracker = new SkyTracker();
  private proc: ChildProcess | null = null;
  private port: string | null = null;
  private buf = '';
  private stopped = false;
  constructor(private script: string, private log: (m: string) => void) {}

  start() {
    if (this.proc || this.stopped) return;
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.script], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc = p;
    p.stdout?.setEncoding('ascii');
    p.stdout?.on('data', (d: string) => this.feed(d));
    p.stderr?.on('data', (d) => this.log(`gps helper: ${String(d).slice(0, 200)}`));
    p.on('error', (e) => this.log(`gps helper: ${e.message}`));
    p.on('exit', () => { this.proc = null; this.port = null; if (!this.stopped) setTimeout(() => this.start(), 10_000); });
  }
  stop() { this.stopped = true; this.proc?.kill(); this.proc = null; }

  feed(text: string) {
    this.buf += text;
    const lines = this.buf.split(/\r?\n/); this.buf = lines.pop() ?? '';
    if (this.buf.length > 1024) this.buf = '';
    for (const l of lines) {
      if (l.startsWith('#PORT ')) { this.port = l.slice(6).trim(); this.log(`gps: reading ${this.port}`); continue; }
      if (l.startsWith('#NOGPS')) { this.port = null; continue; }
      this.reader.line(l); this.tracker.line(l);
    }
  }
  sky() { return { connected: !!this.port, device: this.port, view: this.tracker.view }; }

  async current(): Promise<Reading<GpsFix>> {
    const f = this.reader.fix;
    const fresh = !!f && Date.now() - this.reader.fixAt <= 10_000;
    if (!fresh && !this.port) return { kind: 'unavailable', reason: 'NO USB GPS RECEIVER FOUND – PLUG IT IN' };
    if (!f || !fresh) return { kind: 'unavailable', reason: 'GPS RECEIVER CONNECTED – NO FIX YET (NEEDS OPEN SKY)' };
    return { kind: 'ok', source: `USB GPS · ${f.sats ?? '?'} sats`, value: { lat: f.lat, lon: f.lon, altM: f.altM, accuracyM: NmeaReader.accuracyM(f), at: this.reader.fixAt } };
  }
}
