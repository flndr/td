// Tower Mastery: contract between the tree's data (design) and its model and screens.
// One tower type; each placed tower has its own mastery tree. Today's eight tower families are the eight
// masteries (lanes); a lane's spine is the family's forms by age, its three branches are the family's three
// ability paths, and synergy nodes sit on the seam between two neighbouring lanes.
// Owner: the lead. Data files (data/rules.ts, data/synergies.ts) belong to the design; everything else in
// src/mastery/** belongs to the screens. Ask the lead before changing this file.
import type { AgeIx, TowerId } from '../types';
import type { TierId } from '../data/abilities';

export type MasteryId = TowerId;

/** Node ids. spine: one per form (family and absolute age); tier: one per ability tier; syn: a+b in lane order. */
export type SpineNodeId = `spine:${MasteryId}:${AgeIx}`;
export type TierNodeId = `tier:${TierId}`;
export type SynergyNodeId = `syn:${MasteryId}+${MasteryId}:${1 | 2 | 3}`;
export type NodeId = SpineNodeId | TierNodeId | SynergyNodeId;

export const spineId = (m: MasteryId, age: AgeIx): SpineNodeId => `spine:${m}:${age}`;
export const tierNodeId = (t: TierId): TierNodeId => `tier:${t}`;
export const synergyId = (a: MasteryId, b: MasteryId, rank: 1 | 2 | 3): SynergyNodeId => `syn:${a}+${b}:${rank}`;

/** A synergy between two neighbouring lanes. `a` comes before `b` in MasteryRules.laneOrder. */
export interface SynergyDef {
  id: SynergyNodeId;
  a: MasteryId; b: MasteryId; rank: 1 | 2 | 3;
  /** Age column it sits in: buying it needs both lanes' spine nodes of this age, and the rank below it. */
  column: AgeIx;
  name: string;
  line: string;                 // one sentence for the card (<= 90 characters)
  rule: string;                 // the full rule in plain words, with its numbers written out
  numbers: Readonly<Record<string, number>>;
}

/** An example build shown in the preview: the nodes in the order they are bought. Must be legal under the rules. */
export interface PresetBuild {
  id: string; name: string;
  story: string;                // two sentences: what this tower does on the board and why the lanes fit
  level: number;                // tower level (= points) the build is shown at
  worldAge: AgeIx;              // world age it is shown in
  nodes: readonly NodeId[];
}

export interface MasteryRules {
  /** Lane order. Synergies exist only between neighbours in this list. */
  laneOrder: readonly MasteryId[];
  /** Most levels (= mastery points) one tower can ever have. Far below the cost of the whole tree. */
  pointCap: number;
  /** Highest tower level while the world is in age i (six entries, the last equals pointCap). */
  levelCapByWorldAge: readonly [number, number, number, number, number, number];
  /** A spine node of age a can be bought while the world is in age a - aheadAges or later. */
  aheadAges: number;
  /** Points a node costs. spine by absolute age 0..5; tier by tier number 1..5; synergy by rank 1..3. */
  cost: {
    spine: readonly [number, number, number, number, number, number];
    tier: readonly [number, number, number, number, number];
    synergy: readonly [number, number, number];
  };
  /** Gold for tower level n (1-based): levelGold.base * levelGold.growth^(n-1). Shown, not simulated, in the preview. */
  levelGold: { base: number; growth: number };
  /** What every tower level gives besides a point (shown in the preview). */
  perLevel: { damagePct: number };
  /** Short lane descriptions for the tree's headers (what installing this mastery puts on the tower). */
  lanes: Readonly<Record<MasteryId, { title: string; installs: string }>>;
}

// The rules of the tree, version 0 (lead's ruling; the design may ask to change them):
// 1. A tower has a level; each level is bought with gold and gives one mastery point. Points never expire.
// 2. spine(m, a) needs spine(m, a - 1) (unless a is the mastery's first age) and world age >= a - aheadAges.
//    Owning a mastery's first spine node installs that mastery's weapon or system on the tower; every further
//    spine node is its next age. A tower can run several masteries at once.
// 3. tier(path, k) needs tier(path, k - 1) and the spine node of the tier's column
//    (column = 6 - tiersInPath + k - 1, so every path ends in the Future column).
// 4. synergy(a+b, rank) needs both spine nodes of its column and the rank below it.
// 5. A node can be refunded when nothing owned depends on it.
