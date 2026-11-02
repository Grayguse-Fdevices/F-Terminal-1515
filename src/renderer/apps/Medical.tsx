/**
 * Medical Logs: requires the user's encryption key each time the tab is opened (and after 10 min idle).
 * Logs are encrypted at rest; PDF export writes a decrypted, clearly marked copy.
 */
import { useCallback, useEffect, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconPlus, IconNote, IconGlobe } from '../components/icons';
import { BigBoxes, ConfirmButton, SubHeader } from '../components/ui';
import { FileBrowser } from '../components/FileBrowser';
import { FileViewer } from '../components/Viewers';
import { api } from '../api';
import { pcPath, userTag, useUi } from '../store';
import { GG, type FsEntry } from '../../core/ggpc';
import { fieldsFor, newLog, typeLabel, type MedLog, type MedLogSummary, type MedLogType } from '../../core/medical';
import { SEC_MEDICAL } from '../../core/security';
import { dtgZ } from '../../core/notes';
import { uid } from '../useJsonFile';

type View = 'home' | 'edit' | 'info';

export function Medical({ slots, active }: AppProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [key, setKey] = useState('');
  const [keyErr, setKeyErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>('home');
  const [list, setList] = useState<MedLogSummary[]>([]);
  const [log, setLog] = useState<MedLog | null>(null);
  const [dirty, setDirty] = useState(false);
  const [info, setInfo] = useState<FsEntry | null>(null);

  // Lock whenever the user leaves Medical Logs; the key is required again on return.
  useEffect(() => { if (!active) { void api.medical.lock(); setUnlocked(false); setKey(''); setKeyErr(''); } }, [active]);

  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn(); }
    catch (e) {
      if (String(e).includes('LOCKED')) { setUnlocked(false); setKeyErr('LOCKED AFTER INACTIVITY – ENTER KEY'); return null; }
      useUi.getState().toast(`MEDICAL: ${String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`, 'error');
      return null;
    }
  }, []);
  const refresh = useCallback(async () => { const l = await guard(() => api.medical.list()); if (l) setList(l); }, [guard]);

  const unlock = async () => {
    setBusy(true);
    const ok = await api.medical.unlock(key).catch(() => false);
    setBusy(false); setKey('');
    if (!ok) { setKeyErr('INCORRECT ENCRYPTION KEY'); return; }
    setKeyErr(''); setUnlocked(true); void refresh();
  };

  const startNew = (t: MedLogType) => { setLog(newLog(uid(), t, userTag(), Date.now())); setDirty(true); setView('edit'); };
  const openLog = async (id: string) => { const l = await guard(() => api.medical.get(id)); if (l) { setLog(l); setDirty(false); setView('edit'); } };
  const save = async () => {
    if (!log) return;
    const saved = await guard(() => api.medical.save({ ...log, title: log.title.trim() || `${typeLabel(log.type)} ${dtgZ(new Date(log.createdAt))}` }));
    if (saved) { setLog(saved); setDirty(false); void refresh(); useUi.getState().toast('LOG SAVED (ENCRYPTED)', 'info'); }
  };
  const exportPdf = async () => {
    if (!log) return;
    if (dirty) { useUi.getState().toast('SAVE BEFORE EXPORT', 'warn'); return; }
    const p = await guard(() => api.medical.exportPdf(log.id));
    if (p) useUi.getState().toast(`PDF EXPORTED (UNENCRYPTED): ${p.split(/[\\/]/).pop()}`, 'warn', 6000);
  };
  const remove = async () => {
    if (!log) return;
    await guard(() => api.medical.remove(log.id));
    setLog(null); setView('home'); void refresh();
  };

  if (!unlocked) {
    return (
      <AppFrame slots={slots} title="Medical Logs" icon={<IconPlus />}
        main={
          <div className="main-body center" data-testid="med-locked">
            <div className="marking">{SEC_MEDICAL}</div>
            <h1><IconPlus />Medical Logs – Locked</h1>
            <p>Enter your encryption key.</p>
            <div className="row">
              <input className="field" type="password" style={{ width: '32rem' }} value={key} autoFocus disabled={busy}
                onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void unlock(); }} data-testid="med-key" />
              <button className="btn sel" onClick={() => void unlock()} disabled={busy || !key} data-testid="med-unlock">{busy ? 'CHECKING…' : 'UNLOCK'}</button>
            </div>
            {keyErr && <div className="msg-err" data-testid="med-key-err">{keyErr}</div>}
          </div>
        }
        side={<><h3>Saved logs</h3><p className="c-grey">Locked</p></>}
        bottom={<div>Logs are encrypted with your encryption key. Locks when you leave this app, after 10 minutes idle, and at sign-out.</div>}
      />
    );
  }

  const editor = log && (
    <div className="main-body" data-testid="med-editor">
      <SubHeader back="MEDICAL" onBack={() => setView('home')} title={`${typeLabel(log.type)} LOG`}
        right={<span className="row">
          <button className="btn sel" onClick={() => void save()} data-testid="med-save">SAVE</button>
          <button className="btn" onClick={() => void exportPdf()} data-testid="med-export">EXPORT PDF</button>
          <ConfirmButton label="DELETE" confirmLabel="CONFIRM DELETE" onConfirm={() => void remove()} />
        </span>} />
      <div className="marking">{SEC_MEDICAL}</div>
      <div className="row"><input className="field grow" placeholder="Title (e.g. patient / incident)" value={log.title} data-testid="med-title"
        onChange={(e) => { setLog({ ...log, title: e.target.value }); setDirty(true); }} /></div>
      <div className="c-grey note-meta">CREATED {dtgZ(new Date(log.createdAt))} · {log.user}{dirty ? ' · UNSAVED' : ''}</div>
      <div className="med-form">
        {fieldsFor(log.type).map((f) => (
          <label key={f.key} className={`med-field${f.multiline ? ' wide' : ''}`}>
            <span>{f.label}</span>
            {f.hint && <small className="c-grey">{f.hint}</small>}
            {f.multiline
              ? <textarea className="field" rows={3} value={log.fields[f.key] ?? ''} onChange={(e) => { setLog({ ...log, fields: { ...log.fields, [f.key]: e.target.value } }); setDirty(true); }} data-testid={`med-${f.key}`} />
              : <input className="field" value={log.fields[f.key] ?? ''} onChange={(e) => { setLog({ ...log, fields: { ...log.fields, [f.key]: e.target.value } }); setDirty(true); }} data-testid={`med-${f.key}`} />}
          </label>
        ))}
      </div>
    </div>
  );

  const infoView = info ? <FileViewer entry={info} back="MED INFO" onBack={() => setInfo(null)} /> : (
    <div className="main-body fill">
      <SubHeader back="MEDICAL" onBack={() => setView('home')} title="Med Info" />
      <FileBrowser lockTo={pcPath(GG.medInfo)} filter={(e) => e.kind === 'pdf'} onOpen={setInfo} testid="fb-medinfo" />
    </div>
  );

  const home = (
    <div className="main-body" data-testid="med-home">
      <div className="marking">{SEC_MEDICAL}</div>
      <h1><IconPlus />Medical Logs</h1>
      <BigBoxes items={[
        { id: 'minor', label: 'New log (minor)', icon: <IconNote />, onClick: () => startNew('minor') },
        { id: 'casevac', label: 'New log (CASEVAC)', icon: <IconPlus />, danger: true, onClick: () => startNew('casevac') },
        { id: 'medinfo', label: 'Med Info', icon: <IconGlobe />, onClick: () => { setInfo(null); setView('info'); } },
      ]} />
    </div>
  );

  return (
    <AppFrame slots={slots} title="Medical Logs" icon={<IconPlus />}
      main={view === 'edit' && log ? editor : view === 'info' ? infoView : home}
      side={<>
        <h3>Saved logs</h3>
        <div className="saved-list" data-testid="med-list">
          {list.map((l) => (
            <button key={l.id} className={`linkish saved-item${log?.id === l.id ? ' cur' : ''}`} onClick={() => void openLog(l.id)}>
              <b className={l.type === 'casevac' ? 'c-red' : ''}>{typeLabel(l.type)}</b> {l.title}<br /><span className="c-grey">{dtgZ(new Date(l.updatedAt))} · {l.user}</span>
            </button>
          ))}
          {!list.length && <span className="c-grey">No logs</span>}
        </div>
        <button className="btn dark" style={{ marginTop: '1rem' }} onClick={() => { void api.medical.lock(); setUnlocked(false); }} data-testid="med-lock">LOCK</button>
      </>}
      bottom={<div><span className="c-red">{SEC_MEDICAL}</span> · Encrypted at rest. EXPORT PDF writes an <b>unencrypted</b> copy to GRAYGUSE PC › medical › exports – handle accordingly. Not a certified medical record.</div>}
    />
  );
}
