/** Global UI state. App-specific working state lives inside each (kept-alive) app component. */
import { create } from 'zustand';
import type { AppId } from '../core/apps';
import type { SessionInfo } from '../core/ipcContract';
import type { SystemSnapshot } from '../core/status';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings';
import type { RadioSelection } from '../core/radio/common';
import type { PttState } from '../core/ptt';
import { EMPTY_TIMERS, type TimerFile } from '../core/timers';

export type Screen = 'boot' | 'provision' | 'signin' | 'shell' | 'corrupt';
export type Dialog = null | 'signout' | 'zeroise';
/** info = green/magenta message; warn/error = red (unchanged style). */
export type ToastKind = 'info' | 'warn' | 'error';
export interface Toast { id: number; text: string; kind: ToastKind }

export interface UiState {
  screen: Screen;
  session: SessionInfo | null;
  night: boolean;
  quiet: boolean;
  comsKilled: boolean;
  ptt: PttState;
  headphonesMsg: boolean;
  active: AppId;
  mounted: AppId[];
  dialog: Dialog;
  toasts: Toast[];
  coms: RadioSelection | null;
  settings: Settings;
  snapshot: SystemSnapshot | null;
  timers: TimerFile;
  pcRoot: string;

  set(p: Partial<UiState>): void;
  open(app: AppId): void;
  toast(text: string, kind?: ToastKind, ms?: number): void;
  resetSession(): void;
}

let toastId = 1;

export const useUi = create<UiState>((set, get) => ({
  screen: 'boot',
  session: null,
  night: true,
  quiet: false,
  comsKilled: false,
  ptt: 'idle',
  headphonesMsg: false,
  active: 'landing',
  mounted: ['landing'],
  dialog: null,
  toasts: [],
  coms: null,
  settings: DEFAULT_SETTINGS,
  snapshot: null,
  timers: EMPTY_TIMERS,
  pcRoot: '',

  set: (p) => set(p),
  open: (app) => {
    const m = get().mounted;
    set({ active: app, mounted: m.includes(app) ? m : [...m, app] });
  },
  toast: (text, kind = 'info', ms = 3500) => {
    const id = toastId++;
    set({ toasts: [...get().toasts, { id, text, kind }].slice(-4) });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), ms);
  },
  resetSession: () => set({ session: null, active: 'landing', mounted: ['landing'], dialog: null, ptt: 'idle', coms: null, timers: EMPTY_TIMERS }),
}));

/** Join a GRAYGUSE PC relative path ('office/notes') onto the root with the platform separator. */
export function pcPath(rel: string): string {
  const root = useUi.getState().pcRoot;
  const sep = root.includes('\\') ? '\\' : '/';
  return [root.replace(/[\\/]+$/, ''), ...rel.split('/')].join(sep);
}
export const joinPath = (dir: string, name: string) => `${dir.replace(/[\\/]+$/, '')}${dir.includes('\\') ? '\\' : '/'}${name}`;
export const fileUrl = (abs: string) => `ggfile://f/${encodeURIComponent(abs)}`;
export const userTag = () => `USER${useUi.getState().session?.userNumber ?? ''}`;
