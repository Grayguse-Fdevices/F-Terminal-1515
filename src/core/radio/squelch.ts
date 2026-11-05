/**
 * Receive detector for the USB radio interface: a transmission starts when the input level stays above the
 * squelch for OPEN_MS and ends after CLOSE_MS of quiet. Clips shorter than MIN_CLIP_MS are ignored.
 */
export const OPEN_MS = 150;
export const CLOSE_MS = 900;
export const MIN_CLIP_MS = 500;
export const MAX_CLIP_MS = 60_000;

export interface SquelchState { open: boolean; aboveSince: number | null; belowSince: number | null; openedAt: number | null }
export const initialSquelch = (): SquelchState => ({ open: false, aboveSince: null, belowSince: null, openedAt: null });
export type SquelchEvent = { type: 'open'; at: number } | { type: 'close'; at: number; durationMs: number; keep: boolean } | null;

/** level = RMS 0…1; squelch 1–100 maps to RMS 0.002–0.2 (log scale). */
export const squelchRms = (sq: number) => 0.002 * Math.pow(100, (Math.min(100, Math.max(1, sq)) - 1) / 99);

export function squelchStep(s: SquelchState, level: number, threshold: number, now: number): [SquelchState, SquelchEvent] {
  const above = level >= threshold;
  if (!s.open) {
    if (!above) return [{ ...s, aboveSince: null }, null];
    const since = s.aboveSince ?? now;
    if (now - since >= OPEN_MS) return [{ open: true, aboveSince: since, belowSince: null, openedAt: since }, { type: 'open', at: since }];
    return [{ ...s, aboveSince: since }, null];
  }
  const tooLong = s.openedAt !== null && now - s.openedAt >= MAX_CLIP_MS;
  if (above && !tooLong) return [{ ...s, belowSince: null }, null];
  const below = s.belowSince ?? now;
  if (tooLong || now - below >= CLOSE_MS) {
    const durationMs = (tooLong ? now : below) - (s.openedAt ?? below);
    return [initialSquelch(), { type: 'close', at: now, durationMs, keep: durationMs >= MIN_CLIP_MS }];
  }
  return [{ ...s, belowSince: below }, null];
}

/** Linear-interpolation resampler to 16 kHz 16-bit PCM for transcription. */
export function toPcm16k(samples: Float32Array, rate: number): Int16Array {
  const n = Math.floor((samples.length * 16000) / rate);
  const out = new Int16Array(n);
  const ratio = rate / 16000;
  for (let i = 0; i < n; i++) {
    const x = i * ratio, i0 = Math.floor(x), f = x - i0;
    const v = (samples[i0] ?? 0) * (1 - f) + (samples[i0 + 1] ?? samples[i0] ?? 0) * f;
    out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  return out;
}
