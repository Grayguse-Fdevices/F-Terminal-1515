/**
 * The terminal's built-in speaker has exactly three tones (spec): input, error, alert.
 * Generated with Web Audio so no audio files are needed. Everything here is muted by F1 Quiet.
 *  - playTone: a short beep pattern
 *  - holdTone: the tone sustained while a button is held (released by the returned stop function)
 *  - startSiren: fast alternating siren built from the three tones (zeroise screen)
 */
export type Tone = 'input' | 'error' | 'alert';
let ctx: AudioContext | null = null;
let muted = false;
const active = new Set<() => void>();
export const setTonesMuted = (m: boolean) => { muted = m; if (m) for (const stop of [...active]) stop(); };

export const TONE_HZ: Record<Tone, number[]> = { input: [1200], error: [220], alert: [880, 660] };
const SPEC: Record<Tone, Array<[number, number]>> = {
  input: [[1200, 0.05]],
  error: [[220, 0.35]],
  alert: [[880, 0.12], [660, 0.12], [880, 0.12]],
};
const audio = () => (ctx ??= new AudioContext());

export function playTone(t: Tone) {
  if (muted) return;
  try {
    const c = audio();
    let at = c.currentTime;
    for (const [freq, dur] of SPEC[t]) {
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'square'; o.frequency.value = freq; g.gain.value = 0.06;
      o.connect(g).connect(c.destination);
      o.start(at); o.stop(at + dur);
      at += dur + 0.03;
    }
  } catch { /* audio unavailable – silent */ }
}

/** Sustains a tone until the returned function is called (safety cap 30 s). */
export function holdTone(t: Tone): () => void {
  if (muted) return () => {};
  try {
    const c = audio();
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'square'; o.frequency.value = TONE_HZ[t][0]; g.gain.value = 0.06;
    o.connect(g).connect(c.destination);
    o.start();
    let done = false;
    const stop = () => { if (done) return; done = true; active.delete(stop); clearTimeout(cap); try { o.stop(); } catch { /* already stopped */ } };
    const cap = setTimeout(stop, 30_000);
    active.add(stop);
    return stop;
  } catch { return () => {}; }
}

/** Fast siren alternating the alert and input tones; runs until stopped. */
export function startSiren(): () => void {
  if (muted) return () => {};
  try {
    const c = audio();
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'square'; g.gain.value = 0.07;
    o.connect(g).connect(c.destination);
    const seq = [TONE_HZ.alert[0], TONE_HZ.input[0], TONE_HZ.alert[1], TONE_HZ.input[0]];
    const t0 = c.currentTime;
    for (let i = 0; i < 600; i++) o.frequency.setValueAtTime(seq[i % seq.length], t0 + i * 0.12); // ~72 s, re-armed below
    o.start();
    let done = false;
    const stop = () => { if (done) return; done = true; active.delete(stop); clearInterval(rearm); try { o.stop(); } catch { /* stopped */ } };
    const rearm = setInterval(() => { /* keep the schedule ahead */ const n = c.currentTime; for (let i = 0; i < 600; i++) o.frequency.setValueAtTime(seq[i % seq.length], n + i * 0.12); }, 60_000);
    active.add(stop);
    return stop;
  } catch { return () => {}; }
}
