/** Global UI state. App-specific working state lives inside each (kept-alive) app component. */
import { create } from 'zustand';
import type { AppId } from '../core/apps';
import type { SessionInfo } from '../core/ipcContract';
import type { SystemSnapshot } from '../core/status';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings';
import type { RadioBand } from '../hal/interfaces';

export type Screen = 'boot' | 'provision' | 'signin' | 'shell' | 'corrupt';
export type Dialog = null | 'signout' | 'zeroise';
export interface Toast { id: number; text: string }

export interface UiState {
  screen: Screen;
  session: SessionInfo | null;
  night: boolean;
  quiet: boolean;
  comsKilled: boolean;
  ptt: boolean;
  headphonesMsg: boolean;
  active: AppId;
  /** Apps opened during this session – they stay mounted until sign-out. */
  mounted: AppId[];
  dialog: Dialog;
  toasts: Toast[];
  coms: { band: RadioBand; channel: number } | null;
  settings: Settings;
  snapshot: SystemSnapshot | null;

  set(p: Partial<UiState>): void;
  open(app: AppId): void;
  toast(text: string, ms?: number): void;
  resetSession(): void;
}

let toastId = 1;

export const useUi = create<UiState>((set, get) => ({
  screen: 'boot',
  session: null,
  night: true,
  quiet: false,
  comsKilled: false,
  ptt: false,
  headphonesMsg: false,
  active: 'landing',
  mounted: ['landing'],
  dialog: null,
  toasts: [],
  coms: null,
  settings: DEFAULT_SETTINGS,
  snapshot: null,

  set: (p) => set(p),
  open: (app) => {
    const m = get().mounted;
    set({ active: app, mounted: m.includes(app) ? m : [...m, app] });
  },
  toast: (text, ms = 3500) => {
    const id = toastId++;
    set({ toasts: [...get().toasts, { id, text }].slice(-4) });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), ms);
  },
  resetSession: () => set({ session: null, active: 'landing', mounted: ['landing'], dialog: null, ptt: false, coms: null }),
}));
