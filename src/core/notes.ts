/**
 * Office note file format (plain UTF-8 text so notes stay readable outside GrayGuse):
 *
 *   [SEC=OFFICIAL]
 *   TITLE: <title>
 *   CREATED: 02NOV2026 0310Z
 *   UPDATED: 02NOV2026 0312Z
 *   USER: USER1
 *   ----
 *   <body>
 */
import { SEC_OFFICIAL } from './security';
import { fmtDateUtc, fmtHhmmUtc } from './time';

export interface Note { title: string; created: string; updated: string; user: string; body: string; marking: string }
const SEP = '----';

export const dtgZ = (d: Date) => `${fmtDateUtc(d)} ${fmtHhmmUtc(d)}Z`;

export function serialiseNote(n: Note): string {
  return [n.marking || SEC_OFFICIAL, `TITLE: ${n.title}`, `CREATED: ${n.created}`, `UPDATED: ${n.updated}`, `USER: ${n.user}`, SEP, n.body].join('\n');
}

export function parseNote(text: string, fallbackTitle: string): Note {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sep = lines.indexOf(SEP);
  if (sep < 0) return { title: fallbackTitle, created: '', updated: '', user: '', body: text, marking: SEC_OFFICIAL };
  const head = lines.slice(0, sep);
  const get = (k: string) => head.find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2) ?? '';
  const marking = head[0]?.startsWith('[SEC=') ? head[0] : SEC_OFFICIAL;
  return { title: get('TITLE') || fallbackTitle, created: get('CREATED'), updated: get('UPDATED'), user: get('USER'), body: lines.slice(sep + 1).join('\n'), marking };
}

/** File-system-safe name: letters, digits, space, - _ . ( ) only; max 80 chars. */
export function safeFileName(name: string): string {
  const s = name.replace(/[^A-Za-z0-9 _\-.()]/g, '_').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80);
  return s || 'untitled';
}
