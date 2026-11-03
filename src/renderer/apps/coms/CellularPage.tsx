/**
 * Coms › Cellular: phone link (KDE Connect protocol, phone runs the KDE Connect app), dialler (opens the phone's
 * dialler – confirm on the phone), SMS, and the shared encrypted contacts document.
 */
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useUi } from '../../store';
import { uid } from '../../useJsonFile';
import { ConfirmButton, SubHeader } from '../../components/ui';
import { cleanNumber, type Contact, type ContactsDoc } from '../../../core/contacts';
import type { KdeState } from '../../../core/ipcContract';
import { type PageParts } from './common';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
type Sms = { address: string; body: string; date: number; incoming: boolean; thread: number };

export function useCellularPage(visible: boolean, appActive: boolean, onBack: () => void): PageParts {
  const [kde, setKde] = useState<KdeState | null>(null);
  const [number, setNumber] = useState('');
  const [smsText, setSmsText] = useState('');
  const [sms, setSms] = useState<Sms[]>([]);
  const [ip, setIp] = useState('');
  // contacts
  const [locked, setLocked] = useState(true);
  const [key, setKey] = useState('');
  const [msg, setMsg] = useState('');
  const [doc, setDoc] = useState<ContactsDoc | null>(null);
  const [edit, setEdit] = useState<Contact | null>(null);
  const [q, setQ] = useState('');
  const session = useUi((s) => s.session);
  const toast = useUi.getState().toast;

  useEffect(() => api.kde.onState(setKde), []);
  useEffect(() => api.kde.onEvent((e) => { if (e.kind === 'sms') setSms(e.messages.sort((a, b) => b.date - a.date)); }), []);
  useEffect(() => { if (visible) void api.kde.state().then(setKde); }, [visible]);
  // Contacts lock whenever the page/app is left.
  useEffect(() => { if (!visible || !appActive) { if (!locked) void api.contacts.lock(); setLocked(true); setDoc(null); setEdit(null); } }, [visible, appActive]); // eslint-disable-line react-hooks/exhaustive-deps

  const phone = kde?.devices.find((d) => d.paired && d.reachable) ?? null;
  const unlock = async () => {
    const r = await api.contacts.unlock(key); setKey('');
    if (r === 'ok') { setLocked(false); setMsg(''); setDoc(await api.contacts.get()); }
    else setMsg(r === 'not-set-up' ? 'SHARED CONTACTS NOT SET UP – ADMIN: SYSFUNC › USERS' : 'INCORRECT ENCRYPTION KEY');
  };
  const save = async (d: ContactsDoc) => { try { setDoc(await api.contacts.save(d)); toast('CONTACTS SAVED (ENCRYPTED)'); } catch (e) { setLocked(true); setMsg(String(e).includes('LOCKED') ? 'LOCKED AFTER INACTIVITY' : String(e)); } };
  const dial = async (n: string) => {
    if (!phone) { toast('NO PAIRED PHONE CONNECTED', 'warn'); return; }
    if (!cleanNumber(n)) return;
    toast((await api.kde.dial(phone.id, n)) ? `DIALLING ${n} – CONFIRM ON THE PHONE` : 'DIAL FAILED', 'info', 5000);
  };
  const sendSms = async (n: string, t: string) => {
    if (!phone) { toast('NO PAIRED PHONE CONNECTED', 'warn'); return; }
    if (!cleanNumber(n) || !t.trim()) return;
    toast((await api.kde.sms(phone.id, n, t)) ? `SMS SENT TO ${n}` : 'SMS FAILED', 'info');
    setSmsText('');
  };
  const contacts = (doc?.contacts ?? []).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || c.numbers.some((x) => x.number.includes(q)));
  const by = `USER${session?.userNumber ?? ''}`;

  const phonePanel = (
    <>
      <div className="row">
        <b>PHONE LINK</b>
        <button className={`btn${kde?.running ? ' sel' : ''}`} onClick={async () => setKde(await api.kde.enable(!kde?.running))} data-testid="kde-toggle">{kde?.running ? 'ON' : 'OFF'}</button>
        {kde?.error && <span className="c-red">{kde.error}</span>}
      </div>
      <div className="net-list" data-testid="kde-devices">
        {(kde?.devices ?? []).map((d) => (
          <div key={d.id} className="net-row">
            <b>{d.name}</b><span className={d.reachable ? 'c-green' : 'c-grey'}>{d.reachable ? 'CONNECTED' : 'OFFLINE'}</span>
            {d.battery !== null && <span>🔋 {d.battery}%{d.charging ? ' ⚡' : ''}</span>}
            <span className="grow" />
            {d.pairState === 'incoming' ? <><button className="btn sel" onClick={() => void api.kde.answer(d.id, true)}>ACCEPT PAIR</button><button className="btn" onClick={() => void api.kde.answer(d.id, false)}>REJECT</button></>
              : d.paired ? <ConfirmButton label="UNPAIR" confirmLabel="CONFIRM" onConfirm={() => void api.kde.unpair(d.id)} />
              : d.pairState === 'requested' ? <span className="c-amber">ACCEPT ON THE PHONE…</span>
              : <button className="btn" disabled={!d.reachable} onClick={() => void api.kde.pair(d.id)}>PAIR</button>}
          </div>
        ))}
        {kde?.running && !kde.devices.length && <span className="c-grey">SEARCHING… open KDE Connect on the phone (same network).</span>}
      </div>
      {kde?.running && <div className="row"><input className="field" style={{ width: '18rem' }} placeholder="Phone IP (optional)" value={ip} onChange={(e) => setIp(e.target.value)} /><button className="btn" onClick={() => void api.kde.connectTo(ip)}>ADD BY IP</button></div>}
    </>
  );

  const dialler = (
    <div className="dialler">
      <input className="field dial-num" value={number} onChange={(e) => setNumber(cleanNumber(e.target.value))} placeholder="Number" data-testid="dial-number" />
      <div className="dial-keys">{KEYS.map((k) => <button key={k} className="btn" onClick={() => setNumber((n) => cleanNumber(n + k))}>{k}</button>)}</div>
      <div className="row">
        <button className="btn sel" onClick={() => void dial(number)} data-testid="dial-call">CALL</button>
        <button className="btn" onClick={() => setNumber((n) => n.slice(0, -1))}>⌫</button>
      </div>
      <textarea className="field" rows={2} placeholder="SMS text" value={smsText} onChange={(e) => setSmsText(e.target.value)} />
      <button className="btn" onClick={() => void sendSms(number, smsText)}>SEND SMS</button>
    </div>
  );

  const contactEditor = edit && (
    <div className="contact-edit" data-testid="contact-edit">
      <input className="field" placeholder="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} data-testid="contact-name" />
      {edit.numbers.map((n, i) => (
        <div key={i} className="row">
          <input className="field" style={{ width: '10rem' }} placeholder="Label" value={n.label} onChange={(e) => setEdit({ ...edit, numbers: edit.numbers.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} />
          <input className="field" style={{ width: '20rem' }} placeholder="Number" value={n.number} onChange={(e) => setEdit({ ...edit, numbers: edit.numbers.map((x, k) => (k === i ? { ...x, number: cleanNumber(e.target.value) } : x)) })} data-testid={`contact-num-${i}`} />
          <button className="btn" onClick={() => void dial(n.number)}>CALL</button>
          <button className="btn" onClick={() => setNumber(n.number)}>TO DIALLER</button>
        </div>
      ))}
      <button className="btn" onClick={() => setEdit({ ...edit, numbers: [...edit.numbers, { label: '', number: '' }] })}>+ NUMBER</button>
      <textarea className="field" rows={4} placeholder="Notes" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} data-testid="contact-notes" />
      <div className="row">
        <button className="btn sel" data-testid="contact-save" onClick={() => {
          if (!doc || !edit.name.trim()) return;
          const c = { ...edit, name: edit.name.trim(), numbers: edit.numbers.filter((x) => x.number), updatedAt: Date.now(), updatedBy: by };
          void save({ ...doc, contacts: [...doc.contacts.filter((x) => x.id !== c.id), c].sort((a, b) => a.name.localeCompare(b.name)) });
          setEdit(c);
        }}>SAVE</button>
        <ConfirmButton label="DELETE" confirmLabel="CONFIRM DELETE" onConfirm={() => { if (doc) void save({ ...doc, contacts: doc.contacts.filter((x) => x.id !== edit.id) }); setEdit(null); }} />
        <button className="btn" onClick={() => setEdit(null)}>CLOSE</button>
      </div>
    </div>
  );

  const main = (
    <div className="main-body coms" data-testid="coms-cellular">
      <SubHeader back="COMS" onBack={onBack} title="Cellular" right={<span className="tag amber">CALL AUDIO STAYS ON THE PHONE</span>} />
      <div className="cell-grid">
        <div>{phonePanel}{dialler}</div>
        <div>
          {edit ? contactEditor : (
            <>
              <h3>Recent SMS</h3>
              <div className="sms-list">{sms.slice(0, 30).map((m, i) => <div key={i} className={m.incoming ? '' : 'c-grey'}><b>{m.address}</b> {m.body}</div>)}
                {!sms.length && <span className="c-grey">{phone ? <button className="btn" onClick={() => void api.kde.conversations(phone.id)}>LOAD CONVERSATIONS</button> : 'Pair a phone to see SMS.'}</span>}</div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  const side = locked ? (
    <><h3>Contacts (encrypted)</h3>
      <input className="field" type="password" placeholder="Your encryption key" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void unlock(); }} data-testid="contacts-key" />
      <button className="btn dark" style={{ marginTop: '0.5rem' }} onClick={() => void unlock()} data-testid="contacts-unlock">UNLOCK</button>
      {msg && <p className="c-red" data-testid="contacts-msg">{msg}</p>}</>
  ) : (
    <><h3>This phone</h3>
      <div className="row"><input className="field" placeholder="Name" value={doc?.phone?.name ?? ''} onChange={(e) => doc && setDoc({ ...doc, phone: { name: e.target.value, number: doc.phone?.number ?? '' } })} />
        <input className="field" placeholder="Number" value={doc?.phone?.number ?? ''} onChange={(e) => doc && setDoc({ ...doc, phone: { name: doc.phone?.name ?? '', number: cleanNumber(e.target.value) } })} data-testid="phone-number" />
        <button className="btn dark" onClick={() => doc && void save(doc)}>SAVE</button></div>
      <h3>Contacts</h3>
      <div className="row"><input className="field" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn dark" data-testid="contact-new" onClick={() => setEdit({ id: uid(), name: '', numbers: [{ label: 'mobile', number: '' }], notes: '', updatedAt: 0, updatedBy: by })}>NEW</button></div>
      <div className="saved-list" data-testid="contacts-list">{contacts.map((c) => (
        <button key={c.id} className={`linkish saved-item${edit?.id === c.id ? ' cur' : ''}`} onClick={() => setEdit(c)}><b>{c.name}</b><br /><span className="c-grey">{c.numbers[0]?.number ?? ''}</span></button>))}
        {!contacts.length && <span className="c-grey">No contacts</span>}</div>
      <button className="btn dark" onClick={() => { void api.contacts.lock(); setLocked(true); setDoc(null); setEdit(null); }}>LOCK</button></>
  );
  return { main, side, bottom: <div>Phone link uses the KDE Connect app on the phone (same network). CALL opens the phone’s dialler – confirm on the phone. Contacts are one shared document, encrypted; each user opens it with their own key. [SEC=OFFICIAL]</div> };
}
