/** International Morse code (ITU-R M.1677-1). Letters separated by ' ', words by ' / '. */
const TABLE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...',
  ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '"': '.-..-.', '@': '.--.-.',
};
const REVERSE: Record<string, string> = Object.fromEntries(Object.entries(TABLE).map(([k, v]) => [v, k]));

export function encodeMorse(text: string): { morse: string; unsupported: string[] } {
  const unsupported: string[] = [];
  const words = text.toUpperCase().trim().split(/\s+/).filter(Boolean).map((w) =>
    [...w].map((ch) => { const c = TABLE[ch]; if (!c) unsupported.push(ch); return c; }).filter(Boolean).join(' '));
  return { morse: words.filter(Boolean).join(' / '), unsupported: [...new Set(unsupported)] };
}

export function decodeMorse(morse: string): string {
  return morse.trim().split(/\s*\/\s*|\s{3,}/).map((w) => w.trim().split(/\s+/).filter(Boolean).map((s) => REVERSE[s] ?? '#').join('')).join(' ').trim();
}

/** True when a string consists only of Morse symbols and separators. */
export const looksLikeMorse = (s: string) => /^[.\-\s/]+$/.test(s.trim()) && /[.-]/.test(s);

/** Element timeline for keying: [on(true)/off(false), units][]. Standard: dot 1, dash 3, intra 1, letter 3, word 7. */
export function morseTimeline(morse: string): Array<[boolean, number]> {
  const out: Array<[boolean, number]> = [];
  const words = morse.split(' / ');
  words.forEach((w, wi) => {
    const letters = w.split(' ').filter(Boolean);
    letters.forEach((l, li) => {
      [...l].forEach((sym, si) => {
        out.push([true, sym === '-' ? 3 : 1]);
        if (si < l.length - 1) out.push([false, 1]);
      });
      if (li < letters.length - 1) out.push([false, 3]);
    });
    if (wi < words.length - 1) out.push([false, 7]);
  });
  return out;
}
/** PARIS standard: one unit (dot) in ms at a given words-per-minute. */
export const unitMs = (wpm: number) => 1200 / wpm;
