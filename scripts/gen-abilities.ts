// Generates src/data/abilities.ts from concept/docs/abilities/abilities.json (the one source of ability texts
// and numbers). Run: bun run scripts/gen-abilities.ts   (check only: --check, exits 1 if the file is stale)
// Never edit src/data/abilities.ts by hand: change the JSON (or this script) and regenerate.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOOST_CAP, HIT_CAP, PCT_HIT_MUL } from '../src/abilities/api';

const ROOT = join(import.meta.dir, '..');
const SRC = join(ROOT, 'concept/docs/abilities/abilities.json');
const OUT = join(ROOT, 'src/data/abilities.ts');

interface JTier {
  id: string; tier: number; name: string; line: string; rule: string; numbers: Record<string, unknown>;
  tradeoff: string | null; visual: string; effort: string; extends: string; works_with: string | null;
  card_numbers: string | null; showpiece: boolean;
}
interface JPath { id: string; slot: string; name: string; identity: string; icon_hint: string; colour_hint: string; tiers: JTier[] }
interface JFamily {
  id: string; name: string; code_id: string; role_colour: string; starts: string; forms: string[]; picks: number;
  pick_points: string[]; summary: string; dream_builds: { name: string; picks: string; picture: string }[];
  balance_notes: string; paths: JPath[];
}
interface JStatus { id: string; name: string; icon: string; line: string; rule: string; stacking: string; cap: string; bosses: string; live_cap: string; sources: string[] }
interface JRoot { families: JFamily[]; statuses: JStatus[]; structure: { pick_counts: Record<string, number> } }

/** Evaluates a {{expr}} placeholder of a line or rule text: numbers, the tier's own numbers by key, the numbers
 *  of tiers 1..5 of its path as t1_key .. t5_key, + - * / ( ), and key% (= key x 100). NaN if it cannot. */
export function textExpr(expr: string, vars: Record<string, number>): number {
  const src = expr.replace(/\s+/g, '').replace(/([A-Za-z_][A-Za-z_0-9]*)%/g, '($1*100)');
  const toks = src.match(/\d+(?:\.\d+)?|[A-Za-z_][A-Za-z_0-9]*|[-+*/()]/g);
  if (!toks || toks.join('') !== src) return NaN;
  let i = 0;
  const atom = (): number => {
    const t = toks[i++];
    if (t === undefined) return NaN;
    if (t === '(') { const v = sum(); i++; return v; }
    if (t === '-') return -atom();
    if (/^\d/.test(t)) return parseFloat(t);
    return t in vars ? vars[t] : NaN;
  };
  const prod = (): number => { let v = atom(); while (toks[i] === '*' || toks[i] === '/') { const op = toks[i++]; const w = atom(); v = op === '*' ? v * w : v / w; } return v; };
  const sum = (): number => { let v = prod(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++]; const w = prod(); v = op === '+' ? v + w : v - w; } return v; };
  const v = sum();
  return i === toks.length ? v : NaN;
}
/** Fills {{expr}} placeholders of a text with the tier's numbers (so texts never go stale); throws on a bad one. */
export function fillText(text: string, vars: Record<string, number>, where: string): string {
  return text.replace(/\{\{([^}]*)\}\}/g, (_m, e: string) => {
    const v = textExpr(e, vars);
    if (v !== v) throw new Error(`${where}: cannot evaluate {{${e}}}`);
    return String(Math.round(v * 100) / 100);
  });
}

const FAMILY_ORDER = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];

export function generate(): string {
  const j = JSON.parse(readFileSync(SRC, 'utf8')) as JRoot;
  const errors: string[] = [];
  const fams = [...j.families].sort((a, b) => FAMILY_ORDER.indexOf(a.id) - FAMILY_ORDER.indexOf(b.id));
  const tierIds: string[] = [];
  const pathIds: string[] = [];
  for (const f of fams) {
    if (!FAMILY_ORDER.includes(f.id)) errors.push(`unknown family ${f.id}`);
    if (f.paths.length !== 3) errors.push(`${f.id}: ${f.paths.length} paths`);
    f.paths.forEach((p, pi) => {
      if (p.slot !== 'ABC'[pi]) errors.push(`${p.id}: slot ${p.slot} at index ${pi}`);
      if (p.tiers.length !== f.picks) errors.push(`${p.id}: ${p.tiers.length} tiers, family has ${f.picks} picks`);
      pathIds.push(p.id);
      p.tiers.forEach((t, ti) => {
        if (t.id !== `${p.id}.${ti + 1}` || t.tier !== ti + 1) errors.push(`tier id ${t.id} at ${p.id}[${ti}]`);
        if (t.showpiece !== (ti === p.tiers.length - 1)) errors.push(`${t.id}: showpiece flag`);
        // typed "full damage" / "no falloff" wording is only true while the tier's falloff number is 0
        if (/full damage|no falloff/i.test(t.line + ' ' + t.rule) && 'falloff' in t.numbers && t.numbers.falloff !== 0) errors.push(`${t.id}: text says no falloff but falloff is ${t.numbers.falloff}`);
        tierIds.push(t.id);
      });
    });
  }
  if (tierIds.length !== 111) errors.push(`${tierIds.length} tiers, expected 111`);
  // {{expr}} in line, rule and tradeoff texts: filled from the tier's numbers (t_key-free: own keys bare, path tiers tN_key)
  for (const f of fams) for (const p of f.paths) for (const t of p.tiers) {
    const vars: Record<string, number> = { pct_cap: PCT_HIT_MUL, hit_cap: HIT_CAP, boost_cap: BOOST_CAP };
    for (const o of p.tiers) for (const [k, v] of Object.entries(o.numbers)) if (typeof v === 'number') vars[`t${o.tier}_${k}`] = v;
    for (const [k, v] of Object.entries(t.numbers)) if (typeof v === 'number') vars[k] = v;
    try {
      t.line = fillText(t.line, vars, t.id + ' line'); t.rule = fillText(t.rule, vars, t.id + ' rule');
      if (t.tradeoff) t.tradeoff = fillText(t.tradeoff, vars, t.id + ' tradeoff');
    } catch (e) { errors.push(String((e as Error).message)); }
    if (t.line.length > 80) errors.push(`${t.id}: card line longer than 80 characters`);
  }
  if (errors.length) throw new Error('abilities.json failed checks:\n' + errors.join('\n'));

  const q = (v: unknown) => JSON.stringify(v);
  const L: string[] = [];
  L.push('// GENERATED by scripts/gen-abilities.ts from concept/docs/abilities/abilities.json. Do not edit by hand.');
  L.push('// Texts on screen and numbers in the rules both come from here (TIERS[id].numbers).');
  L.push("import type { TowerId } from '../types';");
  L.push('');
  L.push(`export type TierId =\n  | ${tierIds.map(q).join('\n  | ')};`);
  L.push(`export type PathId =\n  | ${pathIds.map(q).join('\n  | ')};`);
  L.push("export type StatusId = " + j.statuses.map((s) => q(s.id)).join(' | ') + ';');
  L.push('');
  L.push(`export interface TierDef {
  id: TierId; family: TowerId; path: 0 | 1 | 2; pathId: PathId; tier: number; // tier is 1-based
  name: string;
  line: string;              // card line (<= 80 characters)
  rule: string;              // full rule ("How it works")
  numbers: Readonly<Record<string, number | string | boolean | readonly number[]>>; // starting values; the rules read these, never literals
  tradeoff: string | null;
  visual: string;            // what it looks like on the board (for the renderer)
  effort: 'small' | 'medium' | 'large';
  worksWith: string | null;
  cardNumbers: string | null; // template for the number line, e.g. "Targets {1+multi} -> {2+multi}" (see src/abilities/cards.ts)
  showpiece: boolean;
}
export interface PathDef {
  id: PathId; family: TowerId; ix: 0 | 1 | 2; slot: 'A' | 'B' | 'C';
  name: string; identity: string; glyph: string; tint: string;
  tiers: readonly TierId[];
}
export interface FamilyAbilityDef {
  id: TowerId; name: string; roleColour: string; summary: string;
  picks: number; pickPoints: readonly string[];
  paths: readonly [PathDef, PathDef, PathDef];
  dreamBuilds: readonly { name: string; picks: string; picture: string }[];
  balanceNotes: string;
}
export interface StatusDef {
  id: StatusId; name: string; icon: string; line: string; rule: string;
  stacking: string; cap: string; bosses: string; liveCap: string; sources: readonly string[];
}`);
  L.push('');
  L.push('export const TIERS: Readonly<Record<TierId, TierDef>> = {');
  for (const f of fams) f.paths.forEach((p, pi) => p.tiers.forEach((t) => {
    L.push(`  ${q(t.id)}: { id: ${q(t.id)}, family: ${q(f.id)}, path: ${pi}, pathId: ${q(p.id)}, tier: ${t.tier}, name: ${q(t.name)},`);
    L.push(`    line: ${q(t.line)},`);
    L.push(`    rule: ${q(t.rule)},`);
    L.push(`    numbers: ${q(t.numbers)}, tradeoff: ${q(t.tradeoff)},`);
    L.push(`    visual: ${q(t.visual)},`);
    L.push(`    effort: ${q(t.effort)}, worksWith: ${q(t.works_with)}, cardNumbers: ${q(t.card_numbers)}, showpiece: ${t.showpiece} },`);
  }));
  L.push('};');
  L.push('');
  L.push('export const FAMILY_ABILITIES: Readonly<Record<TowerId, FamilyAbilityDef>> = {');
  for (const f of fams) {
    L.push(`  ${f.id}: {`);
    L.push(`    id: ${q(f.id)}, name: ${q(f.name)}, roleColour: ${q(f.role_colour)}, picks: ${f.picks}, pickPoints: ${q(f.pick_points)},`);
    L.push(`    summary: ${q(f.summary)},`);
    L.push('    paths: [');
    f.paths.forEach((p, pi) => {
      L.push(`      { id: ${q(p.id)}, family: ${q(f.id)}, ix: ${pi}, slot: ${q(p.slot)}, name: ${q(p.name)}, identity: ${q(p.identity)}, glyph: ${q(p.icon_hint)}, tint: ${q(p.colour_hint)},`);
      L.push(`        tiers: ${q(p.tiers.map((t) => t.id))} },`);
    });
    L.push('    ],');
    L.push(`    dreamBuilds: ${q(f.dream_builds)},`);
    L.push(`    balanceNotes: ${q(f.balance_notes)},`);
    L.push('  },');
  }
  L.push('};');
  L.push('');
  L.push('export const STATUSES: readonly StatusDef[] = [');
  for (const s of j.statuses) {
    L.push(`  { id: ${q(s.id)}, name: ${q(s.name)}, icon: ${q(s.icon)}, line: ${q(s.line)},`);
    L.push(`    rule: ${q(s.rule)},`);
    L.push(`    stacking: ${q(s.stacking)}, cap: ${q(s.cap)}, bosses: ${q(s.bosses)}, liveCap: ${q(s.live_cap)},`);
    L.push(`    sources: ${q(s.sources)} },`);
  }
  L.push('];');
  L.push('');
  L.push('/** Tier id of family/path/tier (tier 1-based), or null past the end of the path. */');
  L.push('export function tierAt(family: TowerId, path: 0 | 1 | 2, tier: number): TierId | null {');
  L.push('  return FAMILY_ABILITIES[family].paths[path].tiers[tier - 1] ?? null;');
  L.push('}');
  L.push('');
  return L.join('\n');
}

if (import.meta.main) {
  const text = generate();
  if (process.argv.includes('--check')) {
    const cur = (() => { try { return readFileSync(OUT, 'utf8'); } catch { return ''; } })();
    if (cur !== text) { console.error('src/data/abilities.ts is stale: run bun run scripts/gen-abilities.ts'); process.exit(1); }
    console.log('src/data/abilities.ts is up to date');
  } else {
    writeFileSync(OUT, text);
    console.log('wrote', OUT);
  }
}
