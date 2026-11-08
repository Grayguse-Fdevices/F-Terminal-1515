/**
 * Local LLM from "AI media" (USB):  <drive>\GRAYGUSE_AI\runtime\llama-server(.exe)  +  <drive>\GRAYGUSE_AI\models\*.gguf
 * GrayGuse starts llama.cpp's llama-server bound to 127.0.0.1 only, waits for /health, then streams
 * OpenAI-compatible chat completions. Missing media, process crashes, USB removal and timeouts are reported, never fatal.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { AI_DIR, type LlmChunk, type LlmMessage, type LlmStatus } from '../core/llm';
import type { GgFs } from './ggfs';

const PORT = 18_427;
const START_TIMEOUT_MS = 240_000; // large GGUF from USB can take minutes
const FIRST_TOKEN_TIMEOUT_MS = 180_000;
const IDLE_TOKEN_TIMEOUT_MS = 60_000;

export class LlmService {
  private proc: ChildProcess | null = null;
  private status: LlmStatus = { phase: 'no-media', mediaPath: null, runtime: null, models: [], model: null, detail: 'INSERT AI MEDIA' };
  private active = new Map<number, () => void>();
  private stderrTail = '';

  constructor(private readonly ggfs: GgFs, private readonly log: (m: string) => void, private readonly emit: (s: LlmStatus) => void) {}

  get current(): LlmStatus { return this.status; }
  private set(p: Partial<LlmStatus>) { this.status = { ...this.status, ...p }; this.emit(this.status); }

  /** Look for GRAYGUSE_AI on removable roots (or GRAYGUSE_AI_PATHS for testing). */
  detect(): LlmStatus {
    if (this.proc) return this.status;
    const candidates = (process.env.GRAYGUSE_AI_PATHS ?? '').split(path.delimiter).filter(Boolean);
    // The drive assigned as G: AI MODEL is tried first.
    for (const r of this.ggfs.roots().filter((x) => x.removable).sort((a, b) => Number(b.label.startsWith('G: ')) - Number(a.label.startsWith('G: ')))) candidates.push(path.join(r.path, AI_DIR));
    for (const dir of candidates) {
      const exe = ['llama-server.exe', 'llama-server'].map((n) => path.join(dir, 'runtime', n)).find((p) => fs.existsSync(p));
      if (!fs.existsSync(dir)) continue;
      let models: string[] = [];
      try { models = fs.readdirSync(path.join(dir, 'models')).filter((n) => n.toLowerCase().endsWith('.gguf')).sort(); } catch { /* none */ }
      if (!exe) { this.set({ phase: 'error', mediaPath: dir, runtime: null, models, model: null, detail: process.platform === 'win32' ? 'AI MEDIA FOUND – runtime\\llama-server.exe MISSING' : 'AI MEDIA FOUND – runtime/llama-server MISSING' }); return this.status; }
      if (!models.length) { this.set({ phase: 'error', mediaPath: dir, runtime: exe, models, model: null, detail: 'AI MEDIA FOUND – NO .gguf MODEL IN models\\' }); return this.status; }
      this.set({ phase: 'ready', mediaPath: dir, runtime: exe, models, model: this.status.model && models.includes(this.status.model) ? this.status.model : models[0], detail: 'AI MEDIA READY' });
      return this.status;
    }
    this.set({ phase: 'no-media', mediaPath: null, runtime: null, models: [], model: null, detail: 'INSERT AI MEDIA' });
    return this.status;
  }

  async start(model: string): Promise<LlmStatus> {
    if (this.proc) return this.status;
    const st = this.detect();
    if (st.phase !== 'ready' || !st.runtime || !st.mediaPath) return st;
    if (!st.models.includes(model)) return this.set({ phase: 'error', detail: 'MODEL NOT FOUND' }), this.status;
    const modelPath = path.join(st.mediaPath, 'models', model);
    this.stderrTail = '';
    this.set({ phase: 'starting', model, detail: 'LOADING MODEL…' });
    try {
      const [cmd, argv, env] = runtimeCommand(st.runtime, ['-m', modelPath, '--host', '127.0.0.1', '--port', String(PORT), '-c', '8192']);
      const p = spawn(cmd, argv, { cwd: path.dirname(st.runtime), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env });
      this.proc = p;
      const tail = (d: Buffer) => { this.stderrTail = (this.stderrTail + d.toString()).slice(-2000); };
      p.stdout?.on('data', tail); p.stderr?.on('data', tail);
      p.on('error', (e) => { this.log(`llm spawn error: ${e.message}`); this.onExit(`RUNTIME FAILED TO START: ${e.message}`); });
      p.on('exit', (code) => this.onExit(`RUNTIME STOPPED (code ${code})`));
    } catch (e) {
      this.set({ phase: 'error', detail: `RUNTIME FAILED TO START: ${(e as Error).message}` });
      return this.status;
    }
    const t0 = Date.now();
    while (this.proc && Date.now() - t0 < START_TIMEOUT_MS) {
      if (await this.health()) { this.set({ phase: 'running', detail: `RUNNING – ${model}` }); this.log(`llm running ${model}`); return this.status; }
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (this.proc) { this.stop(); this.set({ phase: 'error', detail: 'MODEL LOAD TIMED OUT' }); }
    return this.status;
  }

  private onExit(detail: string) {
    if (!this.proc) return;
    this.proc = null;
    for (const [, abort] of this.active) abort();
    const hint = /out of memory|failed to allocate|bad_alloc/i.test(this.stderrTail) ? ' – NOT ENOUGH MEMORY' : '';
    this.log(`llm exit: ${detail}; ${this.stderrTail.slice(-300).replace(/\s+/g, ' ')}`);
    this.set({ phase: 'error', detail: detail + hint });
  }

  stop() {
    const p = this.proc;
    this.proc = null;
    for (const [, abort] of this.active) abort();
    if (p) { p.kill(); this.log('llm stopped'); }
    this.detect();
  }

  private health(): Promise<boolean> {
    return new Promise((resolve) => {
      const req = http.get({ host: '127.0.0.1', port: PORT, path: '/health', timeout: 2000 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
      req.on('error', () => resolve(false));
      req.on('timeout', () => { req.destroy(); resolve(false); });
    });
  }

  /** Streams a chat completion; chunks are delivered through `send`. */
  chat(id: number, messages: LlmMessage[], send: (c: LlmChunk) => void) {
    if (this.status.phase !== 'running' || !this.proc) { send({ id, error: 'LLM NOT RUNNING', done: true }); return; }
    const body = JSON.stringify({ messages, stream: true, temperature: 0.6 });
    let finished = false;
    let timer: NodeJS.Timeout | null = null;
    const finish = (c: Partial<LlmChunk>) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      this.active.delete(id);
      send({ id, done: true, ...c });
    };
    const arm = (ms: number) => { if (timer) clearTimeout(timer); timer = setTimeout(() => { req.destroy(); finish({ error: 'LLM TIMED OUT' }); }, ms); };
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/v1/chat/completions', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); finish({ error: `LLM ERROR (HTTP ${res.statusCode})` }); return; }
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', (d: string) => {
        arm(IDLE_TOKEN_TIMEOUT_MS);
        buf += d;
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') { finish({}); return; }
          try {
            const delta = JSON.parse(payload)?.choices?.[0]?.delta ?? {};
            if (delta.content || delta.reasoning_content) send({ id, text: delta.content ?? undefined, reasoning: delta.reasoning_content ?? undefined });
          } catch { /* partial / non-JSON line */ }
        }
      });
      res.on('end', () => finish({}));
      res.on('error', (e) => finish({ error: `LLM STREAM ERROR: ${e.message}` }));
    });
    req.on('error', (e) => finish({ error: `LLM CONNECTION ERROR: ${e.message}` }));
    this.active.set(id, () => { req.destroy(); finish({ error: 'STOPPED' }); });
    arm(FIRST_TOKEN_TIMEOUT_MS);
    req.end(body);
  }

  abort(id: number) { this.active.get(id)?.(); }
}

/**
 * How to start llama-server. Linux: the runtime's own libraries are found beside it (LD_LIBRARY_PATH); on a FAT32/exFAT
 * USB stick udisks marks files non-executable, so the runtime is started through the system loader instead – it still
 * runs from the stick and nothing is copied to the terminal.
 */
export function runtimeCommand(exe: string, args: string[], platform = process.platform): [string, string[], NodeJS.ProcessEnv] {
  if (platform !== 'linux') return [exe, args, process.env];
  const env = { ...process.env, LD_LIBRARY_PATH: [path.dirname(exe), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') };
  let executable = true;
  try { fs.accessSync(exe, fs.constants.X_OK); } catch { executable = false; }
  const loader = ['/lib64/ld-linux-x86-64.so.2', '/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2'].find((l) => fs.existsSync(l));
  return executable || !loader ? [exe, args, env] : [loader, [exe, ...args], env];
}
