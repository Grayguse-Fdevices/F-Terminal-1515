/** First-start drive assignment (administrator / technician, once after installation or after a zeroise reinstall). */
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useUi } from '../store';
import type { DriveState } from '../../core/ipcContract';

export function DriveSetup() {
  const [st, setSt] = useState<DriveState | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const set = useUi((s) => s.set);
  const toast = useUi((s) => s.toast);
  const load = () => void api.drives.state().then(setSt).catch(() => setSt(null));
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, []);
  const assign = async (role: 'ai' | 'image' | 'maps', uuid: string | null) => {
    if (!st?.active) return; // Windows Test Environment: the buttons do nothing
    try { setSt(await api.drives.assign(role, uuid)); } catch (e) { toast(String((e as Error).message).replace(/^.*Error: /, ''), 'warn'); }
  };
  const finish = async () => {
    await api.drives.finish();
    toast('DRIVE ASSIGNMENT SAVED', 'info');
    set({ dialog: (await api.shared.status()).contacts ? null : 'contacts-setup' });
  };
  if (!st) return null;
  return (
    <div className="dialog-back" data-testid="dialog-drives">
      <div className="dialog wide" role="dialog" aria-label="Drive assignment">
        <h2>DRIVE ASSIGNMENT – FIRST START</h2>
        <p>GrayGuse gives each removable drive one job and a fixed letter. Insert the drives the terminal is issued with, choose each one and press <b>ASSIGN</b>. This page appears only once after installation.</p>
        {!st.active && <p className="tag amber" data-testid="drives-windows">WINDOWS TEST ENVIRONMENT – WINDOWS ASSIGNS DRIVE LETTERS. THE ASSIGN BUTTONS HAVE NO EFFECT HERE.</p>}
        <table className="sat-table" data-testid="drives-table"><thead><tr><th>Drive</th><th>Job</th><th>Assigned</th><th>Choose drive</th><th /></tr></thead>
          <tbody>{st.roles.map((r) => (
            <tr key={r.role}>
              <td><b className="drive-letter">{r.letter}:</b></td>
              <td><b>{r.title}</b><br /><span className="small">{r.use}</span></td>
              <td data-testid={`drive-assigned-${r.role}`}>{r.assigned ? `${r.assigned.label}${r.present ? '' : ' (NOT INSERTED)'}` : '—'}</td>
              <td><select className="field" value={pick[r.role] ?? ''} onChange={(e) => setPick({ ...pick, [r.role]: e.target.value })} data-testid={`drive-pick-${r.role}`}>
                <option value="">Choose…</option>
                {st.devices.map((d) => <option key={d.uuid} value={d.uuid}>{d.label || 'NO LABEL'} · {d.size} · {d.fstype}</option>)}
              </select></td>
              <td className="row">
                <button className="btn sel" onClick={() => void assign(r.role, pick[r.role] || null)} disabled={st.active && !pick[r.role]} data-testid={`drive-assign-${r.role}`}>ASSIGN</button>
                <button className="btn" onClick={() => void assign(r.role, null)} data-testid={`drive-clear-${r.role}`}>CLEAR</button>
              </td>
            </tr>))}</tbody></table>
        {st.active && !st.devices.length && <p className="c-red">NO REMOVABLE DRIVES INSERTED.</p>}
        <p className="small">Drives can be unassigned now and assigned again only after a fresh installation. Format drives as exFAT; the imagery drive needs 128 GB or more.</p>
        <div className="actions"><button className="btn sel" onClick={() => void finish()} data-testid="drives-finish">FINISH</button></div>
      </div>
    </div>
  );
}
