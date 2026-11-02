/** Night message, Quiet blackout, toasts and the F12 sign-out / zeroise dialogs. */
import { useEffect } from 'react';
import { useUi } from '../store';
import { signOut } from '../fkeyDispatch';

export function Overlays() {
  const headphones = useUi((s) => s.headphonesMsg);
  const toasts = useUi((s) => s.toasts);
  const dialog = useUi((s) => s.dialog);
  const screen = useUi((s) => s.screen);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') useUi.getState().set({ dialog: null }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]);

  const cancel = () => useUi.getState().set({ dialog: null });

  return (
    <>
      {headphones && <div className="ov-msg" role="status" data-testid="headphones">HEADPHONES RECOMMENDED</div>}
      {screen === 'shell' && toasts.length > 0 && (
        <div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className="toast" data-testid="toast">{t.text}</div>)}</div>
      )}
      {screen === 'shell' && dialog === 'signout' && (
        <div className="dialog-back" data-testid="dialog-signout">
          <div className="dialog" role="alertdialog" aria-label="Sign out">
            <h2>SIGN OUT?</h2>
            <p>Press <b>F12</b> again or <b>SIGN OUT</b> to confirm. <b>ESC</b> cancels.</p>
            <p style={{ fontSize: '1.4rem' }}>Open applications and their unsaved working state will be closed.</p>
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
            <h2>ZEROISE – BETA (NOT ACTIVE)</h2>
            <p>In this beta, confirming <b>signs out only. No data is deleted.</b> When enabled, zeroisation will:</p>
            <ul>
              <li>Destroy every user's wrapped encryption key (encrypted data becomes unreadable)</li>
              <li>Delete GrayGuse user database, settings, application data and logs</li>
            </ul>
            <p>It will never touch the operating system, unrelated user files or external drives.</p>
            <p style={{ fontSize: '1.35rem' }}>Cannot be guaranteed unrecoverable: SSD wear-levelling remnants, Windows page/hibernation files, backups or restore points made outside GrayGuse.</p>
            <p>Press <b>F12</b> once to confirm. <b>ESC</b> cancels.</p>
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
