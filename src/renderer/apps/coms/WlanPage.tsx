/** Coms › WLAN: connected-network details, visible networks (connect/add), saved networks (connect/remove). */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { ConfirmButton, SubHeader } from '../../components/ui';
import type { WlanNetwork } from '../../../core/net';
import type { WlanStatus } from '../../../core/ipcContract';
import { Bars, KV, type PageParts } from './common';

export function useWlanPage(visible: boolean, onBack: () => void): PageParts {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [st, setSt] = useState<WlanStatus | null>(null);
  const [nets, setNets] = useState<{ networks: WlanNetwork[]; blocked: boolean; error?: string } | null>(null);
  const [profiles, setProfiles] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [adding, setAdding] = useState<WlanNetwork | null>(null);
  const [pw, setPw] = useState('');
  const toast = useUi.getState().toast;

  const refresh = useCallback(async (scan = false) => {
    const sup = await api.net.supported(); setSupported(sup.supported);
    if (!sup.supported) return;
    setSt(await api.net.wlanStatus());
    setProfiles(await api.net.wlanProfiles());
    if (scan) { setBusy('SCANNING…'); setNets(await api.net.wlanNetworks()); setBusy(''); }
  }, []);
  useEffect(() => {
    if (!visible) return;
    void refresh(true);
    const t = setInterval(() => void refresh(false), 5000);
    return () => clearInterval(t);
  }, [visible, refresh]);

  const act = async (label: string, f: () => Promise<{ ok: boolean; detail: string }>) => {
    setBusy(label);
    const r = await f();
    setBusy('');
    toast(r.ok ? `${label} OK` : `${label}: ${r.detail.slice(0, 120)}`, r.ok ? 'info' : 'warn');
    setTimeout(() => void refresh(false), 2500);
  };
  const connect = (n: WlanNetwork) => {
    if (profiles.includes(n.ssid)) void act(`CONNECT ${n.ssid}`, () => api.net.wlanConnect(n.ssid, n.ssid));
    else if (/open/i.test(n.authentication)) void act(`CONNECT ${n.ssid}`, () => api.net.wlanAdd(n.ssid, '', n.authentication));
    else { setAdding(n); setPw(''); }
  };
  const i = st?.iface;
  const ip = st?.adapter?.ip;
  const connected = i && /connected/i.test(i.state) && !/disconnected/i.test(i.state);

  const main = (
    <div className="main-body" data-testid="coms-wlan">
      <SubHeader back="COMS" onBack={onBack} title="WLAN" right={<button className="btn" onClick={() => void refresh(true)} disabled={!!busy || !supported} data-testid="wlan-rescan">{busy || 'RESCAN'}</button>} />
      {supported === false && <p className="tag amber" data-testid="wlan-linux">WLAN CONTROL – LINUX BUILD *</p>}
      {(st?.blocked || nets?.blocked) && <div className="msg-err" data-testid="wlan-blocked">SCAN BLOCKED – ENABLE LOCATION: Windows Settings › Privacy &amp; security › Location › Location services ON and “Let desktop apps access your location” ON.</div>}
      {st?.error && supported && <div className="msg-err">{st.error}</div>}
      {connected ? (
        <>
          <h3>Connected</h3>
          <KV testid="wlan-info" rows={[
            ['SSID', <b key="s">{i!.ssid}</b>], ['Signal', <Bars key="b" pct={i!.signal} />], ['Security', `${i!.authentication} / ${i!.cipher}`],
            ['Radio', `${i!.radioType} · channel ${i!.channel}`], ['Link rate', `↓ ${i!.rxMbps} / ↑ ${i!.txMbps} Mbps`], ['BSSID', i!.bssid],
            ['MAC address', i!.mac || st?.adapter?.mac || ''], ['IPv4', ip?.ipv4.join(', ') ?? '—'], ['IPv6', ip?.ipv6.join(', ') ?? ''],
            ['Gateway', ip?.gateway.join(', ') ?? ''], ['DNS', ip?.dns.join(', ') ?? ''], ['Profile', i!.profile],
          ]} />
          <p><button className="btn" onClick={() => void act('DISCONNECT', () => api.net.wlanDisconnect())} data-testid="wlan-disconnect">DISCONNECT</button></p>
        </>
      ) : supported ? <p className="c-grey">NOT CONNECTED</p> : null}
      {adding && (
        <div className="poi-form" style={{ position: 'static', width: '50rem', margin: '1rem 0' }} data-testid="wlan-add">
          <b>ADD {adding.ssid} ({adding.authentication})</b>
          <input className="field" type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus data-testid="wlan-pw" />
          <span className="row">
            <button className="btn sel" onClick={() => { const n = adding; setAdding(null); void act(`ADD ${n.ssid}`, () => api.net.wlanAdd(n.ssid, pw, n.authentication)); setPw(''); }} data-testid="wlan-add-ok">ADD &amp; CONNECT</button>
            <button className="btn" onClick={() => { setAdding(null); setPw(''); }}>CANCEL</button>
          </span>
        </div>
      )}
      {supported && <h3>Available networks</h3>}
      <div className="net-list" data-testid="wlan-networks">
        {(nets?.networks ?? []).map((n) => (
          <div key={n.ssid} className="net-row">
            <b>{n.ssid}</b><Bars pct={n.signal} /><span className="c-grey">{n.authentication} · ch {n.channel}</span>
            <span className="grow" />
            {i?.ssid === n.ssid && connected ? <span className="c-green">CONNECTED</span>
              : <button className="btn" onClick={() => connect(n)} disabled={!!busy}>{profiles.includes(n.ssid) ? 'CONNECT' : 'ADD'}</button>}
          </div>
        ))}
        {supported && nets && !nets.networks.length && !nets.blocked && <span className="c-grey">NO NETWORKS VISIBLE</span>}
      </div>
    </div>
  );
  const side = (
    <><h3>Saved networks</h3>
      <div className="saved-list" data-testid="wlan-profiles">
        {profiles.map((p) => (
          <div key={p} className="saved-item">
            <button className="linkish" onClick={() => void act(`CONNECT ${p}`, () => api.net.wlanConnect(p, p))}>{p}</button>
            <ConfirmButton className="btn ghost" label="REMOVE" confirmLabel="CONFIRM" onConfirm={() => void act(`REMOVE ${p}`, () => api.net.wlanRemove(p))} />
          </div>
        ))}
        {!profiles.length && <span className="c-grey">{supported === false ? 'LINUX BUILD *' : 'None'}</span>}
      </div></>
  );
  return { main, side, bottom: <div>Passwords are stored by Windows, never by GrayGuse. F3 switches WLAN off with every other connection.</div> };
}
