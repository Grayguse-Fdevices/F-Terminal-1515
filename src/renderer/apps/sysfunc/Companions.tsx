/** SysFunc › Companion devices: pair GrayGuse Terminal Lite / FT1515 phones by QR code, see who is online, remove. */
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import type { CompanionState } from '../../../core/ipcContract';

export function CompanionDevices({ active }: { active: boolean }) {
  const [st, setSt] = useState<CompanionState | null>(null);
  const [qr, setQr] = useState('');
  const killed = useUi((s) => s.comsKilled);
  const toast = useUi.getState().toast;
  useEffect(() => { if (active) void api.companion.state().then(setSt).catch(() => {}); }, [active]);
  useEffect(() => api.companion.onState((s) => { setSt(s); if (!s.pairing) setQr(''); }), []);
  const pair = async () => {
    try { const r = await api.companion.pair(); setSt(r.state); setQr(r.qr); }
    catch (e) { toast(`PAIRING: ${String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`, 'error'); }
  };
  const fmt = (t: number | null) => (t ? new Date(t).toLocaleString('en-AU', { hour12: false }) : '—');
  return (
    <div className="main-body" data-testid="companions">
      <h1>Companion devices</h1>
      <p>Phones running <b>GrayGuse Terminal Lite</b> (UAV, maps, images, office, medical sync) or <b>FT1515</b> (live terminal overview) connect to this terminal over the local network (WLAN or the phone's hotspot). Pair each phone once; the link is encrypted and pinned to this terminal.</p>
      <div className="row">
        <button className="btn sel" disabled={killed} onClick={() => void pair()} data-testid="comp-pair">PAIR A PHONE</button>
        <span className="small" data-testid="comp-listen">{st?.listening ? `LISTENING ON PORT ${st.port}` : 'NOT LISTENING'}{killed ? ' · COMS KILLED (F3)' : ''}</span>
      </div>
      {st?.pairing && (
        <div className="comp-pair" data-testid="comp-pairing">
          <div className="uav-qr" dangerouslySetInnerHTML={{ __html: qr }} />
          <div>
            <p>In the app: <b>Settings › Pair with terminal</b>, then scan this code. It works once and expires in 10 minutes.</p>
            <code className="small" data-testid="comp-pair-payload">{JSON.stringify(st.pairing)}</code>
          </div>
        </div>
      )}
      <h3>Paired devices</h3>
      <table className="kv wide" data-testid="comp-devices">
        <thead><tr><th>Device</th><th>App</th><th>Status</th><th>Paired</th><th>Last seen</th><th /></tr></thead>
        <tbody>
          {(st?.devices ?? []).map((d) => (
            <tr key={d.id}>
              <td>{d.name}</td><td>{d.app === 'ft1515' ? 'FT1515 (RETIRED – REMOVE)' : 'TERMINAL LITE'}</td>
              <td className={d.online ? 'c-green' : 'c-grey'}>{d.online ? 'ONLINE' : 'OFFLINE'}</td>
              <td>{fmt(d.addedAt)}</td><td>{fmt(d.lastSeen)}</td>
              <td><button className="btn dark" onClick={() => { if (window.confirm(`Remove ${d.name}? It must be paired again to reconnect.`)) void api.companion.remove(d.id); }} data-testid="comp-remove">REMOVE</button></td>
            </tr>
          ))}
          {!st?.devices.length && <tr><td colSpan={6} className="c-grey">No phones paired.</td></tr>}
        </tbody>
      </table>
      <p className="small">Medical logs sync only after the same user signs in on the phone with their password; logs stay encrypted with that user's encryption key on both devices. F3 disconnects all phones.</p>
    </div>
  );
}
