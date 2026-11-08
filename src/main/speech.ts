/**
 * Built-in speech-to-text for radio transcription: whisper.cpp (whisper-cli) bundled with GrayGuse,
 * running locally on the terminal – nothing is sent online. The model file (ggml-*.bin) is looked for in
 * GRAYGUSE PC\tools\whisper and beside the program; SysFunc can download the standard English model once.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin';
export const MODEL_NAME = 'ggml-base.en.bin';
export const MODEL_BYTES = 147_964_211;
const STATUS_DLL_NOT_FOUND = 3221225781; // 0xC0000135: Visual C++ runtime missing

export interface SpeechStatus { engine: string | null; model: string | null; ready: boolean; detail: string; downloading: number | null }

export class SpeechService {
  downloading: number | null = null;
  private busy: Promise<unknown> = Promise.resolve();
  constructor(private o: { resourceDir: string; pcRoot: () => string; log: (m: string) => void; tmp?: string }) {}

  engine(): string | null {
    const env = process.env.GRAYGUSE_WHISPER_CLI;
    if (env) return fs.existsSync(env) ? env : null;
    const exe = path.join(this.o.resourceDir, process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
    return fs.existsSync(exe) ? exe : null;
  }
  modelDir() { return path.join(this.o.pcRoot(), 'tools', 'whisper'); }
  model(): string | null {
    for (const dir of [this.modelDir(), this.o.resourceDir]) {
      try {
        const f = fs.readdirSync(dir).filter((n) => /^ggml-.+\.bin$/i.test(n)).sort((a, b) => (a.includes('.en') ? -1 : 1) - (b.includes('.en') ? -1 : 1))[0];
        if (f && fs.statSync(path.join(dir, f)).size > 1_000_000) return path.join(dir, f);
      } catch { /* missing folder */ }
    }
    return null;
  }
  status(): SpeechStatus {
    const engine = this.engine(), model = this.model();
    const detail = !engine ? 'SPEECH ENGINE MISSING (reinstall GrayGuse)' : !model ? 'NO SPEECH MODEL – DOWNLOAD IN SYSFUNC › SPEECH (148 MB, once)' : `READY – ${path.basename(model)}`;
    return { engine, model, ready: !!engine && !!model, detail, downloading: this.downloading };
  }

  /** Transcribe 16 kHz mono 16-bit PCM. Runs one clip at a time. */
  transcribe(pcm: Int16Array): Promise<string> {
    const run = this.busy.then(() => this.run(pcm));
    this.busy = run.catch(() => {});
    return run;
  }

  private async run(pcm: Int16Array): Promise<string> {
    const st = this.status();
    if (!st.ready) throw new Error(st.detail);
    if (pcm.length < 1600) return '';
    const dir = fs.mkdtempSync(path.join(this.o.tmp ?? os.tmpdir(), 'gg-stt-'));
    const wav = path.join(dir, 'clip.wav');
    fs.writeFileSync(wav, wavFile(pcm, 16000));
    try {
      const n = os.cpus().length;
      const threads = String(Math.max(1, Math.min(4, n <= 2 ? n : n - 1))); // 2-core terminal: use both
      const out = await new Promise<string>((resolve, reject) => {
        const p = spawn(st.engine!, ['-m', st.model!, '-f', wav, '-l', 'en', '-nt', '-np', '-t', threads], { windowsHide: true });
        let so = '', se = '';
        const kill = setTimeout(() => { p.kill(); reject(new Error('TRANSCRIPTION TIMED OUT')); }, 120_000);
        p.stdout.on('data', (d) => { so += d; });
        p.stderr.on('data', (d) => { se += d; });
        p.on('error', (e) => { clearTimeout(kill); reject(e); });
        p.on('exit', (code) => {
          clearTimeout(kill);
          if (code === 0) resolve(so);
          else if (code === STATUS_DLL_NOT_FOUND || /VCRUNTIME|MSVCP|VCOMP/i.test(se)) reject(new Error('MICROSOFT VISUAL C++ RUNTIME MISSING – install vc_redist.x64 (see manual › Troubleshooting)'));
          else { this.o.log(`whisper exit ${code}: ${se.slice(-400)}`); reject(new Error(`TRANSCRIPTION FAILED (${code})`)); }
        });
      });
      return out.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }

  /** One-time model download (online). */
  async download(fetchFn: (url: string) => Promise<Response>, onProgress: (pct: number) => void): Promise<string> {
    if (this.downloading !== null) throw new Error('DOWNLOAD ALREADY RUNNING');
    const dir = this.modelDir();
    fs.mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, `${MODEL_NAME}.part`);
    this.downloading = 0;
    try {
      const r = await fetchFn(MODEL_URL);
      if (!r.ok || !r.body) throw new Error(`DOWNLOAD FAILED (HTTP ${r.status})`);
      const total = Number(r.headers.get('content-length')) || MODEL_BYTES;
      const fh = fs.openSync(tmp, 'w');
      let got = 0, lastPct = -1;
      try {
        const reader = r.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          fs.writeSync(fh, value); got += value.length;
          const pct = Math.floor((got / total) * 100);
          if (pct !== lastPct) { lastPct = pct; this.downloading = pct; onProgress(pct); }
        }
      } finally { fs.closeSync(fh); }
      if (got < 1_000_000) throw new Error('DOWNLOAD INCOMPLETE');
      const final = path.join(dir, MODEL_NAME);
      fs.renameSync(tmp, final);
      this.o.log(`speech model downloaded (${got} bytes)`);
      return final;
    } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ } throw e; }
    finally { this.downloading = null; }
  }
}

export function wavFile(pcm: Int16Array, rate: number): Buffer {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
