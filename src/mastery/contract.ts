// Tower Mastery: contract between the tree's data (design), its art and its model and screens.
// The rework ordered by the player: ONE tower type, an AI machine that is augmented and upgraded. Each placed
// machine has its own mastery tree. Today's eight tower families are the eight masteries (lanes). A lane has a
// spine of six core grades and three branches (the family's three ability paths, one tier per grade column);
// synergy nodes sit on the seam between two neighbouring lanes. The game starts in the Industrial Age: the
// Stone, Bronze and Medieval ages are dropped.
// Owner: the lead. data/rules.ts and data/synergies.ts belong to the design, art.ts to the machine art,
// everything else in src/mastery/** to the screens. Ask the lead before changing this file.
import type { TowerId } from '../types';
import type { TierId } from '../data/abilities';

/** Internal ids stay the family ids, so existing ability data and code can be reused; display names are new. */
export type MasteryId = TowerId;
/** A column of the tree: core grade 0..5 (shown as I..VI). */
export type Grade = 0 | 1 | 2 | 3 | 4 | 5;

export type SpineNodeId = `spine:${MasteryId}:${Grade}`;
export type TierNodeId = `tier:${TierId}`;
export type SynergyNodeId = `syn:${MasteryId}+${MasteryId}:${1 | 2 | 3}`;
export type NodeId = SpineNodeId | TierNodeId | SynergyNodeId;

/** A machine runs at most this many masteries unless MasteryRules.maxLanes says otherwise. */
export const DEFAULT_MAX_LANES = 2;

export const spineId = (m: MasteryId, g: Grade): SpineNodeId => `spine:${m}:${g}`;
export const tierNodeId = (t: TierId): TierNodeId => `tier:${t}`;
export const synergyId = (a: MasteryId, b: MasteryId, rank: 1 | 2 | 3): SynergyNodeId => `syn:${a}+${b}:${rank}`;

/** A combination node between two masteries: ANY two of the eight, not only neighbours (player's ruling of
 *  2026-12-06). `a` comes before `b` in MasteryRules.laneOrder. A machine runs at most MasteryRules.maxLanes
 *  masteries (two), so it has at most one pair and one pair's combination nodes. */
export interface SynergyDef {
  id: SynergyNodeId;
  a: MasteryId; b: MasteryId; rank: 1 | 2 | 3;
  /** Grade column it sits in: buying it needs both lanes' core nodes of this grade, and the rank below it. */
  column: Grade;
  name: string;
  line: string;                 // one sentence for the card (<= 90 characters)
  rule: string;                 // the full rule in plain words, with its numbers written out
  numbers: Readonly<Record<string, number>>;
  /** For the simulation: which kind of hook it needs (the row of section 4 in concept/docs/MASTERY_BUILD_PLAN.md). */
  impl?: string;
}

/** One of the 28 pairs of masteries: what a machine running both is called and what the pair is about. */
export interface PairDef {
  a: MasteryId; b: MasteryId;   // a before b in laneOrder
  name: string;                 // the hybrid's name, e.g. for Cryo + Mortar; our own, in the machine theme
  line: string;                 // one sentence: what the two do together (<= 90 characters)
  fantasy: string;              // two sentences for the catalogue: what it looks like on the board, why it is fun
  /** Further combination ideas for this pair that are not built: one line each, for the owner to pick from. */
  ideas?: readonly string[];
  /** True for the designer's favourite pairs (shown first in the catalogue). */
  favourite?: boolean;
}

/** An example build shown in the preview: the nodes in the order they are bought. Must be legal under the rules. */
export interface PresetBuild {
  id: string; name: string;
  story: string;                // two sentences: what this machine does on the board and why the lanes fit
  level: number;                // machine level (= points) the build is shown at
  worldAge: number;             // index into MasteryRules.worldAges it is shown in
  nodes: readonly NodeId[];
  /** True for the one build that a new player's machines follow until they choose another. It must be a full
   *  build (its level is the point cap), so that following it never runs out of nodes. */
  starter?: boolean;
}

export interface MasteryRules {
  /** What the one tower is called and one line about it. */
  machine: { name: string; line: string };
  /** The ages of the reworked game, first to last (the first is the Industrial Age), and the machine's frame in each. */
  worldAges: readonly { id: string; name: string; frame: string }[];
  /** World age (index into worldAges) a grade column belongs to: its nodes can be bought from that age on. */
  gradeAge: readonly [number, number, number, number, number, number];
  /** Highest machine level while the world is in age i (same length as worldAges; the last equals pointCap). */
  levelCapByWorldAge: readonly number[];
  /** Lane order: the order in which lanes are shown and in which a pair's two ids are written. */
  laneOrder: readonly MasteryId[];
  /** Most masteries one machine can run (player's ruling: two). Missing means DEFAULT_MAX_LANES. */
  maxLanes?: number;
  /** Most levels (= mastery points) one machine can ever have. Far below the cost of the whole tree. */
  pointCap: number;
  /** Points a node costs.
   *  install: the FIRST core node (grade 0) of a lane, indexed by how many lanes the machine already runs
   *           (eight entries; going wide gets dearer). Counted by number, not by history: a machine running n
   *           lanes has paid install[0] + ... + install[n - 1], whatever the order, so refunds are order-free.
   *  core:    core nodes by grade 0..5; core[0] is unused (install replaces it).
   *  tier:    tier nodes by the tier's grade COLUMN 1..5 (tier[column - 1]), not by tier number, so short
   *           paths with bigger tiers cost the same per column as long ones.
   *  synergy: by rank 1..3. */
  cost: {
    install: readonly [number, number, number, number, number, number, number, number];
    core: readonly [number, number, number, number, number, number];
    tier: readonly [number, number, number, number, number];
    synergy: readonly [number, number, number];
  };
  /** Gold for machine level n (1-based): base * growth^(n-1). Shown, not simulated, in the preview. */
  levelGold: { base: number; growth: number };
  /** What every level gives besides a point (shown in the preview). */
  perLevel: { damagePct: number };
  /** How much of the old game's power step per age a core grade carries: a module at grade g has the old
   *  family's age-g power raised to this exponent (1 = the full old step, about x2 per grade; 0.5 = its square
   *  root). The rest of a machine's growth comes from levels, so that power rises smoothly (vision, pillar 1).
   *  Missing means 1. */
  gradeStepExp?: number;
  /** Focus, the specialist's bonus: a machine that runs ONE mastery gets +pctPerPoint % (additive) for every
   *  mastery point it has not spent, on what the level bonus applies to (weapon damage, Salvage payouts). It
   *  is gone the moment a second mastery is installed. Missing means none. */
  focus?: { pctPerPoint: number };
  /** Per lane, what its core grades give besides the power step. Missing means the simulation's own table
   *  (MASTERY_GRADES in src/config.ts); once the design ships it, that table reads this. */
  grades?: Readonly<Record<MasteryId, MasteryGrades>>;
  /** Per lane: its new name, what its first core node installs on the machine, and its six core grades. */
  lanes: Readonly<Record<MasteryId, {
    title: string;
    installs: string;
    core: readonly [CoreText, CoreText, CoreText, CoreText, CoreText, CoreText];
  }>>;
  /** New display texts for existing paths and tiers where the old ones do not fit the machine theme.
   *  Keys are a PathId ('rally.drums') or a TierId ('rally.drums.1'). Missing keys keep the game data's text. */
  text: Readonly<Record<string, TextOverride>>;
}
export interface CoreText { name: string; line: string }
/** New display text for a path or tier (MasteryRules.text). For a path, `line` is its identity. For a tier, `rule`
 *  and `tradeoff` replace the full rule and the trade-off (null = none), and `card` replaces the template of its
 *  number line on the machine's sheet and offers (same placeholders as TierDef.cardNumbers; '' = no number line).
 *  Wording only: the numbers the simulation reads stay in the ability data. */
export interface TextOverride { name?: string; line?: string; rule?: string; tradeoff?: string | null; card?: string }

/** What a lane's core grades give besides the power step: every list is indexed by grade 0..5 and holds the
 *  value AT that grade (multipliers and additions cumulative). The simulation reads these at stats time. */
export interface MasteryGrades {
  rate?: readonly number[];      // fire-rate multiplier
  crit?: readonly number[];      // crit chance added
  radius?: readonly number[];    // blast / pool radius multiplier
  chain?: readonly number[];     // lightning jumps added
  width?: readonly number[];     // beam width multiplier
  slow?: readonly number[];      // Cryo: the slow itself (replaces the module's base slow)
  buffDmg?: readonly number[];   // Command: damage boost fraction
  buffRate?: readonly number[];  // Command: fire-rate boost fraction
  range?: readonly number[];     // Command: reach in tiles (replaces the module's base range)
  income?: number;               // Salvage: gold per payout at grade 0, before the income step and the level bonus
  period?: readonly number[];    // Salvage: payout period multiplier (0.9 = payouts come 10% sooner)
  bounty?: readonly number[];    // Salvage: kill-gold fraction added board-wide (the strongest rig counts)
}

// The rules of the tree, version 0 (lead's ruling; the design may ask to change them):
// 1. A machine has a level; each level is bought with gold. Its mastery points are min(level, the level cap of
//    the world age, pointCap). Points never expire.
// 2. core(m, g) needs core(m, g - 1) (unless g is 0) and world age >= gradeAge[g]. The grade-0 core node of a
//    lane costs cost.install[n], n = lanes the machine already runs (see MasteryRules.cost).
//    Owning a mastery's first core node installs that mastery's weapon or system on the machine; every further
//    core node is its next grade. A machine can run several masteries at once.
// 3. tier(path, k) needs tier(path, k - 1) and the core node of the tier's column
//    (column = 6 - tiersInPath + k - 1, so every path ends in the last column).
// 4. synergy(a+b, rank) needs both core nodes of its column and the rank below it. Every pair of masteries has
//    combination nodes; the machine must run both lanes.
// 4a. A machine runs at most maxLanes masteries (two): a grade-0 core node of a further lane cannot be bought.
// 5. A node can be refunded when nothing owned depends on it.
// 6. Gold never dead-ends (vision, pillar 1): a machine can buy levels past the level cap of the world age and
//    past pointCap. Such overdrive levels give the same per-level power and no point, at a price that keeps
//    rising. When the next age raises the cap, overdrive levels bought earlier hand over their points (rule 1),
//    so nothing is wasted and there is no reason to hoard gold before an age change.

// ---------------------------------------------------------------------------------------------------------------
// The machine as a character (player's order of 2026-12-06): every machine has a character sheet like in a
// role-playing game, every node and every item shows what it changes on that sheet before it is bought, and the
// perks picked during a run are items that are fitted to a machine.

/** One line of a machine's character sheet. */
export interface StatLine {
  key: string;                  // stable id, unique in its section: 'damage', 'rate', 'range', 'slow', 'income' ...
  label: string;                // plain words: 'Damage per shot', 'Shots per second'
  value: number;                // the number itself, for comparing before and after
  text: string;                 // the number as shown: '1,240', '4.8/s', '+35%', '2.4 tiles', 'up to 3'
  better: 'higher' | 'lower' | 'none'; // which direction is an improvement (colours the change)
  note?: string;                // one short sentence shown on demand ('per target, before armour')
}
/** Something a machine does that is not a number: a tier's or synergy's or item's effect in one line. */
export interface SheetEffect { id: string; name: string; text: string; source: 'tier' | 'synergy' | 'item' | 'core' }
/** A block of the sheet: the machine itself, one per installed mastery, the items, the synergies. */
export interface SheetSection {
  id: string;                   // 'machine' | a MasteryId | 'items' | 'synergies'
  title: string;                // 'Machine', 'Gun III', 'Items', 'Couplings'
  mastery?: MasteryId;
  lines: readonly StatLine[];
  effects: readonly SheetEffect[];
}
export interface MachineSheet {
  /** The three to five figures that sum the machine up (shown big at the top). */
  headline: readonly StatLine[];
  sections: readonly SheetSection[];
  /** Item slots of the machine, in order; null = an empty slot. */
  items: readonly (ItemId | null)[];
}
/** What a purchase or a fitting would change: the sheet as it is and as it would be. The screens compare the
 *  two line by line (by section id and key) and highlight every difference; a section, line or effect that
 *  exists only in `after` is new. A node or item that changes nothing visible on the sheet is a bug. */
export interface SheetOffer { before: MachineSheet; after: MachineSheet }

export type ItemId = string;
export type ItemRarity = 'common' | 'rare' | 'epic';
/** An item: what a perk pick gives since the rework. Fitted to one machine, it affects that machine only. */
export interface ItemDef {
  id: ItemId;
  name: string;
  rarity: ItemRarity;
  line: string;                 // one sentence for the card (<= 90 characters)
  rule: string;                 // the full rule in plain words, with its numbers written out
  numbers: Readonly<Record<string, number>>;
  /** The lane it works on, when it only does something for one mastery (the machine must run that lane). */
  mastery?: MasteryId;
  /** 'fit' = takes a slot on a machine; 'use' = used up from the stash at once (no machine). */
  kind: 'fit' | 'use';
  /** The old perk whose effect it carries (src/config.ts PERKS), so the simulation can reuse it. */
  perk?: string;
}
export interface ItemRules {
  /** A machine has slotsAtLevel.filter(l => level >= l).length item slots, e.g. [1, 10, 20, 40, 60]. */
  slotsAtLevel: readonly number[];
  /** Seconds the machine's weapons pause after an item is taken off it (0 = none). Fitting is always free. */
  unfitPause: number;
  /** May the same item be fitted twice on one machine? */
  stackOnOneMachine: boolean;
}
// Items, version 0 (lead's ruling; the design fills in data/items.ts and may ask to change these):
// 1. The pick of one out of three that a level-up of the player gives is now a pick of ITEMS. The picked item
//    goes into the stash (the run's inventory).
// 2. An item of kind 'fit' is fitted into a free slot of a machine and works for that machine only (all its
//    modules, or the modules of one lane). It can be taken off again and fitted elsewhere.
// 3. An item of kind 'use' is used from the stash and is gone.
// 4. The sheet shows fitted items, and an item's SheetOffer shows what fitting it to this machine would change.

/** Layered pictures of the machine for the preview's portrait (owner: the machine art). All layers of one
 *  frame share one canvas and camera; draw the chassis first, then the owned masteries' modules in `order`. */
export interface MachineArt {
  available: boolean;           // false until the pictures exist: the screens then draw their own schematic
  size: number;                 // canvas size in pixels (square)
  frames: readonly string[];    // one per world age, e.g. ['industrial', 'modern', 'future']
  order: readonly MasteryId[];  // back to front
  /** Path of a layer relative to the page: `${base}/${frame}/chassis.webp`, `${base}/${frame}/${mastery}.webp`. */
  base: string;
}
