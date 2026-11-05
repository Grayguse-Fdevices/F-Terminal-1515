/** Lite › Medical Logs: encrypted on the phone with the user's data key; SYNC exchanges encrypted logs with the terminal. */
import { useEffect, useState } from 'react';
import { files, uid } from '../shared/platform';
import { errText, toast } from '../shared/Shell';
import { currentSession, ensureLinkUser, link, unlockMedical } from './session';
import { fieldsFor, newLog, sanitiseLog, typeLabel, type MedLog, type MedLogType } from '@core/medical';
import { openEnvelope, sealEnvelope, type Envelope } from '@core/companion/crypto';
import { SEC_MEDICAL } from '@core/security';

const DIR = 'medical';

export function useMedical() {
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [keyText, setKeyText] = useState('');
  const [logs, setLogs] = useState<MedLog[]>([]);
  const [edit, setEdit] = useState<MedLog | null>(null);
  const [busy, setBusy] = useState(false);
  const s = currentSession();

  const load = async (k: CryptoKey) => {
    const out: MedLog[] = [];
    for (const f of await files.list(DIR)) {
      if (!f.name.endsWith('.gglog')) continue;
      const id = f.name.slice(0, -6);
      const raw = await files.read(`${DIR}/${f.name}`);
      if (!raw || !s) continue;
      const l = sanitiseLog(await openEnvelope(k, s.userNumber, id, JSON.parse(raw) as Envelope));
      if (l) out.push(l);
    }
    setLogs(out.sort((a, b) => b.updatedAt - a.updatedAt));
  };
  useEffect(() => () => setKey(null), []);

  const unlock = async () => {
    setBusy(true);
    try { const k = await unlockMedical(keyText); if (!k) { toast('INCORRECT ENCRYPTION KEY', 'warn'); return; } setKey(k); setKeyText(''); await load(k); }
    finally { setBusy(false); }
  };
  const save = async (l: MedLog) => {
    if (!key || !s) return;
    const now = Date.now();
    const log = { ...l, updatedAt: now };
    await files.writeIndexed(DIR, `${log.id}.gglog`, JSON.stringify(await sealEnvelope(key, s.userNumber, log.id, log)), now);
    toast('LOG SAVED (ENCRYPTED)', 'info'); setEdit(null); await load(key);
  };
  const sync = async () => {
    if (!key || !s) return;
    if (link.status !== 'online') { toast('TERMINAL NOT CONNECTED – SYNC LATER', 'warn'); return; }
    setBusy(true);
    try {
      await ensureLinkUser();
      const local = await Promise.all((await files.list(DIR)).filter((f) => f.name.endsWith('.gglog')).map(async (f) => ({ id: f.name.slice(0, -6), mtime: await files.mtime(DIR, f.name, f.mtime) })));
      const r = await link.syncMedical(local,
        async (id) => JSON.parse((await files.read(`${DIR}/${id}.gglog`))!),
        async (id, env, mtime) => files.writeIndexed(DIR, `${id}.gglog`, JSON.stringify(env), mtime));
      toast(`SYNC DONE – ${r.pulled} FROM TERMINAL, ${r.pushed} TO TERMINAL`, 'info', 5000);
      await load(key);
    } catch (e) { toast(`SYNC FAILED: ${errText(e)}`, 'warn', 6000); }
    finally { setBusy(false); }
  };

  if (!key) {
    return {
      main: (
        <div className="pad center" data-testid="lm-locked">
          <h1 className="c-red">+ Medical Logs – Locked</h1>
          <p>Enter your encryption key.</p>
          <input className="field" style={{ maxWidth: 420 }} type="password" value={keyText} onChange={(e) => setKeyText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void unlock(); }} data-testid="lm-key" />
          <button className="btn red" disabled={busy || !keyText} onClick={() => void unlock()} data-testid="lm-unlock">{busy ? 'UNLOCKING…' : 'UNLOCK'}</button>
        </div>
      ),
      side: <p className="small">Logs are encrypted with your encryption key on this phone and on the terminal. They lock when you leave Medical Logs.</p>,
    };
  }
  if (edit) {
    return {
      main: (
        <div className="pad" data-testid="lm-editor">
          <div className="small c-red">{SEC_MEDICAL}</div>
          <h2>{typeLabel(edit.type)}</h2>
          <input className="field" placeholder="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} data-testid="lm-title" />
          {fieldsFor(edit.type).map((f) => (
            <label key={f.key} className="lm-field">{f.label}
              {f.multiline
                ? <textarea className="field" rows={3} placeholder={f.hint} value={edit.fields[f.key] ?? ''} onChange={(e) => setEdit({ ...edit, fields: { ...edit.fields, [f.key]: e.target.value } })} data-testid={`lm-${f.key}`} />
                : <input className="field" placeholder={f.hint} value={edit.fields[f.key] ?? ''} onChange={(e) => setEdit({ ...edit, fields: { ...edit.fields, [f.key]: e.target.value } })} data-testid={`lm-${f.key}`} />}
            </label>
          ))}
        </div>
      ),
      side: <><h3>Log</h3><div className="row"><button className="btn red" onClick={() => void save(edit)} data-testid="lm-save">SAVE</button><button className="btn" onClick={() => setEdit(null)}>CANCEL</button></div></>,
    };
  }
  const create = (t: MedLogType) => setEdit(newLog(uid(), t, s?.user ?? 'User', Date.now()));
  return {
    main: (
      <div className="pad" data-testid="lm-list">
        <div className="row"><button className="btn red" onClick={() => create('casevac')} data-testid="lm-new-casevac">NEW CASEVAC</button><button className="btn" onClick={() => create('minor')} data-testid="lm-new-minor">NEW MINOR</button></div>
        <ul className="list">
          {logs.map((l) => <li key={l.id} onClick={() => setEdit(l)}><b>{typeLabel(l.type)}</b> {l.title || '(untitled)'} <span className="small">{new Date(l.updatedAt).toLocaleString('en-AU', { hour12: false })}</span></li>)}
          {!logs.length && <li className="c-grey">No logs on this phone.</li>}
        </ul>
      </div>
    ),
    side: (
      <>
        <h3>Sync</h3>
        <p className="small">Exchanges encrypted logs with the terminal for {s?.user}. Newer copies win.</p>
        <button className="btn dark" disabled={busy} onClick={() => void sync()} data-testid="lm-sync">{busy ? 'SYNCING…' : 'SYNC WITH TERMINAL'}</button>
        <h3>Lock</h3><button className="btn" onClick={() => { setKey(null); setLogs([]); }}>LOCK</button>
      </>
    ),
  };
}
