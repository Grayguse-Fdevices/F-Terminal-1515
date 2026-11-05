/**
 * Lite › UAV Cockpit (DJI via the phone). The DJI camera picture is drawn by the native DJI module underneath
 * the app; the GrayGuse cockpit display is drawn over it. The DJI controller's sticks fly the aircraft; big touch
 * buttons cover take-off/land/RTH/hold, camera (visible/IR), payload drop and photo/record.
 * BRIDGE: "LINK TO TERMINAL" lets the F-TERMINAL 1515 fly through this phone with its keyboard (WASD …):
 * stick commands from the terminal become DJI virtual-stick commands; telemetry and video go back.
 * Safety: no stick message from the terminal for 500 ms → the aircraft hovers; the DJI controller always wins.
 */
import { useEffect, useRef, useState } from 'react';
import { dji, isNative, openLink, scanQr, storage, type DjiTelemetry, type LinkSocket } from '../shared/platform';
import { errText, toast } from '../shared/Shell';
import { STICK_TIMEOUT_MS, type Pairing, type TerminalMsg } from '@core/uav/protocol';
import { fmtUav, uavAlt, uavLabels, uavSpeed, uavVs, type UavUnits } from '@core/uavUnits';

type Cam = 'visible' | 'ir';

export function useUav(active: boolean) {
  const [conn, setConn] = useState<{ connected: boolean; model: string | null; irCamera: boolean; detail: string }>({ connected: false, model: null, irCamera: false, detail: isNative ? 'STARTING DJI…' : 'PREVIEW – DJI NEEDS THE ANDROID APP' });
  const [t, setT] = useState<Partial<DjiTelemetry>>({});
  const [cam, setCam] = useState<Cam>('visible');
  const [units, setUnits] = useState<UavUnits>('aviation');
  const [bridge, setBridge] = useState<'off' | 'connecting' | 'on'>('off');
  const [dropArmed, setDropArmed] = useState(0);
  const sock = useRef<LinkSocket | null>(null);
  const lastStick = useRef(0);
  const camRef = useRef(cam); camRef.current = cam;
  const tRef = useRef(t); tRef.current = t;

  useEffect(() => { void storage.get('uav-units').then((u) => { if (u === 'metric') setUnits('metric'); }); }, []);
  useEffect(() => {
    if (!dji) return;
    const subs = [dji.addListener('telemetry', (x) => setT(x)), dji.addListener('connection', (s) => setConn((c) => ({ ...c, connected: s.connected, model: s.model })))];
    void dji.init().then(async (r) => { const s = await dji!.status(); setConn({ ...s, detail: r.registered ? s.detail : r.detail }); }).catch((e) => setConn((c) => ({ ...c, detail: errText(e) })));
    return () => { for (const p of subs) void p.then((h) => h.remove()); };
  }, []);
  // The DJI picture is shown under the app only while the cockpit is on screen.
  useEffect(() => {
    document.documentElement.classList.toggle('video-under', active && !!dji && conn.connected);
    if (dji && conn.connected) void dji.showVideo({ visible: active, source: cam });
  }, [active, conn.connected, cam]);

  const command = async (cmd: 'takeoff' | 'land' | 'rth' | 'hold' | 'photo' | 'record-start' | 'record-stop' | 'drop', ask?: string) => {
    if (!dji) { toast('DJI NOT AVAILABLE IN PREVIEW', 'warn'); return; }
    if (ask && !window.confirm(ask)) return;
    try { const r = await dji.command({ cmd }); toast(`${cmd.toUpperCase()}: ${r.detail}`, r.ok ? 'info' : 'warn'); } catch (e) { toast(`${cmd.toUpperCase()}: ${errText(e)}`, 'warn'); }
  };
  const switchCam = () => { const c: Cam = cam === 'visible' ? 'ir' : 'visible'; setCam(c); if (c === 'ir' && !conn.irCamera) toast('IR: SHOWING THE THERMAL MOD FEED IF FITTED', 'info'); };
  const drop = () => { if (Date.now() < dropArmed) { setDropArmed(0); void command('drop'); } else { setDropArmed(Date.now() + 2000); toast('DROP ARMED – PRESS AGAIN WITHIN 2 s', 'warn', 2000); } };

  // ---- bridge to the terminal
  const startBridge = async () => {
    const code = await scanQr(); if (!code) return;
    let p: Pairing; try { p = JSON.parse(code) as Pairing; } catch { toast('NOT A UAV PAIRING CODE', 'warn'); return; }
    if (p.app !== 'grayguse-uav') { toast('NOT A UAV PAIRING CODE – USE UAV COCKPIT › CONNECT UAV ON THE TERMINAL', 'warn', 6000); return; }
    setBridge('connecting');
    try {
      let s: LinkSocket | null = null;
      for (const h of p.hosts?.length ? p.hosts : [p.host]) { try { s = await openLink(h, p.port, p.fp, onTerminal, () => stopBridge('TERMINAL LINK CLOSED')); break; } catch { /* next */ } }
      if (!s) throw new Error('CANNOT REACH TERMINAL');
      sock.current = s;
      s.send(JSON.stringify({ t: 'auth', token: p.token, v: 1, bridge: isNative ? 'GrayGuse Lite' : 'GrayGuse Lite (PREVIEW)' }));
      s.send(JSON.stringify({ t: 'aircraft', model: conn.model ?? 'NO AIRCRAFT', irCamera: conn.irCamera, payloadDrop: true, simulated: !isNative }));
      if (dji) await dji.virtualStick({ enable: true }).catch(() => {});
      setBridge('on'); toast('BRIDGE ON – THE TERMINAL CAN FLY THIS AIRCRAFT', 'warn', 5000);
    } catch (e) { setBridge('off'); toast(`BRIDGE: ${errText(e)}`, 'warn'); }
  };
  const stopBridge = (why?: string) => {
    sock.current?.close(); sock.current = null; setBridge('off');
    if (dji) { void dji.stick({ pitch: 0, roll: 0, yaw: 0, throttle: 0 }); void dji.virtualStick({ enable: false }); }
    if (why) toast(`BRIDGE OFF: ${why}`, 'warn');
  };
  function onTerminal(text: string) {
    let m: TerminalMsg; try { m = JSON.parse(text) as TerminalMsg; } catch { return; }
    if (!dji) return;
    if (m.t === 'stick') { lastStick.current = Date.now(); void dji.stick(m); }
    else if (m.t === 'gimbal') void dji.gimbal(m);
    else if (m.t === 'camera') setCam(m.source);
    else if (m.t === 'drop') void dji.command({ cmd: 'drop' });
    else if (m.t === 'cmd') void dji.command({ cmd: m.cmd });
  }
  // Telemetry 5 Hz + video ~4 fps to the terminal; hover if the terminal goes quiet.
  useEffect(() => {
    if (bridge !== 'on') return;
    const tick = setInterval(() => {
      const s = sock.current; if (!s) return;
      s.send(JSON.stringify({ t: 'telemetry', d: { ...tRef.current, armed: tRef.current.flying ?? null } }));
      if (dji && Date.now() - lastStick.current > STICK_TIMEOUT_MS) void dji.stick({ pitch: 0, roll: 0, yaw: 0, throttle: 0 });
    }, 200);
    const vid = setInterval(() => { if (dji && sock.current) void dji.frame({ maxWidth: 640 }).then((f) => { if (f.jpeg) sock.current?.send(JSON.stringify({ t: 'frame', source: f.source, jpeg: f.jpeg })); }).catch(() => {}); }, 250);
    return () => { clearInterval(tick); clearInterval(vid); };
  }, [bridge]);

  const L = uavLabels(units);
  const n = (v: number | null | undefined, f: (x: number, u: UavUnits) => number, d = 0) => fmtUav(v == null ? null : f(v, units), d);
  const main = (
    <div className={`luav${conn.connected ? ' live' : ''}`} data-testid="luav">
      {!conn.connected && <div className="luav-none"><b>NO VIDEO FEED</b><span>{conn.detail}</span></div>}
      <div className="luav-hud">
        <div className="hud-l"><small>GS {L.speed}</small><b data-testid="luav-gs">{n(t.hSpeedMs, uavSpeed)}</b><small>BAT {fmtUav(t.batteryPct)} %</small></div>
        <div className="hud-c"><small>HDG</small><b>{fmtUav(t.headingDeg)}°</b><small>{cam === 'ir' ? 'IR' : 'VIS'} · {t.mode ?? '---'}{bridge === 'on' ? ' · TERMINAL BRIDGE' : ''}</small></div>
        <div className="hud-r"><small>ALT {L.alt}</small><b data-testid="luav-alt">{n(t.altM, uavAlt)}</b><small>VS {n(t.vSpeedMs, uavVs, units === 'metric' ? 1 : 0)} {L.vs}</small></div>
      </div>
      <div className="luav-btns">
        <button className="btn dark" onClick={() => void command('takeoff', 'TAKE OFF now? Check the area is clear.')}>TAKE OFF</button>
        <button className="btn dark" onClick={() => void command('hold')}>HOLD</button>
        <button className="btn dark" onClick={() => void command('rth')}>RTH</button>
        <button className="btn dark" onClick={() => void command('land', 'LAND now?')}>LAND</button>
        <button className={`btn ${cam === 'ir' ? 'red' : 'dark'}`} onClick={switchCam} data-testid="luav-ir">{cam === 'ir' ? 'IR' : 'VIS'}</button>
        <button className={`btn ${dropArmed > Date.now() ? 'red' : 'dark'}`} onClick={drop} data-testid="luav-drop">DROP ×2</button>
      </div>
    </div>
  );
  const side = (
    <>
      <h3>Aircraft</h3>
      <table className="kv"><tbody>
        <tr><th>DJI</th><td data-testid="luav-dji">{conn.connected ? conn.model : 'NOT CONNECTED'}</td></tr>
        <tr><th>GNSS</th><td>{fmtUav(t.gpsSats)}</td></tr><tr><th>Link</th><td>{fmtUav(t.linkQuality)} %</td></tr>
        <tr><th>Time left</th><td>{t.flightTimeLeftS == null ? '---' : `${Math.floor(t.flightTimeLeftS / 60)} min`}</td></tr>
      </tbody></table>
      <div className="row"><button className="btn" onClick={() => void command('photo')}>PHOTO</button><button className="btn" onClick={() => void command('record-start')}>REC</button><button className="btn" onClick={() => void command('record-stop')}>STOP</button></div>
      <h3>Units</h3>
      <div className="row">{(['aviation', 'metric'] as UavUnits[]).map((u) => <button key={u} className={`btn ${units === u ? 'red' : ''}`} onClick={() => { setUnits(u); void storage.set('uav-units', u); }}>{u === 'aviation' ? 'AVIATION' : 'METRIC'}</button>)}</div>
      <h3>Terminal bridge</h3>
      {bridge === 'off'
        ? <button className="btn red" onClick={() => void startBridge()} data-testid="luav-bridge">LINK TO TERMINAL</button>
        : <button className="btn dark" onClick={() => stopBridge()} data-testid="luav-bridge-off">{bridge === 'connecting' ? 'CONNECTING…' : 'UNLINK TERMINAL'}</button>}
      <p className="small">On the terminal: UAV Cockpit › CONNECT UAV, then scan its code here. The terminal then flies with W A S D, arrows, Q/E speed, G camera, R IR, T drop.</p>
    </>
  );
  return { main, side, bridge };
}
