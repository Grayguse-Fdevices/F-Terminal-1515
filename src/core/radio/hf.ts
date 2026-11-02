/** HF: free tuning in kHz with Australian marine HF distress & safety presets (no HF table supplied yet). */
export const HF_MIN_KHZ = 1600;
export const HF_MAX_KHZ = 30000;
export type HfMode = 'USB' | 'LSB';
export interface HfPreset { khz: number; use: string; emergency: boolean }
export const HF_PRESETS: HfPreset[] = [
  { khz: 4125, use: 'Marine distress & safety (voice)', emergency: true },
  { khz: 6215, use: 'Marine distress & safety (voice)', emergency: true },
  { khz: 8291, use: 'Marine distress & safety (voice)', emergency: true },
  { khz: 12290, use: 'Marine distress & safety (voice)', emergency: true },
  { khz: 16420, use: 'Marine distress & safety (voice)', emergency: true },
];
export const hfPreset = (khz: number) => HF_PRESETS.find((p) => Math.abs(p.khz - khz) < 0.05) ?? null;
export const clampHf = (khz: number) => Math.min(HF_MAX_KHZ, Math.max(HF_MIN_KHZ, Math.round(khz * 10) / 10));
