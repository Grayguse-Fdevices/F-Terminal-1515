/** Shared interface building blocks. */
import { useEffect, useState, type ReactNode } from 'react';
import { IconBack } from './icons';

export function BigBoxes({ items, cols }: { items: Array<{ id: string; label: string; icon?: ReactNode; danger?: boolean; onClick: () => void; sub?: string }>; cols?: number }) {
  return (
    <div className="bigboxes" style={{ gridTemplateColumns: `repeat(${cols ?? items.length}, 1fr)` }}>
      {items.map((it) => (
        <button key={it.id} className={`bigbox${it.danger ? ' danger' : ''}`} onClick={it.onClick} data-testid={`box-${it.id}`}>
          {it.icon && <span className="bb-icon">{it.icon}</span>}
          <span className="bb-label">{it.label}</span>
          {it.sub && <span className="bb-sub">{it.sub}</span>}
        </button>
      ))}
    </div>
  );
}

/** In-app sub-navigation: "◀ <parent>" plus a title. */
export function SubHeader({ back, onBack, title, right }: { back: string; onBack: () => void; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="subhead">
      <button className="btn ghost" onClick={onBack} data-testid="subback"><IconBack className="ib" />{back}</button>
      <h2>{title}</h2>
      <span className="grow" />
      {right}
    </div>
  );
}

/**
 * Text box with its own ▲▼ stepper inside it. Typing + Enter (or leaving the box) commits;
 * the stepper, arrow keys and mouse wheel step to the next/previous valid value.
 */
export function SpinField({ value, onCommit, onStep, suffix, width = '14rem', testid, invalid }: {
  value: string; onCommit: (typed: string) => void; onStep: (dir: 1 | -1) => void; suffix?: string; width?: string; testid?: string; invalid?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setDraft(value); }, [value, editing]);
  const commit = () => { setEditing(false); if (draft.trim() !== value) onCommit(draft.trim()); };
  return (
    <span className={`spin${invalid ? ' invalid' : ''}`} style={{ width }}>
      <input value={editing ? draft : value} data-testid={testid} inputMode="decimal" spellCheck={false}
        onFocus={() => { setEditing(true); setDraft(value); }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setEditing(false); onStep(1); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); setEditing(false); onStep(-1); }
          else if (e.key === 'Escape') { setEditing(false); setDraft(value); }
        }}
        onWheel={(e) => { if (document.activeElement === e.currentTarget) onStep(e.deltaY < 0 ? 1 : -1); }} />
      {suffix && <span className="spin-suffix">{suffix}</span>}
      <span className="spin-arrows">
        <button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => { setEditing(false); onStep(1); }} aria-label="Up" data-testid={testid ? `${testid}-up` : undefined}>▲</button>
        <button tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => { setEditing(false); onStep(-1); }} aria-label="Down" data-testid={testid ? `${testid}-down` : undefined}>▼</button>
      </span>
    </span>
  );
}

/** Button needing a second press to confirm (destructive actions). */
export function ConfirmButton({ label, confirmLabel, onConfirm, className = 'btn', testid }: { label: string; confirmLabel: string; onConfirm: () => void; className?: string; testid?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return (
    <button className={`${className}${armed ? ' sel' : ''}`} data-testid={testid}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>{armed ? confirmLabel : label}</button>
  );
}

export const Labeled = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="labeled"><span>{label}</span>{children}</label>
);
