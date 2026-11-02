/** Bridges raw F-key events from the main process to the core FKeyController and executes actions. */
import { FKeyController, QUIET_ALLOWED, SIGNED_OUT_ALLOWED, type FKeyAction } from '../core/fkeys';
import type { UserKeyAction } from '../core/userKeys';
import { api } from './api';
import { useUi } from './store';
import { playTone, setTonesMuted } from './tones';

const HEADPHONES_MS = 2000;
let headphonesTimer: ReturnType<typeof setTimeout> | null = null;

export async function setNight(on: boolean) {
  const ui = useUi.getState();
  ui.set({ night: on });
  api.log('info', `night ${on ? 'ON' : 'OFF'}`);
  if (!on) return; // Spec: never raise brightness/volume when Night is turned off.
  ui.set({ headphonesMsg: true });
  if (headphonesTimer) clearTimeout(headphonesTimer);
  headphonesTimer = setTimeout(() => useUi.getState().set({ headphonesMsg: false }), HEADPHONES_MS);
  try {
    const r = await api.sys.applyNight();
    if (useUi.getState().screen === 'shell') ui.toast(`NIGHT: ${r.brightness} · ${r.volume}`, 4000);
  } catch (e) { api.log('error', `applyNight: ${String(e)}`); }
}

export async function setQuiet(on: boolean) {
  const ui = useUi.getState();
  if (on) controller.releaseAll();
  ui.set({ quiet: on });
  setTonesMuted(on);
  try {
    const r = await api.sys.setQuiet(on);
    if (!on) ui.toast(`QUIET OFF · ${r.uav}`);
  } catch (e) { api.log('error', `setQuiet: ${String(e)}`); }
}

export async function pttDown() {
  const ui = useUi.getState();
  if (ui.ptt) return;
  if (!ui.coms) { playTone('error'); ui.toast('PTT: NO CHANNEL SET – SELECT A CHANNEL IN COMS'); return; }
  if (ui.comsKilled) { playTone('error'); ui.toast('PTT: COMS KILLED (F3) – PRESS F3 AGAIN TO RESTORE'); return; }
  ui.set({ ptt: true });
  await api.radio.ptt(true);
}

export async function pttUp() {
  if (!useUi.getState().ptt) return;
  useUi.getState().set({ ptt: false });
  await api.radio.ptt(false);
}

function runUserKey(slot: 1 | 2 | 3, a: UserKeyAction) {
  const ui = useUi.getState();
  switch (a.type) {
    case 'open-app': return ui.open(a.app);
    case 'toggle-night': return void setNight(!ui.night);
    case 'toggle-quiet': return void setQuiet(!ui.quiet);
    default: return ui.toast(`KEY${slot} (F${8 + slot}) UNASSIGNED – CONFIGURE IN SYSFUNC ADMIN`);
  }
}

async function onAction(a: FKeyAction) {
  const ui = useUi.getState();
  api.log('info', `fkey action ${a.type}`);
  switch (a.type) {
    case 'night-toggle': return setNight(!ui.night);
    case 'quiet-toggle': return setQuiet(!ui.quiet);
    case 'coms-kill-toggle': {
      const killed = !ui.comsKilled;
      if (killed) { controller.releaseAll(); }
      const r = await api.sys.setComsKilled(killed);
      ui.set({ comsKilled: r.killed });
      playTone('alert');
      ui.toast(killed
        ? 'COMS KILLED: ALL GRAYGUSE CONNECTIONS TERMINATED & BLOCKED · NO PHYSICAL RADIO OR UAV LINKS EXIST IN BETA'
        : 'COMS RESTORED: GRAYGUSE CONNECTIONS PERMITTED', 5000);
      return;
    }
    case 'ptt-down': return pttDown();
    case 'ptt-up': return pttUp();
    case 'navigate': return ui.open(a.app);
    case 'user-key': return runUserKey(a.slot, ui.settings.userKeys[a.slot]);
    case 'f12-press':
      if (ui.dialog === 'signout' || ui.dialog === 'zeroise') return signOut(ui.dialog === 'zeroise');
      playTone('alert');
      return ui.set({ dialog: 'signout' });
    case 'f12-hold':
      playTone('alert');
      return ui.set({ dialog: 'zeroise' });
  }
}

export const controller = new FKeyController((a) => { void onAction(a); });

export async function signOut(fromZeroise = false) {
  controller.releaseAll();
  await pttUp();
  await api.auth.signOut();
  api.log('warn', fromZeroise ? 'zeroise confirmed (beta: sign-out only, no data deleted)' : 'signed out');
  useUi.getState().resetSession();
  useUi.getState().set({ screen: 'signin' });
}

export function installFKeys(): () => void {
  const off1 = api.onFKey((e) => {
    const ui = useUi.getState();
    if (ui.screen !== 'shell') {
      if (SIGNED_OUT_ALLOWED.has(e.key)) controller.handle(e.key, e.phase, e.repeat);
      return;
    }
    // Key-ups are always delivered so held keys can never get stuck.
    if (ui.quiet && e.phase === 'down' && !QUIET_ALLOWED.has(e.key)) return;
    controller.handle(e.key, e.phase, e.repeat);
  });
  const off2 = api.onFocusLost(() => controller.releaseAll());
  // F-keys are handled via the main process; stop them reaching focused widgets.
  const swallow = (e: KeyboardEvent) => { if (/^F([1-9]|1[0-2])$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); } };
  window.addEventListener('keydown', swallow, true);
  window.addEventListener('keyup', swallow, true);
  return () => { off1(); off2(); window.removeEventListener('keydown', swallow, true); window.removeEventListener('keyup', swallow, true); };
}
