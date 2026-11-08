/** SysFunc › Maintenance (administrator): terminal record, signed USB updates, maintenance console. */
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { IconPerson } from '../../components/icons';
import { ConfirmButton } from '../../components/ui';
import type { MaintInfo, UpdateFound } from '../../../core/ipcContract';

const SIG: Record<UpdateFound['signature'], string> = { valid: 'SIGNED ✓', invalid: 'BAD SIGNATURE', missing: 'NOT SIGNED', 'no-key': 'NO KEY ON TERMINAL' };

export function Maintenance({ active }: { active: boolean }) {
  const toast = useUi((s) => s.toast);
  const [info, setInfo] = useState<MaintInfo | null>(null);
  const [found, setFound] = useState<UpdateFound[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [cu, setCu] = useState(''); const [cp, setCp] = useState('');
  const load = () => void api.maint.info().then(setInfo).catch((e) => setMsg(String(e)));
  useEffect(() => { if (active) load(); }, [active]);

  const scan = async (keepMsg = false) => { setBusy(true); if (!keepMsg) setMsg(''); try { setFound(await api.maint.scan()); } catch (e) { setMsg(String(e)); } finally { setBusy(false); } };
  const apply = async (f: UpdateFound) => {
    setBusy(true); setMsg('');
    try { const r = await api.maint.apply(f.dir); setMsg(r.detail); if (r.ok) { toast(r.detail, 'info', 6000); load(); await scan(true); } }
    finally { setBusy(false); }
  };
  const openConsole = async () => {
    const r = await api.maint.console(cu, cp); setCp(''); setCu('');
    setMsg(r.detail); if (r.ok) toast(r.detail, 'warn', 10000);
  };

  return (
    <div className="main-body" data-testid="sys-maint">
      <h1><IconPerson />Maintenance</h1>
      {info && (
        <div className="sys-grid" data-testid="maint-info">
          <span>Terminal ID</span><b>{info.terminalId}</b>
          <span>GrayGuse version</span><b>{info.version}</b>
          <span>Update key</span><b>{info.terminal ? (info.keyInstalled ? 'INSTALLED' : 'NOT INSTALLED – SEE THE ADMINISTRATION MANUAL') : 'WINDOWS BETA – UPDATE WITH THE INSTALLER'}</b>
          <span>Standard time zone</span><b>{info.defaultTimeZone}</b>
          <span>User time zones</span><b>{Object.entries(info.userTimeZones).map(([u, tz]) => `User ${u}: ${tz}`).join(' · ') || 'NONE'}</b>
          <span>Applied requests</span><b>{info.applied.slice(-6).join(' · ') || 'NONE'}</b>
        </div>
      )}
      <h3>Signed updates from USB</h3>
      <p className="small">Insert the drive with the GRAYGUSE-UPDATE folder (update.json, update.json.sig and any package), then search. Only updates signed with this terminal's update key are accepted.</p>
      <button className="btn" disabled={busy} onClick={() => void scan()} data-testid="maint-scan">{busy ? 'WORKING…' : 'SEARCH USB DRIVES'}</button>
      {found && (
        <ul className="list" data-testid="maint-found">
          {!found.length && <li className="c-grey">NO GRAYGUSE-UPDATE FOLDER ON ANY DRIVE</li>}
          {found.map((f) => (
            <li key={f.dir} className="row">
              <span className="grow"><b>{f.id ?? 'UNREADABLE'}</b> · {SIG[f.signature]}{f.packageVersion ? ` · GrayGuse ${f.packageVersion}` : ''}
                {f.userSettings.map((u) => ` · User ${u.user}${u.timeZone ? ` → ${u.timeZone}` : ''}`).join('')}
                <br /><span className="small">{f.description} {f.created && `(${f.created})`} – {f.reason}</span></span>
              {f.applicable && <ConfirmButton className="btn sel" label={f.packageVersion ? 'INSTALL' : 'APPLY'} confirmLabel={f.packageVersion ? 'INSTALL & RESTART?' : 'APPLY?'} onConfirm={() => void apply(f)} testid="maint-apply" />}
            </li>
          ))}
        </ul>
      )}
      {info?.terminal && (
        <>
          <h3>Maintenance console</h3>
          <p className="small">For the technician: opens a text console (Ctrl+Alt+F2). GrayGuse keeps running; return with Ctrl+Alt+F1. Confirm with the administrator username and password.</p>
          <div className="row">
            <input className="field" placeholder="Admin username" autoComplete="off" value={cu} onChange={(e) => setCu(e.target.value)} data-testid="maint-user" />
            <input className="field" placeholder="Admin password" type="password" value={cp} onChange={(e) => setCp(e.target.value)} data-testid="maint-pass" />
            <button className="btn" disabled={!cu || !cp} onClick={() => void openConsole()} data-testid="maint-console">MAINTENANCE CONSOLE</button>
          </div>
        </>
      )}
      {msg && <p className="msg-err" data-testid="maint-msg">{msg}</p>}
    </div>
  );
}
