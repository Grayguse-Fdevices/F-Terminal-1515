/**
 * USB radio interface (Beta 4): a USB audio interface + serial PTT line between the terminal and a handheld
 * (e.g. Digirig Mobile + Baofeng). Receive: the interface's audio input is monitored; when the level stays above
 * the squelch, the transmission is recorded and transcribed on the terminal. Transmit: F4 / PUSH TO TALK keys
 * the PTT line (AIOC: DTR; Digirig: RTS) and routes the terminal microphone to the interface's audio output; the transmission
 * is transcribed too. The radio's channel is set on the radio itself (programming over USB comes later).
 */
import { api } from './api';
import { pttSignals } from '../core/radio/ptt';
import { initialSquelch, squelchRms, squelchStep, toPcm16k, type SquelchState } from '../core/radio/squelch';

export interface RadioIoStatus {
  running: boolean; audio: 'off' | 'ok' | 'error'; serial: 'off' | 'ok' | 'none' | 'error'; detail: string;
  level: number; rx: boolean; tx: boolean; transcribing: number;
}
export interface RadioClip { dir: 'RX' | 'TX'; at: number; seconds: number; text: string; error?: string }
export interface RadioIoConfig { inputId: string; outputId: string; squelch: number; monitor: boolean; transcribe: boolean; serial: boolean; ptt?: 'aioc' | 'rts' }

interface SerialPortLike { open(o: { baudRate: number }): Promise<void>; close(): Promise<void>; setSignals(s: { requestToSend?: boolean; dataTerminalReady?: boolean }): Promise<void> }

class RadioUsb {
  status: RadioIoStatus = { running: false, audio: 'off', serial: 'off', detail: 'NOT CONNECTED', level: 0, rx: false, tx: false, transcribing: 0 };
  private cfg: RadioIoConfig | null = null;
  private ctx: AudioContext | null = null;
  private input: MediaStream | null = null;
  private monitorGain: GainNode | null = null;
  private proc: ScriptProcessorNode | null = null;
  private port: SerialPortLike | null = null;
  private sq: SquelchState = initialSquelch();
  private rxChunks: Float32Array[] = [];
  private tx: { ctx: AudioContext; mic: MediaStream; proc: ScriptProcessorNode; chunks: Float32Array[]; at: number } | null = null;
  private subs = new Set<(s: RadioIoStatus) => void>();
  private clipSubs = new Set<(c: RadioClip) => void>();
  private lastEmit = 0;

  onStatus(f: (s: RadioIoStatus) => void) { this.subs.add(f); f(this.status); return () => { this.subs.delete(f); }; }
  onClip(f: (c: RadioClip) => void) { this.clipSubs.add(f); return () => { this.clipSubs.delete(f); }; }
  private set(p: Partial<RadioIoStatus>, force = true) {
    this.status = { ...this.status, ...p };
    const now = performance.now();
    if (!force && now - this.lastEmit < 100) return;
    this.lastEmit = now;
    for (const f of this.subs) f(this.status);
  }
  configure(c: Partial<RadioIoConfig>) {
    if (!this.cfg) return;
    this.cfg = { ...this.cfg, ...c };
    if (this.monitorGain) this.monitorGain.gain.value = this.cfg.monitor ? 1 : 0;
  }

  async start(cfg: RadioIoConfig) {
    await this.stop();
    this.cfg = cfg;
    const notes: string[] = [];
    try {
      this.input = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: cfg.inputId ? { exact: cfg.inputId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = this.ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(this.input);
      this.monitorGain = ctx.createGain(); this.monitorGain.gain.value = cfg.monitor ? 1 : 0;
      src.connect(this.monitorGain).connect(ctx.destination);
      const proc = this.proc = ctx.createScriptProcessor(4096, 1, 1);
      const mute = ctx.createGain(); mute.gain.value = 0;
      src.connect(proc); proc.connect(mute).connect(ctx.destination);
      proc.onaudioprocess = (e) => this.onRxAudio(e.inputBuffer.getChannelData(0));
      this.set({ audio: 'ok' });
    } catch (e) {
      this.set({ audio: 'error' });
      notes.push(`AUDIO INPUT: ${String((e as Error).message ?? e)}`);
    }
    if (cfg.serial) {
      try {
        const serial = (navigator as Navigator & { serial?: { requestPort(): Promise<SerialPortLike> } }).serial;
        if (!serial) throw new Error('SERIAL NOT AVAILABLE');
        const port = await serial.requestPort();
        await port.open({ baudRate: 9600 });
        await port.setSignals({ requestToSend: false, dataTerminalReady: false });
        this.port = port;
        this.set({ serial: 'ok' });
      } catch (e) {
        const m = String((e as Error).message ?? e);
        this.set({ serial: /No port selected|NotFoundError/i.test(m) ? 'none' : 'error' });
        notes.push(/No port selected|NotFoundError/i.test(m) ? 'NO USB SERIAL PORT – PTT NOT AVAILABLE' : `PTT PORT: ${m}`);
      }
    } else this.set({ serial: 'off' });
    const running = this.status.audio === 'ok';
    this.set({ running, detail: notes.length ? notes.join(' · ') : 'CONNECTED' });
    return this.status;
  }

  private onRxAudio(buf: Float32Array) {
    if (!this.cfg || !this.ctx) return;
    let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const level = Math.sqrt(sum / buf.length);
    if (this.status.tx) { this.set({ level }, false); return; } // own transmission is not received
    const [next, ev] = squelchStep(this.sq, level, squelchRms(this.cfg.squelch), performance.now());
    this.sq = next;
    if (next.open || ev?.type === 'close') this.rxChunks.push(new Float32Array(buf));
    if (ev?.type === 'open') this.set({ rx: true, level });
    else if (ev?.type === 'close') {
      const chunks = this.rxChunks; this.rxChunks = [];
      this.set({ rx: false, level });
      if (ev.keep) void this.finishClip('RX', chunks, this.ctx.sampleRate, Date.now() - ev.durationMs);
    } else this.set({ level }, false);
  }

  /** PTT. Called by the PTT state machine (WAIT → keyed; tail → unkeyed). */
  async key(on: boolean) {
    if (!this.status.running) return;
    try { await this.port?.setSignals(pttSignals(this.cfg?.ptt, on)); } catch (e) { this.set({ serial: 'error', detail: `PTT: ${String(e)}` }); }
    this.set({ tx: on });
    if (on && !this.tx && this.cfg) {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const ctx = new AudioContext();
        const sink = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
        if (this.cfg.outputId && sink.setSinkId) await sink.setSinkId(this.cfg.outputId);
        const src = ctx.createMediaStreamSource(mic);
        src.connect(ctx.destination); // microphone → radio audio input
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        const chunks: Float32Array[] = [];
        proc.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
        const mute = ctx.createGain(); mute.gain.value = 0;
        src.connect(proc); proc.connect(mute).connect(ctx.destination);
        this.tx = { ctx, mic, proc, chunks, at: Date.now() };
      } catch (e) { this.set({ detail: `TX AUDIO: ${String((e as Error).message ?? e)}` }); }
    } else if (!on && this.tx) {
      const t = this.tx; this.tx = null;
      t.proc.disconnect(); t.mic.getTracks().forEach((x) => x.stop());
      const rate = t.ctx.sampleRate; void t.ctx.close();
      void this.finishClip('TX', t.chunks, rate, t.at);
    }
  }

  private async finishClip(dir: 'RX' | 'TX', chunks: Float32Array[], rate: number, at: number) {
    const len = chunks.reduce((n, c) => n + c.length, 0);
    const seconds = len / rate;
    if (seconds < 0.4) return;
    const all = new Float32Array(len); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    let text = '', error: string | undefined;
    if (this.cfg?.transcribe) {
      this.set({ transcribing: this.status.transcribing + 1 });
      try { text = await api.speech.transcribe(toPcm16k(all, rate)); }
      catch (e) { error = String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
      finally { this.set({ transcribing: Math.max(0, this.status.transcribing - 1) }); }
    }
    const clip: RadioClip = { dir, at, seconds, text, error };
    for (const f of this.clipSubs) f(clip);
  }

  async stop() {
    if (this.tx) await this.key(false);
    try { await this.port?.setSignals(pttSignals(this.cfg?.ptt, false)); await this.port?.close(); } catch { /* already closed */ }
    this.port = null;
    this.proc?.disconnect(); this.proc = null;
    this.input?.getTracks().forEach((t) => t.stop()); this.input = null;
    if (this.ctx) { void this.ctx.close(); this.ctx = null; }
    this.sq = initialSquelch(); this.rxChunks = [];
    this.set({ running: false, audio: 'off', serial: 'off', rx: false, tx: false, level: 0, detail: 'NOT CONNECTED' });
  }
}

export const radioUsb = new RadioUsb();

/** Audio devices for the interface pickers (labels appear once audio permission has been used). */
export async function audioDevices(): Promise<{ inputs: MediaDeviceInfo[]; outputs: MediaDeviceInfo[] }> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return { inputs: all.filter((d) => d.kind === 'audioinput'), outputs: all.filter((d) => d.kind === 'audiooutput') };
}
