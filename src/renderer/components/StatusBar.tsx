/** Persistent status bar. Every value is real, explicitly simulated, or shown as unavailable. */
import { useEffect, useState } from 'react';
import { fmtDate, fmtDurationHm, fmtHhmm, fmtHhmmUtc, fmtUtcOffset, fmtWeekday, splitDuration } from '../../core/time';
import { type Reading } from '../../core/status';
import { displayMs, isRunning } from '../../core/timers';
import { useUi } from '../store';
import { api } from '../api';
import { useNow } from '../useNow';
import { checkCountdowns } from '../officeTimers';
import { IconArcs, IconBattery, IconBluetooth, IconDrone, IconRadio, IconSatellite, IconSpeaker, level3 } from './icons';

const POLL_MS = 5000;
const p2 = (n: number) => String(n).padStart(2, '0');

function Indicator({ label, icon, sub, subClass, na, title }: { label: string; icon: React.ReactNode; sub: string; subClass: string; na?: boolean; title: string }) {
  return (
    <div className={`sb-ind${na ? ' na' : ''}`} title={title} data-testid={`ind-${label}`}>
      <span className="lbl">{label}</span>
      <span className="ico">{icon}</span>
      <span className={`sub ${subClass}`}>{sub}</span>
    </div>
  );
}

const reason = (r: Reading<unknown>) =>
  r.kind === 'unavailable' || r.kind === 'no-integration' ? r.reason : r.kind === 'off' ? `Off / disconnected (${r.source})` : `Source: ${r.source}`;

type Batt = { level: number; charging: boolean; dischargingTime: number } | null | 'unavailable';
function useBattery(): Batt {
  const [b, setB] = useState<Batt>(null);
  useEffect(() => {
    type M = { level: number; charging: boolean; dischargingTime: number; addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void };
    let mgr: M | null = null;
    let overridden = false;
    const put = (v: { level: number; charging: boolean; dischargingTime: number }) => { setB(v); useUi.getState().set({ battery: v }); };
    const update = () => { if (mgr && !overridden) put({ level: mgr.level, charging: mgr.charging, dischargingTime: mgr.dischargingTime }); };
    const offOverride = api.sys.onBatteryOverride((o) => { overridden = true; put({ level: o.level, charging: o.charging, dischargingTime: Infinity }); });
    const nav = navigator as Navigator & { getBattery?: () => Promise<M> };
    if (!nav.getBattery) { setB('unavailable'); return offOverride; }
    const evs = ['levelchange', 'chargingchange', 'dischargingtimechange'];
    nav.getBattery().then((m) => { mgr = m; update(); for (const ev of evs) m.addEventListener(ev, update); }).catch(() => setB('unavailable'));
    return () => { offOverride(); for (const ev of evs) mgr?.removeEventListener(ev, update); };
  }, []);
  return b;
}

function useSnapshotPolling() {
  useEffect(() => {
    let alive = true;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try { const s = await api.sys.snapshot(); if (alive) useUi.getState().set({ snapshot: s }); }
      catch (e) { api.log('warn', `snapshot failed: ${String(e)}`); }
      busy = false;
    };
    void tick();
    const id = setInterval(tick, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);
}

export function StatusBar() {
  useSnapshotPolling();
  const now = useNow(1000);
  useEffect(() => { checkCountdowns(now); }, [now]);
  const snap = useUi((s) => s.snapshot);
  const session = useUi((s) => s.session);
  const coms = useUi((s) => s.coms);
  const comsKilled = useUi((s) => s.comsKilled);
  const ptt = useUi((s) => s.ptt);
  const timers = useUi((s) => s.timers);
  const alerts = useUi((s) => s.alerts);
  const battery = useBattery();
  const d = new Date(now);

  // VOL
  const vol = snap?.volume;
  let volSub = '—', volCls = 'c-grey', volMuted = false, volLevel = 0;
  if (vol?.kind === 'ok') {
    volMuted = vol.value.muted; volLevel = level3(vol.value.level);
    volSub = volMuted ? 'MUTE' : String(vol.value.level);
    volCls = volMuted || vol.value.level > 50 ? 'c-red' : 'c-green';
  }
  // WLAN
  const wifi = snap?.wifi;
  let wSub = '—', wCls = 'c-grey', wLevel = 0;
  if (wifi?.kind === 'ok') {
    wLevel = wifi.value.signal === null ? 3 : level3(wifi.value.signal);
    wSub = (['—', 'W', 'M', 'S'] as const)[wLevel];
    wCls = wLevel === 3 ? 'c-green' : wLevel === 2 ? 'c-amber' : 'c-red';
  } else if (wifi?.kind === 'off') { wSub = 'OFF'; wCls = 'c-red'; }
  // BT
  const bt = snap?.bluetooth;
  const btSub = bt?.kind === 'ok' ? 'ON' : bt?.kind === 'off' ? 'OFF' : '—';
  const btCls = bt?.kind === 'ok' ? 'c-green' : bt?.kind === 'off' ? 'c-red' : 'c-grey';

  // Battery
  let battPct = '—', battTime = '—', battLevel: number | null = null, battTitle = 'Battery status unavailable';
  if (battery && battery !== 'unavailable') {
    battLevel = Math.round(battery.level * 100);
    battPct = `${battLevel}%`;
    if (battery.charging) { battTime = 'AC'; battTitle = 'On mains power (or no battery reported)'; }
    else if (Number.isFinite(battery.dischargingTime)) { battTime = `${Math.floor(battery.dischargingTime / 3600)}hrs`; battTitle = 'Estimated runtime reported by Windows'; }
    else battTitle = 'Runtime estimate not yet available';
  }

  // Office timer on the banner
  const bt0 = timers.timers.find((t) => t.id === timers.bannerId) ?? null;
  const tParts = bt0 ? splitDuration(displayMs(bt0, now)) : null;
  const radioActive = ptt !== 'idle';

  return (
    <header className="statusbar" data-testid="statusbar">
      <section className="sb-sec sb-icons">
        <Indicator label="VOL" title={vol ? reason(vol) : 'Reading…'} na={vol?.kind !== 'ok'} icon={<IconSpeaker level={volLevel} muted={volMuted} />} sub={volSub} subClass={volCls} />
        <Indicator label="WLAN" title={wifi ? (wifi.kind === 'ok' ? `${wifi.value.ssid} ${wifi.value.signal ?? '?'}%` : reason(wifi)) : 'Reading…'} na={wifi?.kind !== 'ok'} icon={<IconArcs level={wLevel} />} sub={wSub} subClass={wCls} />
        <Indicator label="BT" title={bt ? reason(bt) : 'Reading…'} na={bt?.kind !== 'ok'} icon={<IconBluetooth />} sub={btSub} subClass={btCls} />
        <Indicator label="UAV" title="No UAV integration in the beta" na icon={<IconDrone />} sub="N/A" subClass="c-grey" />
        <Indicator label="SAT" title="No satellite receiver integration in the beta" na icon={<IconSatellite />} sub="N/A" subClass="c-grey" />
        <Indicator label={coms?.band ?? 'UHF'} title={radioActive ? 'PTT keyed (simulated – not transmitting)' : 'Simulated radio – does not transmit'} na={!coms}
          icon={<IconRadio className={radioActive ? 'c-red' : undefined} />} sub={comsKilled ? 'KILL' : coms ? coms.short : 'SIM'} subClass={comsKilled || radioActive ? 'c-red' : 'c-amber'} />
      </section>
      <section className="sb-sec sb-clock">
        <div className="blk clk">
          <span data-testid="clock">{fmtHhmm(d)} hrs <span className="off">({fmtUtcOffset(d)} UTC)</span></span>
          <span data-testid="utc">{fmtHhmmUtc(d)} ZULU</span>
        </div>
        <div className="blk dt">
          <span className="cap">{fmtWeekday(d)}</span>
          <span className="date" data-testid="date">{fmtDate(d)}</span>
        </div>
        <div className={`blk tmr${bt0 && alerts.some((a) => a.timerId === bt0.id) ? ' flash' : ''}`} title={bt0 ? `${bt0.kind === 'countdown' ? 'Countdown' : 'Stopwatch'}${isRunning(bt0) ? ' – running' : ' – paused'}` : 'Pin a timer to the banner in Office › Time'} data-testid="banner-timer">
          <span className="cap">{bt0 ? bt0.name : 'Timer (Office)'}</span>
          <span className="mid">{tParts ? <>{tParts.h}hr<br />{p2(tParts.m)}min {p2(tParts.s)}sec</> : <>--hr<br />--min --sec</>}</span>
        </div>
      </section>
      <section className="sb-sec sb-session">
        <span className="signed" data-testid="signed-in">Signed in<br />{fmtDurationHm(session ? now - session.startedAt : 0)}</span>
        <button className="sb-signout" onClick={() => useUi.getState().set({ dialog: 'signout' })} title="Sign out (F10)">
          <span className="r">SIGN OUT</span><br />{session ? `User ${session.userNumber}` : ''}
        </button>
        <span className="sb-batt" title={battTitle} data-testid="battery">
          <IconBattery level={battLevel} />
          <span>{battPct}<br />{battTime}</span>
        </span>
      </section>
    </header>
  );
}
