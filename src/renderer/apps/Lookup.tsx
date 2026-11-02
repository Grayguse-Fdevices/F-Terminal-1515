/** Lookup: Local Files (GRAYGUSE PC), Saved Articles (PDFs), and a local LLM started from AI media (USB). */
import { useEffect, useRef, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconFolder, IconGlobe, IconSearch, IconStar } from '../components/icons';
import { BigBoxes, SubHeader } from '../components/ui';
import { FileBrowser } from '../components/FileBrowser';
import { FileViewer } from '../components/Viewers';
import { api } from '../api';
import { pcPath } from '../store';
import { GG, type FsEntry } from '../../core/ggpc';
import { splitThinking, type LlmMessage, type LlmStatus } from '../../core/llm';

type View = 'home' | 'files' | 'articles' | 'llm';
interface ChatMsg { role: 'user' | 'assistant'; content: string; reasoning: string; error?: string; pending?: boolean }
let chatId = 1;

const SYSTEM = 'You are the offline reference assistant on a GrayGuse field terminal. Answer concisely and practically. If unsure, say so.';

export function Lookup({ slots, active }: AppProps) {
  const [view, setView] = useState<View>('home');
  const [open, setOpen] = useState<FsEntry | null>(null);
  const [st, setSt] = useState<LlmStatus | null>(null);
  const [model, setModel] = useState('');
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const current = useRef<number | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => api.llm.onStatus((s) => { setSt(s); if (s.model) setModel(s.model); }), []);
  // Poll for AI media while the LLM page is open and nothing is running.
  useEffect(() => {
    if (!active || view !== 'llm') return;
    const scan = () => void api.llm.detect().then((s) => { setSt(s); if (!model && s.model) setModel(s.model); });
    scan();
    const t = setInterval(() => { if (!st || st.phase === 'no-media' || st.phase === 'error' || st.phase === 'ready') scan(); }, 4000);
    return () => clearInterval(t);
  }, [active, view, st?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => api.llm.onChunk((c) => {
    if (c.id !== current.current) return;
    setMsgs((m) => {
      const last = m[m.length - 1];
      if (!last || last.role !== 'assistant') return m;
      const raw = last.content + (c.text ?? '');
      const upd: ChatMsg = { ...last, content: raw, reasoning: last.reasoning + (c.reasoning ?? ''), pending: !c.done, error: c.error && c.error !== 'STOPPED' ? c.error : last.error };
      return [...m.slice(0, -1), upd];
    });
    if (c.done) current.current = null;
  }), []);
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [msgs]);

  const send = () => {
    const q = input.trim();
    if (!q || current.current !== null || st?.phase !== 'running') return;
    const history: LlmMessage[] = [{ role: 'system', content: SYSTEM }, ...msgs.filter((m) => !m.error).map((m) => ({ role: m.role, content: splitThinking(m.content).answer })), { role: 'user', content: q }];
    const id = chatId++;
    current.current = id;
    setMsgs((m) => [...m, { role: 'user', content: q, reasoning: '' }, { role: 'assistant', content: '', reasoning: '', pending: true }]);
    setInput('');
    api.llm.chat(id, history);
  };

  const filesView = open ? <FileViewer entry={open} back={view === 'articles' ? 'ARTICLES' : 'FILES'} onBack={() => setOpen(null)} /> : (
    <div className="main-body fill">
      <SubHeader back="LOOKUP" onBack={() => setView('home')} title={view === 'articles' ? 'Saved Articles' : 'Local Files'} />
      {view === 'articles'
        ? <FileBrowser key="articles" lockTo={pcPath(GG.articles)} filter={(e) => e.kind === 'pdf'} onOpen={setOpen} testid="fb-articles" />
        : <FileBrowser key="files" onOpen={setOpen} testid="fb-files" />}
    </div>
  );

  const phase = st?.phase ?? 'no-media';
  const llmView = (
    <div className="main-body fill" data-testid="lookup-llm">
      <SubHeader back="LOOKUP" onBack={() => setView('home')} title="LLM" right={<span className={`tag ${phase === 'running' ? '' : 'amber'}`} data-testid="llm-phase">{st?.detail ?? 'CHECKING…'}</span>} />
      {phase === 'no-media' && (
        <div className="insert-media" data-testid="insert-media"><IconStar /><div>INSERT AI MEDIA</div><span className="c-grey">USB with GRAYGUSE_AI\runtime\llama-server.exe and GRAYGUSE_AI\models\*.gguf</span>
          <button className="btn" onClick={() => void api.llm.detect().then(setSt)}>RESCAN</button></div>
      )}
      {(phase === 'ready' || phase === 'error') && st && st.models.length > 0 && (
        <div className="row">
          <select className="field" style={{ width: '40rem' }} value={model} onChange={(e) => setModel(e.target.value)} data-testid="llm-model">
            {st.models.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <button className="btn sel" onClick={() => void api.llm.start(model || st.models[0]).then(setSt)} data-testid="llm-start">START</button>
        </div>
      )}
      {phase === 'error' && <div className="msg-err">{st?.detail}</div>}
      {phase === 'starting' && <div className="insert-media"><div>LOADING MODEL…</div><span className="c-grey">Large models from USB can take a few minutes.</span></div>}
      {phase === 'running' && (
        <>
          <div className="chat" ref={log} data-testid="chat">
            {msgs.map((m, i) => {
              const { reasoning, answer } = splitThinking(m.content);
              const think = (m.reasoning + reasoning).trim();
              return (
                <div key={i} className={`chat-msg ${m.role}`}>
                  <b>{m.role === 'user' ? 'YOU' : 'LLM'}</b>
                  {think && <details className="think"><summary>{m.pending && !answer ? 'THINKING…' : 'REASONING'}</summary>{think}</details>}
                  <div className="chat-text">{answer || (m.pending ? '…' : '')}</div>
                  {m.error && <div className="c-red">{m.error}</div>}
                </div>
              );
            })}
            {!msgs.length && <span className="c-grey">Ask a question. Answers come from the local model only – verify critical information.</span>}
          </div>
          <div className="row">
            <textarea className="field grow" rows={2} value={input} onChange={(e) => setInput(e.target.value)} data-testid="llm-input"
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
            {current.current !== null
              ? <button className="btn sel" onClick={() => current.current !== null && api.llm.abort(current.current)}>STOP</button>
              : <button className="btn sel" onClick={send} data-testid="llm-send">SEND</button>}
          </div>
        </>
      )}
    </div>
  );

  const main = view === 'home' ? (
    <div className="main-body" data-testid="lookup-home">
      <h1><IconSearch />Lookup</h1>
      <BigBoxes items={[
        { id: 'files', label: 'Local Files', icon: <IconFolder />, onClick: () => { setOpen(null); setView('files'); } },
        { id: 'articles', label: 'Saved Articles', icon: <IconGlobe />, onClick: () => { setOpen(null); setView('articles'); } },
        { id: 'llm', label: 'LLM', icon: <IconStar />, onClick: () => setView('llm') },
      ]} />
    </div>
  ) : view === 'llm' ? llmView : filesView;

  return (
    <AppFrame slots={slots} title="Lookup" icon={<IconSearch />} main={main}
      side={view === 'llm' ? (
        <><h3>AI runtime</h3>
          <p>Status: <b>{st?.detail ?? '—'}</b></p>
          {st?.mediaPath && <p className="small">Media: {st.mediaPath}</p>}
          {phase === 'running' && <><button className="btn dark" onClick={() => void api.llm.stop()} data-testid="llm-stop">STOP RUNTIME</button>{' '}
            <button className="btn dark" onClick={() => setMsgs([])}>CLEAR CHAT</button></>}
        </>
      ) : (
        <><h3>Folders</h3><p className="small">Local Files opens GRAYGUSE PC. Saved Articles lists PDFs in GRAYGUSE PC › articles. Use the search box to find files by name.</p></>
      )}
      bottom={<div>{view === 'llm' ? 'Lookup works without an LLM. The model runs only on this computer (127.0.0.1) – nothing is sent online. Remove the AI media only after STOP RUNTIME.' : 'Copy PDFs into GRAYGUSE PC › articles to make them available here.'}</div>}
    />
  );
}
