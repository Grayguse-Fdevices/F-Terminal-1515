/**
 * Coms – Milestone 1 subset: simulated UHF/VHF/HF channel selection and PTT (F4 or on-screen),
 * plus placeholder pages for the other connectivity types. NOTHING IS TRANSMITTED.
 */
import { useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconRadio } from '../components/icons';
import { useUi } from '../store';
import { api } from '../api';
import { pttDown, pttUp } from '../fkeyDispatch';
import type { RadioBand } from '../../hal/interfaces';

type Conn = 'radio' | 'wifi' | 'cellular' | 'ethernet' | 'bluetooth' | 'signal';
const CONNS: Array<[Conn, string]> = [['radio', 'Radio UHF/VHF/HF'], ['wifi', 'Wi-Fi'], ['cellular', 'Cellular'], ['ethernet', 'Ethernet'], ['bluetooth', 'Bluetooth'], ['signal', 'Signal messaging']];
const BANDS: RadioBand[] = ['UHF', 'VHF', 'HF'];
const MAX_CH: Record<RadioBand, number> = { UHF: 80, VHF: 99, HF: 99 };

export function Coms({ slots }: AppProps) {
  const [conn, setConn] = useState<Conn>('radio');
  const [band, setBand] = useState<RadioBand>('UHF');
  const [channel, setChannel] = useState(11);
  const [wifiPw, setWifiPw] = useState('');
  const coms = useUi((s) => s.coms);
  const ptt = useUi((s) => s.ptt);
  const killed = useUi((s) => s.comsKilled);
  const wifi = useUi((s) => s.snapshot?.wifi);

  const apply = async () => {
    const ch = Math.min(MAX_CH[band], Math.max(1, Math.round(channel)));
    setChannel(ch);
    await api.radio.select(band, ch);
    useUi.getState().set({ coms: { band, channel: ch } });
    useUi.getState().toast(`SIMULATED ${band} CH${ch} SELECTED – PTT ENABLED (NO TRANSMISSION)`);
  };

  const radioMain = (
    <div className="main-body" data-testid="app-coms">
      <h1><IconRadio />Coms – Radio <span className="tag amber">SIMULATED – DOES NOT TRANSMIT</span></h1>
      <div className="row" style={{ marginBottom: '1.4rem' }}>
        {BANDS.map((b) => <button key={b} className={`btn${band === b ? ' sel' : ''}`} onClick={() => setBand(b)} data-testid={`band-${b}`}>{b}</button>)}
      </div>
      <div className="row" style={{ marginBottom: '1.4rem', fontSize: '2.4rem' }}>
        CH
        <button className="btn" onClick={() => setChannel((c) => Math.max(1, c - 1))} aria-label="Channel down">−</button>
        <input className="field" style={{ width: '9rem', fontSize: '3rem', textAlign: 'center' }} type="number" min={1} max={MAX_CH[band]}
          value={channel} onChange={(e) => setChannel(Number(e.target.value) || 1)} data-testid="channel-input" />
        <button className="btn" onClick={() => setChannel((c) => Math.min(MAX_CH[band], c + 1))} aria-label="Channel up">+</button>
        <button className="btn sel" onClick={apply} data-testid="channel-apply">SET CHANNEL</button>
      </div>
      <p>Selected: <b data-testid="coms-selected">{coms ? `${coms.band} CH${coms.channel}` : 'NONE'}</b>{killed && <span className="tag red" style={{ marginLeft: '1rem' }}>COMS KILLED (F3)</span>}</p>
      <button
        className={`btn${ptt ? ' sel' : ''}`} style={{ fontSize: '4rem', padding: '1.4rem 5rem', marginTop: '1rem' }}
        data-testid="ptt-button" disabled={!coms}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); void pttDown(); }}
        onPointerUp={() => void pttUp()} onPointerCancel={() => void pttUp()} onLostPointerCapture={() => void pttUp()}>
        {ptt ? 'PTT ACTIVE (SIMULATED)' : 'HOLD TO TALK (F4)'}
      </button>
      <h3 style={{ marginTop: '2.4rem' }}>Live transcription (received)</h3>
      <div className="field" style={{ minHeight: '8rem', color: '#888' }}>No receiver connected in the beta – transcription will appear here once radio hardware is integrated.</div>
    </div>
  );

  const wifiMain = (
    <div className="main-body" data-testid="coms-wifi">
      <h1>Wi-Fi connection</h1>
      <p style={{ fontSize: '1.5rem' }}>Pre-filled from the network Windows is currently connected to. Stored Wi-Fi passwords are not read back.</p>
      <p>SSID</p>
      <input className="field" readOnly value={wifi?.kind === 'ok' ? wifi.value.ssid : ''} placeholder={wifi?.kind === 'off' ? 'NOT CONNECTED' : 'UNAVAILABLE'} data-testid="wifi-ssid" />
      <p>Password</p>
      <input className="field" type="password" value={wifiPw} onChange={(e) => setWifiPw(e.target.value)} autoComplete="off" />
      <p><button className="btn" disabled>CONNECT (COMS MILESTONE)</button></p>
    </div>
  );

  const placeholderMain = (
    <div className="main-body">
      <h1>{CONNS.find((c) => c[0] === conn)?.[1]}</h1>
      <p><span className="tag amber">PLACEHOLDER – NOT IMPLEMENTED IN BETA</span></p>
    </div>
  );

  return (
    <AppFrame
      slots={slots} title="Coms" icon={<IconRadio />}
      main={conn === 'radio' ? radioMain : conn === 'wifi' ? wifiMain : placeholderMain}
      side={<>
        <h3>Connections</h3>
        <div style={{ display: 'grid', gap: '0.6rem' }}>
          {CONNS.map(([id, label]) => (
            <button key={id} className={`btn dark${conn === id ? ' sel' : ''}`} onClick={() => setConn(id)} data-testid={`conn-${id}`}>{label}</button>
          ))}
        </div>
      </>}
      bottom={<>
        <div><b>F4</b> hold to talk on the selected channel · <b>F3</b> kills all GrayGuse connections · Radio, UAV and satellite links are <span className="c-red">SIMULATED</span> in the beta.</div>
      </>}
    />
  );
}
