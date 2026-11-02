/** Office timers: persisted to GRAYGUSE PC/office/timers.json; shared by Office › Time and the status bar. */
import { GG } from '../core/ggpc';
import { isFinished, sanitiseTimerFile, type TimerFile } from '../core/timers';
import { api } from './api';
import { pcPath, useUi } from './store';
import { playTone } from './tones';

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const alerted = new Set<string>();

export async function loadTimers() {
  try {
    const raw = await api.fs.readText(pcPath(GG.timers));
    useUi.getState().set({ timers: raw ? sanitiseTimerFile(JSON.parse(raw)) : sanitiseTimerFile(null) });
  } catch (e) {
    api.log('warn', `timers.json unreadable: ${String(e)}`);
    useUi.getState().toast('TIMERS FILE DAMAGED – STARTED EMPTY', 'warn');
  }
}

export function updateTimers(fn: (t: TimerFile) => TimerFile) {
  const next = fn(useUi.getState().timers);
  useUi.getState().set({ timers: next });
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void api.fs.writeText(pcPath(GG.timers), JSON.stringify(next, null, 1)).catch((e) => api.log('error', `save timers: ${String(e)}`)); }, 300);
}

/** Called every second while signed in: alerts once when a countdown reaches zero. */
export function checkCountdowns(now: number) {
  for (const t of useUi.getState().timers.timers) {
    if (isFinished(t, now) && t.startedAt !== null) {
      if (!alerted.has(t.id)) { alerted.add(t.id); playTone('alert'); useUi.getState().toast(`${t.name.toUpperCase()}: TIME UP`, 'warn', 6000); }
    } else alerted.delete(t.id);
  }
}
