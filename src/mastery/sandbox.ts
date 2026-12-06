// The sandbox: real numbers for a machine without a running game. Owner: the simulation.
// A page that shows a build (the tree preview, a build catalogue, a share link) has no game, and the numbers
// of a machine are not in the tree's data: they come out of the simulation (grades, the level bonus, Focus,
// tiers, combination nodes, items, boosts between a machine's own modules). So the sandbox builds the machine
// for real in a hidden Game on the rework's clock, with the game's own calls (buildMachine, buyLevel, buyNode,
// fitItem), and answers the same sheet and offers the game answers for a machine on the board:
//
//   const sb = sandbox({ level: 24, worldAge: 1, nodes }, ['amplifier', null]);
//   sb.sheet();                       // the character sheet (MachineSheet)
//   sb.nodeOffer('tier:shooter.volley.2');   // the sheet before and after that node (SheetOffer)
//
// No DOM, no timers, no randomness that shows. The hidden game is never stepped: the machine stands alone on
// an empty board (no neighbour boosts it), in the world age the build names.
//
// Cost, measured (desktop, Bun; a phone is 4 to 5 times slower): building a sandbox about 0.8 ms for a build
// of one full path (once per build: sandboxes are cached, the last 32 builds are kept); its sheet 0.2 ms
// (2 ms the very first time, before the engine has compiled the code); an offer about 0.7 ms the first time
// (it copies the hidden board and makes the purchase there). Asking again for the same thing costs about
// 0.004 ms: the game caches sheets and offers until its board changes, and a sandbox's board never changes.
// Tapping through all 243 nodes of the tree once costs about 0.17 s in all, the second time 1 ms.
import { Game } from '../game';
import { CLOCK_MASTERY } from '../data/ages';
import type { Machine } from '../types';
import type { ItemId, MachineSheet, NodeId, SheetOffer } from './contract';
import { ITEMS } from './data/items';
import { fit, type MachineBuild } from './model';

export interface Sandbox {
  /** The machine as it was really built: the build after the model's fit (nodes the rules do not allow at its
   *  level and world age are left out, level at least 1), with its item slots. */
  readonly build: MachineBuild;
  /** The machine in the hidden game: a Machine like any on a board (read-only: never change it). */
  readonly machine: Machine;
  /** The hidden game (for quotes and readouts beyond the sheet: nodeQuote, levelQuote, machineView, fitQuote). */
  readonly game: Game;
  sheet(): MachineSheet;
  /** As GameApi.nodeSheetOffer: never null for a node of the tree (buyable, locked or owned). */
  nodeOffer(node: NodeId): SheetOffer | null;
  refundOffer(node: NodeId): SheetOffer | null;
  /** `count` more levels (the sandbox has the gold for them). */
  levelOffer(count: number): SheetOffer | null;
  /** As GameApi.itemSheetOffer: the item in `slot` (default the first free one; a taken slot named = the swap). */
  itemOffer(item: ItemId, slot?: number): SheetOffer | null;
  takeOffOffer(slot: number): SheetOffer | null;
}

const KEEP = 32;
const CACHE = new Map<string, Sandbox>();

/**
 * The sandbox of a build: the machine at `build.level` in world age `build.worldAge` (index into
 * MASTERY_RULES.worldAges) with `build.nodes` bought in order and `items` in its slots (default: build.items;
 * null = an empty slot; an item that cannot be fitted there is left out). The same build gives the same
 * sandbox object (cached), so its sheets and offers keep their identity between renders.
 */
export function sandbox(build: MachineBuild, items?: readonly (ItemId | null)[]): Sandbox {
  const slots = items ?? build.items ?? [];
  const key = `${build.level}|${build.worldAge}|${build.nodes.join(',')}|${slots.map((s) => s ?? '').join(',')}`;
  const hit = CACHE.get(key);
  if (hit) { CACHE.delete(key); CACHE.set(key, hit); return hit; } // most recently used last
  const sb = make(build, slots);
  CACHE.set(key, sb);
  if (CACHE.size > KEEP) CACHE.delete(CACHE.keys().next().value as string);
  return sb;
}

function make(build: MachineBuild, slots: readonly (ItemId | null)[]): Sandbox {
  const g = new Game({ seed: 1, clock: CLOCK_MASTERY });
  g.stage(build.worldAge);
  let m: Machine | null = null;
  for (let r = 0; r < 14 && !m; r++) for (let c = 0; c < 10 && !m; c++) if (g.canBuild(c, r)) m = g.buildMachine(c, r);
  if (!m) throw new Error('sandbox: no tile to build on');
  const level = Math.max(1, Math.floor(build.level) || 1);
  while (m.level < level && g.buyLevel(m, level - m.level) > 0) { /* a call buys at most 1000 levels */ }
  // only what the rules allow at this level and age, in order (a hand-made or outdated build never half-builds)
  const ok = fit({ level: m.level, worldAge: m.worldAge, nodes: build.nodes }).build.nodes;
  for (const id of ok) g.buyNode(m, id);
  for (let i = 0; i < slots.length; i++) {
    const id = slots[i];
    if (id === null || !ITEMS.some((it) => it.id === id && it.kind === 'fit')) continue;
    if (g.giveItem(id) && !g.fitItem(m, id, i)) g.stash.pop(); // no such slot, or a duplicate the rules forbid
  }
  const machine = m;
  return {
    build: { level: machine.level, worldAge: machine.worldAge, nodes: [...machine.nodes], items: [...machine.items] },
    machine, game: g,
    sheet: () => g.machineSheet(machine),
    nodeOffer: (node) => g.nodeSheetOffer(machine, node),
    refundOffer: (node) => g.refundSheetOffer(machine, node),
    levelOffer: (count) => g.levelSheetOffer(machine, count),
    itemOffer: (item, slot) => g.itemSheetOffer(machine, item, slot),
    takeOffOffer: (slot) => g.takeOffSheetOffer(machine, slot),
  };
}
