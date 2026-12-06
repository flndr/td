// Card number lines (FINAL.md 5.1 row 4): fills a tier's card_numbers template with a tower's real values.
// Template placeholders are {expr} with expr = number | var | number*var | var+number | number+var | var%
// | var%+number | a/(b+var) style simple forms; vars are TowerStats fields plus extras supplied by the tier's
// cardVars hook (n_in_range, avg_hit, ...). Unknown placeholders render as "?" (the UI agent may extend this).
// Owner: UI (pick sheet) with the simulation core (GameApi.pickOffer uses it).
import { TIERS, type TierId } from '../data/abilities';
import { BOOST_CAP, HIT_CAP, PCT_HIT_MUL } from './api';

/** Card number format (playtest): whole numbers from 10 up (thousands separated), one decimal from 1 to 10, two
 *  below 1 (shoves, radii and shares such as 0.35 stay exact). */
export function fmtNum(v: number): string {
  if (!isFinite(v)) return '∞';
  const a = Math.abs(v);
  if (a >= 1000) return Math.round(v).toLocaleString('en-US');
  if (a >= 10) return Math.round(v).toString();
  if (a >= 1) return (Math.round(v * 10) / 10).toString();
  return (Math.round(v * 100) / 100).toString();
}

/** Evaluates one placeholder expression against vars; NaN if it cannot. */
export function evalExpr(expr: string, vars: Record<string, number>): number {
  const src = expr.replace(/\s+/g, '').replace(/([A-Za-z_][A-Za-z_0-9]*)%/g, '($1*100)');
  // tokens: numbers, identifiers, + - * / ( ) , and the functions min(a, b) / max(a, b)
  const toks = src.match(/\d+(?:\.\d+)?|[A-Za-z_][A-Za-z_0-9]*|[-+*/(),]/g);
  if (!toks || toks.join('') !== src) return NaN;
  let i = 0;
  const peek = () => toks[i];
  const atom = (): number => {
    const t = toks[i++];
    if (t === undefined) return NaN;
    if (t === '(') { const v = sum(); i++; return v; }
    if (t === '-') return -atom();
    if (/^\d/.test(t)) return parseFloat(t);
    if ((t === 'min' || t === 'max') && peek() === '(') {
      i++;
      const a = sum();
      if (toks[i++] !== ',') return NaN;
      const b = sum();
      if (toks[i++] !== ')') return NaN;
      return t === 'min' ? Math.min(a, b) : Math.max(a, b);
    }
    return t in vars ? vars[t] : NaN;
  };
  const prod = (): number => {
    let v = atom();
    while (peek() === '*' || peek() === '/') { const op = toks[i++]; const w = atom(); v = op === '*' ? v * w : v / w; }
    return v;
  };
  const sum = (): number => {
    let v = prod();
    while (peek() === '+' || peek() === '-') { const op = toks[i++]; const w = prod(); v = op === '+' ? v + w : v - w; }
    return v;
  };
  const v = sum();
  return i === toks.length ? v : NaN;
}

/** vars plus the tier data: t_<key> for this tier's numbers, t1_<key> .. t5_<key> for tiers 1..5 of its path,
 *  and hit_cap (hits per shot), so card lines read their numbers from the data and never go stale. */
export function tierVars(id: TierId, vars: Record<string, number>): Record<string, number> {
  const d = TIERS[id];
  const out: Record<string, number> = { hit_cap: HIT_CAP, pct_cap: PCT_HIT_MUL, boost_cap: BOOST_CAP, ...vars };
  for (const [k, v] of Object.entries(d.numbers)) if (typeof v === 'number') out['t_' + k] = v;
  for (const other of Object.values(TIERS)) {
    if (other.pathId !== d.pathId) continue;
    for (const [k, v] of Object.entries(other.numbers)) if (typeof v === 'number') out['t' + other.tier + '_' + k] = v;
  }
  return out;
}

/** The card number line of a tier with `vars` (stats of the tower the card is for, plus extras). '->' becomes '→'.
 *  `template` replaces the tier's own cardNumbers (the machine game's wording, MasteryRules.text[id].card). */
export function cardLine(id: TierId, vars: Record<string, number>, template?: string): string {
  const tpl = template ?? TIERS[id].cardNumbers;
  if (!tpl) return '';
  const all = tierVars(id, vars);
  return tpl.replace(/\{([^}]*)\}/g, (_m, e: string) => {
    const v = evalExpr(e, all);
    return v === v ? fmtNum(v) : '?';
  }).replace(/->/g, '→');
}
