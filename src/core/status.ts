/**
 * Status-bar measurement model.
 *
 * Every indicator distinguishes:
 *  - 'ok'           a real measurement from the operating system / hardware
 *  - 'off'          the device or link exists and is reported disconnected / off
 *  - 'unavailable'  GrayGuse could not obtain a measurement (no API, error, unsupported)
 *  - 'simulated'    a clearly labelled mock backend (never presented as real)
 *  - 'no-integration' no integration exists in this build
 */
export type Reading<T> =
  | { kind: 'ok'; value: T; source: string }
  | { kind: 'off'; source: string }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'simulated'; value: T; source: string }
  | { kind: 'no-integration'; reason: string };

export interface VolumeValue { level: number; muted: boolean } // level 0..100
export interface WifiValue { ssid: string; signal: number | null } // signal 0..100
export interface BrightnessValue { level: number }

export interface SystemSnapshot {
  volume: Reading<VolumeValue>;
  wifi: Reading<WifiValue>;
  bluetooth: Reading<{ on: true }>;
  brightness: Reading<BrightnessValue>;
  takenAt: number;
}

export const unavailable = (reason: string): { kind: 'unavailable'; reason: string } => ({ kind: 'unavailable', reason });

/** Strong / Medium / Weak grading shown under signal icons (S / M / W in the reference). */
export type SignalGrade = 'S' | 'M' | 'W';
export function gradeSignal(pct: number): SignalGrade {
  if (pct >= 67) return 'S';
  if (pct >= 34) return 'M';
  return 'W';
}

/** Night mode targets: never raise a value, only lower it. */
export function nightTarget(current: number, cap: number): number | null {
  return current > cap ? cap : null;
}
