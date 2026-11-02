/** Signed-in application shell: status bar + three panels; hosts all opened (kept-alive) apps. */
import { useCallback, useRef, useState } from 'react';
import { StatusBar } from '../components/StatusBar';
import { useUi } from '../store';
import { appDef } from '../apps/registry';
import type { AppId } from '../../core/apps';
import type { Slots } from './AppFrame';

type Part = 'main' | 'side' | 'bottom';

export function Shell() {
  const mounted = useUi((s) => s.mounted);
  const active = useUi((s) => s.active);
  const comsKilled = useUi((s) => s.comsKilled);
  const ptt = useUi((s) => s.ptt);
  const coms = useUi((s) => s.coms);
  const els = useRef(new Map<string, HTMLElement>());
  const [, bump] = useState(0);

  // Stable ref callbacks per layer (a new function each render would detach/re-attach every time).
  const refFns = useRef(new Map<string, (el: HTMLDivElement | null) => void>());
  const reg = useCallback((id: AppId, part: Part) => {
    const k = `${id}:${part}`;
    let fn = refFns.current.get(k);
    if (!fn) {
      fn = (el) => {
        if (el && els.current.get(k) !== el) { els.current.set(k, el); bump((n) => n + 1); }
        if (!el) els.current.delete(k);
      };
      refFns.current.set(k, fn);
    }
    return fn;
  }, []);

  const layers = (part: Part) => mounted.map((id) => (
    <div key={id} ref={reg(id, part)} className="app-layer" data-active={id === active} data-app={id} inert={id !== active} />
  ));

  return (
    <div className="shell" data-testid="shell" data-active-app={active}>
      <StatusBar />
      <main className="panel-main">
        {layers('main')}
        <div className="flags">
          {comsKilled && <span className="flag" data-testid="flag-comskill">COMS KILLED (F3)</span>}
          {ptt === 'active' || ptt === 'tail' ? <span className="flag ptt" data-testid="flag-ptt">● PTT {coms?.label} – SIMULATED</span> : null}
        </div>
      </main>
      <aside className="panel-side">{layers('side')}</aside>
      <footer className="panel-bottom">{layers('bottom')}</footer>
      {mounted.map((id) => {
        const g = (p: Part) => els.current.get(`${id}:${p}`);
        const main = g('main'), side = g('side'), bottom = g('bottom');
        if (!main || !side || !bottom) return null;
        const slots: Slots = { main, side, bottom };
        const { Component } = appDef(id);
        return <Component key={id} slots={slots} active={id === active} />;
      })}
    </div>
  );
}
