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

export const MINOR_FIELDS: MedField[] = [
  { key: 'patient', label: 'Patient ID / name' },
  { key: 'dtg', label: 'Date-time group' },
  { key: 'complaint', label: 'Presenting complaint', multiline: true },
  { key: 'hr', label: 'Heart rate (bpm)' },
  { key: 'rr', label: 'Resp. rate (/min)' },
  { key: 'bp', label: 'Blood pressure (mmHg)' },
  { key: 'spo2', label: 'SpO2 (%)' },
  { key: 'temp', label: 'Temperature (°C)' },
  { key: 'avpu', label: 'AVPU / GCS' },
  { key: 'assessment', label: 'Assessment', multiline: true },
  { key: 'treatment', label: 'Treatment given', multiline: true },
  { key: 'notes', label: 'Disposition / notes', multiline: true },
];

export const CASEVAC_FIELDS: MedField[] = [
  { key: 'l1', label: 'Line 1 – Pick-up site location (grid)' },
  { key: 'l2', label: 'Line 2 – Radio frequency, call sign & suffix' },
  { key: 'l3', label: 'Line 3 – Patients by precedence', hint: 'A Urgent · B Urgent surgical · C Priority · D Routine · E Convenience' },
  { key: 'l4', label: 'Line 4 – Special equipment', hint: 'A None · B Hoist · C Extraction equipment · D Ventilator' },
  { key: 'l5', label: 'Line 5 – Patients by type', hint: 'L Litter · A Ambulatory' },
  { key: 'l6', label: 'Line 6 – Security at pick-up site', hint: 'N No enemy · P Possible enemy · E Enemy in area · X Armed escort required' },
  { key: 'l7', label: 'Line 7 – Method of marking', hint: 'A Panels · B Pyrotechnic · C Smoke · D None · E Other' },
  { key: 'l8', label: 'Line 8 – Patient nationality & status' },
  { key: 'l9', label: 'Line 9 – CBRN contamination / terrain' },
  { key: 'age', label: 'MIST-AT – Age' },
  { key: 'time', label: 'MIST-AT – Time of injury' },
  { key: 'mechanism', label: 'MIST-AT – Mechanism of injury', multiline: true },
  { key: 'injuries', label: 'MIST-AT – Injuries', multiline: true },
  { key: 'signs', label: 'MIST-AT – Signs (vitals)', multiline: true },
  { key: 'treatmentGiven', label: 'MIST-AT – Treatment', multiline: true },
];

export const fieldsFor = (t: MedLogType) => (t === 'minor' ? MINOR_FIELDS : CASEVAC_FIELDS);
export const typeLabel = (t: MedLogType) => (t === 'minor' ? 'MINOR' : 'CASEVAC');

export function newLog(id: string, type: MedLogType, user: string, now: number): MedLog {
  return { id, type, marking: SEC_MEDICAL, title: '', createdAt: now, updatedAt: now, user, fields: {} };
}

export function sanitiseLog(v: unknown): MedLog | null {
  const o = v as MedLog;
  if (!o || typeof o.id !== 'string' || !/^[a-z0-9-]{8,64}$/.test(o.id) || (o.type !== 'minor' && o.type !== 'casevac')) return null;
  const fields: Record<string, string> = {};
  for (const f of fieldsFor(o.type)) if (typeof o.fields?.[f.key] === 'string') fields[f.key] = o.fields[f.key].slice(0, 20000);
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
