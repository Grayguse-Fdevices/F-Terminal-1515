/**
 * FT1515 – live overview of the GrayGuse F-TERMINAL 1515: weather and position, coms (radio type, channel and
 * transcriptions – no audio is played), messages and terminal status. Connectivity only: no user data.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CompanionLink } from '../shared/companion';
import { files, scanQr, device } from '../shared/platform';
import { FunctionBar, NightFilter, Overlays, Panels, StatusBar, errText, toast, ui, useUi } from '../shared/Shell';
import type { Overview } from '@core/companion/protocol';
import { forward as toMgrs } from 'mgrs';

const link = new CompanionLink('ft1515', 'FT1515');
const p2 = (n: number) => String(n).padStart(2, '0');
const hhmm = (t: number) => { const d = new Date(t); return `${p2(d.getHours())}${p2(d.getMinutes())}`; };
const age = (t: number) => { const m = Math.round((Date.now() - t) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

function useLink() {
  return useSyncExternalStore((f) => link.onChange(f), () => link.status + (link.overview?.at ?? 0), () => '');
}

function OverviewView({ o }: { o: Overview }) {
  const w = o.weather;
  const pos = w ? (() => { try { return toMgrs([w.lon, w.lat], 4); } catch { return ''; } })() : '';
  return (
    <div className="pad ov" data-testid="ft-overview">
      <div className="ov-grid">
        <section className="card">
          <h3>Weather {w && <span className={w.source === 'live' ? 'c-green' : 'c-red'}>{w.source === 'live' ? 'CURRENT' : 'CACHED'}</span>}</h3>
          {w ? (
            <table className="kv"><tbody>
              <tr><th>Temp</th><td data-testid="ft-temp">{w.tempC ?? '--'} °C</td></tr>
              <tr><th>Wind</th><td>{w.windDir != null ? COMPASS[Math.round(w.windDir / 22.5) % 16] : '--'} {w.windKmh ?? '--'} km/h (gust {w.gustKmh ?? '--'})</td></tr>
              <tr><th>Pressure</th><td>{w.pressureHpa ?? '--'} hPa</td></tr>
              <tr><th>Humidity</th><td>{w.humidity ?? '--'} %</td></tr>
              <tr><th>For</th><td>{pos || `${w.lat.toFixed(3)}, ${w.lon.toFixed(3)}`}</td></tr>
              <tr><th>Fetched</th><td>{age(w.fetchedAt)}</td></tr>
            </tbody></table>
          ) : <p className="c-grey">No weather on the terminal yet (Maps › Weather).</p>}
        </section>
        <section className="card">
          <h3>Position</h3>
          {o.gps ? <table className="kv"><tbody><tr><th>GR</th><td>{o.gps.mgrs}</td></tr><tr><th>Lat/Long</th><td>{o.gps.lat.toFixed(5)}, {o.gps.lon.toFixed(5)}</td></tr></tbody></table>
            : <p className="c-grey">NO GPS RECEIVER ON THE TERMINAL</p>}
          <h3>Terminal</h3>
          <table className="kv"><tbody>
            <tr><th>Status</th><td>{o.comsKilled ? <span className="c-red">ISOLATED (F3)</span> : o.signedIn ? 'SIGNED IN' : 'SIGNED OUT'}</td></tr>
            <tr><th>Battery</th><td>{o.battery ? `${o.battery.percent} %${o.battery.charging ? ' AC' : ''}` : '--'}</td></tr>
            <tr><th>UAV</th><td>{o.uav?.connected ? o.uav.aircraft ?? 'CONNECTED' : 'NOT CONNECTED'}</td></tr>
          </tbody></table>
        </section>
        <section className="card">
          <h3>Coms</h3>
          {o.coms ? <table className="kv"><tbody>
            <tr><th>Radio</th><td data-testid="ft-radio">{o.coms.band} · {o.coms.radio === 'usb' ? (o.coms.live ? 'USB RADIO LIVE' : 'USB RADIO OFF') : 'SIMULATED'}</td></tr>
            <tr><th>Channel</th><td data-testid="ft-channel">{o.coms.channel}</td></tr>
            <tr><th>PTT</th><td className={o.coms.ptt !== 'idle' ? 'c-red' : ''}>{o.coms.ptt === 'idle' ? 'IDLE' : 'TRANSMITTING'}</td></tr>
          </tbody></table> : <p className="c-grey">No channel selected on the terminal.</p>}
          <p className="small">No audio is played on this phone – transcriptions only.</p>
        </section>
      </div>
      <div className="ov-grid two">
        <section className="card">
          <h3>Radio transcriptions</h3>
          <ul className="list" data-testid="ft-transcripts">
            {[...o.transcripts].reverse().map((t, i) => <li key={i}><span className={t.dir === 'RX' ? 'c-green' : 'c-red'}>{hhmm(t.at)} {t.dir} {t.band} {t.channel}</span> {t.text || <i className="c-grey">(no speech recognised)</i>}</li>)}
            {!o.transcripts.length && <li className="c-grey">Nothing received yet.</li>}
          </ul>
        </section>
        <section className="card">
          <h3>Messages</h3>
          <ul className="list" data-testid="ft-messages">
            {[...o.messages].reverse().map((m, i) => <li key={i}><b>{hhmm(m.at)} MSG - {m.kind}: {m.from}</b>{m.preview && <div className="small">{m.preview}</div>}</li>)}
            {!o.messages.length && <li className="c-grey">No messages.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function App() {
  useLink();
  const night = useUi((s) => s.night);
  const isolated = useUi((s) => s.isolated);
  const [side, setSide] = useState(false);
  const seen = useRef(0);
  useEffect(() => { void link.load(); void device.keepAwake(true); }, []);
  // New messages on the terminal → MSG notice here too.
  useEffect(() => link.onChange(() => {
    const msgs = link.overview?.messages ?? [];
    const fresh = msgs.filter((m) => m.at > seen.current);
    if (seen.current && fresh.length) for (const m of fresh.slice(-2)) toast(`${m.kind}: ${m.from}`, 'msg', 8000);
    if (msgs.length) seen.current = Math.max(seen.current || Date.now() - 1, ...msgs.map((m) => m.at));
  }), []);
  const pair = async () => {
    const code = await scanQr();
    if (!code) return;
    try { await link.pair(code); toast('PAIRED WITH TERMINAL', 'info'); } catch (e) { toast(`PAIRING FAILED: ${errText(e)}`, 'warn', 6000); }
  };
  const o = link.overview;
  const main = link.status === 'unpaired' ? (
    <div className="pad center" data-testid="ft-unpaired">
      <h1>FT1515</h1>
      <p>Live overview of your GrayGuse F-TERMINAL 1515.</p>
      <p className="small">On the terminal: SysFunc Admin › Companion devices › PAIR A PHONE. Phone and terminal must be on the same network (WLAN or this phone's hotspot).</p>
      <button className="btn red" onClick={() => void pair()} data-testid="ft-pair">PAIR WITH TERMINAL</button>
    </div>
  ) : o ? <OverviewView o={o} /> : <div className="pad"><h2>{link.status === 'isolated' ? 'ISOLATED – LINK OFF' : link.status === 'connecting' ? 'CONNECTING…' : 'TERMINAL OFFLINE'}</h2><p className="small">Retrying every 15 s while the terminal is out of reach.</p></div>;
  const sidePanel = (
    <>
      <h3>Terminal</h3>
      <p>{link.paired?.terminal ?? 'Not paired'}</p>
      {link.paired && <p className="small">{link.paired.host}:{link.paired.port}</p>}
      <div className="row"><button className="btn" onClick={() => void pair()}>RE-PAIR</button>
        {link.paired && <button className="btn" onClick={() => { if (window.confirm('Forget this terminal?')) void link.forget(); }}>FORGET</button>}</div>
      <h3>Zeroise</h3>
      <button className="btn" onClick={() => void device.requestLockPermission()}>ALLOW SCREEN LOCK</button>
      <h3>About</h3>
      <p className="small">FT1515 shows what the terminal shows. It has no access to user data, medical logs or radio audio.</p>
    </>
  );
  const fn = useMemo(() => [
    { id: 'quiet', key: 'F1', label: 'QUIET', onPress: () => ui.set({ quiet: true }) },
    { id: 'night', key: 'F2', label: 'NIGHT', on: night, onPress: () => ui.set({ night: !night }) },
    { id: 'isolate', key: 'F3', label: isolated ? 'RESTORE' : 'ISOLATE', on: isolated, onPress: () => { const v = !isolated; ui.set({ isolated: v }); link.setIsolated(v); toast(v ? 'LINK TO TERMINAL CUT' : 'LINK RESTORED', v ? 'warn' : 'info'); } },
    { id: 'zeroise', label: 'ZEROISE', zero: true, onPress: () => void (async () => { await link.forget(); await files.wipeAll(); const r = await device.lockAndExit(); toast(`ZEROISED · ${r.detail}`, 'warn'); })() },
  ], [night, isolated]);
  return (
    <>
      <NightFilter />
      <div className={`gg${night ? ' night' : ''}`}>
        <StatusBar link={link.status} user={null} />
        <Panels main={main} side={sidePanel} sideOpen={side} onToggle={() => setSide(!side)} />
        <FunctionBar buttons={fn} />
      </div>
      <Overlays />
    </>
  );
}
