/**
 * Every application renders into the three shared panels through portals:
 *   main   – large left panel: the primary working view
 *   side   – skinny right panel: Home button (fixed position) + app settings / information
 *   bottom – skinny bottom panel: contextual instructions / advanced information
 * The app component itself stays mounted while the user is elsewhere, so its state is preserved.
 */
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { useUi } from '../store';
import { IconHome } from '../components/icons';

export interface Slots { main: HTMLElement; side: HTMLElement; bottom: HTMLElement }
export interface AppProps { slots: Slots; active: boolean }

export function HomeButton() {
  return (
    <button className="home-btn" data-testid="home" onClick={() => useUi.getState().open('landing')} title="Return to the landing page">
      <IconHome /> HOME
    </button>
  );
}

export function AppFrame({ slots, title, icon, main, side, bottom }: {
  slots: Slots; title: string; icon: ReactNode; main: ReactNode; side: ReactNode; bottom: ReactNode;
}) {
  return (
    <>
      {createPortal(main, slots.main)}
      {createPortal(
        <>
          <HomeButton />
          <div className="app-title">{icon}{title}</div>
          <div className="side-body">{side}</div>
        </>,
        slots.side,
      )}
      {createPortal(<div className="bottom-body">{bottom}</div>, slots.bottom)}
    </>
  );
}
