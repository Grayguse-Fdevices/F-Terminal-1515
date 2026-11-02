/** Shared radio helpers. */
export type RadioBand = 'UHF' | 'VHF' | 'HF';
const C = 299.792458; // speed of light, metres·MHz

/** Free-space wavelength in metres for a frequency in MHz. */
export const wavelengthM = (mhz: number) => C / mhz;
export function fmtWavelength(mhz: number): string {
  const m = wavelengthM(mhz);
  return m >= 10 ? `${m.toFixed(1)} m` : `${m.toFixed(3)} m (${(m * 100).toFixed(1)} cm)`;
}

/** Tuned selection shared by Coms, status bar, PTT and Office note naming. */
export interface RadioSelection {
  band: RadioBand;
  /** Display label, e.g. "UHF CH05", "VHF 16 (156.800 MHz)", "HF 8291.0 kHz USB". */
  label: string;
  /** Short token used in note names: "CH05", "CH16", "8291KHZ". */
  token: string;
  /** Status-bar text, e.g. "CH05", "CH16", "8291". */
  short: string;
  mhz: number;
  emergency: boolean;
  /** Receive-only or data-only: PTT and Morse are refused. */
  noVoice: boolean;
}
