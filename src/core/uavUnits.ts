/** UAV Cockpit units. Telemetry arrives in SI (m, m/s); the pilot chooses aviation or metric display. */
export type UavUnits = 'aviation' | 'metric';
export const uavLabels = (u: UavUnits) => (u === 'aviation'
  ? { speed: 'kt', alt: 'ft', vs: 'ft/min', press: 'hPa', dist: 'NM' }
  : { speed: 'km/h', alt: 'm', vs: 'm/s', press: 'hPa', dist: 'km' });
export const uavSpeed = (ms: number, u: UavUnits) => (u === 'aviation' ? ms * 1.943844 : ms * 3.6);
export const uavAlt = (m: number, u: UavUnits) => (u === 'aviation' ? m * 3.280840 : m);
export const uavVs = (ms: number, u: UavUnits) => (u === 'aviation' ? ms * 196.8504 : ms);
export const uavDist = (m: number, u: UavUnits) => (u === 'aviation' ? m / 1852 : m / 1000);
export function fmtUav(v: number | null | undefined, digits = 0): string {
  return v == null || !Number.isFinite(v) ? '---' : v.toFixed(digits);
}
