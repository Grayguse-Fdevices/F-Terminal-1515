/**
 * Marine VHF channel plan as supplied (ship TX MHz, coast/shore TX MHz, designator, use).
 * A null ship frequency means the entry is shore-transmit only (receive-only for GrayGuse).
 * Footnote marks (# ^ *) are kept exactly as supplied in the designator.
 */
export interface VhfEntry { index: number; ship: number | null; shore: number | null; designator: string; use: string; emergency: boolean; noVoice: boolean }

const RAW: Array<[number | null, number | null, string, string]> = [
  [156.025, 160.625, '60', 'Public Correspondence'],
  [156.05, 160.65, '01', 'Public Correspondence'],
  [156.075, 160.675, '61', 'Public Correspondence'],
  [156.1, 160.7, '02', 'Public Correspondence'],
  [156.125, 160.725, '62', 'Public Correspondence'],
  [156.15, 160.75, '03', 'Public Correspondence'],
  [156.175, 160.775, '63', 'Public Correspondence'],
  [156.2, 160.8, '04', 'Public Correspondence'],
  [156.225, 160.825, '64', 'Port Operations'],
  [156.25, 160.85, '05', 'Public Correspondence'],
  [156.275, 160.875, '65', 'Port Operations'],
  [156.3, null, '06', 'Search and Rescue'],
  [160.9, 160.9, '2006*', 'Autonomous Maritime Radio Device Group B and experimental use for future applications or systems'],
  [156.325, 160.925, '66', 'Public Correspondence'],
  [156.35, 160.95, '07', 'Public Correspondence'],
  [156.375, 156.375, '67', 'Supplementary to Ch16 (for Distress urgency and Safety)'],
  [156.4, null, '08', 'Port Operations and Commercial Operations'],
  [156.425, 156.425, '68', 'Port Operations'],
  [156.45, 156.45, '09', 'Port Operations'],
  [156.5, 156.5, '10', 'Port Operations'],
  [156.525, 156.525, '70', 'Digital Selective Calling – Distress, Safety and Calling'],
  [156.55, 156.55, '11', 'Port Operations'],
  [156.575, 156.575, '71', 'Professional Fishing'],
  [156.6, 156.6, '12', 'Port Operations'],
  [156.625, null, '72', 'Port Operations, Commercial and Non-Commercial Operations and Professional Fishing'],
  [156.65, 156.65, '13', 'Port Operations, Distress, urgency and safety'],
  [156.675, 156.675, '73', 'Non-commercial Operations'],
  [156.7, 156.7, '14', 'Port Operations'],
  [156.725, 156.725, '74', 'Commercial Operations'],
  [156.75, 156.75, '15', 'Commercial Operations'],
  [156.775, 156.775, '75#', 'Automatic Identification System Satellite'],
  [156.8, 156.8, '16', 'Distress, Safety and Calling'],
  [156.825, 156.825, '76#', 'Automatic Identification System Satellite'],
  [156.85, 156.85, '17', 'Commercial Operations'],
  [156.875, null, '77', 'Professional Fishing, Non-commercial Operations'],
  [156.9, 161.5, '18', 'Port Operations'],
  [156.925, 161.525, '78', 'Commercial Operations'],
  [156.95, 156.95, '1019', 'Port Operations'],
  [null, 161.55, '2019', 'Port Operations'],
  [156.975, 161.575, '79', 'Port Operations'],
  [157.0, 161.6, '20', 'Port Operations'],
  [157.025, 161.625, '80^', 'Repeater (distress, urgency, safety and ship movement)'],
  [157.05, 161.65, '21^', 'Repeater (distress, urgency, safety and ship movement)'],
  [157.075, 161.675, '81^', 'Repeater (distress, urgency, safety and ship movement) and Public Correspondence'],
  [157.1, 161.7, '22^', 'Repeater (distress, urgency, safety and ship movement)'],
  [157.125, 161.725, '82^', 'Repeater (distress, urgency, safety and ship movement)'],
  [157.15, 161.75, '23', 'Public Correspondence'],
  [157.175, 161.775, '83', 'Public Correspondence'],
  [157.2, 161.8, '24', 'VHF Data Exchange System'],
  [157.2, 157.2, '1024', 'VHF Data Exchange System'],
  [161.8, 161.8, '2024', 'VHF Data Exchange System'],
  [157.225, 161.825, '84', 'VHF Data Exchange System'],
  [157.225, 157.225, '1084', 'VHF Data Exchange System'],
  [161.825, 161.825, '2084', 'VHF Data Exchange System'],
  [157.25, 161.85, '25', 'VHF Data Exchange System'],
  [157.25, 157.25, '1025', 'VHF Data Exchange System'],
  [161.85, 161.85, '2025', 'VHF Data Exchange System'],
  [157.275, 161.875, '85', 'VHF Data Exchange System'],
  [157.275, 157.275, '1085', 'VHF Data Exchange System'],
  [161.875, 161.875, '2085', 'VHF Data Exchange System'],
  [157.3, 161.9, '26', 'VHF Data Exchange System'],
  [157.3, null, '1026', 'VHF Data Exchange System'],
  [null, 161.9, '2026', 'VHF Data Exchange System'],
  [157.325, 161.925, '86', 'VHF Data Exchange System'],
  [157.325, null, '1086', 'VHF Data Exchange System'],
  [null, 161.925, '2086', 'VHF Data Exchange System'],
  [157.35, 157.35, '1027', 'Port Operations'],
  [161.95, 161.95, 'ASM1 (2027)', 'Application Specific Messaging'],
  [157.375, 157.375, '87', 'Port Operations'],
  [157.4, 157.4, '1028', 'Port Operations'],
  [162.0, 162.0, 'ASM2 (2028)', 'Application Specific Messaging'],
  [157.425, 157.425, '88', 'Port Operations'],
  [161.975, 161.975, 'AIS1', 'Automatic Identification System'],
  [162.025, 162.025, 'AIS2', 'Automatic Identification System'],
];

/** Approved emergency set: 06, 13, 16, 67, 70 and repeaters 21^, 22^, 80^, 81^, 82^. */
const EMERGENCY = new Set(['06', '13', '16', '67', '70', '21^', '22^', '80^', '81^', '82^']);
/** Data-only uses: no voice / Morse transmission. */
const NO_VOICE = /Digital Selective Calling|Automatic Identification|Data Exchange|Application Specific|Autonomous Maritime/;

export const VHF_ENTRIES: VhfEntry[] = RAW.map(([ship, shore, designator, use], index) => ({
  index, ship, shore, designator, use, emergency: EMERGENCY.has(designator), noVoice: NO_VOICE.test(use) || ship === null,
}));

/** Frequency the user tunes/enters for an entry: ship TX if present, else shore TX (receive only). */
export const vhfTuneMhz = (e: VhfEntry) => (e.ship ?? e.shore)!;

/** First entry whose tune frequency is within 1 kHz of the typed value, else the nearest entry. */
export function vhfFind(mhz: number): VhfEntry {
  const exact = VHF_ENTRIES.find((e) => Math.abs(vhfTuneMhz(e) - mhz) < 0.0005);
  if (exact) return exact;
  return VHF_ENTRIES.reduce((best, e) => (Math.abs(vhfTuneMhz(e) - mhz) < Math.abs(vhfTuneMhz(best) - mhz) ? e : best));
}
