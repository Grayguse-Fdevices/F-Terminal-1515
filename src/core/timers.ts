/** Office timers (stopwatch / countdown). Pure functions over timestamp-based state – no drift. */
export type TimerKind = 'stopwatch' | 'countdown';
export interface GgTimer {
  id: string;
  name: string;
  kind: TimerKind;
  /** Countdown length in ms (ignored for stopwatches). */
  durationMs: number;
  /** Epoch ms when (re)started, or null when paused/stopped. */
  startedAt: number | null;
  /** Elapsed ms accumulated before the current run. */
  accumulatedMs: number;
  /** Lap / split times (elapsed ms) – "multiple times can be recorded". */
  laps: number[];
  createdAt: number;
}
export interface TimerFile { version: 1; bannerId: string | null; timers: GgTimer[] }
export const EMPTY_TIMERS: TimerFile = { version: 1, bannerId: null, timers: [] };

export const elapsedMs = (t: GgTimer, now: number) => t.accumulatedMs + (t.startedAt !== null ? Math.max(0, now - t.startedAt) : 0);
/** Value to display: remaining (countdown, floored at 0) or elapsed (stopwatch). */
export const displayMs = (t: GgTimer, now: number) => (t.kind === 'countdown' ? Math.max(0, t.durationMs - elapsedMs(t, now)) : elapsedMs(t, now));
export const isFinished = (t: GgTimer, now: number) => t.kind === 'countdown' && t.durationMs > 0 && elapsedMs(t, now) >= t.durationMs;
export const isRunning = (t: GgTimer) => t.startedAt !== null;

export function newTimer(id: string, name: string, kind: TimerKind, durationMs: number, now: number): GgTimer {
  return { id, name: name.trim() || 'Timer', kind, durationMs: Math.max(0, durationMs), startedAt: null, accumulatedMs: 0, laps: [], createdAt: now };
}
export const start = (t: GgTimer, now: number): GgTimer => (t.startedAt !== null || isFinished(t, now) ? t : { ...t, startedAt: now });
export const pause = (t: GgTimer, now: number): GgTimer => (t.startedAt === null ? t : { ...t, startedAt: null, accumulatedMs: elapsedMs(t, now) });
export const reset = (t: GgTimer): GgTimer => ({ ...t, startedAt: null, accumulatedMs: 0, laps: [] });
export const lap = (t: GgTimer, now: number): GgTimer => ({ ...t, laps: [...t.laps, elapsedMs(t, now)] });

export function sanitiseTimerFile(v: unknown): TimerFile {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<TimerFile>;
  const timers = Array.isArray(o.timers) ? o.timers.filter((t): t is GgTimer =>
    !!t && typeof t.id === 'string' && typeof t.name === 'string' && (t.kind === 'stopwatch' || t.kind === 'countdown')
    && typeof t.durationMs === 'number' && typeof t.accumulatedMs === 'number' && (t.startedAt === null || typeof t.startedAt === 'number')
    && Array.isArray(t.laps)) : [];
  const bannerId = typeof o.bannerId === 'string' && timers.some((t) => t.id === o.bannerId) ? o.bannerId : null;
  return { version: 1, bannerId, timers };
}
