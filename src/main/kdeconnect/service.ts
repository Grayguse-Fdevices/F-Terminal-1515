/**
 * KDE Connect protocol (v7) implemented inside GrayGuse – the phone runs the standard KDE Connect Android app.
 * Discovery: UDP identity broadcast (port 1716). Link: TCP (1716–1764) upgraded to mutual TLS with self-signed
 * certificates; a paired phone's certificate fingerprint is pinned. Packets are newline-delimited JSON.
 * Used: pairing, battery, telephony (incoming calls), SMS (send/read), share (opens tel: on the phone = dial), ping.
 * Call audio stays on the phone (KDE Connect cannot route it).
 */
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { fingerprint, makeSelfSigned, type Identity } from './cert';

export const PROTOCOL_VERSION = 7;
export interface Packet { id: number; type: string; body: Record<string, unknown> }
export interface KdeDevice { id: string; name: string; type: string; reachable: boolean; paired: boolean; pairState: 'none' | 'requested' | 'incoming'; battery: number | null; charging: boolean | null }
export interface KdeState { running: boolean; deviceId: string; deviceName: string; devices: KdeDevice[]; error: string | null }
export type KdeEvent =
  | { kind: 'call'; event: string; number: string; contact: string; cancelled: boolean }
  | { kind: 'sms'; messages: Array<{ address: string; body: string; date: number; incoming: boolean; thread: number }> }
  | { kind: 'pair-request'; deviceId: string; name: string }
  | { kind: 'ping'; deviceId: string };

interface Trusted { id: string; name: string; fp: string }
interface Conn { id: string; name: string; type: string; sock: tls.TLSSocket; fp: string }

export interface KdeOptions {
  dir: string; deviceName: string; log?: (m: string) => void;
  udpPort?: number; broadcastPort?: number; broadcastTargets?: string[]; tcpPortMin?: number; tcpPortMax?: number;
  deviceType?: 'laptop' | 'phone';
  /** For tests: capabilities to advertise. */
  incoming?: string[]; outgoing?: string[];
}

const IN = ['kdeconnect.ping', 'kdeconnect.battery', 'kdeconnect.telephony', 'kdeconnect.sms.messages', 'kdeconnect.share.request'];
const OUT = ['kdeconnect.ping', 'kdeconnect.battery.request', 'kdeconnect.share.request', 'kdeconnect.sms.request', 'kdeconnect.sms.request_conversations', 'kdeconnect.telephony.request_mute'];
const validId = (s: unknown): s is string => typeof s === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(s);

export class KdeConnectService extends EventEmitter {
  private ident!: Identity & { deviceId: string };
  private trusted: Trusted[] = [];
  private udp: dgram.Socket | null = null;
  private server: net.Server | null = null;
  private tcpPort = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private conns = new Map<string, Conn>();
  private seen = new Map<string, { name: string; type: string }>();
  private pairState = new Map<string, 'requested' | 'incoming'>();
  private battery = new Map<string, { charge: number; charging: boolean }>();
  private error: string | null = null;
  private log: (m: string) => void;

  constructor(private readonly o: KdeOptions) {
    super();
    this.log = o.log ?? (() => {});
    fs.mkdirSync(o.dir, { recursive: true });
    const idf = path.join(o.dir, 'identity.json');
    try { this.ident = JSON.parse(fs.readFileSync(idf, 'utf8')); } catch {
      const deviceId = crypto.randomUUID().replace(/-/g, '_');
      this.ident = { deviceId, ...makeSelfSigned(deviceId) };
      fs.writeFileSync(idf, JSON.stringify(this.ident), { mode: 0o600 });
    }
    try { this.trusted = JSON.parse(fs.readFileSync(path.join(o.dir, 'trusted.json'), 'utf8')); } catch { this.trusted = []; }
  }

  get running() { return !!this.server; }
  get deviceId() { return this.ident.deviceId; }

  state(): KdeState {
    const ids = new Set([...this.trusted.map((t) => t.id), ...this.seen.keys(), ...this.conns.keys()]);
    const devices = [...ids].map((id) => {
      const t = this.trusted.find((x) => x.id === id); const c = this.conns.get(id); const s = this.seen.get(id); const b = this.battery.get(id);
      return { id, name: c?.name ?? t?.name ?? s?.name ?? id, type: c?.type ?? s?.type ?? 'phone', reachable: !!c, paired: !!t, pairState: this.pairState.get(id) ?? 'none', battery: b?.charge ?? null, charging: b?.charging ?? null } as KdeDevice;
    });
    return { running: this.running, deviceId: this.ident.deviceId, deviceName: this.o.deviceName, devices, error: this.error };
  }
  private changed() { this.emit('state', this.state()); }

  private identity(): Packet {
    return { id: Date.now(), type: 'kdeconnect.identity', body: {
      deviceId: this.ident.deviceId, deviceName: this.o.deviceName, deviceType: this.o.deviceType ?? 'laptop', protocolVersion: PROTOCOL_VERSION,
      incomingCapabilities: this.o.incoming ?? IN, outgoingCapabilities: this.o.outgoing ?? OUT, tcpPort: this.tcpPort } };
  }

  async start(): Promise<void> {
    if (this.server) return;
    this.error = null;
    const min = this.o.tcpPortMin ?? 1716, max = this.o.tcpPortMax ?? 1764;
    for (let p = min; p <= max && !this.server; p++) {
      const srv = net.createServer((s) => this.incomingTcp(s));
      const ok = await new Promise<boolean>((res) => { srv.once('error', () => res(false)); srv.listen(p, () => res(true)); });
      if (ok) { this.server = srv; this.tcpPort = (srv.address() as net.AddressInfo).port; }
    }
    if (!this.server) { this.error = 'NO FREE TCP PORT (1716–1764)'; this.changed(); return; }
    const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('message', (m, r) => this.onUdp(m, r));
    udp.on('error', (e) => { this.error = `UDP: ${e.message}`; this.log(this.error); this.changed(); });
    await new Promise<void>((res) => udp.bind(this.o.udpPort ?? 1716, () => { try { udp.setBroadcast(true); } catch { /* ignore */ } res(); }));
    this.udp = udp;
    this.broadcast();
    this.timer = setInterval(() => this.broadcast(), 30_000);
    this.log(`kdeconnect started tcp ${this.tcpPort}`);
    this.changed();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const c of this.conns.values()) c.sock.destroy();
    this.conns.clear();
    this.udp?.close(); this.udp = null;
    this.server?.close(); this.server = null;
    this.pairState.clear();
    this.changed();
  }

  private broadcastTargets(): string[] {
    if (this.o.broadcastTargets) return this.o.broadcastTargets;
    const out = new Set<string>(['255.255.255.255']);
    for (const list of Object.values(os.networkInterfaces())) for (const a of list ?? []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const ip = a.address.split('.').map(Number), mask = a.netmask.split('.').map(Number);
      out.add(ip.map((v, i) => (v & mask[i]) | (~mask[i] & 255)).join('.'));
    }
    return [...out];
  }

  broadcast() {
    if (!this.udp) return;
    const data = Buffer.from(JSON.stringify(this.identity()) + '\n');
    for (const t of this.broadcastTargets()) this.udp.send(data, this.o.broadcastPort ?? 1716, t, () => {});
  }

  private onUdp(msg: Buffer, rinfo: dgram.RemoteInfo) {
    let p: Packet;
    try { p = JSON.parse(msg.toString('utf8')); } catch { return; }
    const b = p.body ?? {};
    if (p.type !== 'kdeconnect.identity' || !validId(b.deviceId) || b.deviceId === this.ident.deviceId) return;
    this.seen.set(b.deviceId, { name: String(b.deviceName ?? b.deviceId).slice(0, 60), type: String(b.deviceType ?? 'phone') });
    if (this.conns.has(b.deviceId)) return;
    const port = Number(b.tcpPort);
    if (!(port > 0 && port < 65536)) return;
    // We received their broadcast: we open TCP, send our identity, then act as TLS *server* (KDE Connect convention).
    const s = net.connect(port, rinfo.address, () => {
      s.write(JSON.stringify(this.identity()) + '\n');
      this.upgrade(s, true, b.deviceId as string, String(b.deviceName ?? ''), String(b.deviceType ?? 'phone'));
    });
    s.on('error', (e) => this.log(`kdeconnect tcp to ${rinfo.address}: ${e.message}`));
    this.changed();
  }

  private incomingTcp(s: net.Socket) {
    // They connected to us after our broadcast: read their identity line, then act as TLS *client*.
    let buf = '';
    const onData = (d: Buffer) => {
      buf += d.toString('utf8');
      const nl = buf.indexOf('\n');
      if (nl < 0) { if (buf.length > 65536) s.destroy(); return; }
      s.off('data', onData);
      s.pause();
      let p: Packet;
      try { p = JSON.parse(buf.slice(0, nl)); } catch { s.destroy(); return; }
      const b = p.body ?? {};
      if (p.type !== 'kdeconnect.identity' || !validId(b.deviceId)) { s.destroy(); return; }
      this.seen.set(b.deviceId, { name: String(b.deviceName ?? b.deviceId).slice(0, 60), type: String(b.deviceType ?? 'phone') });
      this.upgrade(s, false, b.deviceId, String(b.deviceName ?? ''), String(b.deviceType ?? 'phone'));
    };
    s.on('data', onData);
    s.on('error', () => {});
  }

  private upgrade(raw: net.Socket, asServer: boolean, id: string, name: string, type: string) {
    const opts = { cert: this.ident.certPem, key: this.ident.keyPem, requestCert: true, rejectUnauthorized: false };
    const sock: tls.TLSSocket = asServer
      ? new tls.TLSSocket(raw, { isServer: true, secureContext: tls.createSecureContext(opts), requestCert: true, rejectUnauthorized: false })
      : tls.connect({ socket: raw, ...opts, checkServerIdentity: () => undefined });
    sock.on('error', (e) => this.log(`kdeconnect tls ${id}: ${e.message}`));
    sock.once('secure', () => {
      const peer = sock.getPeerCertificate(true);
      if (!peer?.raw) { this.log(`kdeconnect ${id}: no peer certificate`); sock.destroy(); return; }
      const fp = fingerprint(peer.raw);
      const t = this.trusted.find((x) => x.id === id);
      if (t && t.fp !== fp) { this.log(`kdeconnect ${id}: CERTIFICATE CHANGED – connection refused`); this.error = `${name || id}: CERTIFICATE CHANGED – UNPAIR AND PAIR AGAIN`; sock.destroy(); this.changed(); return; }
      const old = this.conns.get(id);
      if (old) old.sock.destroy();
      const c: Conn = { id, name: name.slice(0, 60) || id, type, sock, fp };
      this.conns.set(id, c);
      let buf = '';
      sock.on('data', (d: Buffer) => {
        buf += d.toString('utf8');
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
          if (!line.trim()) continue;
          try { this.onPacket(c, JSON.parse(line)); } catch { /* malformed */ }
        }
        if (buf.length > 4 * 1024 * 1024) sock.destroy();
      });
      sock.on('close', () => {
        if (this.conns.get(id) === c) { this.conns.delete(id); this.changed(); }
        // Re-announce shortly so the peer can reconnect without waiting for the 30 s cycle.
        setTimeout(() => this.broadcast(), 2000).unref?.();
      });
      this.log(`kdeconnect connected ${name} (${t ? 'paired' : 'not paired'})`);
      this.changed();
      if (t) this.send(id, 'kdeconnect.battery.request', { request: true });
    });
  }

  private saveTrusted() { fs.writeFileSync(path.join(this.o.dir, 'trusted.json'), JSON.stringify(this.trusted, null, 1), { mode: 0o600 }); }
  isPaired(id: string) { return this.trusted.some((t) => t.id === id); }

  private onPacket(c: Conn, p: Packet) {
    const b = p.body ?? {};
    if (p.type === 'kdeconnect.pair') {
      if (b.pair === true) {
        if (this.pairState.get(c.id) === 'requested' || this.isPaired(c.id)) this.trust(c);
        else { this.pairState.set(c.id, 'incoming'); this.emit('event', { kind: 'pair-request', deviceId: c.id, name: c.name } as KdeEvent); }
      } else { this.trusted = this.trusted.filter((t) => t.id !== c.id); this.saveTrusted(); this.pairState.delete(c.id); }
      this.changed();
      return;
    }
    if (!this.isPaired(c.id)) return; // everything else needs pairing
    switch (p.type) {
      case 'kdeconnect.battery':
        this.battery.set(c.id, { charge: Number(b.currentCharge), charging: !!b.isCharging }); this.changed(); break;
      case 'kdeconnect.telephony':
        this.emit('event', { kind: 'call', event: String(b.event ?? ''), number: String(b.phoneNumber ?? ''), contact: String(b.contactName ?? ''), cancelled: !!b.isCancel } as KdeEvent); break;
      case 'kdeconnect.sms.messages': {
        const list = Array.isArray(b.messages) ? b.messages : [];
        this.emit('event', { kind: 'sms', messages: list.slice(0, 200).map((m: Record<string, unknown>) => ({
          address: String((Array.isArray(m.addresses) ? (m.addresses[0] as { address?: string })?.address : m.address) ?? ''), body: String(m.body ?? ''),
          date: Number(m.date) || 0, incoming: Number(m.type) === 1, thread: Number(m.thread_id) || 0 })) } as KdeEvent);
        break;
      }
      case 'kdeconnect.ping': this.emit('event', { kind: 'ping', deviceId: c.id } as KdeEvent); break;
      default: this.emit('packet', c.id, p);
    }
  }

  private trust(c: Conn) {
    this.trusted = [...this.trusted.filter((t) => t.id !== c.id), { id: c.id, name: c.name, fp: c.fp }];
    this.saveTrusted();
    this.pairState.delete(c.id);
    this.log(`kdeconnect paired with ${c.name}`);
    this.send(c.id, 'kdeconnect.battery.request', { request: true });
  }

  send(id: string, type: string, body: Record<string, unknown>): boolean {
    const c = this.conns.get(id);
    if (!c) return false;
    c.sock.write(JSON.stringify({ id: Date.now(), type, body }) + '\n');
    return true;
  }

  requestPair(id: string): boolean {
    if (!this.conns.has(id)) return false;
    this.pairState.set(id, 'requested');
    this.send(id, 'kdeconnect.pair', { pair: true, timestamp: Math.floor(Date.now() / 1000) });
    this.changed();
    return true;
  }
  answerPair(id: string, accept: boolean) {
    const c = this.conns.get(id);
    if (!c) return false;
    this.send(id, 'kdeconnect.pair', { pair: accept, timestamp: Math.floor(Date.now() / 1000) });
    if (accept) this.trust(c); else this.pairState.delete(id);
    this.changed();
    return true;
  }
  unpair(id: string) {
    this.send(id, 'kdeconnect.pair', { pair: false });
    this.trusted = this.trusted.filter((t) => t.id !== id); this.saveTrusted();
    this.changed();
  }
  /** Opens the phone's dialler with the number (the user confirms the call on the phone). */
  dial(id: string, number: string) { return this.isPaired(id) && this.send(id, 'kdeconnect.share.request', { url: `tel:${number.replace(/[^0-9+#*]/g, '')}` }); }
  sendSms(id: string, number: string, text: string) {
    return this.isPaired(id) && this.send(id, 'kdeconnect.sms.request', { sendSms: true, phoneNumber: number, messageBody: text, version: 2, addresses: [{ address: number }] });
  }
  requestConversations(id: string) { return this.isPaired(id) && this.send(id, 'kdeconnect.sms.request_conversations', {}); }
  requestBattery(id: string) { return this.isPaired(id) && this.send(id, 'kdeconnect.battery.request', { request: true }); }
  /** Announce ourselves directly to a known address (KDE Connect "add device by IP"); the phone then connects. */
  connectTo(host: string) {
    if (!this.udp) return false;
    this.udp.send(Buffer.from(JSON.stringify(this.identity()) + '\n'), this.o.broadcastPort ?? 1716, host, (e) => { if (e) { this.error = `CONNECT ${host}: ${e.message}`; this.changed(); } });
    return true;
  }
}
