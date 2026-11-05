/** Same tones as the terminal: input, error, alert and the message chirp. Muted in Quiet. */
export type Tone = 'input' | 'error' | 'alert' | 'message';
const SPEC: Record<Tone, Array<[number, number]>> = { input: [[1200, 0.05]], error: [[220, 0.35]], alert: [[880, 0.12], [660, 0.12], [880, 0.12]], message: [[1568, 0.07], [2093, 0.11]] };
let ctx: AudioContext | null = null; let muted = false;
export const setMuted = (m: boolean) => { muted = m; };
export function tone(t: Tone) {
  if (muted) return;
  try {
    const c = (ctx ??= new AudioContext()); let at = c.currentTime;
    for (const [f, d] of SPEC[t]) { const o = c.createOscillator(), g = c.createGain(); o.type = t === 'message' ? 'sine' : 'square'; o.frequency.value = f; g.gain.value = t === 'message' ? 0.12 : 0.06; o.connect(g).connect(c.destination); o.start(at); o.stop(at + d); at += d + 0.03; }
  } catch { /* no audio */ }
}
