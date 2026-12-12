// Helpers for the eight element data files (src/rpg/data/elements/<element>.ts). Owner: CORE. Element owners use
// them; they never edit this file (ask the lead). The shape: concept/docs/next/ELEMENTS_BUILD.md, "How to build an
// element", and ELEMENT_RULES in src/rpg/contract.ts.
//
// A tree `e:<element>` is the root `e:<element>/root` (kind 'root', owned with the element, free) and three branches
// of five nodes in the specification's order: 1 an attribute (3 ranks of 1 point), 2 to 4 mechanics and
// enhancements of which EXACTLY ONE has 1 rank and the other two 3 ranks (1 point a rank), 5 the keystone (1 rank of
// 3 points): a full branch costs 13, its keystone is 7 away (ELEMENT_RULES; the lint enforces it). Node n of a branch
// requires node n - 1 (the first requires the root). Every node carries its branch id.
import { ELEMENT_RULES, type ElementDef, type ElementId, type GlyphId, type MechanicDef, type Mod, type NodeDef, type NodeKind, type RankDef, type StatDef } from '../../contract';

/** The words an element's `counters` may use (two or three per element): true today and after the enemy update.
 *  The lint refuses anything else. */
export const COUNTERS = ['Crowds', 'Armour', 'Shields', 'Fast enemies', 'Tough enemies', 'Bosses', 'Healing'] as const;
/** An element's `role` fits one line of the phone's picker: at most this many characters. */
export const ROLE_MAX = 28;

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

/** A placeholder tree: the specification's names, kinds and branches; texts say it is not designed yet; no stats
 *  beyond the three of the meter; one base mechanic. An owner replaces it with the real file. */
export interface StubSpec {
  id: ElementId; name: string; meter: string; line: string; role: string; counters: string[]; colour: string;
  /** Three branches: id, name, focus, and five [kind, name, ranks?] in order (ranks default by kind). */
  branches: { id: string; name: string; focus: string; nodes: [BranchNode['kind'], string, number?][] }[];
}
export function stubElement(s: StubSpec): ElementDef {
  const el = s.id;
  const base: MechanicDef = { id: `${el}.base`, name: s.name, text: s.line, stats: [`${el}.buildup`, `${el}.max`, `${el}.seconds`] };
  const glyphOf = (k: BranchNode['kind']): GlyphId => (k === 'keystone' ? 'star' : k === 'mechanic' ? 'charge' : k === 'attribute' ? 'damage' : 'duration');
  const nodes: NodeDef[] = [root(el, s.name, `${s.line} (not designed yet)`, [base.id])];
  s.branches.forEach((b, i) => nodes.push(...branch(el, b.id, i, b.nodes.map(([kind, name, n]) => ({
    kind, name, glyph: glyphOf(kind),
    ranks: ranks(n ?? ELEMENT_RULES.ranks[kind as keyof typeof ELEMENT_RULES.ranks], () => ({ text: 'Not designed yet' })),
  })))));
  return {
    id: el, name: s.name, meter: s.meter, line: s.line, role: s.role, counters: s.counters, colour: s.colour,
    branches: s.branches.map((b) => ({ id: b.id, name: b.name, focus: b.focus })),
    status: { buildup: `${el}.buildup`, max: `${el}.max`, seconds: `${el}.seconds` },
    stats: statusStats(el, s.meter, { buildup: 20, max: 100, seconds: 4 }),
    mechanics: [base],
    nodes,
    stub: true,
  };
}
