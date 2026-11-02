/** Office: Notes, scientific Calculator, Time (named stopwatches/countdowns → status-bar timer), Calendar. */
import { useCallback, useEffect, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconCalc, IconCalendar, IconClock, IconNote, IconText } from '../components/icons';
import { BigBoxes, ConfirmButton, Labeled, SubHeader } from '../components/ui';
import { api } from '../api';
import { joinPath, pcPath, userTag, useUi } from '../store';
import { uid, useJsonFile } from '../useJsonFile';
import { useNow } from '../useNow';
import { GG, type FsEntry } from '../../core/ggpc';
import { dtgZ, parseNote, safeFileName, serialiseNote } from '../../core/notes';
import { SEC_OFFICIAL } from '../../core/security';
import { evaluate, formatResult, CalcError, type AngleMode } from '../../core/calc';
import { sanitiseCalcFile, sanitiseCal, monthGrid, clampMonth, monthBounds, ymd, type CalEvent } from '../../core/calendar';
import { displayMs, isRunning, lap, newTimer, pause, reset, start, type GgTimer } from '../../core/timers';
import { splitDuration } from '../../core/time';
import { updateTimers } from '../officeTimers';

type Tool = 'home' | 'notes' | 'calc' | 'time' | 'calendar';
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const p2 = (n: number) => String(n).padStart(2, '0');
const fmtT = (ms: number) => { const { h, m, s } = splitDuration(ms); return `${p2(h)}:${p2(m)}:${p2(s)}`; };

// ------------------------------------------------------------------ Notes
interface NoteDraft { file: string | null; title: string; created: string; body: string }
const emptyNote = (): NoteDraft => ({ file: null, title: '', created: '', body: '' });

function useNotesList(active: boolean) {
  const [list, setList] = useState<FsEntry[]>([]);
  const refresh = useCallback(async () => {
    try { setList((await api.fs.list(pcPath(GG.notes))).filter((e) => e.ext === 'txt').sort((a, b) => b.mtime - a.mtime)); } catch { setList([]); }
  }, []);
  useEffect(() => { if (active) void refresh(); }, [active, refresh]);
  return { list, refresh };
}

// ------------------------------------------------------------------ Calculator
const KEYS = [
  ['sin(', 'cos(', 'tan(', 'ln(', 'log(', '('],
  ['asin(', 'acos(', 'atan(', 'sqrt(', '^', ')'],
  ['7', '8', '9', '÷', 'π', 'e'],
  ['4', '5', '6', '×', '!', '%'],
  ['1', '2', '3', '−', 'ans', 'abs('],
  ['0', '.', 'EE', '+', 'C', '⌫'],
];

export function Office({ slots, active }: AppProps) {
  const [tool, setTool] = useState<Tool>('home');
  const now = useNow(1000);
  const notes = useNotesList(active && (tool === 'notes' || tool === 'home'));
  const [note, setNote] = useState<NoteDraft>(emptyNote);
  // calculator
  const [expr, setExpr] = useState('');
  const [mode, setMode] = useState<AngleMode>('DEG');
  const [result, setResult] = useState('');
  const [ans, setAns] = useState(0);
  const [calcName, setCalcName] = useState('');
  const calcs = useJsonFile(GG.calculations, sanitiseCalcFile);
  // timers
  const timers = useUi((s) => s.timers);
  const [tName, setTName] = useState('');
  const [tKind, setTKind] = useState<'stopwatch' | 'countdown'>('stopwatch');
  const [tDur, setTDur] = useState({ h: 0, m: 10, s: 0 });
  // calendar
  const cal = useJsonFile(GG.calendar, sanitiseCal);
  const today = new Date(now);
  const [month, setMonth] = useState(() => today.getFullYear() * 12 + today.getMonth());
  const [day, setDay] = useState(() => ymd(today));
  const [ev, setEv] = useState({ title: '', time: '', notes: '' });

  // ---- notes actions
  const openNote = async (e: FsEntry) => {
    const raw = await api.fs.readText(e.path);
    const n = parseNote(raw ?? '', e.name.replace(/\.txt$/, ''));
    setNote({ file: e.path, title: n.title, created: n.created, body: n.body });
    setTool('notes');
  };
  const saveNote = async () => {
    const title = note.title.trim() || `NOTE-${dtgZ(new Date()).replace(' ', '-')}`;
    const target = joinPath(pcPath(GG.notes), `${safeFileName(title)}.txt`);
    if (target !== note.file) {
      const exists = notes.list.some((x) => x.path === target);
      if (exists) { useUi.getState().toast('A NOTE WITH THAT TITLE EXISTS', 'warn'); return; }
    }
    const created = note.created || dtgZ(new Date());
    await api.fs.writeText(target, serialiseNote({ marking: SEC_OFFICIAL, title, created, updated: dtgZ(new Date()), user: userTag(), body: note.body }));
    if (note.file && note.file !== target) await api.fs.remove(note.file).catch(() => {});
    setNote({ ...note, file: target, title, created });
    await notes.refresh();
    useUi.getState().toast(`NOTE SAVED: ${title}`, 'info');
  };
  const deleteNote = async () => {
    if (note.file) await api.fs.remove(note.file);
    setNote(emptyNote());
    await notes.refresh();
    useUi.getState().toast('NOTE DELETED', 'info');
  };

  // ---- calculator actions
  const press = (k: string) => {
    if (k === 'C') { setExpr(''); setResult(''); return; }
    if (k === '⌫') { setExpr((x) => x.slice(0, -1)); return; }
    if (k === 'EE') { setExpr((x) => x + 'e'); return; }
    setExpr((x) => x + (k === '÷' ? '/' : k === '×' ? '*' : k === '−' ? '-' : k));
  };
  const calc = () => {
    try { const v = evaluate(expr, mode, ans); setAns(v); setResult(formatResult(v)); }
    catch (e) { setResult(e instanceof CalcError ? `ERROR: ${e.message}` : 'ERROR'); }
  };
  const saveCalc = () => {
    if (!expr.trim()) return;
    let r = result;
    try { r = formatResult(evaluate(expr, mode, ans)); } catch (e) { useUi.getState().toast(`CANNOT SAVE: ${(e as Error).message}`, 'warn'); return; }
    const name = calcName.trim() || `CALC ${calcs.data.items.length + 1}`;
    calcs.save({ version: 1, items: [{ id: uid(), name, expr, result: r, mode, savedAt: Date.now() }, ...calcs.data.items] });
    setCalcName('');
    useUi.getState().toast(`SAVED: ${name}`, 'info');
  };

  // ---- timer actions
  const mutate = (id: string, fn: (t: GgTimer) => GgTimer) => updateTimers((f) => ({ ...f, timers: f.timers.map((t) => (t.id === id ? fn(t) : t)) }));
  const addTimer = () => {
    const ms = ((tDur.h * 60 + tDur.m) * 60 + tDur.s) * 1000;
    if (tKind === 'countdown' && ms <= 0) { useUi.getState().toast('SET A COUNTDOWN LENGTH', 'warn'); return; }
    const t = newTimer(uid(), tName || (tKind === 'countdown' ? 'Countdown' : 'Stopwatch'), tKind, ms, Date.now());
    updateTimers((f) => ({ ...f, timers: [...f.timers, t], bannerId: f.bannerId ?? t.id }));
    setTName('');
  };

  // ---- calendar actions
  const yr = Math.floor(month / 12), mo = month % 12;
  const bounds = monthBounds(today);
  const addEvent = () => {
    if (!ev.title.trim()) { useUi.getState().toast('EVENT NEEDS A TITLE', 'warn'); return; }
    const e: CalEvent = { id: uid(), date: day, time: ev.time.replace(/\D/g, '').slice(0, 4), title: ev.title.trim(), notes: ev.notes, createdAt: Date.now() };
    cal.save({ version: 1, events: [...cal.data.events, e].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)) });
    setEv({ title: '', time: '', notes: '' });
  };

  // ------------------------------------------------------------------ views
  const home = (
    <div className="main-body" data-testid="office-home">
      <h1><IconText />Office</h1>
      <BigBoxes cols={4} items={[
        { id: 'notes', label: 'Notes', icon: <IconNote />, onClick: () => { setNote(emptyNote()); setTool('notes'); } },
        { id: 'calc', label: 'Calculator', icon: <IconCalc />, onClick: () => setTool('calc') },
        { id: 'time', label: 'Time', icon: <IconClock />, onClick: () => setTool('time') },
        { id: 'calendar', label: 'Calendar', icon: <IconCalendar />, onClick: () => setTool('calendar') },
      ]} />
    </div>
  );

  const notesView = (
    <div className="main-body" data-testid="office-notes">
      <SubHeader back="OFFICE" onBack={() => setTool('home')} title="Notes" right={<button className="btn" onClick={() => setNote(emptyNote())}>NEW</button>} />
      <div className="marking">{SEC_OFFICIAL}</div>
      <div className="row">
        <input className="field grow" placeholder="Title" value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })} data-testid="note-title" />
      </div>
      <div className="c-grey note-meta">RECORDED {note.created || dtgZ(new Date(now))} · {userTag()}</div>
      <textarea className="field note-body" value={note.body} onChange={(e) => setNote({ ...note, body: e.target.value })} data-testid="note-body" />
      <div className="row">
        <button className="btn sel" onClick={() => void saveNote()} data-testid="note-save">SAVE</button>
        {note.file && <ConfirmButton label="DELETE" confirmLabel="CONFIRM DELETE" onConfirm={() => void deleteNote()} />}
      </div>
    </div>
  );

  const calcView = (
    <div className="main-body" data-testid="office-calc">
      <SubHeader back="OFFICE" onBack={() => setTool('home')} title="Calculator"
        right={<span className="row">{(['DEG', 'RAD'] as AngleMode[]).map((m) => <button key={m} className={`btn${mode === m ? ' sel' : ''}`} onClick={() => setMode(m)}>{m}</button>)}</span>} />
      <input className="field calc-expr" value={expr} onChange={(e) => setExpr(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') calc(); }} placeholder="e.g. 2*sin(30)+sqrt(16)" data-testid="calc-expr" />
      <div className={`calc-result${result.startsWith('ERROR') ? ' c-red' : ''}`} data-testid="calc-result">{result || ' '}</div>
      <div className="calc-keys">
        {KEYS.flat().map((k) => <button key={k} className="btn" onClick={() => press(k)}>{k}</button>)}
      </div>
      <div className="row" style={{ marginTop: '0.8rem' }}>
        <button className="btn sel calc-eq" onClick={calc} data-testid="calc-eq">=</button>
        <input className="field" style={{ width: '22rem' }} placeholder="Name this calculation" value={calcName} onChange={(e) => setCalcName(e.target.value)} data-testid="calc-name" />
        <button className="btn" onClick={saveCalc} data-testid="calc-save">SAVE</button>
      </div>
    </div>
  );

  const timeView = (
    <div className="main-body" data-testid="office-time">
      <SubHeader back="OFFICE" onBack={() => setTool('home')} title="Time" />
      <div className="row timer-new">
        <input className="field" style={{ width: '20rem' }} placeholder="Timer name" value={tName} onChange={(e) => setTName(e.target.value)} data-testid="timer-name" />
        {(['stopwatch', 'countdown'] as const).map((k) => <button key={k} className={`btn${tKind === k ? ' sel' : ''}`} onClick={() => setTKind(k)} data-testid={`timer-kind-${k}`}>{k.toUpperCase()}</button>)}
        {tKind === 'countdown' && (['h', 'm', 's'] as const).map((u) => (
          <label key={u} className="row"><input className="field" style={{ width: '5.5rem' }} type="number" min={0} max={u === 'h' ? 99 : 59} value={tDur[u]}
            onChange={(e) => setTDur({ ...tDur, [u]: Math.max(0, Math.min(u === 'h' ? 99 : 59, Number(e.target.value) || 0)) })} data-testid={`timer-${u}`} />{u}</label>
        ))}
        <button className="btn sel" onClick={addTimer} data-testid="timer-add">ADD</button>
      </div>
      <div className="timers">
        {timers.timers.map((t) => (
          <div key={t.id} className={`timer-row${timers.bannerId === t.id ? ' pinned' : ''}`} data-testid="timer-row">
            <input className="field tname" value={t.name} onChange={(e) => mutate(t.id, (x) => ({ ...x, name: e.target.value.slice(0, 30) }))} aria-label="Timer name" />
            <span className="tkind">{t.kind === 'countdown' ? 'CD' : 'SW'}</span>
            <span className="tval" data-testid="timer-value">{fmtT(displayMs(t, now))}</span>
            {isRunning(t)
              ? <button className="btn" onClick={() => mutate(t.id, (x) => pause(x, Date.now()))}>PAUSE</button>
              : <button className="btn sel" onClick={() => mutate(t.id, (x) => start(x, Date.now()))} data-testid="timer-start">START</button>}
            <button className="btn" onClick={() => mutate(t.id, (x) => lap(x, Date.now()))}>RECORD</button>
            <button className="btn" onClick={() => mutate(t.id, reset)}>RESET</button>
            <button className={`btn${timers.bannerId === t.id ? ' sel' : ''}`} onClick={() => updateTimers((f) => ({ ...f, bannerId: f.bannerId === t.id ? null : t.id }))} data-testid="timer-pin">
              {timers.bannerId === t.id ? 'ON BANNER' : 'TO BANNER'}
            </button>
            <ConfirmButton label="✕" confirmLabel="DELETE?" onConfirm={() => updateTimers((f) => ({ ...f, timers: f.timers.filter((x) => x.id !== t.id), bannerId: f.bannerId === t.id ? null : f.bannerId }))} />
          </div>
        ))}
        {!timers.timers.length && <p className="c-grey">No timers. Add one above; the timer marked ON BANNER shows in the top bar under its own name.</p>}
      </div>
    </div>
  );

  const dayEvents = cal.data.events.filter((e) => e.date === day);
  const calView = (
    <div className="main-body" data-testid="office-calendar">
      <SubHeader back="OFFICE" onBack={() => setTool('home')} title="Calendar" />
      <div className="row cal-nav">
        <button className="btn" disabled={month - 12 < bounds.min} onClick={() => setMonth((m) => clampMonth(m - 12, today))}>«</button>
        <button className="btn" disabled={month <= bounds.min} onClick={() => setMonth((m) => clampMonth(m - 1, today))} data-testid="cal-prev">‹</button>
        <span className="cal-title" data-testid="cal-title">{MONTHS[mo]} {yr}</span>
        <button className="btn" disabled={month >= bounds.max} onClick={() => setMonth((m) => clampMonth(m + 1, today))} data-testid="cal-next">›</button>
        <button className="btn" disabled={month + 12 > bounds.max} onClick={() => setMonth((m) => clampMonth(m + 12, today))}>»</button>
        <button className="btn" onClick={() => { setMonth(today.getFullYear() * 12 + today.getMonth()); setDay(ymd(today)); }}>TODAY</button>
      </div>
      <div className="cal-grid">
        {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => <span key={d} className="cal-dow">{d}</span>)}
        {monthGrid(yr, mo).map((d) => {
          const k = ymd(d);
          const n = cal.data.events.filter((e) => e.date === k).length;
          return (
            <button key={k} className={`cal-day${d.getMonth() !== mo ? ' out' : ''}${k === ymd(today) ? ' today' : ''}${k === day ? ' sel' : ''}`} onClick={() => setDay(k)} data-testid={`cal-${k}`}>
              {d.getDate()}{n > 0 && <span className="cal-dot">{n}</span>}
            </button>
          );
        })}
      </div>
      <div className="cal-day-panel">
        <b>{day}</b>
        {dayEvents.map((e) => (
          <div key={e.id} className="row cal-ev"><span>{e.time ? `${e.time} ` : ''}{e.title}</span><span className="c-grey">{e.notes}</span><span className="grow" />
            <ConfirmButton label="✕" confirmLabel="DELETE?" onConfirm={() => cal.save({ version: 1, events: cal.data.events.filter((x) => x.id !== e.id) })} /></div>
        ))}
        <div className="row">
          <input className="field" style={{ width: '8rem' }} placeholder="HHMM" value={ev.time} onChange={(e) => setEv({ ...ev, time: e.target.value })} data-testid="ev-time" />
          <input className="field grow" placeholder="Event title" value={ev.title} onChange={(e) => setEv({ ...ev, title: e.target.value })} data-testid="ev-title" />
          <input className="field grow" placeholder="Notes" value={ev.notes} onChange={(e) => setEv({ ...ev, notes: e.target.value })} />
          <button className="btn sel" onClick={addEvent} data-testid="ev-add">ADD</button>
        </div>
      </div>
    </div>
  );

  // ---- side panel: saved items for the current tool
  const side = tool === 'calc' ? (
    <><h3>Saved calculations</h3>
      <div className="saved-list" data-testid="saved-calcs">{calcs.data.items.map((c) => (
        <div key={c.id} className="saved-item">
          <button className="linkish" onClick={() => { setExpr(c.expr); setMode(c.mode); setResult(c.result); }}><b>{c.name}</b><br />{c.expr} = {c.result}</button>
          <ConfirmButton className="btn ghost" label="✕" confirmLabel="?" onConfirm={() => calcs.save({ version: 1, items: calcs.data.items.filter((x) => x.id !== c.id) })} />
        </div>))}
        {!calcs.data.items.length && <span className="c-grey">None saved</span>}</div></>
  ) : tool === 'time' ? (
    <><h3>Timers & recorded times</h3>
      <div className="saved-list">{timers.timers.map((t) => (
        <div key={t.id} className="saved-item col"><b>{t.name}{timers.bannerId === t.id ? ' ◆' : ''}</b>
          {t.laps.map((l, i) => <span key={i}>#{i + 1} {fmtT(l)}</span>)}</div>))}</div></>
  ) : tool === 'calendar' ? (
    <><h3>Upcoming events</h3>
      <div className="saved-list">{cal.data.events.filter((e) => e.date >= ymd(today)).slice(0, 40).map((e) => (
        <button key={e.id} className="linkish saved-item" onClick={() => { const [y, m] = e.date.split('-').map(Number); setMonth(clampMonth(y * 12 + m - 1, today)); setDay(e.date); }}>
          <b>{e.date} {e.time}</b><br />{e.title}</button>))}</div></>
  ) : (
    <><h3>Saved notes</h3>
      <div className="saved-list" data-testid="notes-list">{notes.list.map((n) => (
        <button key={n.path} className="linkish saved-item" onClick={() => void openNote(n)} data-testid={`note-${n.name}`}>{n.name.replace(/\.txt$/, '')}</button>))}
        {!notes.list.length && <span className="c-grey">No notes</span>}</div></>
  );

  return (
    <AppFrame slots={slots} title="Office" icon={<IconText />}
      main={tool === 'home' ? home : tool === 'notes' ? notesView : tool === 'calc' ? calcView : tool === 'time' ? timeView : calView}
      side={side}
      bottom={<div>
        {tool === 'calc' ? 'Functions: sin cos tan asin acos atan sqrt ln log abs · ^ power · ! factorial · % modulo · ans = last result · Enter or = to calculate.'
          : tool === 'time' ? 'Timers keep running when you leave Office. TO BANNER shows a timer (stopwatch or countdown) in the top bar under its name. RECORD stores a split time.'
          : tool === 'calendar' ? 'Navigate up to 5 years either side of today. Select a day, then add events.'
          : `Notes are saved as text in GRAYGUSE PC › office › notes with the ${SEC_OFFICIAL} marking.`}
      </div>}
    />
  );
}

export { Labeled };
