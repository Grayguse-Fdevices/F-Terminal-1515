/** UAV Cockpit (beta): layout and integration points only. No aircraft is connected and no commands are sent. Aviation units: kt, ft, hPa. */
import { useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconDrone } from '../components/icons';

const NA = '---';

function Hud() {
  return (
    <svg className="hud" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet" aria-label="Flight display (no telemetry)">
      <g stroke="currentColor" fill="none" strokeWidth="3">
        <line x1="380" y1="280" x2="460" y2="280" /><line x1="540" y1="280" x2="620" y2="280" /><circle cx="500" cy="280" r="8" />
        {[-20, -10, 10, 20].map((p) => <line key={p} x1="450" x2="550" y1={280 - p * 6} y2={280 - p * 6} strokeDasharray={p < 0 ? '10 8' : undefined} opacity="0.6" />)}
        <path d="M380 70 A170 170 0 0 1 620 70" opacity="0.6" />
        <rect x="40" y="130" width="130" height="300" /><rect x="830" y="130" width="130" height="300" />
        <rect x="380" y="490" width="240" height="50" />
      </g>
      <g fill="currentColor" fontFamily="GG Sans, monospace" fontWeight="700" fontSize="28" textAnchor="middle">
        <text x="105" y="120">GS kt</text><text x="105" y="292">{NA}</text><text x="105" y="470">IAS {NA}</text>
        <text x="895" y="120">ALT ft</text><text x="895" y="292">{NA}</text><text x="895" y="470">VS {NA} fpm</text>
        <text x="500" y="525">HDG {NA}°</text>
        <text x="500" y="60" fontSize="24">ROLL {NA}° · PITCH {NA}°</text>
      </g>
    </svg>
  );
}

export function Uav({ slots }: AppProps) {
  const [connected, setConnected] = useState(false);
  const rows: Array<[string, string]> = [
    ['LINK', 'NOT CONNECTED'], ['WARNING', 'PLACEHOLDER INFO'], ['Aircraft', NA], ['Flight mode', NA], ['Armed', NA], ['Battery', NA], ['Flight time left', NA],
    ['GNSS sats / fix', NA], ['Altitude (AMSL)', `${NA} ft`], ['Ground speed', `${NA} kt`], ['QNH', `${NA} hPa`], ['Home distance', NA], ['Home bearing', NA], ['RSSI / link quality', NA], ['Video link', NA],
  ];
  return (
    <AppFrame slots={slots} title="UAV Cockpit" icon={<IconDrone />}
      main={
        <div className="uav-main" data-testid="app-uav">
          <div className="uav-feed"><span>NO VIDEO FEED</span><small>No UAV hardware in the beta – nothing is displayed or controlled.</small></div>
          <Hud />
          <span className="tag amber uav-tag">PLACEHOLDER DISPLAY – NO TELEMETRY</span>
        </div>
      }
      side={connected ? (
        <><h3>Drone status</h3>
          <table className="kv" data-testid="uav-status"><tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}:</th><td className={k === 'LINK' || k === 'WARNING' ? 'c-red' : undefined}>{v}</td></tr>)}</tbody></table>
          <button className="btn dark" style={{ marginTop: '1rem' }} onClick={() => setConnected(false)} data-testid="uav-disconnect">DISCONNECT</button></>
      ) : (
        <div className="uav-connect"><button className="btn sel" onClick={() => setConnected(true)} data-testid="uav-connect">CONNECT UAV</button></div>
      )}
      bottom={
        <div className="uav-controls">
          {['ARM', 'TAKE OFF', 'HOLD', 'RTH', 'LAND', 'GIMBAL ▲', 'GIMBAL ▼', 'ZOOM +', 'ZOOM −', 'PHOTO', 'RECORD'].map((c) => <button key={c} className="btn dark" disabled>{c}</button>)}
          <span className="c-red">CONTROLS DISABLED – NO UAV CONNECTED. F1 QUIET WILL REQUEST POSITION HOLD WHEN HARDWARE IS INTEGRATED.</span>
        </div>
      }
    />
  );
}
