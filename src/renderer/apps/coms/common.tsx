import type { ReactNode } from 'react';
export interface PageParts { main: ReactNode; side: ReactNode; bottom: ReactNode }
export const errText = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
export function KV({ rows, testid }: { rows: Array<[string, ReactNode]>; testid?: string }) {
  return <table className="chan-info" data-testid={testid}><tbody>{rows.filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>;
}
export const Bars = ({ pct }: { pct: number | null }) => {
  const n = pct === null ? 0 : pct > 66 ? 3 : pct > 33 ? 2 : pct > 0 ? 1 : 0;
  return <span className="bars" aria-label={`${pct ?? '?'}%`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''} style={{ height: `${0.5 + i * 0.4}rem` }} />)}<small>{pct ?? '—'}%</small></span>;
};
