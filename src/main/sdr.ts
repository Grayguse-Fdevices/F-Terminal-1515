/**
 * Optional RTL-SDR receiver for SatSystem (receive only – nothing is transmitted). One decoder at a time, because one
 * dongle can only listen on one frequency:
 *   adsb  – aircraft, 1090 MHz:     readsb / dump1090-fa / dump1090-mutability (--write-json) or dump1090.exe (HTTP data.json)
 *   ais   – ships, 161.975/162.025: AIS-catcher (JSON on stdout, -o 5)
 *   wxsat – Meteor-M LRPT 137.9 MHz: SatDump (satdump live …) – images saved to GRAYGUSE PC/photos/satellite
 * Decoders are separate programs installed by a technician into GRAYGUSE PC/tools/sdr (or on PATH); GrayGuse finds them
 * and says exactly what is missing. Without a dongle, SatSystem still shows the GNSS receiver's satellites.
 */
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { parseTles, predictPasses, WX_SATS, noradOf, type Pass, type Tle } from '../core/passes';

export type SdrMode = 'adsb' | 'ais' | 'wxsat';
export interface Aircraft { hex: string; flight: string | null; lat: number | null; lon: number | null; altFt: number | null; speedKt: number | null; track: number | null; seenAt: number }
export interface Ship { mmsi: number; name: string | null; lat: number | null; lon: number | null; speedKn: number | null; course: number | null; seenAt: number }
export interface SdrState {
  dongle: 'present' | 'absent' | 'unknown';
  tools: Record<SdrMode, string | null>;
  mode: SdrMode | null; running: boolean; detail: string;
  aircraft: Aircraft[]; ships: Ship[];
  images: Array<{ path: string; name: string; mtime: number }>;
  passes: Pass[]; tleAge: number | null; scheduled: { name: string; aos: number } | null;
}

const isWin = process.platform === 'win32';
const exe = (n: string) => (isWin ? `${n}.exe` : n);
const TOOL_NAMES: Record<SdrMode, string[]> = {
  adsb: ['readsb', 'dump1090-fa', 'dump1090-mutability', 'dump1090'],
  ais: ['AIS-catcher', 'aiscatcher'],
  wxsat: ['satdump'],
};

export class SdrReceiver {
  private proc: ChildProcess | null = null;
  private poll: NodeJS.Timeout | null = null;
  private passTimer: NodeJS.Timeout | null = null;
  private stopTimer: NodeJS.Timeout | null = null;
  private jsonDir: string | null = null;
  private aircraft = new Map<string, Aircraft>();
  private ships = new Map<number, Ship>();
  private dongleCache: { at: number; v: SdrState['dongle'] } | null = null;
  state: SdrState = { dongle: 'unknown', tools: { adsb: null, ais: null, wxsat: null }, mode: null, running: false, detail: 'NO SDR RUNNING', aircraft: [], ships: [], images: [], passes: [], tleAge: null, scheduled: null };

  constructor(private o: { pcRoot: () => string; log: (m: string) => void; changed: () => void; position: () => { lat: number; lon: number; altM: number } | null; fetchText: (url: string) => Promise<string> }) {}

  private toolsDir() { return process.env.GRAYGUSE_SDR_TOOLS ?? path.join(this.o.pcRoot(), 'tools', 'sdr'); }
  private imagesDir() { return path.join(this.o.pcRoot(), 'photos', 'satellite'); }
  private tleFile() { return path.join(this.o.pcRoot(), 'NAV', 'weather-satellites.tle'); }

  /** Locate a decoder: tools/sdr (any depth 2) first, then PATH. */
  findTool(mode: SdrMode): string | null {
    const dirs = [this.toolsDir()];
    try { for (const d of fs.readdirSync(this.toolsDir(), { withFileTypes: true })) if (d.isDirectory()) { dirs.push(path.join(this.toolsDir(), d.name)); dirs.push(path.join(this.toolsDir(), d.name, 'bin')); } } catch { /* none */ }
    if (!process.env.GRAYGUSE_SDR_TOOLS) dirs.push(...(process.env.PATH ?? '').split(path.delimiter));
    for (const n of TOOL_NAMES[mode]) for (const d of dirs) {
      const p = path.join(d, exe(n));
      try { fs.accessSync(p, isWin ? fs.constants.F_OK : fs.constants.X_OK); return p; } catch { /* next */ }
    }
    return null;
  }

  private async dongle(): Promise<SdrState['dongle']> {
    if (process.env.GRAYGUSE_SDR_TOOLS) return 'present'; // tests
    if (this.dongleCache && Date.now() - this.dongleCache.at < 10_000) return this.dongleCache.v;
    let v: SdrState['dongle'] = 'unknown';
    if (process.platform === 'linux') {
      v = 'absent';
      try {
        for (const d of fs.readdirSync('/sys/bus/usb/devices')) {
          const rd = (f: string) => { try { return fs.readFileSync(path.join('/sys/bus/usb/devices', d, f), 'utf8').trim(); } catch { return ''; } };
          if (rd('idVendor') === '0bda' && ['2838', '2832'].includes(rd('idProduct'))) { v = 'present'; break; }
        }
      } catch { /* no sysfs */ }
    } else if (isWin) {
      v = await new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "if (Get-CimInstance Win32_PnPEntity | Where-Object { $_.PNPDeviceID -match 'VID_0BDA&PID_283[28]' }) { 'yes' } else { 'no' }"], { windowsHide: true, timeout: 15_000 },
        (e, out) => resolve(e ? 'unknown' : String(out).includes('yes') ? 'present' : 'absent')));
    }
    this.dongleCache = { at: Date.now(), v };
    return v;
  }

  async status(): Promise<SdrState> {
    this.state.dongle = await this.dongle();
    this.state.tools = { adsb: this.findTool('adsb'), ais: this.findTool('ais'), wxsat: this.findTool('wxsat') };
    const cut = Date.now() - 120_000;
    this.state.aircraft = [...this.aircraft.values()].filter((a) => a.seenAt > cut).sort((a, b) => b.seenAt - a.seenAt).slice(0, 200);
    this.state.ships = [...this.ships.values()].filter((s) => s.seenAt > Date.now() - 900_000).sort((a, b) => b.seenAt - a.seenAt).slice(0, 200);
    this.state.images = this.listImages();
    this.state.passes = this.computePasses();
    return this.state;
  }

  private listImages() {
    const out: SdrState['images'] = [];
    const walk = (d: string, depth: number) => {
      let items: fs.Dirent[] = [];
      try { items = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const it of items) {
        const p = path.join(d, it.name);
        if (it.isDirectory() && depth < 3) walk(p, depth + 1);
        else if (/\.(png|jpe?g)$/i.test(it.name)) { try { out.push({ path: p, name: path.relative(this.imagesDir(), p), mtime: fs.statSync(p).mtimeMs }); } catch { /* gone */ } }
      }
    };
    walk(this.imagesDir(), 0);
    return out.sort((a, b) => b.mtime - a.mtime).slice(0, 60);
  }

  // ---------------------------------------------------------------- weather-satellite passes
  private tles(): Tle[] {
    try { return parseTles(fs.readFileSync(this.tleFile(), 'utf8')).filter((t) => WX_SATS.some((w) => w.norad === noradOf(t))); } catch { return []; }
  }
  private computePasses(): Pass[] {
    const pos = this.o.position();
    try { this.state.tleAge = Date.now() - fs.statSync(this.tleFile()).mtimeMs; } catch { this.state.tleAge = null; }
    if (!pos) return [];
    return this.tles().flatMap((t) => predictPasses(t, pos, Date.now() - 15 * 60_000, 24)).filter((p) => p.los > Date.now()).sort((a, b) => a.aos - b.aos).slice(0, 12);
  }
  /** Download current orbit data (Celestrak) – needs internet. */
  async updateTles(): Promise<{ ok: boolean; detail: string }> {
    try {
      const parts: string[] = [];
      for (const w of WX_SATS) parts.push((await this.o.fetchText(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${w.norad}&FORMAT=TLE`)).trim());
      const text = parts.join('\n') + '\n';
      if (parseTles(text).length < 1) throw new Error('NO ORBIT DATA RECEIVED');
      fs.mkdirSync(path.dirname(this.tleFile()), { recursive: true });
      fs.writeFileSync(this.tleFile(), text);
      return { ok: true, detail: 'ORBIT DATA UPDATED' };
    } catch (e) { return { ok: false, detail: `ORBIT DATA: ${(e as Error).message}` }; }
  }

  // ---------------------------------------------------------------- run decoders
  start(mode: SdrMode, opts: { durationS?: number } = {}): { ok: boolean; detail: string } {
    if (this.proc) this.stop();
    const tool = this.findTool(mode);
    if (!tool) return { ok: false, detail: `DECODER NOT INSTALLED (${TOOL_NAMES[mode].join(' / ')}) – SEE TECHNICIAN` };
    const base = path.basename(tool).toLowerCase();
    let args: string[] = [];
    this.jsonDir = null;
    if (mode === 'adsb') {
      if (/readsb|dump1090-(fa|mutability)/.test(base) || !isWin) {
        this.jsonDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-adsb-'));
        args = /readsb/.test(base) ? ['--device-type', 'rtlsdr', '--write-json', this.jsonDir, '--write-json-every', '1', '--quiet'] : ['--write-json', this.jsonDir, '--quiet'];
      } else args = ['--net', '--net-http-port', '18490', '--quiet'];
    } else if (mode === 'ais') args = ['-d:0', '-o', '5'];
    else {
      const sat = WX_SATS[0];
      const out = path.join(this.imagesDir(), new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'));
      fs.mkdirSync(out, { recursive: true });
      args = ['live', sat.pipeline, out, '--source', 'rtlsdr', '--samplerate', '1.024e6', '--frequency', `${sat.freqMHz}e6`, '--gain', '40', '--timeout', String(Math.max(60, Math.min(1200, opts.durationS ?? 900)))];
    }
    this.o.log(`sdr: start ${mode}: ${base}`);
    const p = spawn(tool, args, { cwd: path.dirname(tool), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc = p;
    let tail = '';
    p.stderr?.on('data', (d) => { tail = (tail + String(d)).slice(-600); });
    if (mode === 'ais') readline.createInterface({ input: p.stdout! }).on('line', (l) => this.onAis(l));
    else p.stdout?.on('data', (d) => { tail = (tail + String(d)).slice(-600); });
    p.on('error', (e) => { this.o.log(`sdr: ${e.message}`); this.finish(`DECODER FAILED: ${e.message}`); });
    p.on('exit', (code) => { if (this.proc === p) this.finish(code === 0 ? (mode === 'wxsat' ? 'PASS RECORDED – IMAGES SAVED' : 'STOPPED') : `DECODER STOPPED (${code}) ${/usb_open|No supported devices|rtlsdr/i.test(tail) ? '– RTL-SDR NOT FOUND' : ''}`.trim()); });
    if (mode === 'adsb') this.poll = setInterval(() => void this.pollAdsb(), 1000);
    this.state.mode = mode; this.state.running = true;
    this.state.detail = mode === 'adsb' ? 'RECEIVING AIRCRAFT (1090 MHz)' : mode === 'ais' ? 'RECEIVING SHIPS (AIS 162 MHz)' : `RECORDING ${WX_SATS[0].name} (${WX_SATS[0].freqMHz} MHz)`;
    this.o.changed();
    return { ok: true, detail: this.state.detail };
  }

  private finish(detail: string) {
    this.proc = null;
    if (this.poll) clearInterval(this.poll); this.poll = null;
    if (this.stopTimer) clearTimeout(this.stopTimer); this.stopTimer = null;
    if (this.jsonDir) { try { fs.rmSync(this.jsonDir, { recursive: true, force: true }); } catch { /* ignore */ } this.jsonDir = null; }
    this.state.running = false; this.state.mode = null; this.state.detail = detail;
    this.o.changed();
  }
  stop() { const p = this.proc; if (p) { this.proc = null; p.kill(); } this.finish('NO SDR RUNNING'); }
  dispose() { this.stop(); this.cancelSchedule(); }

  /** Record the next weather-satellite pass automatically (starts at AOS, stops at LOS). */
  scheduleNextPass(): { ok: boolean; detail: string } {
    const next = this.computePasses().find((p) => p.aos > Date.now() - 60_000);
    if (!next) return { ok: false, detail: this.tles().length ? 'NO PASS IN THE NEXT 24 h (OR NO POSITION)' : 'NO ORBIT DATA – UPDATE ORBIT DATA ONLINE FIRST' };
    this.cancelSchedule();
    const wait = Math.max(0, next.aos - Date.now());
    this.passTimer = setTimeout(() => { this.state.scheduled = null; this.start('wxsat', { durationS: Math.round((next.los - Math.max(Date.now(), next.aos)) / 1000) + 30 }); }, wait);
    this.state.scheduled = { name: next.name, aos: next.aos };
    this.o.changed();
    return { ok: true, detail: `${next.name} PASS AT ${new Date(next.aos).toLocaleTimeString('en-AU', { hour12: false })} – MAX ${next.maxElevation}°` };
  }
  cancelSchedule() { if (this.passTimer) clearTimeout(this.passTimer); this.passTimer = null; this.state.scheduled = null; }

  private async pollAdsb() {
    let list: Array<Record<string, unknown>> = [];
    try {
      if (this.jsonDir) {
        const j = JSON.parse(await fs.promises.readFile(path.join(this.jsonDir, 'aircraft.json'), 'utf8')) as { aircraft?: Array<Record<string, unknown>> };
        list = j.aircraft ?? [];
      } else {
        list = await new Promise((resolve) => {
          http.get({ host: '127.0.0.1', port: 18490, path: '/data.json', timeout: 900 }, (res) => {
            let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => { try { resolve(JSON.parse(b)); } catch { resolve([]); } });
          }).on('error', () => resolve([]));
        });
      }
    } catch { return; }
    const t = Date.now();
    for (const a of list) {
      const hex = String(a.hex ?? '').trim(); if (!hex) continue;
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
      const prev = this.aircraft.get(hex);
      this.aircraft.set(hex, {
        hex, flight: (String(a.flight ?? '').trim() || prev?.flight) ?? null,
        lat: num(a.lat) ?? prev?.lat ?? null, lon: num(a.lon) ?? prev?.lon ?? null,
        altFt: num(a.alt_baro) ?? num(a.altitude) ?? prev?.altFt ?? null, speedKt: num(a.gs) ?? num(a.speed) ?? prev?.speedKt ?? null,
        track: num(a.track) ?? prev?.track ?? null, seenAt: t - (num(a.seen) ?? 0) * 1000,
      });
    }
  }

  onAis(line: string) {
    let j: Record<string, unknown>;
    try { j = JSON.parse(line); } catch { return; }
    const mmsi = Number(j.mmsi); if (!Number.isInteger(mmsi) || mmsi <= 0) return;
    const num = (v: unknown, bad?: number) => (typeof v === 'number' && Number.isFinite(v) && v !== bad ? v : null);
    const prev = this.ships.get(mmsi);
    const name = typeof j.shipname === 'string' ? j.shipname.replace(/@+$/, '').trim() : null;
    this.ships.set(mmsi, {
      mmsi, name: name || prev?.name || null,
      lat: num(j.lat, 91) ?? prev?.lat ?? null, lon: num(j.lon, 181) ?? prev?.lon ?? null,
      speedKn: num(j.speed, 102.3) ?? prev?.speedKn ?? null, course: num(j.course, 360) ?? prev?.course ?? null, seenAt: Date.now(),
    });
  }
}
