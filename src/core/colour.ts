/** Colour maths for user colour schemes (WCAG contrast). */
export interface Scheme { id: string; name: string; bg: string; fg: string }
export const DEFAULT_SCHEME: Scheme = { id: 'default', name: 'GrayGuse default', bg: '#ffffff', fg: '#000000' };
/** Minimum contrast between background and text (WCAG AAA for normal text). */
export const MIN_CONTRAST = 7;

export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

export function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

export function luminance(h: string): number {
  const [r, g, b] = hexToRgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
export const usable = (bg: string, fg: string) => isHex(bg) && isHex(fg) && contrastRatio(bg, fg) >= MIN_CONTRAST;

/** HSL (h 0–360, s/l 0–1) → hex. */
export function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}
export function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function sanitiseSchemes(v: unknown): { schemes: Scheme[]; active: string | null } {
  const o = (v && typeof v === 'object' ? v : {}) as { schemes?: Scheme[]; active?: string };
  const schemes = Array.isArray(o.schemes) ? o.schemes.filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && usable(s.bg, s.fg))
    .map((s) => ({ id: s.id.slice(0, 64), name: s.name.slice(0, 30), bg: s.bg.toLowerCase(), fg: s.fg.toLowerCase() })).slice(0, 20) : [];
  const active = typeof o.active === 'string' && schemes.some((s) => s.id === o.active) ? o.active : null;
  return { schemes, active };
}
