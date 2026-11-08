/** Bridges raw F-key events from the main process to the core controllers and executes actions. */
import { FKeyController, QUIET_ALLOWED, SIGNED_OUT_ALLOWED, type FKeyAction } from '../core/fkeys';
import { PttMachine, type PttState } from '../core/ptt';
import type { UserKeyAction } from '../core/userKeys';
import { api } from './api';
import { radioUsb } from './radioUsb';
import { useUi } from './store';
import { applyScheme } from './scheme';
import { holdTone, playTone, setTonesMuted } from './tones';

/** Error tone held while a button with an error is held down (released on key/button up). */
let heldError: (() => void) | null = null;
const releaseHeldError = () => { heldError?.(); heldError = null; };

const HEADPHONES_MS = 2000;
let headphonesTimer: ReturnType<typeof setTimeout> | null = null;

/** PTT: press → WAIT 500 ms → ACTIVE; release → 300 ms tail → idle. Radio keyed for the whole cycle. */
export const ptt = new PttMachine(
  (s: PttState) => useUi.getState().set({ ptt: s }),
  (keyed) => { void api.radio.ptt(keyed); void radioUsb.key(keyed); },
);

export async function setNight(on: boolean) {
  const ui = useUi.getState();
  ui.set({ night: on });
  api.log('info', `night ${on ? 'ON' : 'OFF'}`);
  if (!on) return; // never raise brightness/volume when Night is turned off
  ui.set({ headphonesMsg: true });
  if (headphonesTimer) clearTimeout(headphonesTimer);
  headphonesTimer = setTimeout(() => useUi.getState().set({ headphonesMsg: false }), HEADPHONES_MS);
  try {
    const r = await api.sys.applyNight();
    if (useUi.getState().screen === 'shell') ui.toast(`NIGHT · ${r.brightness} · ${r.volume}`, 'info', 4000);
  } catch (e) { api.log('error', `applyNight: ${String(e)}`); }
}

export async function setQuiet(on: boolean) {
  const ui = useUi.getState();
  if (on) controller.releaseAll();
  if (on) ptt.abort();
  ui.set({ quiet: on });
  setTonesMuted(on);
  try {
    const r = await api.sys.setQuiet(on);
    if (!on) ui.toast(`QUIET OFF · ${r.uav}`, 'info');
  } catch (e) { api.log('error', `setQuiet: ${String(e)}`); }
}

/** Returns a reason string when PTT/transmission is not possible. */
export function txBlockedReason(): string | null {
  const ui = useUi.getState();
  if (!ui.coms) return 'NO CHANNEL SET';
  if (ui.comsKilled) return 'COMS KILLED (F3)';
  if (ui.coms.noVoice) return `${ui.coms.label}: NO VOICE PERMITTED`;
  return null;
}

export function pttDown() {
  const why = txBlockedReason();
  if (why) {
    releaseHeldError();
    heldError = holdTone('error');
    useUi.getState().toast(`PTT: ${why}`, 'warn');
    return;
  }
  ptt.press();
}
export function pttUp() { releaseHeldError(); ptt.release(); }

function runUserKey(_slot: 1, a: UserKeyAction) {
  const ui = useUi.getState();
  switch (a.type) {
    case 'open-app': return ui.open(a.app);
    case 'toggle-night': return void setNight(!ui.night);
    case 'toggle-quiet': return void setQuiet(!ui.quiet);
    default: return ui.toast('F9 UNASSIGNED – SET IN SYSFUNC ADMIN', 'info');
  }
}

export async function toggleComsKill() {
  const ui = useUi.getState();
  const killed = !ui.comsKilled;
  if (killed) { ptt.abort(); void radioUsb.stop(); }
  ui.set({ comsKilled: killed });
  playTone('alert');
  try {
    const r = await api.sys.setComsKilled(killed);
    ui.set({ comsKilled: r.killed });
    ui.toast(`${killed ? 'COMS KILLED' : 'COMS RESTORED'} · ${r.details.join(' · ')}`, killed ? 'warn' : 'info', 5000);
  } catch (e) { ui.toast(`COMS KILL ERROR: ${String(e)}`, 'error'); }
}

async function onAction(a: FKeyAction) {
  const ui = useUi.getState();
  api.log('info', `fkey action ${a.type}`);
  switch (a.type) {
    case 'night-toggle': return setNight(!ui.night);
    case 'quiet-toggle': return setQuiet(!ui.quiet);
    case 'coms-kill-toggle': return toggleComsKill();
    case 'ptt-down': return pttDown();
    case 'ptt-up': return pttUp();
    case 'navigate': return ui.open(a.app);
    case 'user-key': return runUserKey(a.slot, ui.settings.userKeys[a.slot]);
    case 'signout-press':
      if (ui.screen !== 'shell') return; // signed out: only the hold (zeroise) acts
      if (ui.dialog === 'zeroise') return void confirmZeroise();
      if (ui.dialog === 'signout') return signOut();
      playTone('alert');
      return ui.set({ dialog: 'signout' });
    case 'zeroise-hold':
      playTone('alert');
      return ui.set({ dialog: 'zeroise' });
  }
}

export const controller = new FKeyController((a) => { void onAction(a); });

/**
 * ZEROISE. On the Linux terminal this destroys the disk-encryption keys and powers off (irreversible); from the
 * sign-in screen it needs the Disk Passphrase. On the Windows beta it signs out only.
 */
export async function confirmZeroise(diskPassphrase?: string): Promise<string | null> {
  const ui = useUi.getState();
  const r = await api.sys.zeroise(diskPassphrase);
  if (!r.ok) return r.error ?? 'ZEROISE FAILED';
  if (r.mode === 'signout') { await signOut(true); return null; }
  ui.set({ dialog: null, screen: 'zeroised' });
  return null;
}

export async function signOut(fromZeroise = false) {
  controller.releaseAll();
  ptt.abort();
  void radioUsb.stop();
  await api.auth.signOut();
  api.log('warn', fromZeroise ? 'zeroise confirmed (Windows beta: sign-out only, no data deleted)' : 'signed out');
  useUi.getState().resetSession();
  applyScheme(null);
  useUi.getState().set({ screen: 'signin' });
}

export function installFKeys(): () => void {
  const off1 = api.onFKey((e) => {
    const ui = useUi.getState();
    if (ui.screen !== 'shell') {
      if (SIGNED_OUT_ALLOWED.has(e.key)) controller.handle(e.key, e.phase, e.repeat);
      return;
    }
    if (ui.quiet && e.phase === 'down' && !QUIET_ALLOWED.has(e.key)) return;
    controller.handle(e.key, e.phase, e.repeat);
  });
  const off2 = api.onFocusLost(() => { controller.releaseAll(); releaseHeldError(); });
  const swallow = (e: KeyboardEvent) => { if (/^F([1-9]|1[0-2])$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); } };
  window.addEventListener('keydown', swallow, true);
  window.addEventListener('keyup', swallow, true);
  return () => { off1(); off2(); window.removeEventListener('keydown', swallow, true); window.removeEventListener('keyup', swallow, true); };
}
