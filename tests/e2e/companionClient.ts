/** Scripted phone for tests: pins the terminal certificate from the pairing code, speaks the companion protocol. */
import crypto from 'node:crypto';
import WebSocket from 'ws';

export class PhoneClient {
  ws!: WebSocket;
  inbox: Array<Record<string, unknown>> = [];
  constructor(private host: string, private port: number, private fp: string) {}
  open(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`wss://${this.host}:${this.port}/`, { rejectUnauthorized: false });
      this.ws.on('upgrade', (res) => {
        const fp = crypto.createHash('sha256').update((res.socket as import('node:tls').TLSSocket).getPeerCertificate(false).raw).digest('hex');
        if (fp !== this.fp) { this.ws.terminate(); reject(new Error('CERT MISMATCH')); }
      });
      this.ws.on('open', () => resolve());
      this.ws.on('error', reject);
      this.ws.on('message', (d) => this.inbox.push(JSON.parse(String(d))));
    });
  }
  send(m: Record<string, unknown>) { this.ws.send(JSON.stringify(m)); }
  async next(t: string, timeout = 10_000): Promise<Record<string, unknown>> {
    const end = Date.now() + timeout;
    for (;;) {
      const i = this.inbox.findIndex((m) => m.t === t);
      if (i >= 0) return this.inbox.splice(i, 1)[0];
      if (Date.now() > end) throw new Error(`timeout waiting for ${t}; got ${this.inbox.map((m) => m.t).join(',')}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  closed() { return this.ws.readyState === 3; }
  close() { this.ws.close(); }
}
