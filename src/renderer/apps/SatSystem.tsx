/**
 * SatSystem: live satellite information from the terminal's receivers.
 *  GNSS – every satellite the USB GPS receiver sees (constellation, PRN, elevation, azimuth, signal C/N0, used in
 *         fix), sky plot, fix mode, PDOP/HDOP/VDOP, UTC, position, speed and course.
 *  SDR  – optional RTL-SDR: aircraft (ADS-B), ships (AIS), weather-satellite pictures (Meteor-M) with pass times.
 */
import { useEffect, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconSatellite } from '../components/icons';
import { api } from '../api';
import { fileUrl, useUi } from '../store';
import { SkyTracker, type SatInfo, type SkyView } from '../../core/gnss';
import type { SatStatus } from '../../core/ipcContract';
import { forward as toMgrs } from 'mgrs';

type Tab = 'gnss' | 'adsb' | 'ais' | 'wxsat';
const SYS_COLOUR: Record<string, string> = { GPS: '#3fa9ff', GLONASS: '#ff5a5a', Galileo: '#ffd23f', BeiDou: '#b07cff', QZSS: '#3fe0a0', SBAS: '#aaaaaa', NavIC: '#ff9f40', Other: '#888' };
const fmtT = (ms: number) => new Date(ms).toLocaleTimeString('en-AU', { hour12: false, hour: '2-digit', minute: '2-digit' });
const gr = (lat: number, lon: number) => { try { return toMgrs([lon, lat], 5).replace(/^(\d+[A-Z])([A-Z]{2})(\d{5})(\d{5})$/, '$1 $2 $3 $4'); } catch { return '—'; } };
const R = 6371;
function distBrg(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const t = Math.PI / 180, dLat = (b.lat - a.lat) * t, dLon = (b.lon - a.lon) * t;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLon / 2) ** 2;
  const y = Math.sin(dLon) * Math.cos(b.lat * t), x = Math.cos(a.lat * t) * Math.sin(b.lat * t) - Math.sin(a.lat * t) * Math.cos(b.lat * t) * Math.cos(dLon);
  return { km: 2 * R * Math.asin(Math.sqrt(h)), brg: ((Math.atan2(y, x) / t) + 360) % 360 };
}

function SkyPlot({ sats }: { sats: SatInfo[] }) {
  const c = 150, r = 135;
  const pos = (el: number, az: number) => { const rr = r * (1 - el / 90), a = (az - 90) * Math.PI / 180; return [c + rr * Math.cos(a), c + rr * Math.sin(a)]; };
  return (
    <svg viewBox="0 0 300 300" className="skyplot" data-testid="skyplot">
      {[0, 30, 60].map((e) => <circle key={e} cx={c} cy={c} r={r * (1 - e / 90)} className="sky-ring" />)}
      <line x1={c} y1={c - r} x2={c} y2={c + r} className="sky-ring" /><line x1={c - r} y1={c} x2={c + r} y2={c} className="sky-ring" />
      {[['N', c, 10], ['E', 292, c + 4], ['S', c, 298], ['W', 8, c + 4]].map(([t, x, y]) => <text key={t as string} x={x as number} y={y as number} className="sky-label" textAnchor="middle">{t}</text>)}
      {sats.filter((s) => s.elevation !== null && s.azimuth !== null).map((s) => {
        const [x, y] = pos(s.elevation!, s.azimuth!);
        return (
          <g key={`${s.system}${s.prn}`}>
            <circle cx={x} cy={y} r={9} fill={s.used ? SYS_COLOUR[s.system] : 'none'} stroke={SYS_COLOUR[s.system]} strokeWidth={2} opacity={s.snr ? 1 : 0.45} />
            <text x={x} y={y + 3.5} textAnchor="middle" className="sky-prn">{s.prn}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function SatSystem({ slots, active }: AppProps) {
  const [tab, setTab] = useState<Tab>('gnss');
  const [st, setSt] = useState<SatStatus | null>(null);
  const toast = useUi((s) => s.toast);
  const refresh = () => void api.sat.status().then(setSt).catch(() => {});
  useEffect(() => {
    if (!active) return;
    refresh();
    const t = setInterval(refresh, 1500);
    const off = api.sat.onChanged(refresh);
    return () => { clearInterval(t); off(); };
  }, [active]);
  const act = async (p: Promise<{ ok: boolean; detail: string }>) => { const r = await p; toast(r.detail, r.ok ? 'info' : 'warn', 5000); refresh(); };

  const g = st?.gnss ?? null;
  const v: SkyView | null = g?.view ?? null;
  const me = v && v.lat !== null && v.lon !== null ? { lat: v.lat, lon: v.lon } : null;
  const sdr = st?.sdr;
  const counts = v ? SkyTracker.counts(v) : {};

  const gnssMain = (
    <div className="main-body" data-testid="sat-gnss">
      <h1><IconSatellite />GNSS satellites</h1>
      {!g?.connected && !v?.sats.length
        ? <p className="tag amber" data-testid="sat-no-gps">NO GNSS RECEIVER – PLUG THE USB GPS RECEIVER INTO THE HUB</p>
        : (
          <div className="sat-grid">
            <SkyPlot sats={v?.sats ?? []} />
            <div>
              <div className="sys-grid" data-testid="sat-fix">
                <span>Receiver</span><b>{v?.receiver ?? 'USB GNSS'}{g?.device ? ` · ${g.device}` : ''}</b>
                <span>Fix</span><b className={v?.fixMode === '3D' ? 'c-green' : v?.fixMode === '2D' ? '' : 'c-red'}>{v?.fixMode === 'none' || !v ? 'NO FIX' : `${v.fixMode} FIX`}</b>
                <span>Satellites</span><b data-testid="sat-count">{v?.sats.filter((s) => s.used).length ?? 0} used / {v?.sats.length ?? 0} in view</b>
                <span>PDOP · HDOP · VDOP</span><b>{v?.pdop ?? '—'} · {v?.hdop ?? '—'} · {v?.vdop ?? '—'}</b>
                <span>UTC</span><b>{v?.utc?.replace('T', ' ').replace('Z', ' Z') ?? '—'}</b>
                <span>Position</span><b>{me ? `${gr(me.lat, me.lon)} · ${me.lat.toFixed(5)}, ${me.lon.toFixed(5)}` : '—'}</b>
                <span>Altitude</span><b>{v?.altM !== null && v?.altM !== undefined ? `${Math.round(v.altM)} m AMSL` : '—'}</b>
                <span>Speed · course</span><b>{v?.speedKn !== null && v?.speedKn !== undefined ? `${v.speedKn.toFixed(1)} kn · ${v.courseDeg !== null ? Math.round(v.courseDeg) + '°T' : '—'}` : '—'}</b>
              </div>
              <div className="sat-legend">{Object.entries(counts).map(([k, c]) => <span key={k}><i style={{ background: SYS_COLOUR[k] }} />{k} {c.used}/{c.inView}</span>)}</div>
            </div>
          </div>
        )}
      {!!v?.sats.length && (
        <table className="sat-table" data-testid="sat-table"><thead><tr><th>System</th><th>PRN</th><th>Elev</th><th>Azim</th><th>Signal (dB-Hz)</th><th>Used</th></tr></thead>
          <tbody>{v.sats.map((s) => (
            <tr key={`${s.system}${s.prn}`}><td><i className="sat-dot" style={{ background: SYS_COLOUR[s.system] }} />{s.system}</td><td>{s.prn}</td><td>{s.elevation ?? '—'}°</td><td>{s.azimuth ?? '—'}°</td>
              <td><span className="snr-bar"><span style={{ width: `${Math.min(100, ((s.snr ?? 0) / 50) * 100)}%` }} className={(s.snr ?? 0) >= 35 ? 'good' : (s.snr ?? 0) >= 25 ? 'fair' : 'poor'} /></span> {s.snr ?? '—'}</td>
              <td>{s.used ? '●' : ''}</td></tr>))}</tbody></table>
      )}
    </div>
  );

  const noSdr = !sdr || sdr.dongle === 'absent';
  const sdrHead = (mode: 'adsb' | 'ais' | 'wxsat', title: string) => (
    <>
      <h1><IconSatellite />{title}</h1>
      {noSdr && <p className="tag amber" data-testid="sdr-absent">OPTIONAL RTL-SDR NOT CONNECTED – GNSS STILL WORKS WITHOUT IT</p>}
      {sdr && !sdr.tools[mode] && <p className="tag amber" data-testid={`sdr-missing-${mode}`}>DECODER NOT INSTALLED – SEE TECHNICIAN</p>}
      <div className="row">
        {sdr?.running && sdr.mode === mode
          ? <button className="btn" onClick={() => void act(api.sat.sdrStop())} data-testid="sdr-stop">STOP</button>
          : <button className="btn sel" disabled={!sdr?.tools[mode] || noSdr} onClick={() => void act(api.sat.sdrStart(mode))} data-testid={`sdr-start-${mode}`}>{mode === 'wxsat' ? 'RECORD NOW' : 'START RECEIVING'}</button>}
        <span className={sdr?.running ? 'c-green' : 'c-grey'} data-testid="sdr-detail">{sdr?.detail}</span>
      </div>
    </>
  );
  const fromMe = (lat: number | null, lon: number | null) => (me && lat !== null && lon !== null ? (() => { const d = distBrg(me, { lat, lon }); return `${d.km.toFixed(1)} km · ${Math.round(d.brg)}°`; })() : '—');

  const adsbMain = (
    <div className="main-body" data-testid="sat-adsb">
      {sdrHead('adsb', 'Aircraft (ADS-B 1090 MHz)')}
      <table className="sat-table"><thead><tr><th>ICAO</th><th>Flight</th><th>Altitude</th><th>Speed</th><th>Track</th><th>Range · bearing</th><th>Seen</th></tr></thead>
        <tbody data-testid="adsb-list">{(sdr?.aircraft ?? []).map((a) => <tr key={a.hex}><td>{a.hex.toUpperCase()}</td><td>{a.flight ?? '—'}</td><td>{a.altFt !== null ? `${a.altFt} ft` : '—'}</td><td>{a.speedKt !== null ? `${Math.round(a.speedKt)} kt` : '—'}</td><td>{a.track !== null ? `${Math.round(a.track)}°` : '—'}</td><td>{fromMe(a.lat, a.lon)}</td><td>{fmtT(a.seenAt)}</td></tr>)}
          {!sdr?.aircraft.length && <tr><td colSpan={7} className="c-grey">No aircraft received.</td></tr>}</tbody></table>
    </div>
  );
  const aisMain = (
    <div className="main-body" data-testid="sat-ais">
      {sdrHead('ais', 'Ships (AIS 162 MHz)')}
      <table className="sat-table"><thead><tr><th>MMSI</th><th>Name</th><th>Speed</th><th>Course</th><th>Range · bearing</th><th>Seen</th></tr></thead>
        <tbody data-testid="ais-list">{(sdr?.ships ?? []).map((s) => <tr key={s.mmsi}><td>{s.mmsi}</td><td>{s.name ?? '—'}</td><td>{s.speedKn !== null ? `${s.speedKn.toFixed(1)} kn` : '—'}</td><td>{s.course !== null ? `${Math.round(s.course)}°` : '—'}</td><td>{fromMe(s.lat, s.lon)}</td><td>{fmtT(s.seenAt)}</td></tr>)}
          {!sdr?.ships.length && <tr><td colSpan={6} className="c-grey">No ships received.</td></tr>}</tbody></table>
    </div>
  );
  const wxMain = (
    <div className="main-body" data-testid="sat-wxsat">
      {sdrHead('wxsat', 'Weather satellites (Meteor-M, 137.9 MHz)')}
      <h3>Next passes {me ? '' : '(needs a GNSS position)'}</h3>
      <table className="sat-table"><thead><tr><th>Satellite</th><th>Rise</th><th>Set</th><th>Max elevation</th><th>Rise → set azimuth</th></tr></thead>
        <tbody data-testid="pass-list">{(sdr?.passes ?? []).map((p) => <tr key={`${p.name}${p.aos}`}><td>{p.name}</td><td>{fmtT(p.aos)}</td><td>{fmtT(p.los)}</td><td>{p.maxElevation}°</td><td>{Math.round(p.aosAzimuth)}° → {Math.round(p.losAzimuth)}°</td></tr>)}
          {!sdr?.passes.length && <tr><td colSpan={5} className="c-grey">{sdr?.tleAge === null ? 'No orbit data – UPDATE ORBIT DATA while online.' : 'No passes in the next 24 hours.'}</td></tr>}</tbody></table>
      <h3>Received pictures</h3>
      <div className="sat-images" data-testid="wx-images">{(sdr?.images ?? []).slice(0, 12).map((i) => <figure key={i.path}><img src={fileUrl(i.path)} alt="" /><figcaption>{i.name}</figcaption></figure>)}
        {!sdr?.images.length && <p className="c-grey">No pictures yet. Pictures are saved in GRAYGUSE PC › photos › satellite.</p>}</div>
    </div>
  );

  const sections: Array<[Tab, string]> = [['gnss', 'GNSS satellites'], ['adsb', 'Aircraft (SDR)'], ['ais', 'Ships (SDR)'], ['wxsat', 'Weather satellites (SDR)']];
  return (
    <AppFrame slots={slots} title="SatSystem" icon={<IconSatellite />}
      main={tab === 'gnss' ? gnssMain : tab === 'adsb' ? adsbMain : tab === 'ais' ? aisMain : wxMain}
      side={<>
        <h3>Receivers</h3>
        <div className="conn-list">{sections.map(([id, l]) => <button key={id} className={`btn dark${tab === id ? ' sel' : ''}`} onClick={() => setTab(id)} data-testid={`sat-tab-${id}`}>{l}</button>)}</div>
        <p className="small">GNSS: {g?.connected ? `CONNECTED${g.device ? ` (${g.device})` : ''}` : 'NOT CONNECTED'}<br />
          RTL-SDR (optional): {sdr?.dongle === 'present' ? 'CONNECTED' : sdr?.dongle === 'absent' ? 'NOT CONNECTED' : 'UNKNOWN'}</p>
        {tab === 'wxsat' && <>
          <button className="btn" onClick={() => void act(api.sat.tleUpdate())} data-testid="tle-update">UPDATE ORBIT DATA (ONLINE)</button>
          {sdr?.scheduled
            ? <p className="small c-green" data-testid="pass-scheduled">RECORDING {sdr.scheduled.name} AT {fmtT(sdr.scheduled.aos)}</p>
            : <button className="btn" disabled={!sdr?.tools.wxsat || noSdr} onClick={() => void act(api.sat.schedulePass())} data-testid="pass-schedule">RECORD NEXT PASS</button>}
          <p className="small">Orbit data {sdr?.tleAge === null || sdr?.tleAge === undefined ? 'missing' : `${Math.round(sdr.tleAge / 86_400_000)} days old (update weekly)`}.</p>
        </>}
      </>}
      bottom={<div>Receive only – SatSystem never transmits. GNSS needs open sky; the RTL-SDR is an optional peripheral.</div>}
    />
  );
}
