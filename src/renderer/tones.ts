/**
 * The terminal's built-in speaker has exactly three tones (spec).
 * Generated with Web Audio so no audio files are needed. Muted by F1 Quiet.
 */
export type Tone = 'input' | 'error' | 'alert';
let ctx: AudioContext | null = null;
let muted = false;
export const setTonesMuted = (m: boolean) => { muted = m; };

const SPEC: Record<Tone, Array<[number, number]>> = {
  input: [[1200, 0.05]],
  error: [[220, 0.35]],
  alert: [[880, 0.12], [660, 0.12], [880, 0.12]],
};

export function playTone(t: Tone) {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    let at = ctx.currentTime;
    for (const [freq, dur] of SPEC[t]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = freq;
      g.gain.value = 0.06;
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + dur);
      at += dur + 0.03;
    }
  } catch { /* audio unavailable – silent */ }
}
