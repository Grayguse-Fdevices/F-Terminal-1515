/**
 * Terminal battery guard (Beta 4): warnings at 25 / 15 / 10 %, then at 5 % a 15 s countdown to sleep –
 * unless the pilot is flying (UAV link up) or Medical Logs is open. CANCEL keeps the computer awake;
 * on battery the critical prompt returns every 5 minutes until AC is connected.
 */
export const WARN_LEVELS = [25, 15, 10] as const;
export const CRITICAL = 5;
export const COUNTDOWN_S = 15;
export const RENAG_MS = 5 * 60_000;

export interface BatteryGuardState { warned: number[]; snoozedUntil: number; heldNotified: boolean }
export const initialGuard = (): BatteryGuardState => ({ warned: [], snoozedUntil: 0, heldNotified: false });
export type GuardAction =
  | { type: 'warn'; level: number }
  | { type: 'critical' }                 // start the 15 s sleep countdown
  | { type: 'held'; reason: string }     // critical but sleep held (flying / medical logging)
  | null;

export function batteryStep(s: BatteryGuardState, b: { percent: number; charging: boolean }, now: number, exempt: string | null): [BatteryGuardState, GuardAction] {
  if (b.charging) return [initialGuard(), null];
  const p = Math.round(b.percent);
  // Re-arm warnings the battery has climbed back above (e.g. after a short charge).
  const warned = s.warned.filter((w) => p <= w + 2);
  if (p <= CRITICAL) {
    if (exempt) return s.heldNotified ? [{ ...s, warned }, null] : [{ ...s, warned, heldNotified: true }, { type: 'held', reason: exempt }];
    if (now < s.snoozedUntil) return [{ ...s, warned }, null];
    return [{ ...s, warned, snoozedUntil: now + RENAG_MS, heldNotified: false }, { type: 'critical' }];
  }
  const due = WARN_LEVELS.filter((w) => p <= w && !warned.includes(w));
  if (due.length) {
    const level = Math.min(...due);
    return [{ ...s, warned: [...warned, ...due], heldNotified: false }, { type: 'warn', level }];
  }
  return [{ ...s, warned, heldNotified: false }, null];
}
