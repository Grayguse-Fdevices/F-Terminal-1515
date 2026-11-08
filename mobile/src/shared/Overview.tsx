/**
 * Terminal overview inside GrayGuse Terminal Lite (was the separate FT1515 app): weather and position, coms (radio
 * type, channel and transcriptions – no audio), messages, terminal status and the phones connected right now.
 * Live-fed by the terminal to every signed-in phone. Opened from TERMINAL ONLINE in the status bar.
 */
import type { Overview } from '@core/companion/protocol';
import { forward as toMgrs } from 'mgrs';

const p2 = (n: number) => String(n).padStart(2, '0');
const hhmm = (t: number) => { const d = new Date(t); return `${p2(d.getHours())}${p2(d.getMinutes())}`; };
const age = (t: number) => { const m = Math.round((Date.now() - t) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function OverviewView({ o }: { o: Overview }) {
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
      <section className="card" data-testid="ov-phones">
        <h3>Connected phones</h3>
        <ul className="list">{(o.phones ?? []).map((ph, i) => <li key={i}><b>{ph.name}</b> · {ph.user ? `User ${ph.user}` : 'not signed in'}{ph.you ? ' (this phone)' : ''}</li>)}
          {!(o.phones ?? []).length && <li className="c-grey">—</li>}</ul>
      </section>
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

