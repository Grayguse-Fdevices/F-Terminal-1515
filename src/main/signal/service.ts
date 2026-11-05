/**
 * Signal via signal-cli (unofficial, open source) linked as a secondary device to the user's Signal phone.
 * GrayGuse forwards up to 5 elected chats into its own messaging UI. Messages are kept in memory only.
 * Requires signal-cli (and Java on Windows). Retrofit: replace this module if an official interface appears.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

export const MAX_CHATS = 5;
export interface SignalChat { id: string; name: string; group: boolean }
export interface SignalCall { from: string; fromName: string }
export interface SignalMessage { chatId: string; from: string; fromName: string; text: string; at: number; outgoing: boolean }
export interface SignalState {
  exe: string | null; linked: boolean; account: string | null; running: boolean; linking: boolean; linkUri: string | null;
  error: string | null; elected: SignalChat[]; available: SignalChat[];
}

const validNumber = (s: string) => /^\+\d{6,15}$/.test(s);

export class SignalService extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private linkProc: ChildProcessWithoutNullStreams | null = null;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();
  private nextId = 1;
  private s: SignalState;
  private messages = new Map<string, SignalMessage[]>();

  constructor(private readonly configDir: string, private readonly findExe: () => string | null, private readonly log: (m: string) => void = () => {}) {
    super();
    try { fs.mkdirSync(configDir, { recursive: true }); } catch (e) { this.log(`signal config dir: ${(e as Error).message}`); }
    this.s = { exe: null, linked: false, account: null, running: false, linking: false, linkUri: null, error: null, elected: this.loadElected(), available: [] };
    this.refreshLinked();
  }

  private loadElected(): SignalChat[] {
    try { return (JSON.parse(fs.readFileSync(path.join(this.configDir, 'grayguse-chats.json'), 'utf8')) as SignalChat[]).slice(0, MAX_CHATS); } catch { return []; }
  }
  private refreshLinked() {
    this.s.exe = this.findExe();
    try {
      const a = JSON.parse(fs.readFileSync(path.join(this.configDir, 'data', 'accounts.json'), 'utf8')) as { accounts?: Array<{ number?: string }> };
      const n = a.accounts?.[0]?.number ?? null;
      this.s.linked = !!n; this.s.account = n;
    } catch { this.s.linked = false; this.s.account = null; }
  }
  state(): SignalState { return { ...this.s, elected: [...this.s.elected], available: [...this.s.available] }; }
  history(chatId: string) { return [...(this.messages.get(chatId) ?? [])]; }
  private changed() { this.emit('state', this.state()); }

  private spawnCli(args: string[]): ChildProcessWithoutNullStreams {
    const exe = this.s.exe!;
    const bat = process.platform === 'win32' && /\.(bat|cmd)$/i.test(exe);
    // .bat files need a shell on Windows; arguments are fixed strings or validated phone numbers only.
    return bat ? spawn(`"${exe}"`, args.map((a) => `"${a}"`), { shell: true, windowsHide: true }) : spawn(exe, args, { windowsHide: true });
  }

  /** Starts linking: emits linkUri (shown as a QR code to scan in Signal › Linked devices). */
  link() {
    this.refreshLinked();
    if (!this.s.exe) { this.s.error = 'SIGNAL-CLI NOT FOUND'; this.changed(); return; }
    if (this.linkProc) return;
    this.s.linking = true; this.s.linkUri = null; this.s.error = null; this.changed();
    const p = this.spawnCli(['--config', this.configDir, 'link', '-n', 'GrayGuse F-Terminal']);
    this.linkProc = p;
    const onLine = (line: string) => {
      const l = line.trim();
      if (/^(sgnl|tsdevice):/.test(l)) { this.s.linkUri = l; this.changed(); }
      const m = /Associated with:\s*(\+\d+)/.exec(l);
      if (m) { this.s.account = m[1]; }
    };
    readline.createInterface({ input: p.stdout }).on('line', onLine);
    readline.createInterface({ input: p.stderr }).on('line', (l) => { onLine(l); this.log(`signal-cli link: ${l}`); });
    p.on('error', (e) => { this.s.error = `SIGNAL-CLI FAILED: ${e.message}`; });
    p.on('exit', (code) => {
      this.linkProc = null; this.s.linking = false; this.s.linkUri = null;
      this.refreshLinked();
      if (code !== 0 && !this.s.linked) this.s.error = this.s.error ?? `LINKING FAILED (${code})`;
      this.changed();
      if (this.s.linked) void this.start();
    });
  }
  cancelLink() { this.linkProc?.kill(); }

  async start() {
    this.refreshLinked();
    if (this.proc || !this.s.exe || !this.s.account) { this.changed(); return; }
    if (!validNumber(this.s.account)) { this.s.error = 'INVALID ACCOUNT NUMBER'; this.changed(); return; }
    const p = this.spawnCli(['--config', this.configDir, '-a', this.s.account, 'jsonRpc']);
    this.proc = p;
    this.s.running = true; this.s.error = null;
    readline.createInterface({ input: p.stdout }).on('line', (l) => this.onLine(l));
    readline.createInterface({ input: p.stderr }).on('line', (l) => this.log(`signal-cli: ${l.slice(0, 300)}`));
    p.on('error', (e) => { this.s.error = `SIGNAL-CLI FAILED: ${e.message}`; });
    p.on('exit', (code) => {
      this.proc = null; this.s.running = false;
      for (const [, x] of this.pending) { clearTimeout(x.timer); x.reject(new Error('SIGNAL STOPPED')); }
      this.pending.clear();
      if (code) this.s.error = this.s.error ?? `SIGNAL-CLI STOPPED (${code})`;
      this.changed();
    });
    this.changed();
    try { await this.refreshChats(); } catch (e) { this.log(`signal chats: ${(e as Error).message}`); }
  }
  stop() { this.proc?.kill(); this.proc = null; this.s.running = false; this.changed(); }

  private onLine(line: string) {
    let m: { id?: number; result?: unknown; error?: { message?: string }; method?: string; params?: { envelope?: Record<string, unknown> } };
    try { m = JSON.parse(line); } catch { return; }
    if (typeof m.id === 'number' && this.pending.has(m.id)) {
      const x = this.pending.get(m.id)!; this.pending.delete(m.id); clearTimeout(x.timer);
      if (m.error) x.reject(new Error(m.error.message ?? 'signal error')); else x.resolve(m.result);
      return;
    }
    if (m.method === 'receive' && m.params?.envelope) this.onEnvelope(m.params.envelope);
  }

  private onEnvelope(env: Record<string, unknown>) {
    const from = String(env.sourceNumber ?? env.source ?? '');
    // Incoming Signal call (signal-cli cannot answer calls; GrayGuse only announces them).
    const call = env.callMessage as { offerMessage?: unknown } | undefined;
    if (call?.offerMessage) { this.emit('call', { from, fromName: String(env.sourceName ?? from) }); return; }
    const dm = env.dataMessage as { message?: string; groupInfo?: { groupId?: string }; timestamp?: number } | undefined;
    if (!dm?.message) return;
    const chatId = dm.groupInfo?.groupId ? `group:${dm.groupInfo.groupId}` : from;
    if (!this.s.elected.some((c) => c.id === chatId)) return; // only the elected chats are forwarded
    this.push({ chatId, from, fromName: String(env.sourceName ?? from), text: dm.message.slice(0, 4000), at: Number(env.timestamp ?? dm.timestamp) || Date.now(), outgoing: false });
  }
  private push(msg: SignalMessage) {
    const list = this.messages.get(msg.chatId) ?? [];
    list.push(msg); if (list.length > 300) list.shift();
    this.messages.set(msg.chatId, list);
    this.emit('message', msg);
  }

  private rpc(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
    if (!this.proc) return Promise.reject(new Error('SIGNAL NOT RUNNING'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('SIGNAL TIMED OUT')); }, 30_000);
      this.pending.set(id, { resolve, reject, timer });
      this.proc!.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  async refreshChats() {
    const contacts = ((await this.rpc('listContacts')) as Array<{ number?: string; name?: string; profile?: { givenName?: string } }>) ?? [];
    const groups = ((await this.rpc('listGroups')) as Array<{ id?: string; name?: string }>) ?? [];
    this.s.available = [
      ...groups.filter((g) => g.id).map((g) => ({ id: `group:${g.id}`, name: g.name || 'Unnamed group', group: true })),
      ...contacts.filter((c) => c.number).map((c) => ({ id: c.number!, name: c.name || c.profile?.givenName || c.number!, group: false })),
    ];
    this.changed();
  }

  setElected(chats: SignalChat[]) {
    this.s.elected = chats.slice(0, MAX_CHATS).map((c) => ({ id: String(c.id).slice(0, 200), name: String(c.name).slice(0, 80), group: !!c.group }));
    fs.writeFileSync(path.join(this.configDir, 'grayguse-chats.json'), JSON.stringify(this.s.elected));
    this.changed();
  }

  async send(chatId: string, text: string) {
    if (!this.s.elected.some((c) => c.id === chatId)) throw new Error('CHAT NOT ELECTED');
    const params = chatId.startsWith('group:') ? { groupId: chatId.slice(6), message: text } : { recipient: [chatId], message: text };
    await this.rpc('send', params);
    this.push({ chatId, from: this.s.account ?? '', fromName: 'YOU', text, at: Date.now(), outgoing: true });
  }
}

/** signal-cli location: GRAYGUSE_SIGNAL_CLI, GRAYGUSE PC\tools\signal-cli\bin, or PATH. */
export function findSignalCli(pcRoot: string): string | null {
  const env = process.env.GRAYGUSE_SIGNAL_CLI;
  if (env && fs.existsSync(env)) return env;
  const names = process.platform === 'win32' ? ['signal-cli.bat', 'signal-cli.cmd', 'signal-cli.exe'] : ['signal-cli'];
  const dirs = [path.join(pcRoot, 'tools', 'signal-cli', 'bin'), ...(process.env.PATH ?? '').split(path.delimiter)];
  for (const d of dirs) for (const n of names) { const f = path.join(d, n); if (d && fs.existsSync(f)) return f; }
  return null;
}
