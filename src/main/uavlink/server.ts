/**
 * UAV link server: the terminal side of the GrayGuse Lite bridge (DJI Mobile SDK on the phone / DJI RC).
 * TLS WebSocket on the local network. Pairing = QR with host, port, one-time token and the certificate
 * fingerprint, so the bridge can pin the certificate. Only one bridge at a time. F3 stops the server.
 */
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { fingerprint, makeSelfSigned, type Identity } from '../kdeconnect/cert';
import { parseBridgeMsg, UAV_PROTOCOL, type BridgeMsg, type Pairing, type Telemetry, type TerminalMsg } from '../../core/uav/protocol';

export interface UavAircraft { model: string; serial?: string; irCamera: boolean; payloadDrop: boolean; simulated: boolean }
export interface UavLinkState {
  listening: boolean; port: number | null; pairing: Pairing | null; bridge: string | null; connected: boolean;
  aircraft: UavAircraft | null; error: string | null; lastTelemetryAt: number | null;
}

export class UavLinkServer extends EventEmitter {
  private http: https.Server | null = null;
  private wss: WebSocketServer | null = null;
  private sock: WebSocket | null = null;
  private id: Identity | null = null;
  private fp = '';
  private telemetry: Partial<Telemetry> = {};
  s: UavLinkState = { listening: false, port: null, pairing: null, bridge: null, connected: false, aircraft: null, error: null, lastTelemetryAt: null };

  constructor(private o: { dir: string; name: string; log: (m: string) => void; portMin?: number; portMax?: number; hostOverride?: string }) { super(); }

  private identity(): Identity {
    if (this.id) return this.id;
    const f = path.join(this.o.dir, 'identity.json');
    try { this.id = JSON.parse(fs.readFileSync(f, 'utf8')) as Identity; } catch {
      this.id = makeSelfSigned('GrayGuse UAV link');
      try { fs.mkdirSync(this.o.dir, { recursive: true }); fs.writeFileSync(f, JSON.stringify(this.id), { mode: 0o600 }); } catch (e) { this.o.log(`uav link: cannot save identity: ${String(e)}`); }
    }
    const der = Buffer.from(this.id.certPem.replace(/-----[^-]+-----|\s/g, ''), 'base64');
    this.fp = fingerprint(der);
    return this.id;
  }

  static lanHosts(): string[] {
    const out: string[] = [];
    for (const list of Object.values(os.networkInterfaces())) for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    return out;
  }

  /** Start listening (if needed) and issue a fresh one-time pairing token. */
  async start(): Promise<UavLinkState> {
    const id = this.identity();
    if (!this.http) {
      const srv = https.createServer({ cert: id.certPem, key: id.keyPem, minVersion: 'TLSv1.2' }, (_req, res) => { res.writeHead(426); res.end(); });
      const wss = new WebSocketServer({ server: srv, maxPayload: 4 * 1024 * 1024 });
      wss.on('connection', (ws, req) => this.onConnection(ws, req.socket.remoteAddress ?? '?'));
      const min = this.o.portMin ?? 18450, max = this.o.portMax ?? 18460;
      let port: number | null = null;
      for (let p = min; p <= max && port === null; p++) {
        port = await new Promise<number | null>((resolve) => {
          const onErr = () => resolve(null);
          srv.once('error', onErr);
          srv.listen(p, '0.0.0.0', () => { srv.off('error', onErr); resolve(p); });
        });
      }
      if (port === null) { this.s = { ...this.s, error: `NO FREE PORT (${min}–${max})` }; this.changed(); return this.s; }
      this.http = srv; this.wss = wss;
      this.s = { ...this.s, listening: true, port, error: null };
      this.o.log(`uav link: listening on ${port}`);
    }
    const hosts = this.o.hostOverride ? [this.o.hostOverride] : UavLinkServer.lanHosts();
    this.s.pairing = { v: 1, app: 'grayguse-uav', host: hosts[0] ?? '127.0.0.1', hosts, port: this.s.port!, token: crypto.randomBytes(18).toString('base64url'), fp: this.fp, name: this.o.name };
    this.changed();
    return this.s;
  }

  private onConnection(ws: WebSocket, from: string) {
    let authed = false;
    const timer = setTimeout(() => { if (!authed) ws.close(4001, 'auth timeout'); }, 5000);
    ws.on('message', (data, isBinary) => {
      if (!authed) {
        const m = isBinary ? null : parseBridgeMsg(String(data));
        if (m?.t !== 'auth' || !this.s.pairing || !safeEqual(m.token, this.s.pairing.token)) { this.o.log(`uav link: rejected bridge from ${from}`); ws.close(4003, 'bad token'); return; }
        if (m.v !== UAV_PROTOCOL) { ws.close(4004, 'protocol version'); return; }
        authed = true; clearTimeout(timer);
        if (this.sock) this.sock.close(4000, 'replaced');
        this.sock = ws;
        this.s = { ...this.s, connected: true, bridge: String(m.bridge || from).slice(0, 80), aircraft: null };
        this.o.log(`uav link: bridge connected (${this.s.bridge})`);
        this.sendRaw({ t: 'hello', v: UAV_PROTOCOL, name: this.o.name });
        this.changed();
        return;
      }
      if (isBinary) {
        const b = data as Buffer;
        if (b.length > 1) this.emit('frame', { source: b[0] === 1 ? 'ir' : 'visible', jpeg: new Uint8Array(b.subarray(1)) });
        return;
      }
      const m = parseBridgeMsg(String(data));
      if (m) this.onMessage(m);
    });
    ws.on('close', () => {
      clearTimeout(timer);
      if (this.sock === ws) {
        this.sock = null;
        this.s = { ...this.s, connected: false, bridge: null, aircraft: null };
        this.o.log('uav link: bridge disconnected');
        this.changed();
      }
    });
    ws.on('error', (e) => this.o.log(`uav link: socket error ${String(e)}`));
  }

  private onMessage(m: BridgeMsg) {
    if (m.t === 'aircraft') {
      this.s = { ...this.s, aircraft: { model: String(m.model).slice(0, 60), serial: m.serial ? String(m.serial).slice(0, 40) : undefined, irCamera: !!m.irCamera, payloadDrop: !!m.payloadDrop, simulated: !!m.simulated } };
      this.changed();
    } else if (m.t === 'telemetry' && m.d && typeof m.d === 'object') {
      this.telemetry = { ...this.telemetry, ...m.d };
      this.s.lastTelemetryAt = Date.now();
      this.emit('telemetry', this.telemetry);
    } else if (m.t === 'event') this.emit('event', { level: m.level, text: String(m.text).slice(0, 200) });
    else if (m.t === 'frame' && typeof m.jpeg === 'string' && m.jpeg.length < 3_000_000) {
      this.emit('frame', { source: m.source === 'ir' ? 'ir' : 'visible', jpeg: new Uint8Array(Buffer.from(m.jpeg, 'base64')) });
    }
  }

  private sendRaw(m: TerminalMsg) { if (this.sock && this.sock.readyState === 1) this.sock.send(JSON.stringify(m)); }
  send(m: TerminalMsg): boolean {
    if (!this.sock || this.sock.readyState !== 1) return false;
    this.sendRaw(m);
    return true;
  }

  stop() {
    this.sock?.close(1001, 'terminal closed'); this.sock = null;
    this.wss?.close(); this.http?.close(); this.wss = null; this.http = null;
    this.telemetry = {};
    this.s = { listening: false, port: null, pairing: null, bridge: null, connected: false, aircraft: null, error: null, lastTelemetryAt: null };
    this.changed();
  }

  private changed() { this.emit('state', this.state()); }
  state(): UavLinkState { return { ...this.s }; }
}

function safeEqual(a: unknown, b: string): boolean {
  if (typeof a !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
