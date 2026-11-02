/** Office calendar model. Dates are local calendar dates 'YYYY-MM-DD'. Navigation limited to ±5 years. */
export interface CalEvent { id: string; date: string; time: string; title: string; notes: string; createdAt: number }
export interface CalFile { version: 1; events: CalEvent[] }
export const CAL_RANGE_YEARS = 5;

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Month index (year*12+month) bounds relative to today. */
export function monthBounds(today: Date) {
  const cur = today.getFullYear() * 12 + today.getMonth();
  return { min: cur - CAL_RANGE_YEARS * 12, max: cur + CAL_RANGE_YEARS * 12 };
}
export const clampMonth = (m: number, today: Date) => { const b = monthBounds(today); return Math.min(b.max, Math.max(b.min, m)); };

/** 6×7 grid of dates (Monday first) covering the month. */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i));
}

export function sanitiseCal(v: unknown): CalFile {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<CalFile>;
  const events = Array.isArray(o.events) ? o.events.filter((e): e is CalEvent => !!e && typeof e.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && typeof e.title === 'string')
    .map((e) => ({ ...e, time: typeof e.time === 'string' ? e.time : '', notes: typeof e.notes === 'string' ? e.notes : '' })) : [];
  return { version: 1, events };
}

export interface SavedCalc { id: string; name: string; expr: string; result: string; mode: 'DEG' | 'RAD'; savedAt: number }
export interface CalcFile { version: 1; items: SavedCalc[] }
export function sanitiseCalcFile(v: unknown): CalcFile {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<CalcFile>;
  return { version: 1, items: Array.isArray(o.items) ? o.items.filter((c): c is SavedCalc => !!c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.expr === 'string') : [] };
}
