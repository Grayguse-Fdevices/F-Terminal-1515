/** Coms › Bluetooth: saved (paired) devices, nearby devices, pair / forget / rescan, radio on/off. */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { ConfirmButton, SubHeader } from '../../components/ui';
import type { BtDevice } from '../../../core/net';
import { type PageParts } from './common';

export function useBluetoothPage(visible: boolean, onBack: () => void): PageParts {
  const [paired, setPaired] = useState<BtDevice[]>([]);
  const [nearby, setNearby] = useState<BtDevice[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const btOn = useUi((s) => s.snapshot?.bluetooth.kind === 'ok');
  const toast = useUi.getState().toast;
  const loadPaired = useCallback(async () => { const r = await api.net.bt(true); setPaired(r.devices); setErr(r.error ?? ''); }, []);
  const scan = async () => { setBusy('SCANNING… (UP TO 30 s)'); const r = await api.net.bt(false); setNearby(r.devices.filter((d) => !d.paired)); if (r.error) setErr(r.error); setBusy(''); };
  useEffect(() => { if (visible) void loadPaired(); }, [visible, loadPaired]);
  const pairAct = async (d: BtDevice, pair: boolean) => {
    setBusy(pair ? `PAIRING ${d.name}…` : `FORGETTING ${d.name}…`);
    const r = await api.net.btPair(d.id, pair);
    setBusy('');
    toast(r.ok ? `${pair ? 'PAIRED' : 'FORGOT'} ${d.name}` : `${d.name}: ${r.detail}${pair ? ' – IF A PIN IS NEEDED, PAIR FROM WINDOWS SETTINGS' : ''}`, r.ok ? 'info' : 'warn', 6000);
    void loadPaired();
    if (pair) setNearby((n) => n?.filter((x) => x.id !== d.id) ?? null);
  };
  const main = (
    <div className="main-body" data-testid="coms-bt">
      <SubHeader back="COMS" onBack={onBack} title="Bluetooth" right={<span className="row">
        <button className={`btn${btOn ? ' sel' : ''}`} onClick={async () => { const r = await api.sys.setRadio('Bluetooth', !btOn); if (!r.ok) toast(`BT: ${r.detail}`, 'warn'); }}>{btOn ? 'RADIO ON' : 'RADIO OFF'}</button>
        <button className="btn" onClick={() => void scan()} disabled={!!busy} data-testid="bt-rescan">{busy || 'RESCAN'}</button></span>} />
      {err && <div className="msg-err" data-testid="bt-err">{/LINUX/.test(err) ? 'BLUETOOTH CONTROL – LINUX BUILD *' : err}</div>}
      <h3>Saved devices</h3>
      <div className="net-list">
        {paired.map((d) => <div key={d.id} className="net-row"><b>{d.name}</b><span className="c-grey">{d.kind === 'le' ? 'BLE' : 'Classic'}</span><span className="grow" />
          <ConfirmButton label="FORGET" confirmLabel="CONFIRM FORGET" onConfirm={() => void pairAct(d, false)} /></div>)}
        {!paired.length && !err && <span className="c-grey">None</span>}
      </div>
      <h3>Nearby devices</h3>
      <div className="net-list" data-testid="bt-nearby">
        {nearby === null ? <span className="c-grey">Press RESCAN to search.</span> : nearby.map((d) => (
          <div key={d.id} className="net-row"><b>{d.name}</b><span className="c-grey">{d.kind === 'le' ? 'BLE' : 'Classic'}</span><span className="grow" />
            <button className="btn" disabled={!d.canPair || !!busy} onClick={() => void pairAct(d, true)}>PAIR</button></div>
        ))}
        {nearby?.length === 0 && <span className="c-grey">NO DEVICES FOUND</span>}
      </div>
    </div>
  );
  return { main, side: <><h3>Bluetooth</h3><p className="small">Radio: {btOn ? 'ON' : 'OFF / unavailable'}</p></>, bottom: <div>Devices that need a PIN may show the Windows pairing dialog. F3 switches Bluetooth off.</div> };
}
