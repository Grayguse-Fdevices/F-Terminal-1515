/**
 * Scientific calculator expression evaluator (no eval()).
 * Supports: + - * / ^ % (modulo), unary ±, postfix ! (factorial), parentheses,
 * functions sin cos tan asin acos atan sinh cosh tanh sqrt cbrt ln log (base 10) log2 exp abs round floor ceil,
 * constants pi, e, ans. Angle mode DEG or RAD for trig functions. "×" "÷" "π" "√" accepted.
 */
export type AngleMode = 'DEG' | 'RAD';
export class CalcError extends Error {}

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function tokenize(src: string): Tok[] {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/−/g, '-');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) { out.push({ t: 'num', v: parseFloat(num[0]) }); i += num[0].length; continue; }
    const id = /^[a-z][a-z0-9]*/i.exec(s.slice(i));
    if (id) { out.push({ t: 'id', v: id[0].toLowerCase() }); i += id[0].length; continue; }
    if ('+-*/^%()!,'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new CalcError(`Unexpected "${c}"`);
  }
  return out;
}

const FUNCS = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'sqrt', 'cbrt', 'ln', 'log', 'log2', 'exp', 'abs', 'round', 'floor', 'ceil'];

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new CalcError('Factorial needs a whole number ≥ 0');
  if (n > 170) return Infinity;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

export function evaluate(src: string, mode: AngleMode = 'DEG', ans = 0): number {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const expect = (v: string) => { if (!isOp(v)) throw new CalcError(`Expected "${v}"`); p++; };
  const toRad = (x: number) => (mode === 'DEG' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (mode === 'DEG' ? (x * 180) / Math.PI : x);

  const applyFn = (f: string, x: number): number => {
    switch (f) {
      case 'sin': return Math.sin(toRad(x));
      case 'cos': return Math.cos(toRad(x));
      case 'tan': return Math.tan(toRad(x));
      case 'asin': return fromRad(Math.asin(x));
      case 'acos': return fromRad(Math.acos(x));
      case 'atan': return fromRad(Math.atan(x));
      case 'sinh': return Math.sinh(x);
      case 'cosh': return Math.cosh(x);
      case 'tanh': return Math.tanh(x);
      case 'sqrt': if (x < 0) throw new CalcError('Square root of a negative number'); return Math.sqrt(x);
      case 'cbrt': return Math.cbrt(x);
      case 'ln': return Math.log(x);
      case 'log': return Math.log10(x);
      case 'log2': return Math.log2(x);
      case 'exp': return Math.exp(x);
      case 'abs': return Math.abs(x);
      case 'round': return Math.round(x);
      case 'floor': return Math.floor(x);
      case 'ceil': return Math.ceil(x);
    }
    throw new CalcError(`Unknown function ${f}`);
  };

  // expr := term (('+'|'-') term)*
  const expr = (): number => {
    let v = term();
    while (isOp('+') || isOp('-')) { const o = toks[p++].v; const r = term(); v = o === '+' ? v + r : v - r; }
    return v;
  };
  // term := unary (('*'|'/'|'%') unary | implicit-multiplication)*
  const term = (): number => {
    let v = unary();
    for (;;) {
      if (isOp('*') || isOp('/') || isOp('%')) {
        const o = toks[p++].v; const r = unary();
        if ((o === '/' || o === '%') && r === 0) throw new CalcError('Division by zero');
        v = o === '*' ? v * r : o === '/' ? v / r : v % r;
      } else if (peek() && (peek()!.t === 'num' || peek()!.t === 'id' || isOp('('))) {
        v = v * unary(); // implicit: 2pi, 3(4)
      } else return v;
    }
  };
  // unary := ('+'|'-') unary | power
  const unary = (): number => {
    if (isOp('-')) { p++; return -unary(); }
    if (isOp('+')) { p++; return unary(); }
    return power();
  };
  // power := postfix ('^' unary)?   (right-associative; -2^2 = -4)
  const power = (): number => {
    const b = postfix();
    if (isOp('^')) { p++; return Math.pow(b, unary()); }
    return b;
  };
  const postfix = (): number => {
    let v = primary();
    while (isOp('!')) { p++; v = factorial(v); }
    return v;
  };
  const primary = (): number => {
    const t = peek();
    if (!t) throw new CalcError('Incomplete expression');
    if (t.t === 'num') { p++; return t.v; }
    if (t.t === 'op' && t.v === '(') { p++; const v = expr(); expect(')'); return v; }
    if (t.t === 'id') {
      p++;
      if (t.v === 'pi') return Math.PI;
      if (t.v === 'e') return Math.E;
      if (t.v === 'ans') return ans;
      if (FUNCS.includes(t.v)) {
        if (isOp('(')) { p++; const a = expr(); expect(')'); return applyFn(t.v, a); }
        return applyFn(t.v, unary());
      }
      throw new CalcError(`Unknown name "${t.v}"`);
    }
    throw new CalcError(`Unexpected "${t.v}"`);
  };

  if (!toks.length) throw new CalcError('Empty expression');
  const v = expr();
  if (p < toks.length) throw new CalcError(`Unexpected "${toks[p].v}"`);
  if (Number.isNaN(v)) throw new CalcError('Undefined result');
  return v;
}

/** Display formatting: up to 12 significant digits, exponent for very large/small. */
export function formatResult(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '-∞';
  if (v !== 0 && (Math.abs(v) >= 1e12 || Math.abs(v) < 1e-9)) return v.toExponential(8).replace(/\.?0+e/, 'e');
  return String(parseFloat(v.toPrecision(12)));
}
