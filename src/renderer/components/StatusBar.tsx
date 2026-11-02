/** Persistent status bar. Every value is real, explicitly simulated, or shown as unavailable. */
import { useEffect, useState } from 'react';
import { fmtDate, fmtDateUtc, fmtDurationHm, fmtHhmm, fmtHhmmUtc, fmtUtcOffset, fmtWeekday } from '../../core/time';
import { gradeSignal, type Reading } from '../../core/status';
import { useUi } from '../store';
import { api } from '../api';
import { useNow } from '../useNow';
import { IconArcs, IconBattery, IconBluetooth, IconDrone, IconRadio, IconSatellite, IconSpeaker, IconSpeakerX } from './icons';

const POLL_MS = 5000;

function Indicator({ label, icon, sub, subClass, na, title }: { label: string; icon: React.ReactNode; sub: string; subClass: string; na?: boolean; title: string }) {
  return (
    <div className={`sb-ind${na ? ' na' : ''}`} title={title} data-testid={`ind-${label}`}>
      <span className="lbl">{label}</span>
      {icon}
      <span className={`sub ${subClass}`}>{sub}</span>
    </div>
  );
}

const reason = (r: Reading<unknown>) =>
  r.kind === 'unavailable' || r.kind === 'no-integration' ? r.reason : r.kind === 'off' ? `Off / disconnected (${r.source})` : `Source: ${r.source}`;

function useBattery() {
  const [b, setB] = useState<{ level: number; charging: boolean; dischargingTime: number } | null | 'unavailable'>(null);
  useEffect(() => {
    let mgr: { level: number; charging: boolean; dischargingTime: number; addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void } | null = null;
    const update = () => mgr && setB({ level: mgr.level, charging: mgr.charging, dischargingTime: mgr.dischargingTime });
    const nav = navigator as Navigator & { getBattery?: () => Promise<typeof mgr> };
    if (!nav.getBattery) { setB('unavailable'); return; }
    nav.getBattery().then((m) => {
      mgr = m;
      update();
      for (const ev of ['levelchange', 'chargingchange', 'dischargingtimechange']) m?.addEventListener(ev, update);
    }).catch(() => setB('unavailable'));
    return () => { for (const ev of ['levelchange', 'chargingchange', 'dischargingtimechange']) mgr?.removeEventListener(ev, update); };
  }, []);
  return b;
}

function useSnapshotPolling() {
  useEffect(() => {
    let alive = true;
    let busy = false;
    const tick = async () => {
      if (busy) return; // never stack helper calls
      busy = true;
      try {
        const s = await api.sys.snapshot();
        if (alive) useUi.getState().set({ snapshot: s });
      } catch (e) { api.log('warn', `snapshot failed: ${String(e)}`); }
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
  const snap = useUi((s) => s.snapshot);
  const session = useUi((s) => s.session);
  const coms = useUi((s) => s.coms);
  const comsKilled = useUi((s) => s.comsKilled);
  const ptt = useUi((s) => s.ptt);
  const battery = useBattery();

  // ---- VOL
  const vol = snap?.volume;
  let volSub = '—', volCls = 'c-grey', volMuted = false;
  if (vol?.kind === 'ok') { volSub = String(vol.value.level); volMuted = vol.value.muted; volCls = volMuted ? 'c-red' : vol.value.level > 50 ? 'c-red' : 'c-green'; if (volMuted) volSub = 'MUTE'; }
  // ---- WLAN
  const wifi = snap?.wifi;
  let wSub = '—', wCls = 'c-grey', wLevel = 0;
  if (wifi?.kind === 'ok') {
    const g = wifi.value.signal === null ? null : gradeSignal(wifi.value.signal);
    wSub = g ?? 'ON'; wCls = g === 'S' ? 'c-green' : g === 'M' ? 'c-amber' : 'c-red'; wLevel = g === 'S' ? 3 : g === 'M' ? 2 : 1;
  } else if (wifi?.kind === 'off') { wSub = 'OFF'; wCls = 'c-red'; }
  // ---- BT
  const bt = snap?.bluetooth;
  const btSub = bt?.kind === 'ok' ? 'ON' : bt?.kind === 'off' ? 'OFF' : '—';
  const btCls = bt?.kind === 'ok' ? 'c-green' : bt?.kind === 'off' ? 'c-red' : 'c-grey';

  const signedMs = session ? now - session.startedAt : 0;
  const userLabel = session ? `User ${session.userNumber}` : '';

  let battPct = '—', battTime = '—', battLevel: number | null = null;
  let battTitle = 'Battery status unavailable';
  if (battery && battery !== 'unavailable') {
    battLevel = Math.round(battery.level * 100);
    battPct = `${battLevel}%`;
    if (battery.charging) { battTime = 'AC'; battTitle = 'On mains power (or no battery reported)'; }
    else if (Number.isFinite(battery.dischargingTime)) { battTime = `${Math.floor(battery.dischargingTime / 3600)}hrs`; battTitle = 'Estimated runtime reported by Windows'; }
    else { battTime = '—'; battTitle = 'Runtime estimate not yet available'; }
  }

  const warnings = ['BETA: NO PHYSICAL RADIO, UAV OR SATELLITE HARDWARE CONNECTED'];
  if (comsKilled) warnings.push('COMS KILLED (F3)');

  return (
    <header className="statusbar" data-testid="statusbar">
      <section className="sb-sec sb-icons">
        <Indicator label="VOL" title={vol ? reason(vol) : 'Reading…'} na={vol?.kind !== 'ok'}
          icon={volMuted ? <IconSpeakerX /> : <IconSpeaker />} sub={volSub} subClass={volCls} />
        <Indicator label="WLAN" title={wifi ? (wifi.kind === 'ok' ? `${wifi.value.ssid} ${wifi.value.signal ?? '?'}%` : reason(wifi)) : 'Reading…'}
          na={wifi?.kind !== 'ok'} icon={<IconArcs level={wLevel} />} sub={wSub} subClass={wCls} />
        <Indicator label="BT" title={bt ? reason(bt) : 'Reading…'} na={bt?.kind !== 'ok'} icon={<IconBluetooth />} sub={btSub} subClass={btCls} />
        <Indicator label="UAV" title="No UAV integration in the beta" na icon={<IconDrone />} sub="N/A" subClass="c-grey" />
        <Indicator label="SAT" title="No satellite receiver integration in the beta" na icon={<IconSatellite />} sub="N/A" subClass="c-grey" />
        <Indicator label={coms?.band ?? 'UHF'} title="Simulated radio – does not transmit" na={!coms}
          icon={<IconRadio />} sub={comsKilled ? 'KILL' : coms ? `${ptt ? 'PTT ' : ''}CH${coms.channel}` : 'SIM'} subClass={comsKilled || ptt ? 'c-red' : 'c-amber'} />
      </section>
      <section className="sb-sec sb-clock">
        <div className="blk">
          <span className="cap">LOCAL <span style={{ fontFamily: 'var(--gg-mono)' }}>{fmtUtcOffset(new Date(now))}</span> UTC
            <span className="utc" data-testid="utc">{fmtHhmmUtc(new Date(now))}Z {fmtDateUtc(new Date(now))}</span></span>
          <span><span className="big" data-testid="clock">{fmtHhmm(new Date(now))}</span><span className="unit">hrs</span></span>
        </div>
        <div className="blk" style={{ alignItems: 'center' }}>
          <span className="cap">{fmtWeekday(new Date(now))}</span>
          <span className="big" data-testid="date">{fmtDate(new Date(now))}</span>
        </div>
        <div className="blk" style={{ alignItems: 'center' }} title="Office stopwatch – available when the Office module is implemented">
          <span className="cap">Timer (Office)</span>
          <span className="mid">--hr<br />--min --sec</span>
        </div>
      </section>
      <section className="sb-sec sb-session">
        <span className="bang" title={warnings.join('\n')}>!</span>
        <span className="signed">Signed in<br /><span style={{ fontFamily: 'var(--gg-mono)' }}>{fmtDurationHm(signedMs)}</span></span>
        <button className="sb-signout" onClick={() => useUi.getState().set({ dialog: 'signout' })} title="Sign out (F12)">
          <span className="r">SIGN OUT</span><br />{userLabel}
        </button>
        <span className="sb-batt" title={battTitle} data-testid="battery">
          <IconBattery level={battLevel} />
          <span>{battPct}<br />{battTime}</span>
        </span>
      </section>
    </header>
  );
}
