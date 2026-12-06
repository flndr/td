// Machine mode: the one place where the shell asks the simulation for a machine's CHARACTER SHEET, for what a
// node, a level or an item would change on it (SheetOffer), and for the ITEMS of a run (the pick of one out of
// three, the stash, fitting and taking off). The types are the contract's (src/mastery/contract.ts, "The machine
// as a character").
//
// Two implementations behind one interface:
//  - the simulation's own calls, used as soon as the game has them (see `realPort`: the names are the ones the
//    lead announced; this file is the only one to touch when they are final);
//  - a STAND-IN for a simulation that does not have them yet (`standInPort`): the sheet is put together from
//    machineView / nodeOffer / dps, and items are the old perk picks wearing item cards: the pick still calls
//    pickPerk (so its effect is the old board-wide one), the stash and the slots are kept here in the shell.
//    It exists so the flows can be built and played; it is not the rule.
import type { GameApi, Machine, NodeOffer, PerkDef, StatView, Tower, TowerId } from '../../types';
import type { ItemDef, ItemId, ItemRarity, MachineSheet, NodeId, SheetEffect, SheetOffer, SheetSection, StatLine } from '../../mastery/contract';
import { ITEMS, ITEM_RULES } from '../../mastery/data/items';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { TREE, numeral } from '../../mastery/model';
import { fmt } from '../num';
import { frameName, laneTitle } from './logic';

export interface FitCheck { ok: boolean; why: string }

export interface MachinePort {
  /** True when the simulation serves sheets and items itself; false while the stand-in does. */
  readonly real: boolean;
  sheet(m: Machine): MachineSheet;
  nodeOffer(m: Machine, node: NodeId): SheetOffer | null;
  levelOffer(m: Machine, count: number): SheetOffer | null;
  // ---- items ----
  /** Picks of one item out of three that wait (a level-up of the player gives one); `epic`: of which epic. */
  picksWaiting(): number;
  epicWaiting(): number;
  /** The three items offered now (stable until one is picked); [] when no pick waits. */
  choices(epic: boolean): ItemDef[];
  /** Takes one of the offered items: it goes to the stash (kind 'use': the stash too, until used). */
  pick(id: ItemId, epic: boolean): boolean;
  /** The stash: one entry per item held, oldest first. */
  stash(): readonly ItemId[];
  item(id: ItemId): ItemDef | null;
  /** The machine's item slots in order; null = free. */
  slots(m: Machine): (ItemId | null)[];
  canFit(m: Machine, id: ItemId): FitCheck;
  itemOffer(m: Machine, id: ItemId): SheetOffer | null;
  fit(m: Machine, id: ItemId): boolean;
  /** Takes the item of a slot off; it returns to the stash. */
  takeOff(m: Machine, slot: number): boolean;
  use(id: ItemId): boolean;
  /** Seconds a machine's weapons pause after an item is taken off. */
  unfitPause(): number;
  /** The stand-in's own state (stash, slots), for the run record; the simulation's port returns null. */
  exportState(): unknown;
  importState(v: unknown, machines: readonly Machine[]): void;
  /** A machine left the board (sold): what it carried goes back to the stash (stand-in). */
  machineGone(id: number): void;
}

// =====================================================================================================
// The simulation's own calls
// =====================================================================================================

/** The calls the lead announced for the simulation ("sheet and item API ready"). All optional: the port is the
 *  stand-in until the sheet AND the item calls exist. */
interface SheetGame {
  machineSheet?(m: Machine): MachineSheet;
  nodeSheetOffer?(m: Machine, node: NodeId): SheetOffer | null;
  levelSheetOffer?(m: Machine, count: number): SheetOffer | null;
  itemSheetOffer?(m: Machine, item: ItemId): SheetOffer | null;
  readonly pendingItems?: number;
  readonly pendingEpicItems?: number;
  itemChoices?(epic?: boolean): ItemDef[];
  pickItem?(id: ItemId, epic?: boolean): boolean | void;
  readonly stash?: readonly ItemId[];
  itemDef?(id: ItemId): ItemDef | null;
  canFitItem?(m: Machine, item: ItemId): boolean;
  fitItem?(m: Machine, item: ItemId, slot?: number): boolean;
  takeOffItem?(m: Machine, slot: number): boolean;
  useItem?(item: ItemId): boolean;
}
interface ItemMachine { items?: readonly (ItemId | null)[]; itemSlots?: number }

export function hasRealPort(game: GameApi): boolean {
  const g = game as GameApi & SheetGame;
  return typeof g.machineSheet === 'function' && typeof g.fitItem === 'function' && typeof g.itemChoices === 'function';
}

function realPort(game: GameApi): MachinePort {
  const g = game as GameApi & SheetGame;
  const byId = new Map<string, ItemDef>(ITEMS.map((i) => [i.id, i]));
  const def = (id: ItemId): ItemDef | null => g.itemDef?.(id) ?? byId.get(id) ?? null;
  const slots = (m: Machine): (ItemId | null)[] => {
    const x = m as Machine & ItemMachine;
    const have = Array.isArray(x.items) ? [...x.items] : [...g.machineSheet!(m).items];
    const n = typeof x.itemSlots === 'number' ? x.itemSlots : have.length;
    while (have.length < n) have.push(null);
    return have;
  };
  return {
    real: true,
    sheet: (m) => g.machineSheet!(m),
    nodeOffer: (m, node) => g.nodeSheetOffer?.(m, node) ?? null,
    levelOffer: (m, count) => g.levelSheetOffer?.(m, count) ?? null,
    picksWaiting: () => (g.pendingItems ?? game.pendingPerks) + (g.pendingEpicItems ?? game.pendingEpic),
    epicWaiting: () => g.pendingEpicItems ?? game.pendingEpic,
    choices: (epic) => g.itemChoices!(epic) ?? [],
    pick: (id, epic) => g.pickItem?.(id, epic) !== false,
    stash: () => g.stash ?? [],
    item: def,
    slots,
    canFit: (m, id) => {
      const d = def(id);
      if (!d) return { ok: false, why: 'Unknown item' };
      if (g.canFitItem) return g.canFitItem(m, id) ? { ok: true, why: '' } : { ok: false, why: fitWhy(m, d, slots(m)) || 'It does not fit this machine' };
      const why = fitWhy(m, d, slots(m));
      return { ok: !why, why };
    },
    itemOffer: (m, id) => g.itemSheetOffer?.(m, id) ?? null,
    fit: (m, id) => !!g.fitItem!(m, id),
    takeOff: (m, slot) => !!g.takeOffItem?.(m, slot),
    use: (id) => !!g.useItem?.(id),
    unfitPause: () => ITEM_RULES.unfitPause,
    exportState: () => null,
    importState: () => { /* the simulation's save carries it */ },
    machineGone: () => { /* the simulation returns the items itself */ },
  };
}

/** Why an item does not fit a machine, in words; '' when it does (by the contract's rules: a free slot, the
 *  lane it needs, no second copy unless the rules allow stacking). */
function fitWhy(m: Machine, d: ItemDef, slots: readonly (ItemId | null)[]): string {
  if (d.kind !== 'fit') return 'It is used from the stash, not fitted';
  if (d.mastery && !m.modules.some((t) => t.type === d.mastery)) return `Needs a machine that runs ${laneTitle(d.mastery)}`;
  if (!ITEM_RULES.stackOnOneMachine && slots.includes(d.id)) return 'This machine already carries one';
  if (!slots.includes(null)) return slots.length ? 'No free item slot' : 'This machine has no item slot yet';
  return '';
}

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
function laneSection(game: GameApi, mastery: TowerId, grade: number, s: StatView, t: Tower | null, effects: SheetEffect[]): SheetSection {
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
  void game; void t;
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

function standInPort(game: GameApi): MachinePort {
  const st: StandIn = { stash: [], slots: new Map() };
  const defs = new Map<string, ItemDef>(ITEMS.map((i) => [i.id, i]));
  const def = (id: ItemId): ItemDef | null => defs.get(id) ?? null;
  const remember = (list: ItemDef[]): ItemDef[] => { for (const d of list) defs.set(d.id, d); return list; };

  const slotCount = (m: Machine): number => ITEM_RULES.slotsAtLevel.filter((l) => m.level >= l).length;
  const slots = (m: Machine): (ItemId | null)[] => {
    const have = st.slots.get(m.id) ?? [];
    const n = Math.max(slotCount(m), have.length);
    const out = have.slice();
    while (out.length < n) out.push(null);
    st.slots.set(m.id, out);
    return out;
  };

  function sheet(m: Machine, o: { level?: number; lane?: { mastery: TowerId; grade: number; stats: StatView; node?: NodeId | null } | null; synergy?: NodeId | null; item?: ItemId | null } = {}): MachineSheet {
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
    let shown = false;
    for (const l of lanes) {
      const isLane = o.lane && o.lane.mastery === l.mastery;
      if (isLane) shown = true;
      const v = scaled(isLane ? o.lane!.stats : viewOf(game, l.module));
      const grade = isLane ? o.lane!.grade : l.grade;
      sections.push(laneSection(game, l.mastery, grade, v, l.module, laneEffects(m, l.mastery, isLane ? o.lane!.node : null)));
      if (l.mastery === 'treasury') gold += v.income * v.rate;
      else if (l.mastery !== 'rally') { weapons++; if (v.dpsKnown !== false) dps += v.dps; if (v.range > reach) reach = v.range; }
    }
    if (o.lane && !shown) {
      const v = scaled(o.lane.stats);
      sections.push(laneSection(game, o.lane.mastery, o.lane.grade, v, null, []));
      if (o.lane.mastery === 'treasury') gold += v.income * v.rate;
      else if (o.lane.mastery !== 'rally') { weapons++; if (v.dpsKnown !== false) dps += v.dps; if (v.range > reach) reach = v.range; }
    }
    const syn: SheetEffect[] = [];
    for (const id of o.synergy && !m.nodes.includes(o.synergy) ? [...m.nodes, o.synergy] : m.nodes) {
      const n = TREE.nodes[id];
      if (n && n.kind === 'synergy') syn.push({ id, name: n.name, text: n.line, source: 'synergy' });
    }
    if (syn.length) sections.push({ id: 'synergies', title: 'Couplings', lines: [], effects: syn });
    const have = slots(m).slice();
    if (o.item) { const k = have.indexOf(null); if (k >= 0) have[k] = o.item; }
    const fitted = have.filter((x): x is ItemId => !!x);
    if (fitted.length) {
      sections.push({
        id: 'items', title: 'Items', lines: [],
        effects: fitted.map((id, i) => ({ id: id + '#' + i, name: def(id)?.name ?? id, text: def(id)?.line ?? '', source: 'item' as const })),
      });
    }
    const headline: StatLine[] = [line('level', 'Level', level, String(level))];
    if (weapons) {
      headline.push(line('dps', 'Damage / s', dps, fmt(dps), 'higher', 'all weapons, against one enemy'));
      headline.push(line('range', 'Range', reach, `${num1(reach)}`, 'higher', 'tiles, its farthest weapon'));
    }
    if (gold > 0) headline.push(line('gold', 'Gold / s', gold, gold >= 10 ? fmt(gold) : num1(gold)));
    headline.push(line('items', 'Items', fitted.length, `${fitted.length}/${have.length}`, 'none'));
    return { headline, sections, items: have };
  }

  /** nodeOffer of the simulation (a module's stats before and after) as the two sheets. */
  function nodeOffer(m: Machine, node: NodeId): SheetOffer | null {
    const n = TREE.nodes[node];
    if (!n) return null;
    const before = sheet(m);
    if (n.kind === 'synergy') return { before, after: sheet(m, { synergy: node }) };
    const o: NodeOffer | null = game.nodeOffer ? game.nodeOffer(m, node) : null;
    if (!o || !o.after) return { before, after: before };
    const cur = game.moduleOf ? game.moduleOf(m, n.lane) : null;
    const grade = n.kind === 'core' ? Math.max(n.grade, cur?.grade ?? 0) : cur?.grade ?? 0;
    return { before, after: sheet(m, { lane: { mastery: n.lane, grade, stats: o.after, node: n.kind === 'tier' ? node : null } }) };
  }

  return {
    real: false,
    sheet: (m) => sheet(m),
    nodeOffer,
    levelOffer: (m, count) => {
      const q = game.levelQuote ? game.levelQuote(m, count) : null;
      const levels = q && q.levels > 0 ? q.levels : 1;
      return { before: sheet(m), after: sheet(m, { level: m.level + levels }) };
    },
    picksWaiting: () => game.pendingPerks + game.pendingEpic,
    epicWaiting: () => game.pendingEpic,
    choices: (epic) => remember((epic ? game.epicChoices() : game.perkChoices()).map(itemOfPerk)),
    pick: (id, epic) => {
      const d = def(id);
      if (!d || !d.perk) return false;
      const before = game.pendingPerks + game.pendingEpic;
      if (epic) game.pickEpic(d.perk); else game.pickPerk(d.perk);
      if (game.pendingPerks + game.pendingEpic >= before) return false;
      // a 'use' item of the old perks (Reinforce) has acted at once: nothing to keep
      if (d.kind === 'fit') st.stash.push(d.id);
      return true;
    },
    stash: () => st.stash,
    item: def,
    slots,
    canFit: (m, id) => {
      const d = def(id);
      if (!d) return { ok: false, why: 'Unknown item' };
      if (!st.stash.includes(id)) return { ok: false, why: 'Not in the stash' };
      const why = fitWhy(m, d, slots(m));
      return { ok: !why, why };
    },
    itemOffer: (m, id) => ({ before: sheet(m), after: sheet(m, { item: id }) }),
    fit: (m, id) => {
      const d = def(id);
      const s = slots(m);
      const k = s.indexOf(null);
      const at = st.stash.indexOf(id);
      if (!d || at < 0 || k < 0 || fitWhy(m, d, s)) return false;
      st.stash.splice(at, 1);
      s[k] = id;
      return true;
    },
    takeOff: (m, slot) => {
      const s = slots(m);
      const id = s[slot];
      if (!id) return false;
      s[slot] = null;
      st.stash.push(id);
      return true;
    },
    use: (id) => {
      const at = st.stash.indexOf(id);
      if (at < 0 || def(id)?.kind !== 'use') return false;
      st.stash.splice(at, 1);
      return true;
    },
    unfitPause: () => 0, // the stand-in cannot pause a machine; the simulation's port reports the rule
    exportState: () => ({ stash: st.stash.slice(), slots: [...st.slots.entries()].filter(([, s]) => s.some(Boolean)), defs: [...defs.values()].filter((d) => st.stash.includes(d.id) || [...st.slots.values()].some((s) => s.includes(d.id))) }),
    importState: (v, machines) => {
      st.stash = []; st.slots.clear();
      if (!v || typeof v !== 'object') return;
      const o = v as { stash?: unknown; slots?: unknown; defs?: unknown };
      if (Array.isArray(o.defs)) {
        for (const d of o.defs as Partial<ItemDef>[]) {
          if (d && typeof d.id === 'string' && typeof d.name === 'string' && typeof d.line === 'string' && !defs.has(d.id)) {
            defs.set(d.id, { id: d.id, name: d.name.slice(0, 40), rarity: RARITY.includes(d.rarity as ItemRarity) ? d.rarity as ItemRarity : 'common', line: d.line.slice(0, 160), rule: typeof d.rule === 'string' ? d.rule.slice(0, 400) : d.line, numbers: {}, kind: d.kind === 'use' ? 'use' : 'fit', perk: typeof d.perk === 'string' ? d.perk : undefined, mastery: MASTERY_RULES.laneOrder.includes(d.mastery as TowerId) ? d.mastery : undefined });
          }
        }
      }
      if (Array.isArray(o.stash)) st.stash = o.stash.filter((x): x is string => typeof x === 'string' && defs.has(x)).slice(0, 400);
      if (Array.isArray(o.slots)) {
        for (const e of o.slots as unknown[]) {
          if (!Array.isArray(e) || typeof e[0] !== 'number' || !Array.isArray(e[1])) continue;
          const m = machines.find((x) => x.id === e[0]);
          if (!m) continue;
          st.slots.set(m.id, (e[1] as unknown[]).slice(0, ITEM_RULES.slotsAtLevel.length).map((x) => (typeof x === 'string' && defs.has(x) ? x : null)));
        }
      }
    },
    machineGone: (id) => {
      const s = st.slots.get(id);
      if (s) for (const x of s) if (x) st.stash.push(x);
      st.slots.delete(id);
    },
  };
}

/** The port for a game: the simulation's own calls when it has them, else the stand-in. */
export function makePort(game: GameApi): MachinePort {
  return hasRealPort(game) ? realPort(game) : standInPort(game);
}

// ---------- comparing two sheets (the fit confirmation in the fight; the full page is the tree author's) ----------

export interface SheetChange { section: string; label: string; before: string; after: string; dir: 'gain' | 'loss' | 'same' }
/** The lines that differ between two sheets, and what is new on the second: at most `max`, headline first. */
export function sheetChanges(o: SheetOffer, max = 6): { lines: SheetChange[]; added: SheetEffect[] } {
  const lines: SheetChange[] = [];
  const dirOf = (a: StatLine, b: StatLine): SheetChange['dir'] =>
    b.better === 'none' || a.value === b.value ? 'same' : (b.value > a.value) === (b.better === 'higher') ? 'gain' : 'loss';
  const secB = new Map(o.before.sections.map((s) => [s.id, s]));
  for (const s of o.after.sections) {
    const old = secB.get(s.id);
    for (const l of s.lines) {
      const was = old?.lines.find((x) => x.key === l.key);
      if (was && was.text === l.text) continue;
      lines.push({ section: s.title, label: l.label, before: was ? was.text : '–', after: l.text, dir: was ? dirOf(was, l) : 'gain' });
    }
  }
  const had = new Set(o.before.sections.flatMap((s) => s.effects.map((e) => e.id)));
  const added = o.after.sections.flatMap((s) => s.effects.filter((e) => !had.has(e.id)));
  return { lines: lines.slice(0, max), added };
}
