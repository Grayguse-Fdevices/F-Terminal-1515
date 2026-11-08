import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { FKeyController, type FKeyAction } from '../../src/core/fkeys';

describe('FKeyController', () => {
  let out: FKeyAction[];
  let c: FKeyController;
  beforeEach(() => { vi.useFakeTimers(); out = []; c = new FKeyController((a) => out.push(a), { setTimeout, clearTimeout } as never); });
  afterEach(() => vi.useRealTimers());

  it('maps fixed keys', () => {
    for (const k of ['F1', 'F2', 'F3', 'F5', 'F6', 'F7', 'F8', 'F9', 'F11', 'F12'] as const) c.handle(k, 'down');
    expect(out).toEqual([
      { type: 'quiet-toggle' }, { type: 'night-toggle' }, { type: 'coms-kill-toggle' },
      { type: 'navigate', app: 'uav' }, { type: 'navigate', app: 'maps' }, { type: 'navigate', app: 'lookup' }, { type: 'navigate', app: 'office' },
      { type: 'user-key', slot: 1 }, // F11 and F12 do nothing
    ]);
  });

  it('ignores key-up and auto-repeat for toggle keys', () => {
    c.handle('F2', 'down'); c.handle('F2', 'down', true); c.handle('F2', 'up');
    expect(out).toEqual([{ type: 'night-toggle' }]);
  });

  it('PTT registers activation and release once, ignoring auto-repeat', () => {
    c.handle('F4', 'down'); c.handle('F4', 'down', true); c.handle('F4', 'down', true); c.handle('F4', 'up'); c.handle('F4', 'up');
    expect(out).toEqual([{ type: 'ptt-down' }, { type: 'ptt-up' }]);
  });

  it('releases PTT when focus is lost', () => {
    c.handle('F4', 'down');
    c.releaseAll();
    expect(out).toEqual([{ type: 'ptt-down' }, { type: 'ptt-up' }]);
    expect(c.isPttHeld).toBe(false);
  });

  it('F10 short press → signout-press; held 3 s → zeroise-hold only', () => {
    c.handle('F10', 'down'); vi.advanceTimersByTime(1000); c.handle('F10', 'up');
    expect(out).toEqual([{ type: 'signout-press' }]);
    out.length = 0;
    c.handle('F10', 'down'); vi.advanceTimersByTime(2999);
    expect(out).toEqual([]);
    vi.advanceTimersByTime(1); c.handle('F10', 'down', true); c.handle('F10', 'up');
    expect(out).toEqual([{ type: 'zeroise-hold' }]);
  });

  it('F10 hold is cancelled by focus loss', () => {
    c.handle('F10', 'down'); c.releaseAll(); vi.advanceTimersByTime(6000);
    expect(out).toEqual([]);
  });
});
