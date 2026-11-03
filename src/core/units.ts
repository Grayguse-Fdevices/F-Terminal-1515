/** Display units. Internally everything is metric; conversion happens only for display/input. */
export type UnitSystem = 'metric' | 'imperial';

const KM_PER_MI = 1.609344;
const FT_PER_M = 3.28084;
const KT_PER_KMH = 1 / 1.852;

export function fmtDist(m: number, u: UnitSystem): string {
  if (u === 'imperial') {
    const mi = m / 1000 / KM_PER_MI;
    return mi < 0.1 ? `${Math.round(m * FT_PER_M)} ft` : `${mi.toFixed(2)} mi`;
  }
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
}
export const elevUnit = (u: UnitSystem) => (u === 'imperial' ? 'ft' : 'm');
export const toElev = (m: number, u: UnitSystem) => (u === 'imperial' ? m * FT_PER_M : m);
export const fromElev = (v: number, u: UnitSystem) => (u === 'imperial' ? v / FT_PER_M : v);
export const fmtElev = (m: number | null, u: UnitSystem) => (m === null ? '—' : `${Math.round(toElev(m, u))} ${elevUnit(u)}`);

export const speedUnit = (u: UnitSystem) => (u === 'imperial' ? 'mph' : 'km/h');
export const toSpeed = (kmh: number, u: UnitSystem) => (u === 'imperial' ? kmh / KM_PER_MI : kmh);
export const fromSpeed = (v: number, u: UnitSystem) => (u === 'imperial' ? v * KM_PER_MI : v);
export const fmtSpeed = (kmh: number, u: UnitSystem) => `${+toSpeed(kmh, u).toFixed(1)} ${speedUnit(u)}`;

export const fmtTemp = (c: number | undefined, u: UnitSystem) => (c === undefined ? '—' : u === 'imperial' ? `${Math.round((c * 9) / 5 + 32)} °F` : `${c} °C`);
export const fmtWind = (kmh: number | undefined, u: UnitSystem) => (kmh === undefined ? '—' : `${Math.round(toSpeed(kmh, u))} ${speedUnit(u)}`);
export const fmtVis = (m: number | undefined, u: UnitSystem) => (m === undefined ? '—' : u === 'imperial' ? `${(m / 1000 / KM_PER_MI).toFixed(1)} mi` : `${(m / 1000).toFixed(1)} km`);
export const fmtPrecip = (mm: number | undefined, u: UnitSystem) => (mm === undefined ? '—' : u === 'imperial' ? `${(mm / 25.4).toFixed(2)} in` : `${mm} mm`);
/** Pressure always hPa (spec). */
export const fmtPressure = (hpa: number | undefined) => (hpa === undefined ? '—' : `${Math.round(hpa)} hPa`);

/** Aviation units for UAV Cockpit regardless of the system setting: knots and feet. */
export const kmhToKt = (kmh: number) => kmh * KT_PER_KMH;
export const mToFt = (m: number) => m * FT_PER_M;

/** Duration h:mm. */
export function fmtDuration(ms: number): string {
  const min = Math.round(ms / 60000);
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
}
