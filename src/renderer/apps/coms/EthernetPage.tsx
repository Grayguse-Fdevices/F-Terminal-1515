/** Coms › Ethernet: adapter details and live throughput. */
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { SubHeader } from '../../components/ui';
import { fmtRate, rateBps, type EthernetAdapter } from '../../../core/net';
import { KV, type PageParts } from './common';

export function useEthernetPage(visible: boolean, onBack: () => void): PageParts {
  const [ad, setAd] = useState<EthernetAdapter[] | null | undefined>(undefined);
  const [rates, setRates] = useState<Record<string, { rx: number; tx: number }>>({});
  const prev = useRef<Record<string, { rx: number; tx: number; at: number }>>({});
  const wifiOk = useUi((s) => s.snapshot?.wifi.kind === 'ok');
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const tick = async () => {
      const a = await api.net.ethernet();
      if (!alive) return;
      setAd(a);
      const now = Date.now(); const r: Record<string, { rx: number; tx: number }> = {};
      for (const x of a ?? []) {
        const p = prev.current[x.name];
        if (p) r[x.name] = { rx: rateBps(p.rx, x.rxBytes, now - p.at), tx: rateBps(p.tx, x.txBytes, now - p.at) };
        prev.current[x.name] = { rx: x.rxBytes, tx: x.txBytes, at: now };
      }
      setRates(r);
    };
    void tick();
    const t = setInterval(() => void tick(), 2000);
    return () => { alive = false; clearInterval(t); };
  }, [visible]);
  const up = (ad ?? []).filter((a) => /^up$/i.test(a.status));
  const main = (
    <div className="main-body" data-testid="coms-ethernet">
      <SubHeader back="COMS" onBack={onBack} title="Ethernet" />
      {ad === null && <p className="tag amber">ETHERNET STATUS – LINUX BUILD *</p>}
      {ad && !up.length && <div className="eth-none" data-testid="eth-none">{wifiOk ? 'NO ETHERNET CONNECTION – WLAN ACTIVE' : 'NO ETHERNET CONNECTION'}</div>}
      {up.map((a) => (
        <div key={a.name}>
          <h3>{a.name}</h3>
          <KV testid="eth-info" rows={[
            ['Adapter', a.description], ['Status', a.status], ['Link speed', a.linkSpeed], ['MAC address', a.mac],
            ['Receiving', rates[a.name] ? fmtRate(rates[a.name].rx) : 'measuring…'], ['Sending', rates[a.name] ? fmtRate(rates[a.name].tx) : 'measuring…'],
            ['IPv4', a.ip?.ipv4.join(', ') ?? '—'], ['IPv6', a.ip?.ipv6.join(', ') ?? ''], ['Gateway', a.ip?.gateway.join(', ') ?? ''], ['DNS', a.ip?.dns.join(', ') ?? ''],
          ]} />
        </div>
      ))}
    </div>
  );
  return { main, side: <><h3>Adapters</h3><ul>{(ad ?? []).map((a) => <li key={a.name}>{a.name}: {a.status}</li>)}</ul></>, bottom: <div>Current speeds are measured from the adapter counters every 2 seconds.</div> };
}
