/**
 * Companion server for the phone apps (GrayGuse Terminal Lite and FT1515).
 *  - Pairing: a one-time code shown as a QR in SysFunc › Companion devices; each device gets its own token,
 *    stored as a hash. Devices can be removed at any time.
 *  - FT1515 / Lite: live overview pushed every 2 s (weather, GPS, coms + transcripts, messages, battery).
 *  - Lite medical sync: the phone signs in as a GrayGuse user (password checked here, 3 tries per connection),
 *    receives only that user's wrapped data key, and exchanges encrypted log envelopes.
 * F3 stops the server; sign-out disconnects devices.
 */
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { fingerprint, makeSelfSigned, type Identity } from '../kdeconnect/cert';
import { UavLinkServer } from '../uavlink/server';
import { COMPANION_PROTOCOL, type CompanionApp, type CompanionPairing, type DeviceMsg, type Overview, type TerminalMsg } from '../../core/companion/protocol';

export interface CompanionDevice { id: string; name: string; app: CompanionApp; tokenHash: string; addedAt: number; lastSeen: number | null }
export interface CompanionState { listening: boolean; port: number | null; pairing: CompanionPairing | null; devices: Array<Omit<CompanionDevice, 'tokenHash'> & { online: boolean }>; error: string | null }

export interface CompanionHooks {
  verifyUser(username: string, password: string): Promise<{ ok: true; userNumber: number } | { ok: false; error: string }>;
  vaultRecord(userNumber: number): { kdf: { salt: string; N: number; r: number; p: number }; iv: string; tag: string; wrappedKey: string } | null;
  medList(owner: number): Promise<Array<{ id: string; mtime: number }>>;
  medGet(owner: number, id: string): Promise<{ env: unknown; mtime: number } | null>;
  medPut(owner: number, id: string, env: unknown, mtime: number): Promise<void>;
  overview(): Overview;
}

interface Conn { ws: WebSocket; device: CompanionDevice | null; user: number | null; failures: number; subscribed: boolean }
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export class CompanionServer extends EventEmitter {
  private http: https.Server | null = null;
  private wss: WebSocketServer | null = null;
  private conns = new Set<Conn>();
  private devices: CompanionDevice[] = [];
  private id: Identity | null = null;
  private fp = '';
  private pushTimer: NodeJS.Timeout | null = null;
  s: CompanionState = { listening: false, port: null, pairing: null, devices: [], error: null };

  constructor(private o: { dir: string; name: string; log: (m: string) => void; hooks: CompanionHooks; portMin?: number; portMax?: number; hostOverride?: string }) {
    super();
    try { this.devices = JSON.parse(fs.readFileSync(path.join(o.dir, 'devices.json'), 'utf8')) as CompanionDevice[]; } catch { this.devices = []; }
  }

  private saveDevices() {
    try { fs.mkdirSync(this.o.dir, { recursive: true }); fs.writeFileSync(path.join(this.o.dir, 'devices.json'), JSON.stringify(this.devices), { mode: 0o600 }); }
    catch (e) { this.o.log(`companion: cannot save devices: ${String(e)}`); }
  }
  private identity(): Identity {
    if (this.id) return this.id;
    const f = path.join(this.o.dir, 'identity.json');
    try { this.id = JSON.parse(fs.readFileSync(f, 'utf8')) as Identity; } catch {
      this.id = makeSelfSigned('GrayGuse companion');
      try { fs.mkdirSync(this.o.dir, { recursive: true }); fs.writeFileSync(f, JSON.stringify(this.id), { mode: 0o600 }); } catch { /* memory only */ }
    }
    this.fp = fingerprint(Buffer.from(this.id.certPem.replace(/-----[^-]+-----|\s/g, ''), 'base64'));
    return this.id;
  }

  /** Listen (for paired devices to reconnect) – does not create a pairing code. */
  async listen(): Promise<CompanionState> {
    if (this.http) return this.state();
    const id = this.identity();
    const srv = https.createServer({ cert: id.certPem, key: id.keyPem, minVersion: 'TLSv1.2' }, (_q, r) => { r.writeHead(426); r.end(); });
    const wss = new WebSocketServer({ server: srv, maxPayload: 8 * 1024 * 1024 });
    wss.on('connection', (ws) => this.onConnection(ws));
    const min = this.o.portMin ?? 18470, max = this.o.portMax ?? 18480;
    let port: number | null = null;
    for (let p = min; p <= max && port === null; p++) {
      port = await new Promise<number | null>((resolve) => { const err = () => resolve(null); srv.once('error', err); srv.listen(p, '0.0.0.0', () => { srv.off('error', err); resolve(p); }); });
    }
    if (port === null) { this.s.error = `NO FREE PORT (${min}–${max})`; this.changed(); return this.state(); }
    this.http = srv; this.wss = wss;
    this.s = { ...this.s, listening: true, port, error: null };
    this.pushTimer = setInterval(() => this.pushOverview(), 2000);
    this.o.log(`companion: listening on ${port}`);
    this.changed();
    return this.state();
  }

  /** New one-time pairing code (valid 10 minutes). */
  async pair(): Promise<CompanionState> {
    await this.listen();
    if (!this.s.port) return this.state();
    const hosts = this.o.hostOverride ? [this.o.hostOverride] : UavLinkServer.lanHosts();
    this.s.pairing = { v: 1, app: 'grayguse-companion', host: hosts[0] ?? '127.0.0.1', hosts, port: this.s.port, code: crypto.randomBytes(12).toString('base64url'), fp: this.fp, name: this.o.name };
    const code = this.s.pairing.code;
    setTimeout(() => { if (this.s.pairing?.code === code) { this.s.pairing = null; this.changed(); } }, 10 * 60_000);
    this.changed();
    return this.state();
  }

  removeDevice(id: string) {
    this.devices = this.devices.filter((d) => d.id !== id);
    this.saveDevices();
    for (const c of this.conns) if (c.device?.id === id) c.ws.close(4010, 'removed');
    this.changed();
  }

  private send(c: Conn, m: TerminalMsg) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); }

  private onConnection(ws: WebSocket) {
    const c: Conn = { ws, device: null, user: null, failures: 0, subscribed: false };
    this.conns.add(c);
    const t = setTimeout(() => { if (!c.device) ws.close(4001, 'auth timeout'); }, 8000);
    ws.on('message', (data, bin) => {
      if (bin) return;
      let m: DeviceMsg;
      try { m = JSON.parse(String(data)) as DeviceMsg; } catch { return; }
      void this.onMessage(c, m).catch((e) => this.send(c, { t: 'error', text: String((e as Error).message ?? e) }));
    });
    ws.on('close', () => { clearTimeout(t); this.conns.delete(c); if (c.device) { c.device.lastSeen = Date.now(); this.saveDevices(); } this.changed(); });
    ws.on('error', () => {});
  }

  private async onMessage(c: Conn, m: DeviceMsg) {
    if (!c.device) {
      if (m.t === 'pair') {
        const p = this.s.pairing;
        if (!p || typeof m.code !== 'string' || !timingEq(m.code, p.code)) { c.ws.close(4003, 'bad pairing code'); return; }
        const token = crypto.randomBytes(24).toString('base64url');
        // 26.1.1: FT1515 is part of GrayGuse Terminal Lite (the terminal overview); the separate app is retired.
        if (m.app === 'ft1515') { c.ws.close(4005, 'FT1515 retired – install GrayGuse Terminal Lite 26.1.1'); return; }
        const dev: CompanionDevice = { id: String(m.deviceId).slice(0, 64) || crypto.randomUUID(), name: String(m.name || 'Phone').slice(0, 40), app: 'lite', tokenHash: sha(token), addedAt: Date.now(), lastSeen: Date.now() };
        this.devices = [...this.devices.filter((d) => d.id !== dev.id), dev];
        this.saveDevices();
        this.s.pairing = null; // one-time
        c.device = dev;
        this.o.log(`companion: paired ${dev.name} (${dev.app})`);
        this.send(c, { t: 'paired', token, terminal: this.o.name });
        this.changed();
        return;
      }
      if (m.t === 'auth') {
        const dev = this.devices.find((d) => d.id === m.deviceId);
        if (!dev || typeof m.token !== 'string' || !timingEq(sha(m.token), dev.tokenHash)) { c.ws.close(4003, 'unknown device'); return; }
        if (m.v !== COMPANION_PROTOCOL) { c.ws.close(4004, 'protocol version'); return; }
        c.device = dev; dev.lastSeen = Date.now();
        this.send(c, { t: 'hello', terminal: this.o.name, v: COMPANION_PROTOCOL, app: dev.app });
        this.changed();
        return;
      }
      c.ws.close(4001, 'not authenticated');
      return;
    }
    switch (m.t) {
      // The live terminal overview goes to signed-in users only.
      case 'subscribe': c.subscribed = true; if (c.user) this.send(c, { t: 'overview', d: this.overviewFor(c) }); return;
      case 'user-auth': {
        if (c.device.app !== 'lite') { c.ws.close(4005, 'FT1515 retired'); return; }
        if (c.failures >= 3) { c.ws.close(4029, 'too many attempts'); return; }
        const r = await this.o.hooks.verifyUser(String(m.username ?? ''), String(m.password ?? ''));
        if (!r.ok) { c.failures++; this.send(c, { t: 'user', ok: false, error: r.error, attemptsLeft: 3 - c.failures }); if (c.failures >= 3) setTimeout(() => c.ws.close(4029, 'too many attempts'), 100); return; }
        const vault = this.o.hooks.vaultRecord(r.userNumber);
        if (!vault) { this.send(c, { t: 'user', ok: false, error: 'USER NOT FOUND', attemptsLeft: 3 - c.failures }); return; }
        c.user = r.userNumber; c.failures = 0;
        this.o.log(`companion: user ${r.userNumber} signed in on ${c.device.name}`);
        this.send(c, { t: 'user', ok: true, userNumber: r.userNumber, vault });
        if (c.subscribed) this.send(c, { t: 'overview', d: this.overviewFor(c) });
        this.changed();
        return;
      }
      case 'user-signout': c.user = null; this.changed(); return;
      case 'med-list': this.send(c, { t: 'med-list', items: await this.o.hooks.medList(this.needUser(c)) }); return;
      case 'med-get': {
        const r = await this.o.hooks.medGet(this.needUser(c), String(m.id));
        if (r) this.send(c, { t: 'med-env', id: String(m.id), env: r.env, mtime: r.mtime }); else this.send(c, { t: 'error', text: 'LOG NOT FOUND' });
        return;
      }
      case 'med-put': await this.o.hooks.medPut(this.needUser(c), String(m.id), m.env, Number(m.mtime)); this.send(c, { t: 'med-put-ok', id: String(m.id) }); this.emit('medical-changed'); return;
      default: return;
    }
  }
  private needUser(c: Conn): number { if (!c.user) throw new Error('SIGN IN ON THE PHONE FIRST'); return c.user; }

  private overviewFor(c: Conn, base = this.o.hooks.overview()) {
    const phones = [...this.conns].filter((x) => x.device).map((x) => ({ name: x.device!.name, user: x.user, you: x === c }));
    return { ...base, phones };
  }
  pushOverview() {
    const subs = [...this.conns].filter((c) => c.device && c.subscribed && c.user);
    if (!subs.length) return;
    const d = this.o.hooks.overview();
    for (const c of subs) this.send(c, { t: 'overview', d: this.overviewFor(c, d) });
  }
  /** Sign-out on the terminal: phones keep the link but lose their user session. */
  dropUsers() { for (const c of this.conns) c.user = null; }

  stop() {
    if (this.pushTimer) clearInterval(this.pushTimer); this.pushTimer = null;
    for (const c of this.conns) c.ws.close(1001, 'terminal isolated');
    this.conns.clear();
    this.wss?.close(); this.http?.close(); this.wss = null; this.http = null;
    this.s = { ...this.s, listening: false, port: null, pairing: null };
    this.changed();
  }

  state(): CompanionState {
    const online = new Set([...this.conns].map((c) => c.device?.id).filter(Boolean));
    return { ...this.s, devices: this.devices.map(({ tokenHash: _t, ...d }) => ({ ...d, online: online.has(d.id) })) };
  }
  private changed() { this.emit('state', this.state()); }
}

function timingEq(a: string, b: string) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); }
