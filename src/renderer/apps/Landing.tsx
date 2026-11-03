import { createPortal } from 'react-dom';
import type { AppProps } from '../shell/AppFrame';
import { Logo } from '../components/Logo';
import { useUi } from '../store';
import { APPS } from './registry';

export function Landing({ slots }: AppProps) {
  const session = useUi((s) => s.session);
  const open = useUi((s) => s.open);
  return (
    <>
      {createPortal(
        <div className="landing-main" data-testid="landing">
          <Logo className="landing-logo" />
          <div className="who" data-testid="signed-in-as">Signed in: User {session?.userNumber}</div>
          <div className="hint">Select an application</div>
        </div>,
        slots.main,
      )}
      {createPortal(
        <>
          <div className="side-head">Select an application:</div>
          <ul className="launcher" data-testid="launcher">
            {APPS.map((a) => (
              <li key={a.id}>
                <button className={a.red ? 'c-red' : undefined} onClick={() => open(a.id)} data-testid={`launch-${a.id}`} title={a.fkey ? `${a.title} (${a.fkey})` : a.title}>
                  <span className="nm">{a.title}</span>
                  <span className="ico"><a.Icon />{a.warn && <span className="c-red" style={{ fontSize: '2.4rem', fontWeight: 900 }}>!</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        </>,
        slots.side,
      )}
      {createPortal(
        <div className="bottom-center">
          <div>Select an application</div>
          <div>For correct startup, refer to checklist on left palmrest</div>
          <div>PRESS <span className="c-red">RED BUTTON</span> TO SIGN OUT</div>
        </div>,
        slots.bottom,
      )}
    </>
  );
}
