/**
 * Push-to-talk state machine:
 *   press  → WAIT (radio keyed, user told to wait 500 ms) → ACTIVE
 *   release during WAIT → idle (radio unkeyed immediately)
 *   release during ACTIVE → TAIL (still transmitting 300 ms to avoid clipping) → idle
 *   press during TAIL → ACTIVE again (no re-key)
 */
import type { Scheduler } from './fkeys';

export type PttState = 'idle' | 'wait' | 'active' | 'tail';
export const PTT_WAIT_MS = 500;
export const PTT_TAIL_MS = 300;

export class PttMachine {
  state: PttState = 'idle';
  private timer: unknown = null;
  constructor(
    private readonly onChange: (s: PttState) => void,
    private readonly key: (keyed: boolean) => void,
    private readonly scheduler: Scheduler = globalThis as unknown as Scheduler,
  ) {}

  private set(s: PttState) { this.state = s; this.onChange(s); }
  private clear() { if (this.timer !== null) this.scheduler.clearTimeout(this.timer); this.timer = null; }

  press() {
    if (this.state === 'tail') { this.clear(); this.set('active'); return; }
    if (this.state !== 'idle') return;
    this.key(true);
    this.set('wait');
    this.timer = this.scheduler.setTimeout(() => { this.timer = null; if (this.state === 'wait') this.set('active'); }, PTT_WAIT_MS);
  }

  release() {
    if (this.state === 'wait') { this.clear(); this.key(false); this.set('idle'); return; }
    if (this.state !== 'active') return;
    this.set('tail');
    this.timer = this.scheduler.setTimeout(() => { this.timer = null; if (this.state === 'tail') { this.key(false); this.set('idle'); } }, PTT_TAIL_MS);
  }

  /** Immediate stop (coms kill, sign-out, focus loss after tail). */
  abort() {
    this.clear();
    if (this.state !== 'idle') { this.key(false); this.set('idle'); }
  }

  get transmitting() { return this.state !== 'idle'; }
}
