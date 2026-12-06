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

export const spineId = (m: MasteryId, g: Grade): SpineNodeId => `spine:${m}:${g}`;
export const tierNodeId = (t: TierId): TierNodeId => `tier:${t}`;
export const synergyId = (a: MasteryId, b: MasteryId, rank: 1 | 2 | 3): SynergyNodeId => `syn:${a}+${b}:${rank}`;

/** A synergy between two neighbouring lanes. `a` comes before `b` in MasteryRules.laneOrder. */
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

/** An example build shown in the preview: the nodes in the order they are bought. Must be legal under the rules. */
export interface PresetBuild {
  id: string; name: string;
  story: string;                // two sentences: what this machine does on the board and why the lanes fit
  level: number;                // machine level (= points) the build is shown at
  worldAge: number;             // index into MasteryRules.worldAges it is shown in
  nodes: readonly NodeId[];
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
  /** Lane order. Synergies exist only between neighbours in this list (first and last are not neighbours). */
  laneOrder: readonly MasteryId[];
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
  /** Per lane: its new name, what its first core node installs on the machine, and its six core grades. */
  lanes: Readonly<Record<MasteryId, {
    title: string;
    installs: string;
    core: readonly [CoreText, CoreText, CoreText, CoreText, CoreText, CoreText];
  }>>;
  /** New display texts for existing paths and tiers where the old ones do not fit the machine theme.
   *  Keys are a PathId ('rally.drums') or a TierId ('rally.drums.1'). Missing keys keep the game data's text. */
  text: Readonly<Record<string, { name?: string; line?: string }>>;
}
export interface CoreText { name: string; line: string }

// The rules of the tree, version 0 (lead's ruling; the design may ask to change them):
// 1. A machine has a level; each level is bought with gold. Its mastery points are min(level, the level cap of
//    the world age, pointCap). Points never expire.
// 2. core(m, g) needs core(m, g - 1) (unless g is 0) and world age >= gradeAge[g]. The grade-0 core node of a
//    lane costs cost.install[n], n = lanes the machine already runs (see MasteryRules.cost).
//    Owning a mastery's first core node installs that mastery's weapon or system on the machine; every further
//    core node is its next grade. A machine can run several masteries at once.
// 3. tier(path, k) needs tier(path, k - 1) and the core node of the tier's column
//    (column = 6 - tiersInPath + k - 1, so every path ends in the last column).
// 4. synergy(a+b, rank) needs both core nodes of its column and the rank below it.
// 5. A node can be refunded when nothing owned depends on it.
// 6. Gold never dead-ends (vision, pillar 1): a machine can buy levels past the level cap of the world age and
//    past pointCap. Such overdrive levels give the same per-level power and no point, at a price that keeps
//    rising. When the next age raises the cap, overdrive levels bought earlier hand over their points (rule 1),
//    so nothing is wasted and there is no reason to hoard gold before an age change.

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
