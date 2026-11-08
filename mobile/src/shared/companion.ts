/** Phone side of the companion link: pair once, reconnect automatically, overview, user sign-in, medical sync. */
import { openLink, storage, uid, type LinkSocket } from './platform';
import { COMPANION_PROTOCOL, syncPlan, type CompanionApp, type CompanionPairing, type Overview, type TerminalMsg, type VaultRecord } from '@core/companion/protocol';

export interface Paired { deviceId: string; token: string; host: string; hosts: string[]; port: number; fp: string; terminal: string }
export type LinkStatus = 'unpaired' | 'connecting' | 'online' | 'offline' | 'isolated';

type Waiter = { t: string; resolve: (m: TerminalMsg) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

export class CompanionLink {
  status: LinkStatus = 'unpaired';
  paired: Paired | null = null;
  overview: Overview | null = null;
  private sock: LinkSocket | null = null;
  private waiters: Waiter[] = [];
  private subs = new Set<() => void>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  isolated = false;

  constructor(private app: CompanionApp, private deviceName: string) {}

  onChange(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private changed() { for (const f of this.subs) f(); }

  async load() {
    this.paired = await storage.getJson<Paired | null>('companion', null);
    this.status = this.paired ? 'offline' : 'unpaired';
    this.changed();
    if (this.paired) void this.connect();
  }

  /** Pair with the code from SysFunc › Companion devices (QR text). */
  async pair(codeText: string) {
    let p: CompanionPairing;
    try { p = JSON.parse(codeText) as CompanionPairing; } catch { throw new Error('NOT A GRAYGUSE PAIRING CODE'); }
    if (p?.app !== 'grayguse-companion' || !p.code || !p.fp) throw new Error('NOT A GRAYGUSE PAIRING CODE');
    const deviceId = this.paired?.deviceId ?? uid();
    this.disconnect();
    const host = await this.firstReachable(p.hosts?.length ? p.hosts : [p.host], p.port, p.fp);
    this.sock = host.sock;
    this.send({ t: 'pair', code: p.code, deviceId, name: this.deviceName, app: this.app, v: COMPANION_PROTOCOL });
    const r = await this.wait('paired', 10_000) as Extract<TerminalMsg, { t: 'paired' }>;
    this.paired = { deviceId, token: r.token, host: host.host, hosts: p.hosts ?? [p.host], port: p.port, fp: p.fp, terminal: r.terminal };
    await storage.setJson('companion', this.paired);
    this.status = 'online'; this.changed();
    this.send({ t: 'subscribe' });
  }

  private async firstReachable(hosts: string[], port: number, fp: string) {
    let last: unknown;
    for (const h of hosts) {
      try { return { host: h, sock: await openLink(h, port, fp, (t) => this.onText(t), (c, r) => this.onClosed(c, r)) }; } catch (e) { last = e; }
    }
    throw last instanceof Error ? last : new Error('CANNOT REACH TERMINAL');
  }

  async connect() {
    if (!this.paired || this.isolated || this.status === 'connecting' || this.status === 'online') return;
    this.status = 'connecting'; this.changed();
    try {
      const p = this.paired;
      const r = await this.firstReachable([p.host, ...p.hosts.filter((h) => h !== p.host)], p.port, p.fp);
      this.sock = r.sock;
      this.send({ t: 'auth', deviceId: p.deviceId, token: p.token, app: this.app, v: COMPANION_PROTOCOL });
      await this.wait('hello', 8000);
      this.status = 'online'; this.changed();
      this.send({ t: 'subscribe' });
    } catch {
      this.sock = null; this.status = 'offline'; this.changed();
      this.scheduleRetry();
    }
  }
  private scheduleRetry() { if (this.retry || this.isolated || !this.paired) return; this.retry = setTimeout(() => { this.retry = null; void this.connect(); }, 15_000); }

  private onText(text: string) {
    let m: TerminalMsg; try { m = JSON.parse(text) as TerminalMsg; } catch { return; }
    if (m.t === 'overview') { this.overview = m.d; this.changed(); return; }
    const i = this.waiters.findIndex((w) => w.t === m.t || (m.t === 'error' && w.t !== 'hello' && w.t !== 'paired'));
    if (i >= 0) {
      const [w] = this.waiters.splice(i, 1); clearTimeout(w.timer);
      if (m.t === 'error') w.reject(new Error(m.text)); else w.resolve(m);
    }
  }
  private onClosed(code: number, reason: string) {
    this.sock = null;
    for (const w of this.waiters.splice(0)) { clearTimeout(w.timer); w.reject(new Error(reason || 'LINK CLOSED')); }
    if (code === 4003 || code === 4010) { void this.forget(); return; } // removed on the terminal
    if (this.status !== 'isolated') { this.status = this.paired ? 'offline' : 'unpaired'; this.changed(); this.scheduleRetry(); }
  }
  private send(m: Record<string, unknown>) { if (!this.sock) throw new Error('TERMINAL NOT CONNECTED'); this.sock.send(JSON.stringify(m)); }
  private wait(t: string, ms = 15_000): Promise<TerminalMsg> {
    return new Promise((resolve, reject) => { const timer = setTimeout(() => { this.waiters = this.waiters.filter((w) => w.timer !== timer); reject(new Error('TERMINAL DID NOT ANSWER')); }, ms); this.waiters.push({ t, resolve, reject, timer }); });
  }
  private async request<T extends TerminalMsg>(m: Record<string, unknown>, t: T['t'], ms?: number): Promise<T> { const p = this.wait(t, ms); this.send(m); return (await p) as T; }

  /** Lite: sign in as a GrayGuse user; returns the wrapped data key for local unlocking. */
  async userAuth(username: string, password: string): Promise<{ userNumber: number; vault: VaultRecord }> {
    const r = await this.request<Extract<TerminalMsg, { t: 'user' }>>({ t: 'user-auth', username, password }, 'user', 30_000);
    if (!r.ok) throw new Error(`${r.error}${r.attemptsLeft >= 0 ? ` – ${r.attemptsLeft} ATTEMPT${r.attemptsLeft === 1 ? '' : 'S'} LEFT` : ''}`);
    return { userNumber: r.userNumber, vault: r.vault };
  }

  /** Two-way medical sync of encrypted envelopes. */
  async syncMedical(local: Array<{ id: string; mtime: number }>, read: (id: string) => Promise<unknown>, write: (id: string, env: unknown, mtime: number) => Promise<void>) {
    const remote = (await this.request<Extract<TerminalMsg, { t: 'med-list' }>>({ t: 'med-list' }, 'med-list')).items;
    const plan = syncPlan(local, remote);
    for (const id of plan.pull) {
      const r = await this.request<Extract<TerminalMsg, { t: 'med-env' }>>({ t: 'med-get', id }, 'med-env');
      await write(id, r.env, r.mtime);
    }
    for (const id of plan.push) {
      const mtime = local.find((x) => x.id === id)!.mtime;
      await this.request({ t: 'med-put', id, env: await read(id), mtime }, 'med-put-ok');
    }
    return { pulled: plan.pull.length, pushed: plan.push.length };
  }

  /** ISOLATE (F3 on the phone): drop the link and stay offline until released. */
  setIsolated(on: boolean) {
    this.isolated = on;
    if (on) { this.disconnect(); this.status = 'isolated'; this.changed(); }
    else { this.status = this.paired ? 'offline' : 'unpaired'; this.changed(); void this.connect(); }
  }
  disconnect() { if (this.retry) clearTimeout(this.retry); this.retry = null; this.sock?.close(); this.sock = null; }
  /** Stop the terminal overview / user session on this phone (sign-out). */
  userSignOut() { this.send({ t: 'user-signout' }); this.overview = null; this.changed(); }
  async forget() { this.disconnect(); this.paired = null; this.overview = null; await storage.remove('companion'); this.status = 'unpaired'; this.changed(); }
}
