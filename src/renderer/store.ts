/** Global UI state. App-specific working state lives inside each (kept-alive) app component. */
import { create } from 'zustand';
import { playTone } from './tones';
import type { AppId } from '../core/apps';
import type { SessionInfo } from '../core/ipcContract';
import type { SystemSnapshot } from '../core/status';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings';
import type { RadioSelection } from '../core/radio/common';
import type { PttState } from '../core/ptt';
import { EMPTY_TIMERS, type TimerFile } from '../core/timers';

export type Screen = 'boot' | 'provision' | 'signin' | 'shell' | 'corrupt' | 'zeroised';
export type Dialog = null | 'signout' | 'zeroise' | 'contacts-setup' | 'drives';
/** info = green/magenta message; warn/error = red (unchanged style). */
export type ToastKind = 'info' | 'msg' | 'warn' | 'error';
export interface Toast { id: number; text: string; kind: ToastKind }
/** Finished countdown awaiting ACK. `banner` = the timer is pinned to the top bar. */
export interface CountdownAlert { timerId: string; name: string; banner: boolean; at: number }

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
  /** Primary task display: the app shown in the big screen. Stays after BACK until another app is launched. */
  ptd: AppId | null;
  dialog: Dialog;
  toasts: Toast[];
  coms: RadioSelection | null;
  settings: Settings;
  snapshot: SystemSnapshot | null;
  /** Terminal battery (null = unknown / no battery). */
  battery: { level: number; charging: boolean; dischargingTime: number } | null;
  /** True while a UAV link is up (sleep is held while piloting). */
  uavLinked: boolean;
  timers: TimerFile;
  alerts: CountdownAlert[];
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
  ptd: null,
  dialog: null,
  toasts: [],
  coms: null,
  settings: DEFAULT_SETTINGS,
  snapshot: null,
  battery: null,
  uavLinked: false,
  timers: EMPTY_TIMERS,
  alerts: [],
  pcRoot: '',

  set: (p) => set(p),
  open: (app) => {
    const m = get().mounted;
    set({ active: app, mounted: m.includes(app) ? m : [...m, app], ...(app === 'landing' ? {} : { ptd: app }) });
  },
  toast: (text, kind = 'info', ms = 3500) => {
    const id = toastId++;
    // Every message sounds: information = the message chirp, warnings = alert, errors = error tone.
    playTone(kind === 'info' || kind === 'msg' ? 'message' : kind === 'error' ? 'error' : 'alert', true);
    set({ toasts: [...get().toasts, { id, text, kind }].slice(-4) });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), ms);
  },
  resetSession: () => set({ session: null, active: 'landing', mounted: ['landing'], ptd: null, dialog: null, ptt: 'idle', coms: null, timers: EMPTY_TIMERS, alerts: [] }),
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
