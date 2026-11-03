/** Medical log model and templates (Minor log, CASEVAC = 9-line MEDEVAC + MIST-AT). */
import { SEC_MEDICAL } from './security';

export type MedLogType = 'minor' | 'casevac';
export interface MedField { key: string; label: string; multiline?: boolean; hint?: string }
export interface MedLog {
  id: string;
  type: MedLogType;
  marking: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  user: string;
  fields: Record<string, string>;
}
export interface MedLogSummary { id: string; type: MedLogType; title: string; createdAt: number; updatedAt: number; user: string }

/** Simplified single-column templates (Beta 3). Hints are shown as short greyed examples inside the fields. */
export const MINOR_FIELDS: MedField[] = [
  { key: 'patient', label: 'Patient', hint: 'Name / ID' },
  { key: 'dtg', label: 'Time', hint: 'DTG e.g. 031415Z' },
  { key: 'complaint', label: 'Complaint', multiline: true, hint: 'What happened / symptoms' },
  { key: 'vitals', label: 'Vitals', hint: 'HR 88 · RR 16 · BP 120/80 · SpO2 98 · T 36.8 · AVPU A' },
  { key: 'treatment', label: 'Treatment', multiline: true, hint: 'Given / time' },
  { key: 'notes', label: 'Notes', multiline: true, hint: 'Assessment, disposition' },
];

export const CASEVAC_FIELDS: MedField[] = [
  { key: 'l1', label: '1 Location', hint: 'Grid e.g. 56J NP 1234 5678' },
  { key: 'l2', label: '2 Freq / call sign', hint: 'e.g. UHF CH05 · ALPHA 1' },
  { key: 'l3', label: '3 Precedence', hint: 'A urgent · B surg · C priority · D routine' },
  { key: 'l4', label: '4 Equipment', hint: 'A none · B hoist · C extraction · D ventilator' },
  { key: 'l5', label: '5 Patients', hint: 'L litter · A ambulatory' },
  { key: 'l6', label: '6 Security', hint: 'N · P · E · X' },
  { key: 'l7', label: '7 Marking', hint: 'A panels · B pyro · C smoke · D none' },
  { key: 'l8', label: '8 Nationality', hint: 'e.g. AUS civ' },
  { key: 'l9', label: '9 CBRN / terrain', hint: 'e.g. none · open field' },
  { key: 'mechanism', label: 'M Mechanism', multiline: true, hint: 'Cause, time of injury' },
  { key: 'injuries', label: 'I Injuries', multiline: true, hint: 'Found / suspected' },
  { key: 'signs', label: 'S Signs', multiline: true, hint: 'Vitals, trends' },
  { key: 'treatment', label: 'T Treatment', multiline: true, hint: 'Given / time' },
];

/** Beta 2 logs used more fields; fold them into the simplified ones without losing anything. */
export function migrateFields(type: MedLogType, f: Record<string, unknown>): Record<string, string> {
  const s = (k: string) => (typeof f[k] === 'string' ? (f[k] as string).trim() : '');
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(f)) if (typeof v === 'string') out[k] = v;
  if (type === 'minor') {
    if (!s('vitals')) {
      const parts = [['HR', 'hr'], ['RR', 'rr'], ['BP', 'bp'], ['SpO2', 'spo2'], ['T', 'temp'], ['AVPU', 'avpu']].filter(([, k]) => s(k)).map(([l, k]) => `${l} ${s(k)}`);
      if (parts.length) out.vitals = parts.join(' · ');
    }
    if (s('assessment')) out.notes = [`Assessment: ${s('assessment')}`, s('notes')].filter(Boolean).join('\n');
  } else {
    if (!s('treatment') && s('treatmentGiven')) out.treatment = s('treatmentGiven');
    const at = [s('age') && `Age: ${s('age')}`, s('time') && `Time of injury: ${s('time')}`].filter(Boolean).join(' · ');
    if (at && !s('mechanism').startsWith(at)) out.mechanism = [at, s('mechanism')].filter(Boolean).join('\n');
  }
  return out;
}

export const fieldsFor = (t: MedLogType) => (t === 'minor' ? MINOR_FIELDS : CASEVAC_FIELDS);
export const typeLabel = (t: MedLogType) => (t === 'minor' ? 'MINOR' : 'CASEVAC');

export function newLog(id: string, type: MedLogType, user: string, now: number): MedLog {
  return { id, type, marking: SEC_MEDICAL, title: '', createdAt: now, updatedAt: now, user, fields: {} };
}

export function sanitiseLog(v: unknown): MedLog | null {
  const o = v as MedLog;
  if (!o || typeof o.id !== 'string' || !/^[a-z0-9-]{8,64}$/.test(o.id) || (o.type !== 'minor' && o.type !== 'casevac')) return null;
  const merged = migrateFields(o.type, (o.fields ?? {}) as Record<string, unknown>);
  const fields: Record<string, string> = {};
  for (const f of fieldsFor(o.type)) if (typeof merged[f.key] === 'string') fields[f.key] = merged[f.key].slice(0, 20000);
  return {
    id: o.id, type: o.type, marking: SEC_MEDICAL, title: String(o.title ?? '').slice(0, 120),
    createdAt: Number(o.createdAt) || Date.now(), updatedAt: Number(o.updatedAt) || Date.now(), user: String(o.user ?? '').slice(0, 20), fields,
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Printable HTML for PDF export (marking also added to every page header/footer by the exporter). */
export function logToHtml(log: MedLog, fontCss: string, generated: string): string {
  const rows = fieldsFor(log.type).map((f) => `<tr><th>${esc(f.label)}</th><td>${esc(log.fields[f.key] ?? '').replace(/\n/g, '<br>') || '&nbsp;'}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}
    body{font-family:'GG',monospace;font-size:10.5pt;color:#000;margin:0}
    .mark{color:#c00;font-weight:700;text-align:center;border:2px solid #c00;padding:4px;margin-bottom:10px}
    h1{font-size:15pt;margin:6px 0} table{border-collapse:collapse;width:100%} th,td{border:1px solid #000;padding:5px;vertical-align:top;text-align:left}
    th{width:38%;background:#eee} .meta{font-size:9pt;margin-bottom:8px}
    </style></head><body>
    <div class="mark">${esc(log.marking)}</div>
    <h1>${esc(typeLabel(log.type))} MEDICAL LOG – ${esc(log.title || log.id)}</h1>
    <div class="meta">Recorded by ${esc(log.user)} · Generated ${esc(generated)} · Not a certified medical record.</div>
    <table>${rows}</table>
    <div class="mark" style="margin-top:12px">${esc(log.marking)} – handle and store accordingly</div>
    </body></html>`;
}
