/** Builds RadioSelection objects for the three bands (shared by Coms UI and tests). */
import { UHF_CHANNELS, uhfChannel } from '../../core/radio/uhf';
import { VHF_ENTRIES, vhfTuneMhz, type VhfEntry } from '../../core/radio/vhf';
import { hfPreset, type HfMode } from '../../core/radio/hf';
import type { RadioSelection } from '../../core/radio/common';

const p2 = (n: number) => String(n).padStart(2, '0');

export function uhfSelection(ch: number): RadioSelection {
  const c = uhfChannel(ch) ?? UHF_CHANNELS[0];
  return { band: 'UHF', label: `UHF CH${p2(c.ch)}`, token: `CH${p2(c.ch)}`, short: `CH${p2(c.ch)}`, mhz: c.mhz, emergency: c.emergency, noVoice: c.noVoice };
}

export const vhfToken = (e: VhfEntry) => e.designator.replace(/\s*\(.*\)/, '').replace(/[^A-Za-z0-9]/g, '');
export function vhfSelection(index: number): RadioSelection {
  const e = VHF_ENTRIES[index] ?? VHF_ENTRIES[0];
  const mhz = vhfTuneMhz(e);
  const t = vhfToken(e);
  return { band: 'VHF', label: `VHF CH${e.designator} ${mhz.toFixed(3)} MHz`, token: `CH${t}`, short: `CH${t}`, mhz, emergency: e.emergency, noVoice: e.noVoice };
}

export const fmtKhz = (khz: number) => (Number.isInteger(khz) ? String(khz) : khz.toFixed(1));
export function hfSelection(khz: number, mode: HfMode): RadioSelection {
  const p = hfPreset(khz);
  return { band: 'HF', label: `HF ${khz.toFixed(1)} kHz ${mode}`, token: `${fmtKhz(khz)}KHZ`, short: fmtKhz(khz), mhz: khz / 1000, emergency: !!p?.emergency, noVoice: false };
}

/** Office note name, e.g. UHF-CH01-07SEP2026-0506Z-USER1 */
export function noteName(sel: RadioSelection, dateUtc: string, hhmmZ: string, user: string): string {
  return `${sel.band}-${sel.token}-${dateUtc}-${hhmmZ}Z-${user}`;
}
