// Machine mode: the one place where the shell asks the simulation for a machine's CHARACTER SHEET, for what a
// node, a level or an item would change on it (SheetOffer), and for the ITEMS of a run (the pick of one out of
// three, the stash, fitting and taking off). The types are the contract's (src/mastery/contract.ts, "The machine
// as a character"); the calls are GameApi's (src/types.ts): machineSheet and the ...SheetOffer calls; stash,
// itemPicks, itemChoices, takeItem, fitQuote, fitItem, takeOffQuote, takeOffItem, useItem. They are optional on
// GameApi (fakes need not have them): `hasMachineApi` says whether a simulation can run the machine game at
// all, and the shell starts the tower game when it cannot.
import type { GameApi, Machine } from '../../types';
import type { ItemDef, ItemId, MachineSheet, NodeId, SheetOffer } from '../../mastery/contract';
import { ITEMS, ITEM_RULES } from '../../mastery/data/items';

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
  /** Every item of the game (for the machine screen's item windows). */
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
}

/** fitQuote's reasons in words. */
const REASON: Record<string, string> = {
  unknown: 'Unknown item', use: 'It is used from the stash, not fitted', stash: 'Not in the stash', machine: 'This machine cannot carry items',
  slot: 'That slot is taken', full: 'No free item slot', duplicate: 'This machine already carries one',
};

/** True when the simulation has everything the machine game asks of it: machines with a tree, their sheets,
 *  and items. */
export function hasMachineApi(g: Partial<GameApi> | null | undefined): boolean {
  if (!g) return false;
  const need: (keyof GameApi)[] = [
    'buildMachine', 'machineAt', 'machineQuote', 'levelQuote', 'buyLevel', 'nodeQuote', 'buyNode', 'refundNode', 'machineView', 'machineModes', 'setMachineMode',
    'sellMachine', 'machineMoveQuote', 'moveMachine', 'machineSwapQuote', 'swapMachines',
    'machineSheet', 'nodeSheetOffer', 'levelSheetOffer', 'itemSheetOffer', 'itemChoices', 'takeItem', 'fitQuote', 'fitItem', 'takeOffItem',
  ];
  return need.every((k) => typeof g[k] === 'function');
}

/** The port for a game (one that passes hasMachineApi). */
export function makePort(game: GameApi): MachinePort {
  const byId = new Map<string, ItemDef>(ITEMS.map((i) => [i.id, i]));
  return {
    sheet: (m) => game.machineSheet!(m),
    nodeOffer: (m, node) => game.nodeSheetOffer!(m, node),
    refundOffer: (m, node) => game.refundSheetOffer?.(m, node) ?? null,
    levelOffer: (m, count) => game.levelSheetOffer!(m, count),
    itemOffer: (m, id, slot) => game.itemSheetOffer!(m, id, slot),
    takeOffOffer: (m, slot) => game.takeOffSheetOffer?.(m, slot) ?? null,
    picksWaiting: () => game.itemPicks ?? game.pendingPerks + game.pendingEpic,
    epicWaiting: () => game.pendingEpic,
    choices: () => game.itemChoices!(),
    pick: (id) => !!game.takeItem!(id),
    stash: () => game.stash ?? [],
    item: (id) => byId.get(id) ?? null,
    catalogue: () => ITEMS,
    slots: (m) => m.items ?? [],
    canFit: (m, id, slot) => {
      const q = game.fitQuote!(m, id, slot);
      return { ok: q.ok, why: q.reason ? REASON[q.reason] ?? 'It does not fit this machine' : '', reason: q.reason, idle: q.idle, slot: q.slot };
    },
    fit: (m, id, slot) => !!game.fitItem!(m, id, slot),
    takeOffPause: (m, slot) => (game.takeOffQuote ? game.takeOffQuote(m, slot).pause : ITEM_RULES.unfitPause),
    takeOff: (m, slot) => !!game.takeOffItem!(m, slot),
    use: (id) => !!game.useItem?.(id),
  };
}
