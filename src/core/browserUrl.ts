/** Internet Browser address-bar rules. Search uses DuckDuckGo Lite (no scripts, no tracking cookies). */
export const SEARCH_URL = 'https://lite.duckduckgo.com/lite/?q=';
export const MAX_TABS = 10;

/** Turns address-bar input into a URL; null when the scheme is not allowed (file:, javascript:, …). */
export function toUrl(input: string): string | null {
  const t = input.trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) { try { return new URL(t).toString(); } catch { return null; } }
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(t) && !/^localhost:/i.test(t)) return null;
  const hostish = !/\s/.test(t) && /^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\]|([a-z0-9-]+\.)+[a-z]{2,})(:\d{1,5})?([/?#].*)?$/i.test(t);
  if (hostish) { try { return new URL(`https://${t}`).toString(); } catch { /* fall through to search */ } }
  return SEARCH_URL + encodeURIComponent(t);
}
export const isInsecure = (url: string) => /^http:\/\//i.test(url);
export const hostOf = (url: string) => { try { return new URL(url).host; } catch { return ''; } };
