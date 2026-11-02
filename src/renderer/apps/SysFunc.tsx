/** SysFunc Admin – Milestone 1 subset: user-defined keys F9–F11, adapter information, exit. */
import { useEffect, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconPerson } from '../components/icons';
import { useUi } from '../store';
import { api } from '../api';
import type { UserKeyAction } from '../../core/userKeys';
import type { AdapterSummary } from '../../core/ipcContract';
import { APPS } from './registry';

const encode = (a: UserKeyAction) => (a.type === 'open-app' ? `open-app:${a.app}` : a.type);
function decode(v: string): UserKeyAction {
  if (v.startsWith('open-app:')) return { type: 'open-app', app: v.slice(9) as never };
  if (v === 'toggle-night' || v === 'toggle-quiet') return { type: v };
  return { type: 'none' };
}

export function SysFunc({ slots }: AppProps) {
  const settings = useUi((s) => s.settings);
  const [adapters, setAdapters] = useState<AdapterSummary | null>(null);
  useEffect(() => { void api.sys.adapters().then(setAdapters); }, []);

  const setKey = async (slot: 1 | 2 | 3, v: string) => {
    const next = { ...settings, userKeys: { ...settings.userKeys, [slot]: decode(v) } };
    const saved = await api.settings.set(next);
    useUi.getState().set({ settings: saved });
  };

  return (
    <AppFrame
      slots={slots} title="SysFunc Admin" icon={<IconPerson />}
      main={
        <div className="main-body" data-testid="app-sysfunc">
          <h1><IconPerson />SysFunc Admin</h1>
          <h3>Hardware adapters</h3>
          {adapters ? (
            <ul style={{ fontWeight: 600 }}>
              <li>System status: {adapters.status}</li>
              <li>UAV: {adapters.uav}</li>
              <li>Radio: {adapters.radio}</li>
              <li>Satellite: {adapters.sat}</li>
              <li>Platform: {adapters.platform} (beta testbench)</li>
              <li>GRAYGUSE PC: {adapters.pcRoot}</li>
            </ul>
          ) : '…'}
          <p><span className="tag amber">DISPLAY & USER MANAGEMENT: NEXT BUILD</span></p>
        </div>
      }
      side={<>
        <h3>User-defined keys</h3>
        {([1, 2, 3] as const).map((slot) => (
          <label key={slot} style={{ display: 'block', marginBottom: '0.8rem' }}>
            F{8 + slot} – KEY{slot}
            <select className="field" value={encode(settings.userKeys[slot])} onChange={(e) => void setKey(slot, e.target.value)} data-testid={`userkey-${slot}`}>
              <option value="none">Unassigned</option>
              <option value="toggle-night">Toggle Night</option>
              <option value="toggle-quiet">Toggle Quiet</option>
              {APPS.map((a) => <option key={a.id} value={`open-app:${a.id}`}>Open {a.title}</option>)}
            </select>
          </label>
        ))}
        <h3>GrayGuse</h3>
        <button className="btn dark" onClick={() => void api.sys.quit()} data-testid="exit-grayguse">EXIT GRAYGUSE</button>
      </>}
      bottom={<div>F1 Quiet · F2 Night · F3 Coms disconnect · F4 PTT · F5 UAV · F6 Maps · F7 Lookup · F8 Office · F9–F11 user keys · F12 sign out (hold 5 s: zeroise)</div>}
    />
  );
}
