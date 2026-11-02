/** Military-style date/time formatting used throughout the GrayGuse interface. */
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const p2 = (n: number) => String(n).padStart(2, '0');

/** 05OCT2026 */
export const fmtDate = (d: Date) => `${p2(d.getDate())}${MONTHS[d.getMonth()]}${d.getFullYear()}`;
export const fmtDateUtc = (d: Date) => `${p2(d.getUTCDate())}${MONTHS[d.getUTCMonth()]}${d.getUTCFullYear()}`;
export const fmtWeekday = (d: Date) => DAYS[d.getDay()];
/** 2105 (24h, no separator) */
export const fmtHhmm = (d: Date) => `${p2(d.getHours())}${p2(d.getMinutes())}`;
export const fmtHhmmUtc = (d: Date) => `${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}`;

/** UTC offset of local time, e.g. "+10", "+9:30", "-3". */
export function fmtUtcOffset(d: Date): string {
  const mins = -d.getTimezoneOffset();
  const sign = mins >= 0 ? '+' : '-';
  const a = Math.abs(mins);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return m ? `${sign}${h}:${p2(m)}` : `${sign}${h}`;
}

/** Duration split for "31hr 50min 07sec" style displays. */
export function splitDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
}
export const fmtDurationHm = (ms: number) => {
  const { h, m } = splitDuration(ms);
  return h ? `${h}hr ${m}min` : `${m}min`;
};
