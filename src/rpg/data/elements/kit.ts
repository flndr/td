// Helpers for the eight element data files (src/rpg/data/elements/<element>.ts). Owner: CORE. Element owners use
// them; they never edit this file (ask the lead). The shape: concept/docs/next/ELEMENTS_BUILD.md, "How to build an
// element", and ELEMENT_RULES in src/rpg/contract.ts.
//
// A tree `e:<element>` is the root `e:<element>/root` (kind 'root', owned with the element, free) and three branches
// of five nodes in the specification's order: 1 an attribute (3 ranks of 1 point), 2 to 4 mechanics and
// enhancements of which EXACTLY ONE has 1 rank and the other two 3 ranks (1 point a rank), 5 the keystone (1 rank of
// 3 points): a full branch costs 13, its keystone is 7 away (ELEMENT_RULES; the lint enforces it). Node n of a branch
// requires node n - 1 (the first requires the root). Every node carries its branch id.
import { formatStat } from '../../model/format';
import { ELEMENT_RULES, type ElementId, type GlyphId, type Mod, type NodeDef, type NodeKind, type RankDef, type StatDef } from '../../contract';

/** The words an element's `counters` may use (two or three per element): true today and after the enemy update.
 *  The lint refuses anything else. */
export const COUNTERS = ['Crowds', 'Armour', 'Shields', 'Fast enemies', 'Tough enemies', 'Bosses', 'Healing'] as const;
/** An element's `role` fits one line of the phone's picker: at most this many characters. */
export const ROLE_MAX = 28;

/** Numbers a rank text may carry that are neither a mod's nor a stat's (one place; the lint reads it). */
export const TEXT_NUMBER_EXCEPTIONS: readonly number[] = [
  10,   // Corrosion's strip is "per 10 Corrosion" (a fixed step of the meter in its code, not a stat)
];

/** Rank texts printed from stats: resolved text -> the numbers its placeholders printed (the lint reads it). */
export const TEMPLATED = new Map<string, number[]>();
/** A rank text with {stat.id} placeholders, printed with the element's stat values at their base (digits, unit as on
 *  the sheet): `const T = templates(STATS); T('At {corrosion.ruptureAt} fatigue an enemy ruptures')`. Every number
 *  in a step's text must come from a stat this way, or be the number of one of the rank's own mods (the lint). */
export function templates(stats: readonly StatDef[]): (template: string) => string {
  const by = new Map(stats.map((d) => [d.id, d]));
  return (template: string): string => {
    const nums: number[] = [];
    const out = template.replace(/\{([^{}]+)\}/g, (all, id: string) => {
      const d = by.get(id);
      if (!d) throw new Error(`element text: no stat '${id}' in "${template}"`);
      const txt = formatStat(d, d.base ?? 0);
      for (const m of txt.match(/\d+(?:\.\d+)?/g) ?? []) nums.push(Number(m));
      return txt;
    });
    TEMPLATED.set(out, nums);
    return out;
  };
}

/** 'Toxic Wasteland' -> 'toxic-wasteland'. */
export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Ranks 1..n, each with its whole effect (the node's text and mods AT that rank, not the step). */
export const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));

/** The root of tree `e:<el>`: the base effect, granting the element's first mechanic. */
export function root(el: ElementId, name: string, text: string, grants: string[], mods?: Mod[]): NodeDef {
  return { id: `e:${el}/root`, kind: 'root', name, glyph: 'star', branch: 'root', col: 2.5, row: 0, ranks: [{ text, mods }], cost: [1], grants };
}

/** What one node of a branch is: its kind, name, glyph, the effect of each rank, and the mechanics it switches on.
 *  `ranks` must have ELEMENT_RULES.ranks[kind] entries. */
export interface BranchNode { kind: Exclude<NodeKind, 'root' | 'gateway' | 'hybrid' | 'hybridKeystone'>; name: string; glyph: GlyphId; ranks: RankDef[]; grants?: string[] }

/** One branch's five nodes, chained: node 1 requires the root, node n requires node n - 1 (rank 1). `index` 0..2
 *  places it in the tree view (columns 0.5, 2.5, 4.5; rows 1 to 5). */
export function branch(el: ElementId, branchId: string, index: number, nodes: BranchNode[]): NodeDef[] {
  const out: NodeDef[] = [];
  nodes.forEach((n, k) => {
    const id = `e:${el}/${slug(n.name)}`;
    const prev = k === 0 ? `e:${el}/root` : out[k - 1].id;
    const kind = n.kind as keyof typeof ELEMENT_RULES.cost;
    out.push({
      id, kind: n.kind, name: n.name, glyph: n.glyph, branch: branchId, col: 0.5 + index * 2, row: k + 1,
      ranks: n.ranks, cost: n.ranks.map(() => ELEMENT_RULES.cost[kind]), requires: [{ node: prev }],
      ...(n.grants ? { grants: n.grants } : {}),
    });
  });
  return out;
}

/** The three stats every element has (ElementDef.status): build-up a second of fire, the meter's most, seconds. */
export function statusStats(el: ElementId, meter: string, o: { buildup: number; max: number; seconds: number }): StatDef[] {
  return [
    { id: `${el}.buildup`, label: `${meter} per second of fire`, base: o.buildup, min: 0, conditional: true },
    { id: `${el}.max`, label: `${meter} at most`, base: o.max, min: 1, conditional: true },
    { id: `${el}.seconds`, label: `${meter} lasts`, unit: 's', digits: 1, base: o.seconds, min: 0.5, conditional: true },
  ];
}
