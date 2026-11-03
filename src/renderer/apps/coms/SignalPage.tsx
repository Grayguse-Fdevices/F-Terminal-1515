/** Coms › Signal: link GrayGuse as a Signal linked device (signal-cli), elect up to 5 chats, read/send. */
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { SubHeader } from '../../components/ui';
import type { SignalChat, SignalMessage, SignalState } from '../../../core/ipcContract';
import { errText, type PageParts } from './common';

export function useSignalPage(visible: boolean, onBack: () => void): PageParts {
  const [st, setSt] = useState<SignalState | null>(null);
  const [qr, setQr] = useState('');
  const [chat, setChat] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Record<string, SignalMessage[]>>({});
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const toast = useUi.getState().toast;
  useEffect(() => api.signal.onState(setSt), []);
  useEffect(() => api.signal.onMessage((m) => setMsgs((x) => ({ ...x, [m.chatId]: [...(x[m.chatId] ?? []), m].slice(-300) }))), []);
  useEffect(() => { if (visible) void api.signal.state().then(setSt); }, [visible]);
  useEffect(() => { if (st?.linkUri) void api.signal.qr(st.linkUri).then(setQr); else setQr(''); }, [st?.linkUri]);
  useEffect(() => { if (chat && !msgs[chat]) void api.signal.history(chat).then((h) => setMsgs((x) => ({ ...x, [chat]: h }))); }, [chat, msgs]);
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight); }, [msgs, chat]);

  const elected = st?.elected ?? [];
  const toggleElect = (c: SignalChat) => {
    const on = elected.some((e) => e.id === c.id);
    if (!on && elected.length >= 5) { toast('MAXIMUM 5 CHATS', 'warn'); return; }
    void api.signal.elect(on ? elected.filter((e) => e.id !== c.id) : [...elected, c]);
  };
  const send = async () => {
    if (!chat || !text.trim()) return;
    try { await api.signal.send(chat, text.trim()); setText(''); } catch (e) { toast(`SIGNAL: ${errText(e)}`, 'warn'); }
  };

  const main = (
    <div className="main-body coms" data-testid="coms-signal">
      <SubHeader back="COMS" onBack={onBack} title="Signal" right={<span className="tag amber">UNOFFICIAL CLIENT (signal-cli)</span>} />
      {!st?.exe && (
        <div className="msg-err" data-testid="signal-missing">SIGNAL-CLI NOT INSTALLED. Install Java 21+ and signal-cli, then place it in GRAYGUSE PC › tools › signal-cli (bin\signal-cli.bat).</div>
      )}
      {st?.exe && !st.linked && (
        <div>
          <p>Link GrayGuse to your Signal phone (Signal › Settings › Linked devices › +).</p>
          {st.linking ? (
            <div className="row" style={{ alignItems: 'flex-start' }}>
              {qr ? <div className="qr" data-testid="signal-qr" dangerouslySetInnerHTML={{ __html: qr }} /> : <span>Preparing…</span>}
              <button className="btn" onClick={() => void api.signal.cancelLink()}>CANCEL</button>
            </div>
          ) : <button className="btn sel" onClick={() => void api.signal.link().catch((e) => toast(errText(e), 'warn'))} data-testid="signal-link">LINK DEVICE</button>}
        </div>
      )}
      {st?.linked && (
        <>
          <div className="row"><b>{st.account}</b>
            <button className={`btn${st.running ? ' sel' : ''}`} onClick={async () => setSt(await api.signal.enable(!st.running))} data-testid="signal-toggle">{st.running ? 'FORWARDING ON' : 'FORWARDING OFF'}</button>
            {st.error && <span className="c-red">{st.error}</span>}</div>
          <div className="row tabs">{elected.map((c) => <button key={c.id} className={`btn${chat === c.id ? ' sel' : ''}`} onClick={() => setChat(c.id)}>{c.group ? '👥 ' : ''}{c.name}</button>)}</div>
          {chat ? (
            <>
              <div className="chat" ref={box} data-testid="signal-chat" style={{ minHeight: '30vh' }}>
                {(msgs[chat] ?? []).map((m, i) => <div key={i} className={`chat-msg ${m.outgoing ? 'user' : 'assistant'}`}><b>{m.outgoing ? 'YOU' : m.fromName}</b> <span className="c-grey small">{new Date(m.at).toLocaleTimeString()}</span><div className="chat-text">{m.text}</div></div>)}
              </div>
              <div className="row"><textarea className="field grow" rows={2} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} />
                <button className="btn sel" onClick={() => void send()} disabled={!st.running}>SEND</button></div>
            </>
          ) : <p className="c-grey">Elect up to 5 chats in the side panel, then pick one above.</p>}
        </>
      )}
    </div>
  );
  const side = st?.linked ? (
    <><h3>Chats ({elected.length}/5)</h3>
      <button className="btn dark" onClick={() => void api.signal.refresh().catch((e) => toast(errText(e), 'warn'))} disabled={!st.running}>REFRESH LIST</button>
      <div className="saved-list" data-testid="signal-available">{(st.available.length ? st.available : elected).map((c) => (
        <label key={c.id} className="saved-item"><span>{c.group ? '👥 ' : ''}{c.name}</span><input type="checkbox" checked={elected.some((e) => e.id === c.id)} onChange={() => toggleElect(c)} /></label>))}</div></>
  ) : <><h3>Signal</h3><p className="small">Not linked.</p></>;
  return { main, side, bottom: <div>Messages from the elected chats are forwarded while online and are not saved to disk. F3 stops Signal. signal-cli is an unofficial client and may need updating when Signal changes.</div> };
}
