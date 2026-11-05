/**
 * UAV Cockpit (Beta 4). Flies DJI aircraft through the GrayGuse Lite bridge (DJI Mobile SDK on the phone or
 * DJI RC). The terminal sends readable stick commands from the keyboard; the bridge turns them into DJI
 * virtual-stick commands and streams telemetry and video back. Nothing is shown as live unless the bridge
 * sends it; a simulated bridge is always labelled SIMULATED.
 */
import { useEffect, useRef, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconDrone } from '../components/icons';
import { api } from '../api';
import { useUi } from '../store';
import {
  describe, gimbal, initialControls, KEY_OF, keyDown, keyUp, legend, releaseAll, sticks, type ControlState, type UavKey,
} from '../../core/uav/controls';
import { STICK_HZ, type FlightCmd, type Telemetry } from '../../core/uav/protocol';
import { fmtUav, uavAlt, uavDist, uavLabels, uavSpeed, uavVs, type UavUnits } from '../../core/uavUnits';
import type { UavLinkState } from '../../core/ipcContract';

const KEYCAP: Record<string, UavKey> = { W: 'W', A: 'A', S: 'S', D: 'D', '↑': 'UP', '↓': 'DOWN', '←': 'LEFT', '→': 'RIGHT', Q: 'Q', E: 'E', G: 'G', R: 'R', T: 'T' };
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

function Hud({ t, u, c, cmd, live }: { t: Partial<Telemetry>; u: UavUnits; c: ControlState; cmd: string; live: boolean }) {
  const L = uavLabels(u);
  const n = (v: number | null | undefined, f: (x: number, u: UavUnits) => number, d = 0) => fmtUav(v == null ? null : f(v, u), d);
  const roll = live ? t.rollDeg ?? 0 : 0, pitch = live ? t.pitchDeg ?? 0 : 0;
  return (
    <svg className="hud" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet" aria-label="Flight display">
      <g stroke="currentColor" fill="none" strokeWidth="3">
        <g transform={`rotate(${-roll} 500 280) translate(0 ${pitch * 6})`}>
          <line x1="380" y1="280" x2="460" y2="280" /><line x1="540" y1="280" x2="620" y2="280" />
          {[-20, -10, 10, 20].map((p) => <line key={p} x1="450" x2="550" y1={280 - p * 6} y2={280 - p * 6} strokeDasharray={p < 0 ? '10 8' : undefined} opacity="0.6" />)}
        </g>
        <circle cx="500" cy="280" r="8" />
        <path d="M380 70 A170 170 0 0 1 620 70" opacity="0.6" />
        <rect x="40" y="130" width="140" height="300" /><rect x="820" y="130" width="140" height="300" />
        <rect x="380" y="490" width="240" height="50" />
      </g>
      <g fill="currentColor" fontFamily="GG Sans, monospace" fontWeight="700" fontSize="28" textAnchor="middle">
        <text x="110" y="120">GS {L.speed}</text><text x="110" y="292" data-testid="hud-gs">{n(t.hSpeedMs, uavSpeed, u === 'metric' ? 0 : 0)}</text>
        <text x="110" y="470" fontSize="22">BAT {fmtUav(t.batteryPct)} %</text>
        <text x="890" y="120">ALT {L.alt}</text><text x="890" y="292" data-testid="hud-alt">{n(t.altM, uavAlt)}</text>
        <text x="890" y="470" fontSize="22">VS {n(t.vSpeedMs, uavVs, u === 'metric' ? 1 : 0)} {L.vs}</text>
        <text x="500" y="525" data-testid="hud-hdg">HDG {fmtUav(t.headingDeg)}°</text>
        <text x="500" y="60" fontSize="24">ROLL {fmtUav(t.rollDeg)}° · PITCH {fmtUav(t.pitchDeg)}°</text>
        <text x="500" y="440" fontSize="24" data-testid="hud-cmd">{cmd}</text>
        <text x="500" y="470" fontSize="22">SPEED {c.speed} % · ARROWS {c.arrows === 'flight' ? 'FLIGHT' : 'CAMERA'} · {c.camera === 'ir' ? 'IR' : 'VIS'}</text>
      </g>
    </svg>
  );
}

export function Uav({ slots, active }: AppProps) {
  const [link, setLink] = useState<UavLinkState | null>(null);
  const [qr, setQr] = useState('');
  const [tele, setTele] = useState<Partial<Telemetry>>({});
  const [frame, setFrame] = useState<{ url: string; source: 'visible' | 'ir' } | null>(null);
  const [ctl, setCtl] = useState<ControlState>(initialControls);
  const [kbd, setKbd] = useState(false);
  const settings = useUi((s) => s.settings);
  const units: UavUnits = settings.uavUnits ?? 'aviation';
  const ctlRef = useRef(ctl); ctlRef.current = ctl;
  const seq = useRef(0);
  const toast = useUi.getState().toast;
  const connected = !!link?.connected;
  const live = connected && Object.keys(tele).length > 0;

  useEffect(() => { void api.uav.state().then(setLink).catch(() => {}); }, []);
  useEffect(() => api.uav.onState((s) => {
    setLink(s);
    useUi.getState().set({ uavLinked: s.connected });
    if (!s.connected) { setCtl((c) => releaseAll(c)); setKbd(false); setTele({}); }
  }), []);
  useEffect(() => api.uav.onTelemetry((t) => setTele({ ...t })), []);
  useEffect(() => api.uav.onEvent((e) => toast(`UAV: ${e.text}`, e.level === 'info' ? 'info' : e.level === 'warn' ? 'warn' : 'error')), [toast]);
  useEffect(() => {
    let last: string | null = null;
    const off = api.uav.onFrame((f) => {
      const url = URL.createObjectURL(new Blob([f.jpeg as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }));
      setFrame({ url, source: f.source });
      if (last) URL.revokeObjectURL(last);
      last = url;
    });
    return () => { off(); if (last) URL.revokeObjectURL(last); };
  }, []);

  // Keyboard flight control: only while this app is on screen, the link is up and control is switched on.
  const flying = active && connected && kbd;
  useEffect(() => {
    if (!flying) { setCtl((c) => releaseAll(c)); return; }
    const down = (e: KeyboardEvent) => {
      const k = KEY_OF[e.code]; if (!k || isTyping(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      const [next, ev] = keyDown(ctlRef.current, k, Date.now(), e.repeat);
      ctlRef.current = next; setCtl(next);
      if (!ev) return;
      if (ev.type === 'camera') { void api.uav.send({ t: 'camera', source: ev.camera }); toast(`CAMERA: ${ev.camera === 'ir' ? 'IR SPECTRUM' : 'VISIBLE LIGHT'}`, 'info', 2000); }
      else if (ev.type === 'drop-armed') toast('DROP ARMED – PRESS T AGAIN WITHIN 2 s TO RELEASE PAYLOAD', 'warn', 2000);
      else if (ev.type === 'drop') { void api.uav.send({ t: 'drop' }); toast('PAYLOAD DROP COMMANDED', 'warn', 4000); }
      else if (ev.type === 'arrows') toast(`ARROW KEYS: ${ev.arrows === 'flight' ? 'ALTITUDE / ROTATE' : 'CAMERA PAN / TILT'}`, 'info', 2000);
    };
    const up = (e: KeyboardEvent) => { const k = KEY_OF[e.code]; if (!k) return; const next = keyUp(ctlRef.current, k); ctlRef.current = next; setCtl(next); };
    const blur = () => { const next = releaseAll(ctlRef.current); ctlRef.current = next; setCtl(next); };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', blur);
    // Continuous stick stream; when nothing is held it sends zeros (hover). Silence makes the bridge hover too.
    const tick = setInterval(() => {
      const c = ctlRef.current;
      void api.uav.send({ t: 'stick', seq: ++seq.current, ...sticks(c) });
      if (c.arrows === 'camera') void api.uav.send({ t: 'gimbal', ...gimbal(c) });
    }, 1000 / STICK_HZ);
    return () => {
      window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur);
      clearInterval(tick);
      void api.uav.send({ t: 'stick', seq: ++seq.current, pitch: 0, roll: 0, yaw: 0, throttle: 0 });
    };
  }, [flying, toast]);

  const connect = async () => {
    try { const r = await api.uav.start(); setLink(r.state); setQr(r.qr); }
    catch (e) { toast(`UAV LINK: ${String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`, 'error'); }
  };
  const cmd = (c: FlightCmd, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    void api.uav.send({ t: 'cmd', cmd: c }).then((ok) => toast(ok ? `UAV: ${c.toUpperCase()} SENT` : 'UAV: NOT CONNECTED', ok ? 'info' : 'warn', 2500));
  };
  const setUnits = (u: UavUnits) => { void api.settings.set({ ...settings, uavUnits: u }).then((s) => useUi.getState().set({ settings: s })); };

  const L = uavLabels(units);
  const ac = link?.aircraft;
  const rows: Array<[string, string]> = connected ? [
    ['LINK', `CONNECTED – ${link?.bridge ?? 'BRIDGE'}`],
    ['Aircraft', ac ? `${ac.model}${ac.simulated ? ' (SIMULATED)' : ''}` : 'WAITING FOR AIRCRAFT'],
    ['Flight mode', tele.mode ?? '---'], ['Armed', tele.armed == null ? '---' : tele.armed ? 'YES' : 'NO'],
    ['Battery', `${fmtUav(tele.batteryPct)} %`], ['Flight time left', tele.flightTimeLeftS == null ? '---' : `${Math.floor(tele.flightTimeLeftS / 60)} min`],
    ['GNSS sats', fmtUav(tele.gpsSats)], ['Altitude', `${fmtUav(tele.altM == null ? null : uavAlt(tele.altM, units))} ${L.alt}`],
    ['Ground speed', `${fmtUav(tele.hSpeedMs == null ? null : uavSpeed(tele.hSpeedMs, units))} ${L.speed}`], ['QNH', `${fmtUav(tele.qnhHpa)} ${L.press}`],
    ['Home distance', `${fmtUav(tele.homeDistM == null ? null : uavDist(tele.homeDistM, units), 2)} ${L.dist}`], ['Home bearing', `${fmtUav(tele.homeBearingDeg)}°`],
    ['Link quality', `${fmtUav(tele.linkQuality)} %`], ['IR camera', ac ? (ac.irCamera ? 'FITTED' : 'NOT FITTED') : '---'], ['Payload drop', ac ? (ac.payloadDrop ? 'FITTED' : 'NOT FITTED') : '---'],
  ] : [
    ['LINK', 'NOT CONNECTED'], ['WARNING', 'PLACEHOLDER INFO'], ['Aircraft', '---'], ['Battery', '---'], ['Altitude', `--- ${L.alt}`], ['Ground speed', `--- ${L.speed}`], ['QNH', `--- ${L.press}`],
  ];

  const main = (
    <div className="uav-main" data-testid="app-uav">
      {frame && connected
        ? <img className="uav-video" src={frame.url} alt="UAV video" data-testid="uav-video" />
        : <div className="uav-feed"><span>NO VIDEO FEED</span><small>{connected ? 'Waiting for video from the bridge.' : 'Connect GrayGuse Lite (DJI) to fly from this terminal.'}</small></div>}
      <Hud t={live ? tele : {}} u={units} c={ctl} cmd={connected ? describe(ctl) : 'NO LINK'} live={live} />
      {connected && ac?.simulated && <span className="tag amber uav-tag">SIMULATED BRIDGE – NOT A REAL AIRCRAFT</span>}
      {!connected && <span className="tag amber uav-tag">NO AIRCRAFT CONNECTED</span>}
      {frame && connected && <span className="tag uav-cam">{frame.source === 'ir' ? 'IR' : 'VISIBLE'}</span>}
      {ctl.dropArmedUntil > Date.now() && <span className="uav-drop flash-red" data-testid="uav-drop-armed">DROP ARMED</span>}
    </div>
  );

  const side = !link?.listening ? (
    <div className="uav-connect"><button className="btn sel" onClick={() => void connect()} data-testid="uav-connect">CONNECT UAV</button></div>
  ) : (
    <>
      <h3>Drone status</h3>
      <table className="kv" data-testid="uav-status"><tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}:</th><td className={k === 'WARNING' || (k === 'LINK' && !connected) ? 'c-red' : undefined}>{v}</td></tr>)}</tbody></table>
      {!connected && (
        <div className="uav-pair" data-testid="uav-pairing">
          <h3>Pair GrayGuse Lite</h3>
          <p className="small">On the phone / DJI RC: GrayGuse Lite › UAV Cockpit › LINK TO TERMINAL, then scan this code. Both must be on the same network (WLAN or the phone's hotspot).</p>
          {qr && <div className="uav-qr" dangerouslySetInnerHTML={{ __html: qr }} />}
          <code className="small" data-testid="uav-pair-payload">{link?.pairing ? JSON.stringify(link.pairing) : ''}</code>
          <button className="btn dark" onClick={() => void connect()}>NEW CODE</button>
        </div>
      )}
      {connected && (
        <>
          <h3>Flight</h3>
          <div className="row wrap">
            <button className={`btn ${kbd ? 'sel' : 'dark'}`} onClick={() => setKbd(!kbd)} data-testid="uav-kbd">KEYBOARD CONTROL: {kbd ? 'ON' : 'OFF'}</button>
          </div>
          <div className="row wrap" style={{ marginTop: '0.5rem' }}>
            <button className="btn dark" onClick={() => cmd('takeoff', 'TAKE OFF now? Check the area is clear.')} data-testid="uav-takeoff">TAKE OFF</button>
            <button className="btn dark" onClick={() => cmd('hold')} data-testid="uav-hold">HOLD</button>
            <button className="btn dark" onClick={() => cmd('rth')} data-testid="uav-rth">RTH</button>
            <button className="btn dark" onClick={() => cmd('land', 'LAND now?')} data-testid="uav-land">LAND</button>
            <button className="btn dark" onClick={() => cmd('photo')}>PHOTO</button>
          </div>
        </>
      )}
      <h3>Units</h3>
      <div className="row">
        <button className={`btn ${units === 'aviation' ? 'sel' : 'dark'}`} onClick={() => setUnits('aviation')} data-testid="uav-units-aviation">AVIATION</button>
        <button className={`btn ${units === 'metric' ? 'sel' : 'dark'}`} onClick={() => setUnits('metric')} data-testid="uav-units-metric">METRIC</button>
      </div>
      <p className="small">{units === 'aviation' ? 'kt · ft · ft/min · hPa' : 'km/h · m · m/s · hPa'}</p>
      <button className="btn dark" style={{ marginTop: '1rem' }} onClick={() => { void api.uav.stop(); setQr(''); }} data-testid="uav-disconnect">DISCONNECT</button>
    </>
  );

  const bottom = (
    <div className="uav-legend" data-testid="uav-legend">
      {legend(ctl.arrows).map(([cap, label]) => (
        <span key={cap} className={`uav-key${ctl.held.includes(KEYCAP[cap]) ? ' down' : ''}`}><kbd>{cap}</kbd>{label}</span>
      ))}
      <span className={`uav-key-note${flying ? ' on' : ''}`}>{flying ? `KEYBOARD CONTROL ON · ${describe(ctl)}` : connected ? 'KEYBOARD CONTROL OFF – switch it on in the right panel' : 'NO AIRCRAFT – keys inactive'} · F1 = HOLD</span>
    </div>
  );

  return <AppFrame slots={slots} title="UAV Cockpit" icon={<IconDrone />} main={main} side={side} bottom={bottom} />;
}
