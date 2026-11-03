/** Applies a user colour scheme to the white regions (status bar, side & bottom panels). */
import { DEFAULT_SCHEME, usable, type Scheme } from '../core/colour';
export function applyScheme(s: Pick<Scheme, 'bg' | 'fg'> | null) {
  const v = s && usable(s.bg, s.fg) ? s : DEFAULT_SCHEME;
  document.documentElement.style.setProperty('--gg-panel-bg', v.bg);
  document.documentElement.style.setProperty('--gg-panel-fg', v.fg);
}
