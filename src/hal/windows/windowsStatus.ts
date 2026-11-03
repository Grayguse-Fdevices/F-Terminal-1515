/**
 * Windows SystemStatusProvider: talks to resources/sysinfo-win.ps1, a long-running
 * PowerShell process speaking newline-delimited JSON. If the helper cannot start,
 * crashes repeatedly or times out, readings degrade to 'unavailable' – never invented.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import readline from 'node:readline';
import type { AdapterInfo, SystemStatusProvider } from '../interfaces';
import { unavailable, type Reading, type SystemSnapshot } from '../../core/status';

const TIMEOUT_MS = 10_000;
const MAX_RESTARTS = 5;

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };

export class WindowsStatusProvider implements SystemStatusProvider {
  readonly info: AdapterInfo = { kind: 'hardware', label: 'WINDOWS SYSTEM STATUS (PowerShell helper)' };
  private proc: ChildProcessWithoutNullStreams | null = null;
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private restarts = 0;
  private lastError = 'helper not started';
  private disposed = false;

  constructor(private readonly scriptPath: string, private readonly log: (m: string) => void = () => {}) {}

  private ensure(): ChildProcessWithoutNullStreams | null {
    if (this.proc || this.disposed) return this.proc;
    if (this.restarts > MAX_RESTARTS) return null;
    this.restarts += 1;
    try {
      const p = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.scriptPath], { windowsHide: true });
      p.on('error', (e) => this.fail(`helper failed to start: ${e.message}`));
      p.on('exit', (code) => this.fail(`helper exited (${code})`));
      p.stderr.on('data', (d) => this.log(`sysinfo stderr: ${String(d).trim()}`));
      readline.createInterface({ input: p.stdout }).on('line', (line) => this.onLine(line));
      this.proc = p;
      return p;
    } catch (e) {
      this.fail(`helper failed to start: ${(e as Error).message}`);
      return null;
    }
  }

  private fail(reason: string) {
    this.lastError = reason;
    this.log(`sysinfo: ${reason}`);
    this.proc = null;
    for (const [, p] of this.pending) { clearTimeout(p.timer); p.reject(new Error(reason)); }
    this.pending.clear();
  }

  private onLine(line: string) {
    let msg: { id?: number; ok?: boolean; data?: unknown; error?: string };
    try { msg = JSON.parse(line); } catch { return; }
    const p = typeof msg.id === 'number' ? this.pending.get(msg.id) : undefined;
    if (!p) return;
    this.pending.delete(msg.id!);
    clearTimeout(p.timer);
    if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error ?? 'helper error'));
  }

  /** Generic helper request (used by WindowsNetworkControl). */
  request(cmd: string, args: Record<string, unknown> = {}, timeoutMs = 75_000): Promise<unknown> { return this.call(cmd, args, timeoutMs); }

  private call(cmd: string, args: Record<string, unknown> = {}, timeoutMs = TIMEOUT_MS): Promise<unknown> {
    const p = this.ensure();
    if (!p) return Promise.reject(new Error(this.lastError));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('helper timed out')); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      p.stdin.write(JSON.stringify({ id, cmd, ...args }) + '\n');
    });
  }

  async snapshot(): Promise<SystemSnapshot> {
    try {
      const d = (await this.call('snapshot')) as Partial<SystemSnapshot>;
      const r = <T,>(x: unknown): Reading<T> => (x && typeof x === 'object' && 'kind' in x ? (x as Reading<T>) : unavailable('malformed helper reading'));
      return { volume: r(d.volume), wifi: r(d.wifi), bluetooth: r(d.bluetooth), brightness: r(d.brightness), takenAt: Date.now() };
    } catch (e) {
      const u = unavailable((e as Error).message);
      return { volume: u, wifi: u, bluetooth: u, brightness: u, takenAt: Date.now() };
    }
  }

  async setVolume(level: number) {
    try { return (await this.call('setVolume', { level })) as Reading<{ level: number; muted: boolean }>; }
    catch (e) { return unavailable((e as Error).message); }
  }

  async setMute(muted: boolean) {
    try { return (await this.call('setMute', { muted })) === true; } catch { return false; }
  }

  async setBrightness(level: number) {
    try { return (await this.call('setBrightness', { level })) as Reading<{ level: number }>; }
    catch (e) { return unavailable((e as Error).message); }
  }

  async setRadio(kind: 'WiFi' | 'Bluetooth', on: boolean) {
    try { return (await this.call('setRadio', { kind, on })) as { ok: boolean; detail: string }; }
    catch (e) { return { ok: false, detail: (e as Error).message }; }
  }

  async wifiDisconnect() {
    try { return (await this.call('wifiDisconnect')) as { ok: boolean; profile: string | null; detail: string }; }
    catch (e) { return { ok: false, profile: null, detail: (e as Error).message }; }
  }

  async wifiConnect(profile: string) {
    try { return (await this.call('wifiConnect', { profile })) as { ok: boolean; detail: string }; }
    catch (e) { return { ok: false, detail: (e as Error).message }; }
  }

  dispose() {
    this.disposed = true;
    this.proc?.kill();
    this.proc = null;
  }
}
