/** Night message, PTT WAIT, Quiet blackout, toasts and the F12 sign-out / zeroise dialogs. */
import { useEffect } from 'react';
import { useUi } from '../store';
import { signOut } from '../fkeyDispatch';

export function Overlays() {
  const headphones = useUi((s) => s.headphonesMsg);
  const toasts = useUi((s) => s.toasts);
  const dialog = useUi((s) => s.dialog);
  const screen = useUi((s) => s.screen);
  const ptt = useUi((s) => s.ptt);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') useUi.getState().set({ dialog: null }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]);

  const cancel = () => useUi.getState().set({ dialog: null });

  return (
    <>
      {headphones && <div className="ov-msg msg-info" role="status" data-testid="headphones"><b>NIGHT</b> HEADPHONES RECOMMENDED</div>}
      {screen === 'shell' && ptt === 'wait' && <div className="ov-msg msg-info" role="status" data-testid="ptt-wait"><b>PTT</b> WAIT</div>}
      {screen === 'shell' && toasts.length > 0 && (
        <div className="toasts" role="status">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind === 'info' ? 'msg-info' : 'msg-warn'}`} data-testid="toast" data-kind={t.kind}>
              {t.kind === 'info' && <b>MSG</b>}{t.text}
            </div>
          ))}
        </div>
      )}
      {screen === 'shell' && dialog === 'signout' && (
        <div className="dialog-back" data-testid="dialog-signout">
          <div className="dialog" role="alertdialog" aria-label="Sign out">
            <h2>SIGN OUT?</h2>
            <p><b>F12</b> or <b>SIGN OUT</b> confirms. <b>ESC</b> cancels. Open apps close.</p>
            <div className="actions">
              <button className="btn sel" onClick={() => void signOut()} data-testid="confirm-signout" autoFocus>SIGN OUT</button>
              <button className="btn" onClick={cancel}>CANCEL</button>
            </div>
          </div>
        </div>
      )}
      {screen === 'shell' && dialog === 'zeroise' && (
        <div className="dialog-back" data-testid="dialog-zeroise">
          <div className="dialog" role="alertdialog" aria-label="Zeroise">
            <h2>ZEROISE – NOT ACTIVE IN BETA</h2>
            <p>Confirming <b>signs out only. Nothing is deleted.</b></p>
            <p style={{ fontSize: '1.35rem' }}>When enabled: destroys all user encryption keys, then GrayGuse data and logs. Never the OS or other drives.</p>
            <p><b>F12</b> confirms. <b>ESC</b> cancels.</p>
            <div className="actions">
              <button className="btn sel" onClick={() => void signOut(true)} data-testid="confirm-zeroise">CONFIRM</button>
              <button className="btn" onClick={cancel}>CANCEL</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Rendered outside the Night filter: pure black, no cursor, absorbs input. */
export function QuietBlackout() {
  const quiet = useUi((s) => s.quiet);
  if (!quiet) return null;
  return <div className="quiet" data-testid="quiet" onPointerDown={(e) => e.preventDefault()} />;
}
