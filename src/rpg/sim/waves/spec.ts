// The wave the fight consumes: one WaveSpec per wave number, made by the campaign generator (./generate.ts,
// entry `campaignWave(n)` in ./index.ts). Pure data, deterministic: the same wave for everyone. The fight's spawner
// (ENGINE) turns `spawns` into enemies; screens read `preview`.
//
// Ids are the build brief's, from src/rpg/contract.ts (ENGINE). The preview's field names follow WavePreview in
// src/rpg/sim/contract.ts (word, lines, boss, isNew, newRule, formation, question), so the fight passes it through.
import type { ArchetypeId, BossId, DefenceWord, EnemyId, ModifierId, TierId } from '../../contract';
import type { WaveLine } from '../contract';

export type { ArchetypeId, BossId, DefenceWord, EnemyId, ModifierId, OffspringId, TierId } from '../../contract';
export type FormationId =
  | 'assault' | 'flood' | 'blitz' | 'column' | 'siege' | 'energy' | 'infestation' | 'breakthrough'
  | 'convoy' | 'brood' | 'phalanx' | 'ghost' | 'invasion';
/** The one defence the wave bar names (ARMOUR, SHIELD, CROWD ...): the contract's DefenceWord. */
export type KeyDefence = DefenceWord;
/** What a wave is in the campaign's schedule. */
export type WaveKind = 'normal' | 'debut' | 'combine' | 'modifier' | 'tier' | 'boss' | 'breather';

/** One group of identical enemies: same archetype, tier and modifiers. */
export interface WaveGroup {
  readonly archetype: ArchetypeId;
  readonly count: number;
  readonly tier: TierId;
  /** Exactly as many as the tier asks: enhanced 1, elite 2, champion 3; sorted by id. */
  readonly modifiers: readonly ModifierId[];
  /** Health of one (modifiers and tier included: Reinforced x1.6, Champion x1.5, pack scale). Before the fight's
   *  per-enemy spread and difficulty setting. */
  readonly hp: number;
  /** Threat of one (offspring included), as the budget spent it. */
  readonly threat: number;
  /** Gold and experience of one (offspring included: the parent pays for all of its young). */
  readonly gold: number;
  readonly xp: number;
  /** Worst-case offspring of one (on death or laid), Volatile's Sparks included. */
  readonly offspring: number;
}

export interface WaveGuard {
  readonly archetype: ArchetypeId;
  readonly count: number;
  readonly tier: TierId;
  readonly modifiers: readonly ModifierId[];
  readonly hp: number;
}

export interface WaveBoss {
  readonly id: BossId;
  /** 1 in the campaign; 2, 3 ... per endless round. */
  readonly rank: number;
  readonly hp: number;
  readonly tier: TierId | 'boss';
  readonly modifiers: readonly ModifierId[];
  /** The Overlord's honour guard (spawned around it, with it). Empty for the others. */
  readonly guards: readonly WaveGuard[];
  /** Hive: most Hatchlings it may lay. 0 for the others. */
  readonly maxOffspring: number;
  /** Seconds after the wave's start at which it spawns. */
  readonly at: number;
  readonly gold: number;
  readonly xp: number;
}

/** One spawn of the schedule: index into `groups`, seconds after the wave's start. Sorted by time. */
export interface WaveSpawn {
  readonly group: number;
  readonly t: number;
}

/** The formation's rhythm as data (what the schedule was built from). */
export interface WaveRhythm {
  readonly groupSize: number;
  /** Seconds between two bodies of a pack, and between packs. */
  readonly interval: number;
  readonly pause: number;
  /** 'mixed' one kind; 'lead' parts in order; 'interleave' kinds mixed by share; 'escort' a leader with its escort. */
  readonly order: 'mixed' | 'lead' | 'interleave' | 'escort';
}

export interface WaveMark {
  /** An archetype, a boss, or a modifier id. */
  readonly id: ArchetypeId | BossId | ModifierId;
  readonly count: number;
}

export interface WavePreviewSpec {
  /** The formation's name ("Ghost Wave") and question, for the wave panel (WavePreview.formation, .question). */
  readonly formation: string;
  readonly question: string;
  readonly formationId: FormationId;
  /** The key defence for the wave bar. */
  readonly word: DefenceWord;
  /** One line per archetype (the boss's guard included), most threat first: count, tiers, modifiers, its word. */
  readonly lines: readonly WaveLine[];
  readonly boss: BossId | null;
  /** The archetype met for the first time this wave (null otherwise, also on a modifier's or tier's debut). */
  readonly isNew: EnemyId | null;
  /** What is new this wave and its one-line rule: an archetype, a modifier or a tier ('' when nothing is new). */
  readonly newRule: string;
  readonly newKind: 'archetype' | 'modifier' | 'tier' | null;
  /** Marks for the bar: the boss first, then archetypes with counts, most threat first. */
  readonly marks: readonly WaveMark[];
  readonly tiers: { readonly enhanced: number; readonly elite: number; readonly champion: number };
  /** Bodies carrying each modifier. */
  readonly modifiers: readonly WaveMark[];
  /** The two text lines for the wave panel (about 56 characters each). */
  readonly text: readonly [string, string];
}

export interface WaveSpec {
  readonly wave: number;
  readonly kind: WaveKind;
  /** 'Introduction' ... 'Endless'. */
  readonly phase: string;
  readonly formation: FormationId;
  readonly groups: readonly WaveGroup[];
  readonly boss: WaveBoss | null;
  readonly rhythm: WaveRhythm;
  readonly spawns: readonly WaveSpawn[];
  /** Seconds from the first to the last spawn (the boss included). */
  readonly duration: number;
  /** Everyone's speed multiplier this wave (x1.2 by wave 100, flat after). */
  readonly speedScale: number;
  /** Kill gold and experience of the whole wave (today's curves). */
  readonly gold: number;
  readonly xp: number;
  /** Bodies spawned (boss and guard included), and with every possible offspring. */
  readonly bodies: number;
  readonly worstBodies: number;
  /** Worst-case alive peak of this wave alone (nothing dies before it leaves; every parent could die now). */
  readonly peak: number;
  /** Threat the wave spent and its budget. */
  readonly threat: number;
  readonly budget: number;
  /** Health of one Grunt this wave. */
  readonly gruntHp: number;
  readonly preview: WavePreviewSpec;
}
