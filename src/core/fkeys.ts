/**
 * Global function-key controller (pure logic, no UI / Electron dependencies).
 *
 * Receives raw key-down / key-up events and turns them into semantic actions.
 * Layout (1.1 – matches the 10 top-row keys of the terminal keyboard):
 *   F1 Quiet · F2 Night · F3 Coms disconnect · F4 PTT · F5 UAV · F6 Maps · F7 Lookup · F8 Office
 *   F9 user-defined key · F10 sign out (press) / zeroise (hold 3 s)
 * F11 and F12 are captured but do nothing (no other actions may be bound to function keys).
 */
import type { AppId } from './apps';

export const FKEYS = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'] as const;
export type FKey = (typeof FKEYS)[number];
export type FKeyPhase = 'down' | 'up';

export function isFKey(v: unknown): v is FKey {
  return typeof v === 'string' && (FKEYS as readonly string[]).includes(v);
}

export type FKeyAction =
  | { type: 'quiet-toggle' }
  | { type: 'night-toggle' }
  | { type: 'coms-kill-toggle' }
  | { type: 'ptt-down' }
  | { type: 'ptt-up' }
  | { type: 'navigate'; app: AppId }
  | { type: 'user-key'; slot: 1 }
  /** F10 pressed and released before the hold threshold. */
  | { type: 'signout-press' }
  /** F10 held for the full hold threshold (fires while still held). */
  | { type: 'zeroise-hold' };

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** The sign-out / zeroise key. */
export const SIGNOUT_KEY: FKey = 'F10';
export const SIGNOUT_HOLD_MS = 3000;

const NAV: Partial<Record<FKey, AppId>> = { F5: 'uav', F6: 'maps', F7: 'lookup', F8: 'office' };

export class FKeyController {
  private pttHeld = false;
  private f12Down = false;
  private f12HoldFired = false;
  private f12Timer: unknown = null;

  constructor(
    private readonly emit: (a: FKeyAction) => void,
    private readonly scheduler: Scheduler = globalThis as unknown as Scheduler,
    private readonly holdMs = SIGNOUT_HOLD_MS,
  ) {}

  handle(key: FKey, phase: FKeyPhase, isRepeat = false): void {
    if (key === 'F4') return this.handlePtt(phase, isRepeat);
    if (key === SIGNOUT_KEY) return this.handleF12(phase, isRepeat);
    // All other keys act once per physical press, on key-down.
    if (phase !== 'down' || isRepeat) return;
    switch (key) {
      case 'F1': return this.emit({ type: 'quiet-toggle' });
      case 'F2': return this.emit({ type: 'night-toggle' });
      case 'F3': return this.emit({ type: 'coms-kill-toggle' });
      case 'F9': return this.emit({ type: 'user-key', slot: 1 });
      case 'F11': case 'F12': return; // not used
      default: {
        const app = NAV[key];
        if (app) this.emit({ type: 'navigate', app });
      }
    }
  }

  /** Window lost focus: key-up events will never arrive, so release anything held. */
  releaseAll(): void {
    if (this.pttHeld) {
      this.pttHeld = false;
      this.emit({ type: 'ptt-up' });
    }
    this.cancelF12();
  }

  get isPttHeld(): boolean {
    return this.pttHeld;
  }

  private handlePtt(phase: FKeyPhase, isRepeat: boolean) {
    if (phase === 'down') {
      if (isRepeat || this.pttHeld) return;
      this.pttHeld = true;
      this.emit({ type: 'ptt-down' });
    } else if (this.pttHeld) {
      this.pttHeld = false;
      this.emit({ type: 'ptt-up' });
    }
  }

  private handleF12(phase: FKeyPhase, isRepeat: boolean) {
    if (phase === 'down') {
      if (isRepeat || this.f12Down) return;
      this.f12Down = true;
      this.f12HoldFired = false;
      this.f12Timer = this.scheduler.setTimeout(() => {
        this.f12Timer = null;
        if (!this.f12Down) return;
        this.f12HoldFired = true;
        this.emit({ type: 'zeroise-hold' });
      }, this.holdMs);
      return;
    }
    if (!this.f12Down) return;
    const fired = this.f12HoldFired;
    this.cancelF12();
    if (!fired) this.emit({ type: 'signout-press' });
  }

  private cancelF12() {
    if (this.f12Timer !== null) this.scheduler.clearTimeout(this.f12Timer);
    this.f12Timer = null;
    this.f12Down = false;
    this.f12HoldFired = false;
  }
}

/** While Quiet (F1) is active only these keys are honoured, so nothing lights the screen. */
export const QUIET_ALLOWED: ReadonlySet<FKey> = new Set<FKey>(['F1', 'F3', 'F10']);
/** Before sign-in only Night and the zeroise hold (F10, needs the Disk Passphrase) work. */
export const SIGNED_OUT_ALLOWED: ReadonlySet<FKey> = new Set<FKey>(['F2', 'F10']);

/**
 * Chromebook top row (GrayGuse 1.1 Linux terminal). keyd normally turns these into F1–F10 before GrayGuse sees
 * them; these aliases are the fallback if keyd is not running (key codes as Chromium reports them).
 * Order on the Dell Chromebook 3110: back, refresh, full screen, overview, bright−, bright+, mute, vol−, vol+, lock.
 */
export const TOP_ROW_ALIASES: Record<string, FKey> = {
  BrowserBack: 'F1', BrowserRefresh: 'F2', ZoomToggle: 'F3', ShowAllWindows: 'F4', LaunchApplication1: 'F4',
  BrightnessDown: 'F5', BrightnessUp: 'F6', AudioVolumeMute: 'F7', AudioVolumeDown: 'F8', AudioVolumeUp: 'F9', Sleep: 'F10',
};
export const topRowKey = (code: string): FKey | null => TOP_ROW_ALIASES[code] ?? null;
