/** Lite › Office: notes ([SEC=OFFICIAL]), scientific calculator and timers – same formats as the terminal. */
import { useEffect, useState } from 'react';
import { files, storage, uid } from '../shared/platform';
import { errText, toast } from '../shared/Shell';
import { tone } from '../shared/tones';
import { dtgZ, parseNote, safeFileName, serialiseNote, type Note } from '@core/notes';
import { evaluate, formatResult } from '@core/calc';
import { displayMs, isFinished, isRunning, lap, newTimer, pause, reset, start, type GgTimer } from '@core/timers';
import { SEC_OFFICIAL } from '@core/security';
import { currentSession } from './session';

type Tool = 'notes' | 'calc' | 'time';
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export function useOffice() {
  const [tool, setTool] = useState<Tool>('notes');
  const [notes, setNotes] = useState<Array<{ name: string; note: Note }>>([]);
  const [note, setNote] = useState<{ name: string | null; note: Note } | null>(null);
  const [expr, setExpr] = useState('');
  const [hist, setHist] = useState<string[]>([]);
  const [timers, setTimers] = useState<GgTimer[]>([]);
  const [now, setNow] = useState(Date.now());
  const user = currentSession()?.user ?? 'User';

  const loadNotes = async () => {
    const out: Array<{ name: string; note: Note }> = [];
    for (const f of await files.list('office/notes')) { const t = await files.read(`office/notes/${f.name}`); if (t) out.push({ name: f.name, note: parseNote(t, f.name.replace(/\.txt$/, '')) }); }
    setNotes(out.sort((a, b) => b.note.updated.localeCompare(a.note.updated)));
  };
  useEffect(() => { void loadNotes(); void storage.getJson<GgTimer[]>('timers', []).then(setTimers); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  useEffect(() => {
    for (const t of timers) if (isFinished(t, now) && isRunning(t)) { tone('alert'); toast(`COUNTDOWN FINISHED: ${t.name}`, 'warn', 8000); saveTimers(timers.map((x) => (x.id === t.id ? pause(x, now) : x))); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  const saveTimers = (t: GgTimer[]) => { setTimers(t); void storage.setJson('timers', t); };

  const saveNote = async () => {
    if (!note) return;
    const d = dtgZ(new Date());
    const n = { ...note.note, updated: d, created: note.note.created || d, user, marking: SEC_OFFICIAL };
    const name = note.name ?? `${safeFileName(n.title || 'Note')}.txt`;
    await files.writeIndexed('office/notes', name, serialiseNote(n), Date.now());
    toast('NOTE SAVED', 'info'); setNote(null); await loadNotes();
  };
  const calc = () => { try { const v = formatResult(evaluate(expr)); setHist([`${expr} = ${v}`, ...hist].slice(0, 30)); setExpr(v); } catch (e) { toast(`CALC: ${errText(e)}`, 'warn'); } };

  const tabs = (
    <div className="row">{(['notes', 'calc', 'time'] as Tool[]).map((t) => <button key={t} className={`btn ${tool === t ? 'red' : ''}`} onClick={() => setTool(t)} data-testid={`lo-${t}`}>{t === 'notes' ? 'NOTES' : t === 'calc' ? 'CALCULATOR' : 'TIME'}</button>)}</div>
  );
  let main: React.ReactNode;
  if (tool === 'notes') {
    main = note ? (
      <div className="pad">
        <div className="small">{SEC_OFFICIAL}</div>
        <input className="field" placeholder="Title" value={note.note.title} onChange={(e) => setNote({ ...note, note: { ...note.note, title: e.target.value } })} data-testid="lo-note-title" />
        <textarea className="field" style={{ minHeight: '45vh' }} value={note.note.body} onChange={(e) => setNote({ ...note, note: { ...note.note, body: e.target.value } })} data-testid="lo-note-body" />
        <div className="row"><button className="btn red" onClick={() => void saveNote()} data-testid="lo-note-save">SAVE</button><button className="btn" onClick={() => setNote(null)}>CANCEL</button></div>
      </div>
    ) : (
      <div className="pad">{tabs}
        <button className="btn" style={{ marginTop: 8 }} onClick={() => setNote({ name: null, note: { title: '', created: '', updated: '', user, body: '', marking: SEC_OFFICIAL } })} data-testid="lo-note-new">NEW NOTE</button>
        <ul className="list">{notes.map((n) => <li key={n.name} onClick={() => setNote(n)}><b>{n.note.title}</b> <span className="small">{n.note.updated}</span></li>)}{!notes.length && <li className="c-grey">No notes.</li>}</ul>
      </div>
    );
  } else if (tool === 'calc') {
    const keys = ['7', '8', '9', '/', 'sin(', '4', '5', '6', '*', 'cos(', '1', '2', '3', '-', 'tan(', '0', '.', '(', ')', '+', 'sqrt(', '^', 'pi', 'C', '='];
    main = (
      <div className="pad">{tabs}
        <input className="field" style={{ marginTop: 8, fontSize: 24 }} value={expr} onChange={(e) => setExpr(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") calc(); }} data-testid="lo-calc-input" />
        <div className="calc-keys">{keys.map((k) => <button key={k} className={`btn ${k === '=' ? 'red' : ''}`} onClick={() => (k === '=' ? calc() : k === 'C' ? setExpr('') : setExpr(expr + k))}>{k}</button>)}</div>
      </div>
    );
  } else {
    main = (
      <div className="pad">{tabs}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" onClick={() => saveTimers([...timers, newTimer(uid(), `Stopwatch ${timers.length + 1}`, 'stopwatch', 0, Date.now())])}>+ STOPWATCH</button>
          {[5, 10, 30].map((m) => <button key={m} className="btn" onClick={() => saveTimers([...timers, newTimer(uid(), `${m} min`, 'countdown', m * 60_000, Date.now())])}>+ {m} MIN</button>)}
        </div>
        <ul className="list">{timers.map((t) => (
          <li key={t.id} className="row"><b className="grow">{t.name}</b><span style={{ fontSize: 26 }}>{fmt(displayMs(t, now))}</span>
            <button className="btn" onClick={() => saveTimers(timers.map((x) => (x.id === t.id ? (isRunning(x) ? pause(x, Date.now()) : start(x, Date.now())) : x)))}>{isRunning(t) ? 'PAUSE' : 'START'}</button>
            {t.kind === 'stopwatch' && <button className="btn" onClick={() => saveTimers(timers.map((x) => (x.id === t.id ? lap(x, Date.now()) : x)))}>RECORD</button>}
            <button className="btn" onClick={() => saveTimers(timers.map((x) => (x.id === t.id ? reset(x) : x)))}>RESET</button>
            <button className="btn" onClick={() => saveTimers(timers.filter((x) => x.id !== t.id))}>✕</button>
          </li>))}</ul>
      </div>
    );
  }
  const side = tool === 'calc'
    ? <><h3>History</h3><ul className="list">{hist.map((h, i) => <li key={i}>{h}</li>)}</ul></>
    : <p className="small">Notes are saved on this phone with the [SEC=OFFICIAL] marking. Timers keep running while you use other apps.</p>;
  return { main, side };
}
