/** Night message, PTT WAIT, Quiet blackout, toasts and the F10 sign-out / zeroise dialogs. */
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useUi } from '../store';
import { confirmZeroise, signOut } from '../fkeyDispatch';
import { DriveSetup } from './DriveSetup';
import type { PlatformInfo } from '../../core/ipcContract';
import { ackAlert } from '../officeTimers';
import { startSiren } from '../tones';

export function Overlays() {
  const headphones = useUi((s) => s.headphonesMsg);
  const toasts = useUi((s) => s.toasts);
  const dialog = useUi((s) => s.dialog);
  const screen = useUi((s) => s.screen);
  const ptt = useUi((s) => s.ptt);
  const alerts = useUi((s) => s.alerts);
  const night = useUi((s) => s.night);
  const quiet = useUi((s) => s.quiet);
  const muted = useUi((s) => s.snapshot?.volume.kind === 'ok' && s.snapshot.volume.value.muted);

  // Zeroise screen: fast siren from the three tones – not in Night, Quiet, or when audio is already muted.
  useEffect(() => {
    if (dialog !== 'zeroise' || night || quiet || muted) return;
    return startSiren();
  }, [dialog, night, quiet, muted]);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') useUi.getState().set({ dialog: null }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]);

  const cancel = () => useUi.getState().set({ dialog: null });
  const [setupKey, setSetupKey] = useState('');
  const [setupErr, setSetupErr] = useState('');
  const setupContacts = async () => {
    const r = await api.shared.initContacts(setupKey);
    setSetupKey('');
    if (r.ok) { cancel(); useUi.getState().toast('SHARED CONTACTS SET UP'); } else setSetupErr(r.error ?? 'FAILED');
  };

  return (
    <>
      {headphones && <div className="ov-msg msg-info" role="status" data-testid="headphones"><b>NIGHT</b> HEADPHONES RECOMMENDED</div>}
      {screen === 'shell' && ptt === 'wait' && <div className="ov-msg msg-info" role="status" data-testid="ptt-wait"><b>PTT</b> WAIT</div>}
      {screen === 'shell' && toasts.length > 0 && (
        <div className="toasts" role="status">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind === 'info' || t.kind === 'msg' ? 'msg-info' : 'msg-warn'}`} data-testid="toast" data-kind={t.kind}>
              {t.kind === 'info' && <b>MSG</b>}{t.kind === 'msg' && <><b>MSG</b>{'- '}</>}{t.text}
            </div>
          ))}
        </div>
      )}
      {screen === 'shell' && alerts.length > 0 && (
        <>
          {alerts.filter((a) => a.banner).map((a) => (
            <div key={a.timerId} className="cd-alert banner msg-info" role="alertdialog" data-testid="cd-alert-banner">
              <b>TIMER</b><span>{a.name.toUpperCase()} – TIME UP</span>
              <button className="btn ack" onClick={() => ackAlert(a.timerId)} data-testid="cd-ack">ACK</button>
            </div>
          ))}
          <div className="cd-corner">
            {alerts.filter((a) => !a.banner).map((a) => (
              <div key={a.timerId} className="cd-alert msg-info" role="alertdialog" data-testid="cd-alert-corner">
                <b>TIMER</b><span>{a.name.toUpperCase()} – TIME UP</span>
                <button className="btn ack" onClick={() => ackAlert(a.timerId)} data-testid="cd-ack">ACK</button>
              </div>
            ))}
          </div>
        </>
      )}
      {screen === 'shell' && dialog === 'drives' && <DriveSetup />}
      {screen === 'shell' && dialog === 'contacts-setup' && (
        <div className="dialog-back" data-testid="dialog-contacts-setup">
          <div className="dialog" role="dialog" aria-label="Set up shared contacts">
            <h2>SET UP SHARED CONTACTS</h2>
            <p>GrayGuse stores Cellular contacts in one encrypted document shared by all users. Enter <b>your encryption key</b> once to create it. Other users open it with their own keys.</p>
            <input className="field" type="password" value={setupKey} autoFocus onChange={(e) => { setSetupKey(e.target.value); setSetupErr(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') void setupContacts(); }} data-testid="contacts-setup-key" style={{ background: '#fff', color: '#000', borderColor: '#000' }} />
            {setupErr && <p className="c-red">{setupErr}</p>}
            <div className="actions">
              <button className="btn sel" onClick={() => void setupContacts()} data-testid="contacts-setup-ok">SET UP</button>
              <button className="btn" onClick={cancel} data-testid="contacts-setup-later">LATER (SYSFUNC › USERS)</button>
            </div>
          </div>
        </div>
      )}
      {screen === 'shell' && dialog === 'signout' && (
        <div className="dialog-back" data-testid="dialog-signout">
          <div className="dialog" role="alertdialog" aria-label="Sign out">
            <h2>SIGN OUT?</h2>
            <p><b>F10</b> or <b>SIGN OUT</b> confirms. <b>ESC</b> cancels. Open apps close.</p>
            <div className="actions">
              <button className="btn sel" onClick={() => void signOut()} data-testid="confirm-signout" autoFocus>SIGN OUT</button>
              <button className="btn" onClick={cancel}>CANCEL</button>
            </div>
          </div>
        </div>
      )}
      {dialog === 'zeroise' && (screen === 'shell' || screen === 'signin') && <ZeroiseDialog signedIn={screen === 'shell'} onCancel={cancel} />}
    </>
  );
}

/** Rendered outside the Night filter: pure black, no cursor, absorbs input. */
export function QuietBlackout() {
  const quiet = useUi((s) => s.quiet);
  if (!quiet) return null;
  return <div className="quiet" data-testid="quiet" onPointerDown={(e) => e.preventDefault()} />;
}


/**
 * ZEROISE confirmation. Linux terminal: destroys the disk-encryption keys and powers off – all data permanently
 * unreadable, a fresh install is needed. From the sign-in screen the Disk Passphrase is required.
 * Windows beta: signs out only.
 */
function ZeroiseDialog({ signedIn, onCancel }: { signedIn: boolean; onCancel: () => void }) {
  const [platform, setPlatform] = useState<PlatformInfo | null>(null);
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void api.sys.platform().then(setPlatform).catch(() => setPlatform({ kind: 'dev', version: '', maintenance: false })); }, []);
  const real = platform?.kind === 'linux-terminal';
  const needPass = real && !signedIn;
  const go = async () => {
    if (needPass && !pass) { setErr('ENTER THE DISK PASSPHRASE'); return; }
    setBusy(true); setErr('');
    const e = await confirmZeroise(needPass ? pass : undefined);
    setPass(''); setBusy(false);
    if (e) setErr(e);
  };
  if (!platform) return null;
  if (!real && !signedIn) {
    return (
      <div className="dialog-back" data-testid="dialog-zeroise">
        <div className="dialog" role="alertdialog" aria-label="Zeroise">
          <h2 className="flash-red" data-testid="zeroise-label">ZEROISE</h2>
          <p>Not available in the Windows Test Environment before sign-in.</p>
          <div className="actions"><button className="btn" onClick={onCancel} autoFocus>CLOSE</button></div>
        </div>
      </div>
    );
  }
  return (
    <div className="dialog-back" data-testid="dialog-zeroise">
      <div className="dialog" role="alertdialog" aria-label="Zeroise">
        <h2 className="flash-red" data-testid="zeroise-label">{real ? 'ZEROISE – ERASE THIS TERMINAL' : 'ZEROISE – NOT ACTIVE (TEST ENVIRONMENT)'}</h2>
        {real ? (
          <>
            <p><b>Destroys the disk-encryption keys. Every file on this terminal becomes permanently unreadable and it powers off.</b> It cannot be undone; the terminal must be reinstalled by a technician.</p>
            {needPass && (
              <label className="zd-pass">Disk Passphrase
                <input className="field" type="password" autoFocus value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void go(); }} data-testid="zeroise-passphrase" />
              </label>
            )}
            <p>{needPass ? <><b>ENTER</b> or <b>CONFIRM</b> erases.</> : <><b>F10</b> or <b>CONFIRM</b> erases.</>} <b>ESC</b> cancels.</p>
          </>
        ) : (
          <>
            <p>Confirming <b>signs out only. Nothing is deleted.</b></p>
            <p style={{ fontSize: '1.35rem' }}>On the Linux terminal, zeroise destroys the disk-encryption keys and powers off.</p>
            <p><b>F10</b> confirms. <b>ESC</b> cancels.</p>
          </>
        )}
        {err && <div className="msg-err" data-testid="zeroise-error">{err}</div>}
        <div className="actions">
          <button className="btn sel" disabled={busy} onClick={() => void go()} data-testid="confirm-zeroise">{busy ? 'WORKING…' : 'CONFIRM'}</button>
          <button className="btn" onClick={onCancel}>CANCEL</button>
        </div>
      </div>
    </div>
  );
}

/** After a real zeroise: nothing but a notice until the power goes off. */
export function ZeroisedScreen() {
  return <div className="zeroised" data-testid="zeroised"><b>ZEROISED</b><span>Terminal erased. Powering off.</span></div>;
}
