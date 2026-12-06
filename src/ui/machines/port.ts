// Machine mode: the one place where the shell asks the simulation for a machine's CHARACTER SHEET, for what a
// node, a level or an item would change on it (SheetOffer), and for the ITEMS of a run (the pick of one out of
// three, the stash, fitting and taking off). The types are the contract's (src/mastery/contract.ts, "The machine
// as a character").
//
// Two sources behind one interface, chosen per capability when the port is made (GameApi's sheet and item
// members are optional and arrive one after the other):
//  - the simulation's own calls (GameApi: machineSheet, the ...SheetOffer calls; stash, itemPicks, itemChoices,
//    takeItem, fitQuote, fitItem, takeOffQuote, takeOffItem, useItem), used as soon as the game has them;
//  - a STAND-IN for a simulation that does not have them yet: the sheet is put together from machineView /
//    nodeOffer / dps, and items are the old perk picks wearing item cards: the pick still calls pickPerk (so
//    its effect is the old board-wide one), the stash and the slots are kept here in the shell. It exists so
//    the flows can be built and played; it is not the rule, and it goes when the simulation's calls are there.
import type { GameApi, Machine, NodeOffer, PerkDef, StatView, Tower, TowerId } from '../../types';
import type { ItemDef, ItemId, ItemRarity, MachineSheet, NodeId, SheetEffect, SheetOffer, SheetSection, StatLine } from '../../mastery/contract';
import { ITEMS, ITEM_RULES } from '../../mastery/data/items';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { TREE, numeral } from '../../mastery/model';
import { fmt } from '../num';
import { frameName, laneTitle, machineName } from './logic';

export interface FitCheck {
  ok: boolean;
  /** Why not, in words ('' when ok), and as the simulation's reason code (null when ok). */
  why: string;
  reason: string | null;
  /** It fits but does nothing yet: a lane's item on a machine that does not run that lane. */
  idle: boolean;
  /** The slot it would go into (-1 = none). */
  slot: number;
}

export interface MachinePort {
  /** The simulation serves the sheets itself / the items itself (false: the stand-in does). */
  readonly realSheets: boolean;
  readonly realItems: boolean;
  sheet(m: Machine): MachineSheet;
  nodeOffer(m: Machine, node: NodeId): SheetOffer | null;
  refundOffer(m: Machine, node: NodeId): SheetOffer | null;
  levelOffer(m: Machine, count: number): SheetOffer | null;
  itemOffer(m: Machine, id: ItemId, slot?: number): SheetOffer | null;
  takeOffOffer(m: Machine, slot: number): SheetOffer | null;
  // ---- items ----
  /** Picks of one item out of three that wait (epic and ordinary); `epicWaiting`: of which epic (they come first). */
  picksWaiting(): number;
  epicWaiting(): number;
  /** The three items of the pick that waits (stable until one is taken); [] when none waits. */
  choices(): ItemDef[];
  /** Takes one of the offered items into the stash and uses up the pick. */
  pick(id: ItemId): boolean;
  /** The stash: one entry per item held, oldest first. */
  stash(): readonly ItemId[];
  item(id: ItemId): ItemDef | null;
  /** Every item of the game (for the pages' item windows). */
  catalogue(): readonly ItemDef[];
  /** The machine's item slots in order; null = free. */
  slots(m: Machine): readonly (ItemId | null)[];
  canFit(m: Machine, id: ItemId, slot?: number): FitCheck;
  fit(m: Machine, id: ItemId, slot?: number): boolean;
  /** Seconds the machine's weapons would stand still if the item of this slot were taken off now. */
  takeOffPause(m: Machine, slot: number): number;
  /** Takes the item of a slot off; it returns to the stash. */
  takeOff(m: Machine, slot: number): boolean;
  use(id: ItemId): boolean;
  /** The stand-in's own state (stash, slots), for the run record; null when the simulation keeps the items. */
  exportState(): unknown;
  importState(v: unknown, machines: readonly Machine[]): void;
  /** A machine left the board (sold): what it carried goes back to the stash (stand-in only; the simulation
   *  has its own rule). */
  machineGone(id: number): void;
}

const REASON: Record<string, string> = {
  unknown: 'Unknown item', use: 'It is used from the stash, not fitted', stash: 'Not in the stash', machine: 'This machine cannot carry items',
  slot: 'That slot is taken', full: 'No free item slot', duplicate: 'This machine already carries one',
};

/** Why an item does not fit a machine, by the contract's rules, as a reason code; null when it does. */
function fitWhy(d: ItemDef, slots: readonly (ItemId | null)[]): string | null {
  if (d.kind !== 'fit') return 'use';
  if (!ITEM_RULES.stackOnOneMachine && slots.includes(d.id)) return 'duplicate';
  if (!slots.includes(null)) return 'full';
  return null;
}
const idleOn = (m: Machine, d: ItemDef): boolean => !!d.mastery && !m.modules.some((t) => t.type === d.mastery);

// =====================================================================================================
// The stand-in
// =====================================================================================================

const RARITY: readonly ItemRarity[] = ['common', 'rare', 'epic'];
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const num1 = (v: number): string => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');

/** An old perk as an item card (the item design is a placeholder: data/items.ts names one item). */
function itemOfPerk(p: PerkDef): ItemDef {
  const known = ITEMS.find((i) => i.perk === p.id);
  if (known) return known;
  return {
    id: p.id, name: p.name, rarity: RARITY[p.rarity] ?? 'common', kind: p.instant ? 'use' : 'fit', perk: p.id,
    line: p.desc + '.', rule: p.desc + '.', numbers: {}, mastery: p.needs,
  };
}

const line = (key: string, label: string, value: number, text: string, better: StatLine['better'] = 'higher', note?: string): StatLine =>
  (note ? { key, label, value, text, better, note } : { key, label, value, text, better });

/** A module's section from its stats as they are or as they would be. */
function laneSection(mastery: TowerId, grade: number, s: StatView, effects: SheetEffect[]): SheetSection {
  const lines: StatLine[] = [];
  const hits = s.hits ?? 1;
  if (mastery === 'treasury') {
    const every = s.rate > 0 ? 1 / s.rate : 0;
    lines.push(line('income', 'Gold per payout', s.income, fmt(s.income)));
    lines.push(line('period', 'Payout every', every, `${num1(every)} s`, 'lower'));
    if (s.bounty > 0) lines.push(line('bounty', 'Kill gold on the board', s.bounty, `+${pct(s.bounty)}`));
  } else if (mastery === 'rally') {
    lines.push(line('boost_dmg', 'Damage boost', s.buffDmg, `+${pct(s.buffDmg)}`));
    lines.push(line('boost_rate', 'Fire-rate boost', s.buffRate, `+${pct(s.buffRate)}`));
    lines.push(line('range', 'Reach', s.range, `${num1(s.range)} tiles`));
  } else {
    lines.push(line('damage', mastery === 'plague' ? 'Poison per second' : mastery === 'snare' ? 'Damage per pulse' : 'Damage per shot', s.dmg, fmt(s.dmg)));
    if (mastery !== 'plague') lines.push(line('rate', mastery === 'snare' ? 'Pulses per second' : 'Shots per second', s.rate, `${num1(s.rate)}/s`));
    else lines.push(line('rate', 'Pools per second', s.rate, `${(Math.round(s.rate * 100) / 100).toString()}/s`));
    if (s.dpsKnown !== false && s.dps > 0) lines.push(line('dps', 'Damage per second', s.dps, fmt(s.dps), 'higher', 'against one enemy'));
    if (hits > 1) lines.push(line('targets', 'Enemies per shot', isFinite(hits) ? hits : 1e9, isFinite(hits) ? `up to ${fmt(Math.floor(hits))}` : 'all in reach'));
    lines.push(line('range', 'Range', s.range, `${num1(s.range)} tiles`));
    if (mastery === 'snare') lines.push(line('slow', 'Slow', s.slow, pct(s.slow)));
    if (mastery === 'storm') lines.push(line('jumps', 'Jumps', s.chain, String(Math.round(s.chain))));
    if ((mastery === 'bombard' || mastery === 'plague') && s.radius > 0) lines.push(line('radius', mastery === 'plague' ? 'Pool size' : 'Blast size', s.radius, `${(Math.round(s.radius * 100) / 100).toString()} tiles`));
    if (s.crit > 0.001 && (mastery === 'shooter' || mastery === 'marksman')) lines.push(line('crit', 'Crit chance', s.crit, pct(s.crit)));
  }
  return { id: mastery, title: `${laneTitle(mastery)} ${numeral(grade)}`, mastery, lines, effects };
}

function viewOf(game: GameApi, t: Tower): StatView {
  return { ...t.s, dps: game.dps(t), dpsKnown: game.dpsKnown ? game.dpsKnown(t) : true, hits: game.hitsPerShot ? game.hitsPerShot(t) : 1 };
}
/** The tiers a machine owns in a lane, as effects. `extra`: one more node to show as owned. */
function laneEffects(m: Machine, mastery: TowerId, extra?: NodeId | null): SheetEffect[] {
  const out: SheetEffect[] = [];
  const ids = extra && !m.nodes.includes(extra) ? [...m.nodes, extra] : m.nodes;
  for (const id of ids) {
    const n = TREE.nodes[id];
    if (n && n.kind === 'tier' && n.lane === mastery) out.push({ id, name: n.name, text: n.line, source: 'tier' });
  }
  return out;
}

interface StandIn { stash: ItemId[]; slots: Map<number, (ItemId | null)[]> }

/** The stand-in's sheets: a machine's sheet from machineView and its modules' stats, and the offers from
 *  nodeOffer / levelQuote. `slotsOf` gives the item slots (the simulation's or the stand-in's). */
function standInSheets(game: GameApi, slotsOf: (m: Machine) => readonly (ItemId | null)[], def: (id: ItemId) => ItemDef | null) {
  interface Opt { level?: number; lane?: { mastery: TowerId; grade: number; stats: StatView; node?: NodeId | null } | null; synergy?: NodeId | null; without?: NodeId | null; items?: readonly (ItemId | null)[] }
  function sheet(m: Machine, o: Opt = {}): MachineSheet {
    const mv = game.machineView ? game.machineView(m) : null;
    const level = o.level ?? m.level;
    const per = 1 + MASTERY_RULES.perLevel.damagePct / 100;
    const scale = Math.pow(per, level - m.level); // what more levels do to damage and payouts
    const cap = mv?.levelCap ?? 0;
    const points = Math.min(level, cap || level, MASTERY_RULES.pointCap);
    const spent = mv?.pointsSpent ?? 0;
    const sections: SheetSection[] = [];
    const machineLines: StatLine[] = [
      line('level', 'Level', level, String(level)),
      line('power', 'Power from levels', Math.pow(per, level), `x${(Math.round(Math.pow(per, level) * 100) / 100).toFixed(2)}`, 'higher', `+${MASTERY_RULES.perLevel.damagePct}% damage and payouts per level`),
      line('points', 'Points', points, `${points - spent} free of ${points}`, 'higher', cap ? `the ${MASTERY_RULES.worldAges[m.worldAge]?.name ?? 'age'} gives up to ${cap}` : undefined),
    ];
    if (level > cap && cap > 0) machineLines.push(line('overdrive', 'Overdrive levels', level - cap, `+${level - cap}`, 'higher', 'power now, their points when the next age begins'));
    sections.push({ id: 'machine', title: `${MASTERY_RULES.machine.name} · ${frameName(m.worldAge)}`, lines: machineLines, effects: [] });
    let dps = 0, reach = 0, weapons = 0, gold = 0;
    const lanes = mv?.lanes ?? [];
    const scaled = (v: StatView): StatView => (scale === 1 ? v : { ...v, dmg: v.dmg * scale, dps: v.dps * scale, income: v.income * scale });
    const count = (mastery: TowerId, v: StatView): void => {
      if (mastery === 'treasury') gold += v.income * v.rate;
      else if (mastery !== 'rally') { weapons++; if (v.dpsKnown !== false) dps += v.dps; if (v.range > reach) reach = v.range; }
    };
    let shown = false;
    for (const l of lanes) {
      const isLane = !!o.lane && o.lane.mastery === l.mastery;
      if (isLane) shown = true;
      const v = scaled(isLane ? o.lane!.stats : viewOf(game, l.module));
      const fx = laneEffects(m, l.mastery, isLane ? o.lane!.node : null).filter((e) => e.id !== o.without);
      sections.push(laneSection(l.mastery, isLane ? o.lane!.grade : l.grade, v, fx));
      count(l.mastery, v);
    }
    if (o.lane && !shown) {
      const v = scaled(o.lane.stats);
      sections.push(laneSection(o.lane.mastery, o.lane.grade, v, []));
      count(o.lane.mastery, v);
    }
    const syn: SheetEffect[] = [];
    for (const id of o.synergy && !m.nodes.includes(o.synergy) ? [...m.nodes, o.synergy] : m.nodes) {
      const n = TREE.nodes[id];
      if (n && n.kind === 'synergy' && id !== o.without) syn.push({ id, name: n.name, text: n.line, source: 'synergy' });
    }
    if (syn.length) sections.push({ id: 'synergies', title: m.modules.length >= 2 ? machineName(m) : 'Combinations', lines: [], effects: syn });
    const have = [...(o.items ?? slotsOf(m))];
    const fitted = have.filter((x): x is ItemId => !!x);
    if (fitted.length) {
      sections.push({
        id: 'items', title: 'Items', lines: [],
        effects: fitted.map((id) => ({ id: 'item:' + id, name: def(id)?.name ?? id, text: def(id)?.line ?? '', source: 'item' as const })),
      });
    }
    const headline: StatLine[] = [line('level', 'Level', level, String(level))];
    if (weapons) {
      headline.push(line('dps', 'Damage/s', dps, fmt(dps), 'higher', 'all weapons, against one enemy'));
      headline.push(line('range', 'Range', reach, `${num1(reach)}`, 'higher', 'tiles, its farthest weapon'));
    }
    if (gold > 0) headline.push(line('gold', 'Gold/s', gold, gold >= 10 ? fmt(gold) : num1(gold)));
    headline.push(line('items', 'Items', fitted.length, `${fitted.length}/${have.length}`, 'none'));
    return { headline, sections, items: have };
  }
  /** nodeOffer of the simulation (a module's stats before and after) as the two sheets. */
  function nodeOffer(m: Machine, node: NodeId): SheetOffer | null {
    const n = TREE.nodes[node];
    if (!n) return null;
    const owned = m.nodes.includes(node);
    if (n.kind === 'synergy') return owned ? { before: sheet(m, { without: node }), after: sheet(m) } : { before: sheet(m), after: sheet(m, { synergy: node }) };
    if (owned) return { before: sheet(m, { without: node }), after: sheet(m) }; // what it gave: its effect line (the stand-in has no numbers for the past)
    const before = sheet(m);
    const o: NodeOffer | null = game.nodeOffer ? game.nodeOffer(m, node) : null;
    if (!o || !o.after) return { before, after: before };
    const cur = game.moduleOf ? game.moduleOf(m, n.lane) : null;
    const grade = n.kind === 'core' ? Math.max(n.grade, cur?.grade ?? 0) : cur?.grade ?? 0;
    return { before, after: sheet(m, { lane: { mastery: n.lane, grade, stats: o.after, node: n.kind === 'tier' ? node : null } }) };
  }
  return {
    sheet: (m: Machine): MachineSheet => sheet(m),
    nodeOffer,
    refundOffer: (m: Machine, node: NodeId): SheetOffer | null => (m.nodes.includes(node) ? { before: sheet(m), after: sheet(m, { without: node }) } : null),
    levelOffer: (m: Machine, count: number): SheetOffer | null => {
      const q = game.levelQuote ? game.levelQuote(m, count) : null;
      return { before: sheet(m), after: sheet(m, { level: m.level + (q && q.levels > 0 ? q.levels : 1) }) };
    },
    itemOffer: (m: Machine, id: ItemId, slot?: number): SheetOffer | null => {
      const have = [...slotsOf(m)];
      const k = slot !== undefined ? slot : have.indexOf(null);
      if (k < 0 || k >= have.length) return null;
      have[k] = id;
      return { before: sheet(m), after: sheet(m, { items: have }) };
    },
    takeOffOffer: (m: Machine, slot: number): SheetOffer | null => {
      const have = [...slotsOf(m)];
      if (!have[slot]) return null;
      have[slot] = null;
      return { before: sheet(m), after: sheet(m, { items: have }) };
    },
  };
}

/** The stand-in's items: the old perk picks as item cards, a stash and slots kept in the shell. */
function standInItems(game: GameApi) {
  const st: StandIn = { stash: [], slots: new Map() };
  const defs = new Map<string, ItemDef>(ITEMS.map((i) => [i.id, i]));
  const def = (id: ItemId): ItemDef | null => defs.get(id) ?? null;
  const remember = (list: ItemDef[]): ItemDef[] => { for (const d of list) defs.set(d.id, d); return list; };
  const slotCount = (m: Machine): number => ITEM_RULES.slotsAtLevel.filter((l) => m.level >= l).length;
  const slots = (m: Machine): (ItemId | null)[] => {
    const have = st.slots.get(m.id) ?? [];
    const out = have.slice();
    while (out.length < slotCount(m)) out.push(null);
    st.slots.set(m.id, out);
    return out;
  };
  const no = (reason: string): FitCheck => ({ ok: false, why: REASON[reason] ?? 'It does not fit this machine', reason, idle: false, slot: -1 });
  const canFit = (m: Machine, id: ItemId): FitCheck => {
    const d = def(id);
    if (!d) return no('unknown');
    if (!st.stash.includes(id)) return no('stash');
    const s = slots(m);
    const reason = fitWhy(d, s);
    return reason ? no(reason) : { ok: true, why: '', reason: null, idle: idleOn(m, d), slot: s.indexOf(null) };
  };
  return {
    def,
    picksWaiting: (): number => game.pendingPerks + game.pendingEpic,
    choices: (): ItemDef[] => remember((game.pendingEpic > 0 ? game.epicChoices() : game.pendingPerks > 0 ? game.perkChoices() : []).map(itemOfPerk)),
    pick: (id: ItemId): boolean => {
      const d = def(id);
      if (!d || !d.perk) return false;
      const before = game.pendingPerks + game.pendingEpic;
      if (game.pendingEpic > 0) game.pickEpic(d.perk); else game.pickPerk(d.perk);
      if (game.pendingPerks + game.pendingEpic >= before) return false;
      // a 'use' item of the old perks (Reinforce) has acted at once: nothing to keep
      if (d.kind === 'fit') st.stash.push(d.id);
      return true;
    },
    stash: (): readonly ItemId[] => st.stash,
    catalogue: (): readonly ItemDef[] => [...defs.values()],
    slots,
    canFit,
    fit: (m: Machine, id: ItemId, slot?: number): boolean => {
      const c = canFit(m, id);
      const s = slots(m);
      const k = slot !== undefined ? slot : c.slot;
      if (!c.ok || k < 0 || s[k]) return false;
      st.stash.splice(st.stash.indexOf(id), 1);
      s[k] = id;
      return true;
    },
    takeOffPause: (): number => 0, // the stand-in cannot hold a machine's weapons still
    takeOff: (m: Machine, slot: number): boolean => {
      const s = slots(m);
      const id = s[slot];
      if (!id) return false;
      s[slot] = null;
      st.stash.push(id);
      return true;
    },
    use: (id: ItemId): boolean => {
      const at = st.stash.indexOf(id);
      if (at < 0 || def(id)?.kind !== 'use') return false;
      st.stash.splice(at, 1);
      return true;
    },
    exportState: (): unknown => {
      const held = new Set<string>(st.stash);
      for (const s of st.slots.values()) for (const x of s) if (x) held.add(x);
      return { stash: st.stash.slice(), slots: [...st.slots.entries()].filter(([, s]) => s.some(Boolean)), defs: [...defs.values()].filter((d) => held.has(d.id)) };
    },
    importState: (v: unknown, machines: readonly Machine[]): void => {
      st.stash = []; st.slots.clear();
      if (!v || typeof v !== 'object') return;
      const o = v as { stash?: unknown; slots?: unknown; defs?: unknown };
      if (Array.isArray(o.defs)) {
        for (const d of o.defs as Partial<ItemDef>[]) {
          if (!d || typeof d.id !== 'string' || typeof d.name !== 'string' || typeof d.line !== 'string' || defs.has(d.id)) continue;
          defs.set(d.id, {
            id: d.id, name: d.name.slice(0, 40), rarity: RARITY.includes(d.rarity as ItemRarity) ? d.rarity as ItemRarity : 'common',
            line: d.line.slice(0, 160), rule: typeof d.rule === 'string' ? d.rule.slice(0, 400) : d.line, numbers: {}, kind: d.kind === 'use' ? 'use' : 'fit',
            perk: typeof d.perk === 'string' ? d.perk : undefined, mastery: MASTERY_RULES.laneOrder.includes(d.mastery as TowerId) ? d.mastery : undefined,
          });
        }
      }
      if (Array.isArray(o.stash)) st.stash = o.stash.filter((x): x is string => typeof x === 'string' && defs.has(x)).slice(0, 400);
      if (Array.isArray(o.slots)) {
        for (const e of o.slots as unknown[]) {
          if (!Array.isArray(e) || typeof e[0] !== 'number' || !Array.isArray(e[1])) continue;
          const m = machines.find((x) => x.id === e[0]);
          if (m) st.slots.set(m.id, (e[1] as unknown[]).slice(0, ITEM_RULES.slotsAtLevel.length).map((x) => (typeof x === 'string' && defs.has(x) ? x : null)));
        }
      }
    },
    machineGone: (id: number): void => {
      const s = st.slots.get(id);
      if (s) for (const x of s) if (x) st.stash.push(x);
      st.slots.delete(id);
    },
  };
}

/** The port for a game: the simulation's own calls where it has them, the stand-in for the rest. */
export function makePort(game: GameApi): MachinePort {
  const realSheets = typeof game.machineSheet === 'function';
  const realItems = typeof game.itemChoices === 'function' && typeof game.takeItem === 'function' && typeof game.fitItem === 'function' && typeof game.fitQuote === 'function';
  const byId = new Map<string, ItemDef>(ITEMS.map((i) => [i.id, i]));
  const si = realItems ? null : standInItems(game);
  const item = (id: ItemId): ItemDef | null => (si ? si.def(id) : byId.get(id) ?? null);
  const slots = (m: Machine): readonly (ItemId | null)[] => (si ? si.slots(m) : m.items ?? []);
  const ss = standInSheets(game, slots, item);
  // each sheet call falls back by itself: the simulation's members arrive one after the other
  const sheet = (m: Machine): MachineSheet => (game.machineSheet ? game.machineSheet(m) : ss.sheet(m));
  return {
    realSheets, realItems,
    sheet,
    nodeOffer: (m, node) => (game.nodeSheetOffer ? game.nodeSheetOffer(m, node) : ss.nodeOffer(m, node)),
    refundOffer: (m, node) => (game.refundSheetOffer ? game.refundSheetOffer(m, node) : ss.refundOffer(m, node)),
    levelOffer: (m, count) => (game.levelSheetOffer ? game.levelSheetOffer(m, count) : ss.levelOffer(m, count)),
    itemOffer: (m, id, slot) => (game.itemSheetOffer && realItems ? game.itemSheetOffer(m, id, slot) : ss.itemOffer(m, id, slot)),
    takeOffOffer: (m, slot) => (game.takeOffSheetOffer && realItems ? game.takeOffSheetOffer(m, slot) : ss.takeOffOffer(m, slot)),
    picksWaiting: () => (si ? si.picksWaiting() : game.itemPicks ?? game.pendingPerks + game.pendingEpic),
    epicWaiting: () => game.pendingEpic,
    choices: () => (si ? si.choices() : game.itemChoices!()),
    pick: (id) => (si ? si.pick(id) : !!game.takeItem!(id)),
    stash: () => (si ? si.stash() : game.stash ?? []),
    item,
    catalogue: () => (si ? si.catalogue() : ITEMS),
    slots,
    canFit: (m, id, slot) => {
      if (si) return si.canFit(m, id);
      const q = game.fitQuote!(m, id, slot);
      return { ok: q.ok, why: q.reason ? REASON[q.reason] ?? 'It does not fit this machine' : '', reason: q.reason, idle: q.idle, slot: q.slot };
    },
    fit: (m, id, slot) => (si ? si.fit(m, id, slot) : !!game.fitItem!(m, id, slot)),
    takeOffPause: (m, slot) => (si ? si.takeOffPause() : game.takeOffQuote ? game.takeOffQuote(m, slot).pause : ITEM_RULES.unfitPause),
    takeOff: (m, slot) => (si ? si.takeOff(m, slot) : !!game.takeOffItem?.(m, slot)),
    use: (id) => (si ? si.use(id) : !!game.useItem?.(id)),
    exportState: () => (si ? si.exportState() : null),
    importState: (v, machines) => { if (si) si.importState(v, machines); },
    machineGone: (id) => { if (si) si.machineGone(id); },
  };
}
