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

/** Called every second while signed in: raises a persistent alert (until ACK) when a countdown reaches zero. */
export function checkCountdowns(now: number) {
  const ui = useUi.getState();
  for (const t of ui.timers.timers) {
    if (isFinished(t, now) && t.startedAt !== null) {
      if (!alerted.has(t.id)) {
        alerted.add(t.id);
        ui.set({ alerts: [...ui.alerts.filter((a) => a.timerId !== t.id), { timerId: t.id, name: t.name, banner: ui.timers.bannerId === t.id, at: now }] });
      }
    } else alerted.delete(t.id);
  }
  // Tone repeats every 2 s until ACK – visual only in Night or Quiet (F1 also mutes all tones).
  const alerts = useUi.getState().alerts;
  if (alerts.length && !ui.night && !ui.quiet && Math.floor(now / 1000) % 2 === 0) playTone('alert');
}

export function ackAlert(timerId: string) {
  const ui = useUi.getState();
  ui.set({ alerts: ui.alerts.filter((a) => a.timerId !== timerId) });
}
