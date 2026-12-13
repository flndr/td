// The book's view of the element layer: the eight elements, their trees and their numbers, all read from the data
// (src/rpg/data/elements, ELEMENT_RULES in the contract, ELEMENT_LIMITS in the fight's rules). Nothing about an
// element is written in this file; the few sentences of the rules are built around the numbers read here, and the
// examples of combinations name keystones the test looks up in the data.
import { ELEMENT_IDS, ELEMENT_RULES, elementPointsAt, type ElementDef, type ElementId, type MechanicDef, type Mod, type NodeDef, type StatDef, type WeaponId } from '../contract';
import { ELEMENTS, RULES } from '../data';
import { formatStat } from '../model/format';
import { ELEMENT_LIMITS } from '../sim/rules';

export { ELEMENTS, ELEMENT_IDS, ELEMENT_RULES, ELEMENT_LIMITS };

export const EL = (id: ElementId): ElementDef | undefined => ELEMENTS[id];
export const elName = (id: ElementId): string => ELEMENTS[id]?.name ?? id;
/** A stub (only names and kinds yet) or no file at all: shown as "being built". */
export const elStub = (id: ElementId): boolean => !ELEMENTS[id] || !!ELEMENTS[id].stub;

const arr = <T,>(x: T[] | undefined | null): T[] => (Array.isArray(x) ? x : []);

/* ---------- numbers in texts ---------- */

const statsOf = (d: ElementDef): Map<string, StatDef> => new Map(arr(d.stats).map((s) => [s.id, s]));

function value(s: StatDef, mods: Mod[]): number {
  const own = mods.filter((m) => m.stat === s.id);
  let v = (s.base ?? 0) + own.filter((m) => m.op === 'add').reduce((a, m) => a + m.value, 0);
  v *= 1 + own.filter((m) => m.op === 'pct').reduce((a, m) => a + m.value, 0) / 100;
  for (const m of own) if (m.op === 'mul') v *= m.value;
  if (s.min != null) v = Math.max(s.min, v);
  if (s.max != null) v = Math.min(s.max, v);
  return v;
}

/** A mechanic's text with {stat} printed as the stat's base value with `mods` applied (the rule of the contract),
 *  the way the game's sheet prints it: a unit the text writes itself after the number is not printed twice. */
export function elMechText(d: ElementDef, m: MechanicDef, mods: Mod[] = []): string {
  const stats = statsOf(d);
  const text = String(m.text ?? '');
  return text.replace(/\{([^{}]+)\}/g, (all, id: string, at: number) => {
    const s = stats.get(id);
    if (!s) return all;
    const rest = text.slice(at + all.length).trimStart();
    const unit = (s.unit ?? '').trim();
    const dup = !!unit && rest.startsWith(unit) && !(/^[a-z]/i.test(unit) && /^[a-z]/i.test(rest.charAt(unit.length)));
    return formatStat(dup ? { ...s, unit: '' } : s, value(s, mods));
  });
}

export const mechOf = (d: ElementDef, id: string): MechanicDef | undefined => arr(d.mechanics).find((m) => m.id === id);

/* ---------- the tree ---------- */

export const rootOf = (d: ElementDef): NodeDef | undefined => arr(d.nodes).find((n) => n.kind === 'root');
/** The base effect: the mechanic the root grants. */
export const baseOf = (d: ElementDef): MechanicDef | undefined => { const r = rootOf(d); return r?.grants?.[0] ? mechOf(d, r.grants[0]) : arr(d.mechanics)[0]; };

export interface BranchView { id: string; name: string; focus: string; nodes: NodeDef[]; full: number; toKeystone: number }
export function branchesOf(d: ElementDef): BranchView[] {
  return arr(d.branches).map((b) => {
    const nodes = arr(d.nodes).filter((n) => n.branch === b.id).sort((x, y) => x.row - y.row);
    return { ...b, nodes, full: nodes.reduce((a, n) => a + arr(n.cost).reduce((s, c) => s + c, 0), 0), toKeystone: nodes.reduce((a, n) => a + (arr(n.cost)[0] ?? 0), 0) };
  });
}

export const STEP_WORD: Record<string, string> = { attribute: 'Attribute', mechanic: 'Mechanic', enhancement: 'Enhancement', keystone: 'Keystone', root: 'Base effect' };

const pts = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;
/** "3 ranks, 1 point each" / "1 rank, 3 points". */
export function stepCost(n: NodeDef): string {
  const c = arr(n.cost), r = c.length;
  if (!r) return '';
  if (r === 1) return `1 rank, ${pts(c[0])}`;
  return c.every((x) => x === c[0]) ? `${r} ranks, ${pts(c[0])} each` : `${r} ranks, ${c.join(', ')} points`;
}

/* ---------- the rules, as numbers ---------- */

const P = ELEMENT_RULES.points;
export const POINT_LEVELS: number[] = [];
for (let l = P.from; l <= Math.min(P.to, RULES.levelCap); l += P.every) POINT_LEVELS.push(l);
/** Element points of a tower at the level cap. */
export const POINTS_TOTAL = elementPointsAt(RULES.levelCap);
/** Keystones a tower can reach by the shortest ways with all its element points. */
export const KEYSTONES_REACHABLE = Math.min(ELEMENT_RULES.branches, Math.floor(POINTS_TOTAL / ELEMENT_RULES.keystonePath));
export const STEPS_PER_TREE = 1 + ELEMENT_RULES.branches * ELEMENT_RULES.branchNodes;

export const designedCount = (): number => ELEMENT_IDS.filter((e) => !elStub(e)).length;

/* ---------- combinations: the owner's specification, section 16, in the game's words ---------- */

export interface Combo { name: string; towers: { el: ElementId; weapon: WeaponId | null; keystone: string }[]; what: string }
/** The specification's five examples. Its "Frost Plasma" is a Frost Plasma tower again since the owner added the
 *  gun (13 December 2026). The keystone names are the data's; the test checks they exist. */
export const COMBOS: Combo[] = [
  { name: 'Toxic Singularity', towers: [{ el: 'gravity', weapon: 'cannon', keystone: 'Singularity' }, { el: 'poison', weapon: 'missile', keystone: 'Toxic Wasteland' }],
    what: 'Gravity packs the enemies together; the poisoned ones die into pools, and gravity holds the next enemies inside them.' },
  { name: 'Pandemic Inferno', towers: [{ el: 'poison', weapon: 'gunner', keystone: 'Pandemic' }, { el: 'fire', weapon: 'cannon', keystone: 'Chain Combustion' }],
    what: 'Poison spreads from every death; the fire blasts cause more deaths, so the infection runs faster.' },
  { name: 'Frozen Lightning', towers: [{ el: 'frost', weapon: 'cannon', keystone: 'Absolute Zero' }, { el: 'electricity', weapon: 'arc', keystone: 'Supercharge' }],
    what: 'Frost slows and freezes the crowd so it stays packed; jolts jump through the packed enemies and cascade.' },
  { name: 'Heavy enemy, taken apart', towers: [{ el: 'corrosion', weapon: 'gunner', keystone: 'Armour Dissolution' }, { el: 'radiation', weapon: 'beam', keystone: 'Contagion' }, { el: 'void', weapon: 'railgun', keystone: 'Oblivion' }],
    what: 'Corrosion strips the armour, Radiation makes it take more and repair less, Void eats its health; the Railgun\'s big hits finish it.' },
  { name: 'Gravitational Firestorm', towers: [{ el: 'gravity', weapon: 'cannon', keystone: 'Singularity' }, { el: 'fire', weapon: 'missile', keystone: 'Chain Combustion' }, { el: 'frost', weapon: 'plasma', keystone: 'Permafrost' }],
    what: 'Gravity squeezes the formation, frost keeps it there, every fire blast catches many; the frozen ground slows the next wave in.' },
];

/** The id of a keystone by name in an element's tree, or null (the test reads this). */
export function keystoneId(el: ElementId, name: string): string | null {
  return arr(EL(el)?.nodes).find((n) => n.kind === 'keystone' && n.name === name)?.id ?? null;
}

export const elAnchor = (id: ElementId): string => `el-${id}`;
