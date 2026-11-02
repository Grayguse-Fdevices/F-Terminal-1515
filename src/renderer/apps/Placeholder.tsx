/** Placeholder for modules scheduled for a later build. */
import type { AppId } from '../../core/apps';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { APPS } from './registry';

const PLAN: Partial<Record<AppId, { main: string; side: string[]; bottom: string }>> = {
  sat: { main: 'Satellite systems viewer.', side: ['Receiver settings', 'Stored information'], bottom: 'Satellite hardware: next builds.' },
  browser: { main: 'Basic browser, max 10 tabs, no history.', side: ['Tabs', 'CLOSE BROWSER'], bottom: 'WARNING: INSECURE DURING OPERATIONS.' },
};

export function makePlaceholder(id: AppId) {
  return function Placeholder({ slots }: AppProps) {
    const def = APPS.find((a) => a.id === id)!;
    const plan = PLAN[id];
    return (
      <AppFrame slots={slots} title={def.title} icon={<def.Icon />}
        main={<div className="main-body" data-testid={`app-${id}`}><h1><def.Icon />{def.title}</h1><p><span className="tag amber">NEXT BUILD</span></p><p>{plan?.main}</p></div>}
        side={<><h3>Planned</h3><ul>{plan?.side.map((s) => <li key={s}>{s}</li>)}</ul></>}
        bottom={<div className={id === 'browser' ? 'c-red' : ''}>{plan?.bottom}</div>}
      />
    );
  };
}
