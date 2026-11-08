/** Shared phone shell: status bar, function-button bar, messages, Night filter, Quiet blackout and ZEROISE. */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { tone, setMuted } from './tones';
import { device } from './platform';
import type { LinkStatus } from './companion';

// ---------------------------------------------------------------- tiny global store
type Toast = { id: number; text: string; kind: 'msg' | 'info' | 'warn' };
interface UiState { night: boolean; quiet: boolean; isolated: boolean; toasts: Toast[] }
let state: UiState = { night: true, quiet: false, isolated: false, toasts: [] };
const subs = new Set<() => void>();
export const ui = {
  get: () => state,
  set(p: Partial<UiState>) { state = { ...state, ...p }; for (const f of subs) f(); },
  sub(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
export const useUi = <T,>(sel: (s: UiState) => T) => useSyncExternalStore(ui.sub, () => sel(state));
let tid = 1;
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 3500) {
  const id = tid++;
  tone(kind === 'warn' ? 'alert' : 'message');
  ui.set({ toasts: [...state.toasts, { id, text, kind }].slice(-3) });
  setTimeout(() => ui.set({ toasts: state.toasts.filter((t) => t.id !== id) }), ms);
}
export const errText = (e: unknown) => String((e as Error)?.message ?? e);

const p2 = (n: number) => String(n).padStart(2, '0');
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function NightFilter() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <filter id="gg-night" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
        <feComponentTransfer><feFuncR type="gamma" amplitude="1" exponent="0.5" offset="0" /></feComponentTransfer>
      </filter>
    </svg>
  );
}

export function StatusBar({ link, user, extra, onLink }: { link: LinkStatus; user: string | null; extra?: ReactNode; onLink?: () => void }) {
  const [now, setNow] = useState(new Date());
  const [batt, setBatt] = useState<{ percent: number; charging: boolean } | null>(null);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { const f = () => void device.battery().then(setBatt); f(); const t = setInterval(f, 30_000); return () => clearInterval(t); }, []);
  const off = -now.getTimezoneOffset() / 60;
  const linkTxt = link === 'online' ? 'TERMINAL ONLINE' : link === 'connecting' ? 'CONNECTING…' : link === 'isolated' ? 'ISOLATED' : link === 'unpaired' ? 'NOT PAIRED' : 'TERMINAL OFFLINE';
  return (
    <div className="sb" data-testid="m-status">
      <div className="clock">{p2(now.getHours())}{p2(now.getMinutes())} hrs ({off >= 0 ? '+' : ''}{off} UTC)<small>{p2(now.getUTCHours())}{p2(now.getUTCMinutes())} ZULU</small></div>
      <div className="date">{p2(now.getDate())}{MON[now.getMonth()]}{now.getFullYear()}</div>
      <span className="grow" />
      {extra}
      {onLink
        ? <button className={`pill link ${link === 'online' ? 'ok' : link === 'isolated' ? 'bad' : ''}`} onClick={onLink} data-testid="m-link" title="Terminal overview">{linkTxt} ›</button>
        : <span className={`pill ${link === 'online' ? 'ok' : link === 'isolated' ? 'bad' : ''}`} data-testid="m-link">{linkTxt}</span>}
      {user && <span className="pill">{user}</span>}
      <span className="pill">{batt ? `${batt.percent}%${batt.charging ? ' AC' : ''}` : '--%'}</span>
    </div>
  );
}

export interface FnButton { id: string; label: string; key?: string; on?: boolean; zero?: boolean; onPress: () => void }
export function FunctionBar({ buttons }: { buttons: FnButton[] }) {
  return (
    <div className="fn" data-testid="m-fn">
      {buttons.map((b) => b.zero ? <ZeroiseButton key={b.id} onConfirm={b.onPress} /> : (
        <button key={b.id} className={b.on ? 'on' : ''} onClick={() => { tone('input'); b.onPress(); }} data-testid={`fn-${b.id}`}>{b.key && <b>{b.key}</b>}{b.label}</button>
      ))}
    </div>
  );
}

/** ZEROISE: hold 3 s, then confirm. On the phone it signs out, wipes GrayGuse's data on the phone and locks the phone. */
function ZeroiseButton({ onConfirm }: { onConfirm: () => void }) {
  const [holding, setHolding] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const t = useRef<ReturnType<typeof setInterval> | null>(null);
  const start = () => { const t0 = Date.now(); t.current = setInterval(() => { const ms = Date.now() - t0; setHolding(ms); if (ms >= 3000) { stop(); setConfirm(true); tone('alert'); } }, 50); };
  const stop = () => { if (t.current) clearInterval(t.current); t.current = null; setHolding(0); };
  return (
    <>
      <button className="zero" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} data-testid="fn-zeroise">
        <b>F10</b>{holding ? `HOLD ${Math.max(0, 3 - holding / 1000).toFixed(1)} s` : 'ZEROISE'}
      </button>
      {confirm && (
        <div className="dialog-back" data-testid="m-zeroise">
          <div className="dialog">
            <h2 className="flash">ZEROISE THIS PHONE?</h2>
            <p>Signs out, deletes all GrayGuse data on this phone (logs not yet synced are lost, pairing removed) and locks the phone. This cannot be undone.</p>
            <div className="row">
              <button className="btn red" onClick={() => { setConfirm(false); onConfirm(); }} data-testid="m-zeroise-confirm">CONFIRM ZEROISE</button>
              <button className="btn dark" onClick={() => setConfirm(false)}>CANCEL</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function Overlays() {
  const toasts = useUi((s) => s.toasts);
  const quiet = useUi((s) => s.quiet);
  useEffect(() => { setMuted(quiet); }, [quiet]);
  return (
    <>
      <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind === 'warn' ? 'warn' : ''}`} data-testid="m-toast">{t.kind === 'warn' ? <b>!</b> : <b>MSG</b>}{t.kind === 'msg' ? `- ${t.text}` : t.text}</div>)}</div>
      {quiet && <div className="quiet" onClick={() => ui.set({ quiet: false })} data-testid="m-quiet">QUIET – TAP TO WAKE</div>}
    </>
  );
}

/** Main area + collapsible right panel (the arrow button extends / hides it). */
export function Panels({ main, side, sideOpen, onToggle }: { main: ReactNode; side: ReactNode; sideOpen: boolean; onToggle: () => void }) {
  return (
    <div className="body">
      <div className="main">{main}
        <button className="side-toggle" onClick={onToggle} aria-label={sideOpen ? 'Hide panel' : 'Show panel'} data-testid="m-side-toggle">{sideOpen ? '›' : '‹'}</button>
      </div>
      <div className={`side${sideOpen ? '' : ' closed'}`} data-testid="m-side">{sideOpen && side}</div>
    </div>
  );
}
