// Where the preview page gets a machine's numbers from. No game runs behind the page, so:
//  1. src/mastery/sandbox.ts (the simulation's: it builds the machine in a hidden game) gives the REAL sheet and
//     the real offers. It is picked up when the file exists; a member it does not have yet is simply skipped.
//  2. Until then, and for whatever the sandbox cannot answer yet, a stand-in below makes a sheet of the right
//     shape from the rules alone. Its figures are placeholders (the page says so); the words are the data's.
// The page only ever talks to numbersFor(build).
import { TIERS } from '../data/abilities';
import type { ItemId, MachineSheet, MasteryId, NodeId, SheetEffect, SheetOffer, SheetSection, StatLine } from './contract';
import { ITEMS } from './data/items';
import { MASTERY_RULES } from './data/rules';
import {
  TREE, coreCount, itemSlots, lanesOf, levelCap, machinePair, numeral, overdriveAt, pointsAt, pointsLeft, routeTo, spent, type MachineBuild,
} from './model';

export interface Numbers {
  /** True when the figures come from the simulation's sandbox. */
  real: boolean;
  sheet(): MachineSheet;
  nodeOffer(node: NodeId): SheetOffer | null;
  levelOffer(count: number): SheetOffer | null;
  itemOffer(item: ItemId, slot?: number): SheetOffer | null;
  takeOffOffer(slot: number): SheetOffer | null;
}

// ---------- the simulation's sandbox, when it is there ----------
interface SandboxLike {
  sheet?: () => MachineSheet;
  nodeOffer?: (node: NodeId) => SheetOffer | null;
  levelOffer?: (count: number) => SheetOffer | null;
  itemOffer?: (item: ItemId, slot?: number) => SheetOffer | null;
  takeOffOffer?: (slot: number) => SheetOffer | null;
}
type SandboxModule = { sandbox?: (build: MachineBuild, items?: readonly (ItemId | null)[]) => SandboxLike };
const found = import.meta.glob('./sandbox.ts', { eager: true }) as Record<string, SandboxModule>;
const makeSandbox = Object.values(found)[0]?.sandbox ?? null;
/** True when the page was built with the simulation's sandbox. */
export const HAS_SANDBOX = !!makeSandbox;

// ---------- the stand-in ----------
const R = MASTERY_RULES;
/** Rough standing figures per mastery at grade I, level 0: enough to show a sheet's shape. Not the game's. */
const BASE: Record<string, { dmg?: number; rate?: number; range?: number; boost?: number; gold?: number; slow?: number }> = {
  shooter: { dmg: 8, rate: 4, range: 2.4 },
  marksman: { dmg: 70, rate: 0.4, range: 5 },
  bombard: { dmg: 32, rate: 0.6, range: 3 },
  storm: { dmg: 16, rate: 1.1, range: 2.4 },
  plague: { dmg: 9, rate: 0.5, range: 2.6 },
  snare: { dmg: 4, rate: 1, range: 1.8, slow: 30 },
  rally: { boost: 10, range: 1.8 },
  treasury: { gold: 4, rate: 0.2 },
};
const num = (v: number, digits = 0): string => (v >= 10000 ? `${(v / 1000).toFixed(v >= 100000 ? 0 : 1)}K` : v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 }));
const line = (key: string, label: string, value: number, text: string, better: StatLine['better'] = 'higher', note?: string): StatLine => ({ key, label, value, text, better, note });

function standIn(b: MachineBuild): MachineSheet {
  const run = lanesOf(b);
  const own = new Set<string>(b.nodes);
  const left = pointsLeft(b);
  const levelMul = Math.pow(1 + R.perLevel.damagePct / 100, b.level);
  const focusPct = run.length === 1 ? (R.focus?.pctPerPoint ?? 0) * Math.max(0, left) : 0;
  const slots = Array.from({ length: itemSlots(b.level) }, (_, i) => b.items?.[i] ?? null);
  const fittedItems = slots.map((id) => ITEMS.find((it) => it.id === id)).filter((it): it is (typeof ITEMS)[number] => !!it);
  const itemMul = (key: string, lane: MasteryId): number => fittedItems.reduce((m, it) => (it.mastery && it.mastery !== lane ? m : m * (typeof it.numbers[key] === 'number' ? it.numbers[key] : 1)), 1);
  let dps = 0, reach = 0, goldMin = 0;

  const sections: SheetSection[] = [];
  const machine: StatLine[] = [
    line('level', 'Level', b.level, String(b.level)),
    line('levelmul', 'Power from levels', levelMul, `x${levelMul.toFixed(2)}`, 'higher', `Every level multiplies damage and payouts by ${(1 + R.perLevel.damagePct / 100).toFixed(2)}.`),
    line('points', 'Mastery points', pointsAt(b.level, b.worldAge), `${spent(b)} of ${pointsAt(b.level, b.worldAge)} spent`, 'none'),
  ];
  if (overdriveAt(b.level, b.worldAge) > 0) machine.push(line('overdrive', 'Overdrive levels', overdriveAt(b.level, b.worldAge), String(overdriveAt(b.level, b.worldAge)), 'none', `Levels above the cap of ${levelCap(b.worldAge)}: power, no point.`));
  if (focusPct > 0) machine.push(line('focus', 'Focus', focusPct, `+${focusPct}%`, 'higher', 'One mastery only: every spare point adds to its damage and payouts.'));
  sections.push({ id: 'machine', title: R.machine.name, lines: machine, effects: [] });

  for (const m of run) {
    const l = TREE.lane[m];
    const grade = coreCount(b, m);
    const base = BASE[m] ?? { dmg: 10, rate: 1, range: 2.5 };
    const tiers = l.paths.flatMap((p) => p.tiers.filter((t) => own.has(t.id)));
    const tierMul = (key: string): number => tiers.reduce((x, t) => { const v = TIERS[t.tierId].numbers[key]; return typeof v === 'number' ? x * v : x; }, 1);
    const power = Math.pow(2, grade - 1) * levelMul * (1 + focusPct / 100);
    const lines: StatLine[] = [];
    if (base.dmg !== undefined) {
      const dmg = base.dmg * power * itemMul('damage_mul', m) * tierMul('damage_mul');
      const rate = (base.rate ?? 1) * itemMul('rate_mul', m) * tierMul('rate_mul');
      lines.push(line('damage', 'Damage per hit', dmg, num(dmg, dmg < 100 ? 1 : 0)));
      lines.push(line('rate', 'Hits per second', rate, `${rate.toFixed(2)}/s`));
      lines.push(line('dps', 'Damage per second', dmg * rate, num(dmg * rate)));
      dps += dmg * rate;
    }
    if (base.range !== undefined) {
      const range = base.range * itemMul('range_mul', m) * tierMul('range_mul');
      lines.push(line('range', m === 'rally' ? 'Reach of the boost' : 'Range', range, `${range.toFixed(1)} tiles`));
      reach = Math.max(reach, range);
    }
    if (base.slow !== undefined) lines.push(line('slow', 'Slow', base.slow + 6 * (grade - 1), `${base.slow + 6 * (grade - 1)}%`));
    if (base.boost !== undefined) lines.push(line('boost', 'Damage boost to weapons near it', base.boost * grade, `+${base.boost * grade}%`));
    if (base.gold !== undefined) {
      const pay = base.gold * Math.pow(1.6, grade - 1) * levelMul * (1 + focusPct / 100);
      lines.push(line('payout', 'Gold per payout', pay, num(pay, pay < 100 ? 1 : 0)));
      lines.push(line('period', 'Seconds between payouts', 5, '5 s', 'lower'));
      goldMin += pay * 12;
    }
    const effects: SheetEffect[] = [
      { id: l.core[grade - 1].id, name: l.core[grade - 1].name, text: l.core[grade - 1].line, source: 'core' },
      ...tiers.map((t): SheetEffect => ({ id: t.id, name: t.name, text: t.line, source: 'tier' })),
    ];
    sections.push({ id: m, mastery: m, title: `${l.title} ${numeral(grade - 1)}`, lines, effects });
  }
  sections.push({ id: 'items', title: 'Items', lines: [], effects: fittedItems.map((it): SheetEffect => ({ id: `item:${it.id}`, name: it.name, text: it.line, source: 'item' })) });
  const syn = TREE.synergies.filter((s) => own.has(s.id));
  sections.push({ id: 'synergies', title: machinePair(b)?.name ?? 'Couplings', lines: [], effects: syn.map((s): SheetEffect => ({ id: s.id, name: s.name, text: s.line, source: 'synergy' })) });

  const headline: StatLine[] = [];
  if (dps > 0) headline.push(line('dps', 'Damage per second', dps, num(dps)));
  if (goldMin > 0) headline.push(line('gold', 'Gold per minute', goldMin, num(goldMin)));
  if (reach > 0) headline.push(line('reach', 'Reach', reach, `${reach.toFixed(1)} tiles`));
  headline.push(line('power', 'Power from levels', levelMul, `x${levelMul.toFixed(2)}`));
  return { headline, sections, items: slots };
}

function standInNumbers(b: MachineBuild): Numbers {
  const offer = (before: MachineBuild, after: MachineBuild): SheetOffer => ({ before: standIn(before), after: standIn(after) });
  const withSlot = (slot: number, id: ItemId | null): MachineBuild => {
    const items = Array.from({ length: itemSlots(b.level) }, (_, i) => b.items?.[i] ?? null);
    if (slot >= 0 && slot < items.length) items[slot] = id;
    return { ...b, items };
  };
  return {
    real: false,
    sheet: () => standIn(b),
    nodeOffer: (node) => {
      if (!TREE.nodes[node]) return null;
      // owned: without it against with it; else with everything it needs bought on both sides, as the simulation does
      if (b.nodes.includes(node)) return offer({ ...b, nodes: b.nodes.filter((n) => n !== node) }, b);
      const way = routeTo(b, node).nodes;
      const before = { ...b, nodes: [...b.nodes, ...way.slice(0, -1)] };
      return offer(before, { ...b, nodes: [...before.nodes, node] });
    },
    levelOffer: (count) => offer(b, { ...b, level: b.level + (isFinite(count) ? count : Math.max(1, levelCap(b.worldAge) - b.level)) }),
    itemOffer: (item, slot) => {
      const free = Array.from({ length: itemSlots(b.level) }, (_, i) => b.items?.[i] ?? null).indexOf(null);
      const at = slot ?? free;
      return at < 0 ? null : offer(b, withSlot(at, item));
    },
    takeOffOffer: (slot) => offer(b, withSlot(slot, null)),
  };
}

// ---------- what the page asks ----------
let last: { key: string; numbers: Numbers } | null = null;

/** The numbers of a build: the sandbox's where it answers, the stand-in's where it does not (yet). */
export function numbersFor(b: MachineBuild): Numbers {
  const key = `${b.level}|${b.worldAge}|${b.nodes.join(',')}|${(b.items ?? []).join(',')}`;
  if (last && last.key === key) return last.numbers;
  const fake = standInNumbers(b);
  let numbers = fake;
  if (makeSandbox) {
    try {
      const sb = makeSandbox(b, b.items);
      const guard = <A extends unknown[], T>(real: ((...a: A) => T) | undefined, fallback: (...a: A) => T): ((...a: A) => T) => (...a: A): T => {
        if (!real) return fallback(...a);
        try { return real.apply(sb, a); } catch { return fallback(...a); }
      };
      numbers = {
        real: typeof sb.sheet === 'function',
        sheet: guard(sb.sheet, fake.sheet),
        nodeOffer: guard(sb.nodeOffer, fake.nodeOffer),
        levelOffer: guard(sb.levelOffer, fake.levelOffer),
        itemOffer: guard(sb.itemOffer, fake.itemOffer),
        takeOffOffer: guard(sb.takeOffOffer, fake.takeOffOffer),
      };
    } catch { numbers = fake; }
  }
  last = { key, numbers };
  return numbers;
}
