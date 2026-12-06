// Turns a tier's `card_numbers` template into the before-and-after segments a pick card shows.
//
//   fillCardNumbers('Range {range} -> {0.6*range}; Rate {rate} -> {2.5*rate}/s', { range: 2.4, rate: 4 })
//   -> [ { kind: 'change', label: 'Range', before: '2.4', after: '1.4', dir: 'loss' },
//        { kind: 'change', label: 'Rate', before: '4', after: '10/s', dir: 'gain' } ]
//
// Placeholders are small arithmetic expressions over the tower's values (+ - * / and brackets).
// `{crit%}` reads `crit` (a percentage number, 12 for 12%) and prints a % sign.
// Pure: no game imports, so the game can call it with its own values.
import type { CardNumberSeg } from './types';
import { fmt } from '../num';

export type CardVars = Record<string, number>;

function evalExpr(src: string, vars: CardVars): number | null {
  let i = 0;
  const s = src.replace(/\s+/g, '');
  const peek = () => s[i];
  function atom(): number | null {
    if (peek() === '(') { i++; const v = sum(); i++; return v; }
    if (peek() === '-') { i++; const v = atom(); return v === null ? null : -v; }
    const m = /^(\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*)/.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    if (/^\d/.test(m[0])) return parseFloat(m[0]);
    return m[0] in vars ? vars[m[0]] : null;
  }
  function prod(): number | null {
    let v = atom();
    while (peek() === '*' || peek() === '/') {
      const op = s[i++]; const r = atom();
      if (v === null || r === null) return null;
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function sum(): number | null {
    let v = prod();
    while (peek() === '+' || peek() === '-') {
      const op = s[i++]; const r = prod();
      if (v === null || r === null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const v = sum();
  return i === s.length ? v : null;
}

/** 126 -> "126", 1.44 -> "1.4", 0.25 -> "0.25", 1240 -> "1,240", 12400 -> "12.4K". */
export function num(v: number): string {
  const a = Math.abs(v);
  if (a >= 1000) return fmt(Math.round(v)); // the one formatter: "1,240", "12.4K" ... "999Qi", "5.77e29"
  if (a >= 100 || Number.isInteger(v)) return String(Math.round(v));
  if (a >= 1) return String(Math.round(v * 10) / 10);
  return String(Math.round(v * 100) / 100);
}

/** Replaces every {expr} with its value. Unknown names stay readable ("{dmg}" -> "dmg"). */
export function fillTemplate(template: string, vars: CardVars): string {
  return template.replace(/\{([^}]*)\}/g, (_m, expr: string) => {
    const pct = expr.includes('%');
    const v = evalExpr(expr.replace(/%/g, ''), vars);
    if (v === null) return expr.replace(/%/g, '');
    return num(v) + (pct ? '%' : '');
  });
}

const SUFFIX: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, T: 1e12, Qa: 1e15, Qi: 1e18 };
/** The first number of a text, with the formatter's suffixes ("12.4K") and exponents ("5.77e29") read back. */
const firstNum = (s: string): number | null => {
  const m = /[+-]?\d[\d,]*(?:\.\d+)?(?:e\d+)?(Qa|Qi|[KMBT])?/.exec(s);
  if (!m) return null;
  const v = parseFloat(m[0].replace(/,/g, ''));
  return m[1] ? v * SUFFIX[m[1]] : v;
};

/** Splits a filled template into change and text segments; a lower "after" number is a loss. */
export function fillCardNumbers(template: string | null, vars: CardVars): CardNumberSeg[] {
  if (!template) return [];
  return fillTemplate(template, vars).split(';').map((raw): CardNumberSeg => {
    const seg = raw.trim();
    const at = seg.indexOf('->');
    if (at < 0) return { kind: 'text', text: seg };
    const left = seg.slice(0, at).trim();
    const after = seg.slice(at + 2).trim();
    const m = /([+-]?\d[\d.,]*(?:e\d+)?(?:Qa|Qi|[KMBT])?%?(?:\s?(?:s|tiles?|\/s))?)$/.exec(left);
    const before = m ? m[1] : left;
    const label = m ? left.slice(0, m.index).trim() : '';
    const b = firstNum(before); const a = firstNum(after);
    return { kind: 'change', label, before, after, dir: b !== null && a !== null && a < b ? 'loss' : 'gain' };
  }).filter((s) => s.kind === 'change' || s.text.length > 0);
}

/**
 * A pick card's number line as the simulation sends it (PickCard.numbers, "Targets 2 → 3 · DPS 96 → 144") into
 * the segments the card draws. The numbers are left exactly as they arrive: the simulation formats every number
 * of a line by one rule, and shortening only some of them made lines like "Payout 10.0K -> 5,002".
 */
export function cardSegments(numbers: string): CardNumberSeg[] {
  return fillCardNumbers(numbers.replace(/→/g, '->').replace(/ · /g, ';'), {});
}
