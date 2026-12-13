// Design targets as data, each with its source and marked target or hypothesis (CONFIG; concept/docs/balance/CONFIG.md).
// Targets are NEVER applied to the game: they sit beside it for comparisons with measurements. Where a table states
// the game's own number beside a target, that number is read live from the game's data (the registry of tunables).
// Plain TypeScript: no `node:` or `Bun` imports.
import { ARCHETYPE_IDS, MODIFIER_IDS, TIER_IDS, type ArchetypeId, type WeaponId } from '../../contract';
import { ENEMIES, MODIFIERS as ENEMY_MODIFIERS, TIERS as ENEMY_TIERS } from '../../data/enemies';
import { ARCHETYPES, MODIFIERS as WAVE_MODIFIERS, TIERS as WAVE_TIERS, WAVE_NUMBERS } from '../../data/waves';
import { findTunable, liveValue } from '../config/registry';
import type { Grade, SourceDifference, TargetSet } from './types';

export type * from './types';

const ENEMY_SPEC = 'concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md section 6.1 (made the target by concept/docs/BFG_OWNER_DECISIONS.md, "Guns and armour"; its Plasma column by the owner\'s decision of 13 December 2026, "add the plasma", concept/docs/next/PLASMA_BUILD.md)';
/** Why the Plasma column is back: the earlier decision (BFG_OWNER_DECISIONS.md, 12 December 2026: six guns, "the
 *  Plasma column is dropped") is overtaken by the owner's decision of 13 December 2026 to add Plasma as the seventh
 *  gun. The column is the owner's own, as written in section 6.1. */
export const PLASMA_COLUMN_NOTE = 'The Plasma column is the owner\'s own (section 6.1). The decision of 12 December 2026 ("no Plasma weapon", the column dropped) is overtaken by the owner\'s decision of 13 December 2026 to add Plasma as the seventh gun (concept/docs/next/PLASMA_BUILD.md).';
const BRIEF = 'concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md';

/* ---------------- the owner's table of guns against enemies (THE target) ---------------- */

/** The owner's columns: Gunner, Cannon, Missile, "Arc / Beam" (one column for two guns), Railgun, Plasma (back since
 *  the owner's decision of 13 December 2026; see PLASMA_COLUMN_NOTE). Seven guns, six columns. */
export type GunColumn = 'gunner' | 'cannon' | 'missile' | 'arc/beam' | 'railgun' | 'plasma';
export const GUN_COLUMNS: readonly GunColumn[] = ['gunner', 'cannon', 'missile', 'arc/beam', 'railgun', 'plasma'];

/** Row by row as the owner wrote it. Footnote 1: primarily applies to Arc or chain-damage builds; footnote 2:
 *  primarily applies to Beam or sustained single-target builds. */
export const OWNER_GUN_TABLE: Readonly<Record<ArchetypeId, readonly [Grade, Grade, Grade, Grade, Grade, Grade]>> = {
  grunt: ['+', '+', '+', '+', '+', '+'],
  swarm: ['++', '++', '++', '++', '-', '+'],
  runner: ['++', '-', '~', '+', '~', '+'],
  juggernaut: ['~', '+', '+', '++', '++', '+'],
  bulwark: ['-', '++', '+', '~', '++', '~'],
  sentinel: ['+', '~', '~', '++', '~', '++'],
  revenant: ['+', '~', '+', '++', '++', '+'],
  phantom: ['-', '++', '++', '~', '-', '+'],
  splitter: ['++', '++', '++', '++', '-', '+'],
  carrier: ['++', '++', '++', '++', '~', '+'],
  broodmother: ['+', '++', '++', '++', '++', '+'],
  medic: ['+', '+', '+', '+', '++', '+'],
  guardian: ['~', '+', '+', '++', '++', '+'],
};
/** The footnotes of the Arc / Beam column: 1 Arc or chain builds, 2 Beam or sustained single-target builds. */
export const OWNER_GUN_FOOTNOTES: Readonly<Partial<Record<ArchetypeId, 1 | 2>>> = {
  swarm: 1, splitter: 1, carrier: 1, juggernaut: 2, revenant: 2, guardian: 2,
};

/** The owner's table, read for the game's seven guns: the Arc / Beam column is met when AT LEAST ONE of the two guns
 *  reaches the grade (the owner's decision); `arcBeamNote` says which one the footnote expects. Plasma has its own
 *  column. */
export function gunTable(): {
  weapons: WeaponId[];
  rows: { enemy: ArchetypeId; grades: Record<GunColumn, Grade>; arcBeamNote: string | null }[];
} {
  return {
    weapons: ['gunner', 'cannon', 'missile', 'arc', 'beam', 'railgun', 'plasma'],
    rows: ARCHETYPE_IDS.map((enemy) => {
      const g = OWNER_GUN_TABLE[enemy];
      const fn = OWNER_GUN_FOOTNOTES[enemy];
      return {
        enemy,
        grades: { gunner: g[0], cannon: g[1], missile: g[2], 'arc/beam': g[3], railgun: g[4], plasma: g[5] },
        arcBeamNote: fn === 1 ? 'primarily the Arc or chain-damage builds' : fn === 2 ? 'primarily the Beam or sustained single-target builds' : null,
      };
    }),
  };
}

/* ---------------- the balancing brief's tables (section 13): hypotheses ---------------- */

/** Section 13 "Base weapon expectations", in the owner's legend (Strong ++, Effective +, Situational ~, Weak -).
 *  Columns Swarm, Runner, Tank, Armour, Shield. The brief has a Plasma row (Effective, Effective, Effective,
 *  Situational, Strong): kept as the brief's, as every row (a HYPOTHESIS beside the owner's Plasma column). */
export const BRIEF_WEAPON_COLUMNS = ['swarm', 'runner', 'tank', 'armour', 'shield'] as const;
export type BriefColumn = (typeof BRIEF_WEAPON_COLUMNS)[number];
export const BRIEF_WEAPON_TABLE: Readonly<Record<WeaponId, readonly [Grade, Grade, Grade, Grade, Grade]>> = {
  gunner: ['++', '++', '-', '-', '+'],
  cannon: ['++', '-', '+', '++', '~'],
  missile: ['++', '~', '+', '+', '~'],
  arc: ['++', '+', '-', '-', '+'],
  beam: ['-', '~', '++', '~', '++'],
  railgun: ['-', '~', '++', '++', '~'],
  plasma: ['+', '+', '+', '~', '++'],   // the brief's own Plasma row, section 13
};
/** The enemy that stands for each of the brief's columns when it is compared with the owner's table. */
export const BRIEF_COLUMN_ENEMY: Readonly<Record<BriefColumn, ArchetypeId>> = {
  swarm: 'swarm', runner: 'runner', tank: 'juggernaut', armour: 'bulwark', shield: 'sentinel',
};

/** Section 13 "Elemental expectations". */
export const BRIEF_ELEMENT_EXPECTATIONS = {
  fire: 'Burst damage, dense formations',
  frost: 'Fast enemies, crowd control',
  poison: 'Sustained damage, proliferation',
  corrosion: 'Armoured enemies',
  electricity: 'Shields, clustered enemies',
  gravity: 'Formation manipulation, area-damage synergy',
  radiation: 'Healing suppression, damage amplification',
  void: 'High-health enemies and bosses',
} as const;

/** Section 13 "Suggested performance bands": a build's effectiveness against the median of comparable-investment
 *  builds in an appropriate scenario, in % (STATS computes the relative effectiveness). */
export const BRIEF_BANDS = [
  { grade: '++' as Grade, name: 'Strong counter', min: 130, max: 180 },
  { grade: '+' as Grade, name: 'Generally effective', min: 90, max: 130 },
  { grade: '~' as Grade, name: 'Situational', min: 65, max: 90 },
  { grade: '-' as Grade, name: 'Natural weakness', min: 30, max: 65 },
] as const;
/** Above this % in a neutral scenario: a potential balance concern (never by itself in the build's own scenario). */
export const BRIEF_CONCERN = 200;

/* ---------------- threat (section 12.1) beside the game's threat costs ---------------- */

/** Section 12.1: health and speed multipliers against a Grunt, and threat. Provisional design references. */
export const BRIEF_THREAT: Readonly<Record<ArchetypeId, { hp: number; speed: number; threat: number }>> = {
  swarm: { hp: 0.1, speed: 1.2, threat: 0.1 },
  grunt: { hp: 1, speed: 1, threat: 1 },
  runner: { hp: 0.5, speed: 2.5, threat: 1.5 },
  juggernaut: { hp: 8, speed: 0.4, threat: 10 },
  bulwark: { hp: 2.5, speed: 0.6, threat: 5 },
  sentinel: { hp: 1.5, speed: 0.8, threat: 4 },
  revenant: { hp: 2, speed: 0.8, threat: 4 },
  phantom: { hp: 1, speed: 1.3, threat: 2.5 },
  splitter: { hp: 1.5, speed: 0.8, threat: 3 },
  carrier: { hp: 3, speed: 0.7, threat: 5 },
  broodmother: { hp: 4, speed: 0.5, threat: 8 },
  medic: { hp: 0.8, speed: 1, threat: 3 },
  guardian: { hp: 2, speed: 0.7, threat: 5 },
};

/** The brief's threat table beside the game's own numbers (live): threat cost, health and speed of the waves data
 *  (src/rpg/data/waves ARCHETYPES: what the generator buys and sizes by) and the fight's walking speed (the enemy
 *  data). */
export function threatComparison(): { enemy: ArchetypeId; brief: { hp: number; speed: number; threat: number }; game: number; gameHp: number; gameSpeed: number; fightSpeed: number; path: string }[] {
  return ARCHETYPE_IDS.map((enemy) => ({
    enemy, brief: BRIEF_THREAT[enemy], game: ARCHETYPES[enemy].threat, gameHp: ARCHETYPES[enemy].hp, gameSpeed: ARCHETYPES[enemy].speed,
    fightSpeed: ENEMIES[enemy].speed, path: `waves.archetype.${enemy}.threat`,
  }));
}

/* ---------------- the starting limits of section 14 beside the game's limits ---------------- */

export interface LimitRow {
  topic: string;
  /** What the brief suggests: a number, a range [min, max], or words when it names no number. */
  brief: { min?: number; max?: number; words: string };
  /** The game's number now (live) and its tunable path, or null where the game has no such limit. */
  game: { path: string; value: number; words: string } | null;
  /** True when the game's number lies in the brief's range; null when there is nothing to compare. */
  within: boolean | null;
}

const live = (path: string): number => {
  const t = findTunable(path);
  if (!t) throw new Error(`targets: no tunable '${path}'`);
  return liveValue(t);
};
function row(topic: string, brief: LimitRow['brief'], path: string | null, words: (v: number) => string, scale = 1): LimitRow {
  if (!path) return { topic, brief, game: null, within: null };
  const value = live(path);
  const v = value * scale;
  const within = brief.min === undefined && brief.max === undefined ? null : (brief.min === undefined || v >= brief.min) && (brief.max === undefined || v <= brief.max);
  return { topic, brief, game: { path, value, words: words(value) }, within };
}
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

/** Section 14 row by row with the game's limit (rules.ts ELEMENT_LIMITS, CAPS, STATUS_RULE; the element data). */
export function limitComparison(): LimitRow[] {
  return [
    row('14.1 propagation depth', { max: 3, words: 'at most 3 secondary generations' }, 'sim.elementLimits.depth', (v) => `${v} steps`),
    row('14.1 inherited potency per generation', { min: 50, max: 70, words: '50 to 70%' }, 'sim.elementLimits.spreadShare', pct, 100),
    row('14.1 affected targets per trigger', { words: 'a maximum (no number given)' }, 'sim.elementLimits.spreadTargets', (v) => `${v} a spread`),
    row('14.1 per-enemy cooldown', { words: 'configurable (no number given)' }, 'sim.elementLimits.spreadGuard', (v) => `${v} s`),
    row('14.2 overlapping damage zones that count', { min: 2, max: 3, words: '2 to 3' }, 'sim.elementLimits.zones.overlap', (v) => `${v} of one element`),
    row('14.2 zones per tower', { words: 'a maximum (no number given)' }, 'sim.elementLimits.zones.perTower', (v) => `${v}`),
    row('14.2 zones in all', { words: 'a maximum (no number given)' }, 'sim.elementLimits.zones.total', (v) => `${v}`),
    row('14.2 zone duration bound', { words: 'configurable' }, 'sim.elementLimits.zones.maxSeconds', (v) => `${v} s`),
    row('14.2 zone radius bound', { words: 'configurable' }, 'sim.elementLimits.zones.maxR', (v) => `${v} tiles`),
    row('14.3 combined movement reduction cap', { max: 70, words: '70%' }, 'sim.caps.slow', pct, 100),
    row('14.3 freeze duration', { min: 0.5, max: 1.5, words: '0.5 to 1.5 s' }, 'element.frost.stat.frost.freezeTime.base', (v) => `${v} s (Frost, before upgrades)`),
    row('14.3 freeze recovery window', { min: 3, max: 5, words: '3 to 5 s' }, 'sim.elementLimits.freeze.immune', (v) => `${v} s`),
    row('14.3 gravity: displacement a tick', { words: 'explicit limits' }, 'sim.elementLimits.pull.perTick', (v) => `${v} tiles a tick`),
    row('14.3 gravity: displacement in a life (ordinary enemy)', { words: 'explicit limits' }, 'sim.elementLimits.pull.budget.normal', (v) => `${v} tiles`),
    row('14.4 maximum armour degradation', { max: 80, words: '80% of the original armour' }, 'sim.caps.shred', pct, 100),
    row('14.4 combined vulnerability cap', { max: 50, words: '+50%' }, 'sim.caps.damageTaken', (v) => `+${pct(v)}`, 100),
    row('14.4 healing suppression cap', { max: 80, words: '80%' }, 'sim.elementLimits.healCut', pct, 100),
    row('14.5 percentage-health damage: share a call', { words: 'absolute damage caps' }, 'sim.elementLimits.health.share', pct),
    row('14.5 percentage-health damage: absolute cap', { words: 'absolute damage caps' }, 'sim.elementLimits.health.capHits', (v) => `${v} reference hits`),
    row('14.5 boss resistance to percentage-health damage', { words: 'configurable boss resistance' }, 'sim.elementLimits.health.resist.boss', (v) => `x${v}`),
    row('14.5 limits on repeated percentage-health triggers', { words: 'limits on repeated triggers' }, 'sim.elementLimits.thresholdGuard', (v) => `a threshold at most every ${v} s`),
  ];
}

/* ---------------- every target set, with its source ---------------- */

export const TARGETS: readonly TargetSet[] = [
  { id: 'owner-gun-table', title: 'Guns against enemies (the owner\'s table)', kind: 'target', source: ENEMY_SPEC, note: `Arc and Beam cover the "Arc / Beam" column together: where it says ++ or +, at least one of the two reaches it. Plasma has its own column. ${PLASMA_COLUMN_NOTE}`, data: OWNER_GUN_TABLE },
  { id: 'brief-weapon-table', title: 'Base weapon expectations', kind: 'hypothesis', source: `${BRIEF} section 13`, note: 'A second statement of the owner\'s table, with its own Plasma row; both are kept, neither chosen.', data: BRIEF_WEAPON_TABLE },
  { id: 'brief-element-expectations', title: 'Elemental expectations', kind: 'hypothesis', source: `${BRIEF} section 13`, note: 'Primary strengths in words.', data: BRIEF_ELEMENT_EXPECTATIONS },
  { id: 'brief-bands', title: 'Suggested performance bands', kind: 'hypothesis', source: `${BRIEF} section 13`, note: `Relative to the median of comparable-investment builds; above ${BRIEF_CONCERN}% in a neutral scenario a potential concern.`, data: BRIEF_BANDS },
  { id: 'brief-threat', title: 'Initial reference threat values', kind: 'hypothesis', source: `${BRIEF} section 12.1`, note: 'The game\'s threat costs (src/rpg/data/waves ARCHETYPES) differ; see threatComparison().', data: BRIEF_THREAT },
  { id: 'brief-limits', title: 'Elemental balancing restrictions', kind: 'hypothesis', source: `${BRIEF} section 14`, note: 'Starting values beside the game\'s limits; see limitComparison().', data: 'limitComparison()' },
];

/* ---------------- every place where two sources differ ---------------- */

const better = (a: Grade, b: Grade): Grade => (['++', '+', '~', '-'].indexOf(a) <= ['++', '+', '~', '-'].indexOf(b) ? a : b);

/** Every difference between two sources, computed from the data now: the owner's table against the brief's, the
 *  brief's threat table against the game, the brief's limits against the game's, and numbers the game keeps twice
 *  (the enemy data and the waves data). */
export function sourceDifferences(): SourceDifference[] {
  const out: SourceDifference[] = [];
  // 1. the two tables of guns (owner's section 6.1, brief's section 13), on the five enemies the brief's columns name
  const col: Record<WeaponId, number> = { gunner: 0, cannon: 1, missile: 2, arc: 3, beam: 3, railgun: 4, plasma: 5 };
  for (const [i, c] of BRIEF_WEAPON_COLUMNS.entries()) {
    const enemy = BRIEF_COLUMN_ENEMY[c];
    for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'plasma'] as WeaponId[]) {
      const o = OWNER_GUN_TABLE[enemy][col[w]], b = BRIEF_WEAPON_TABLE[w][i];
      if (o !== b) out.push({ topic: `${w} against ${c} (${enemy})`, a: { source: ENEMY_SPEC, says: o }, b: { source: `${BRIEF} section 13`, says: b } });
    }
    const o = OWNER_GUN_TABLE[enemy][3], b = better(BRIEF_WEAPON_TABLE.arc[i], BRIEF_WEAPON_TABLE.beam[i]);
    if (o !== b) out.push({ topic: `arc / beam against ${c} (${enemy})`, a: { source: ENEMY_SPEC, says: o }, b: { source: `${BRIEF} section 13 (the better of Arc ${BRIEF_WEAPON_TABLE.arc[i]} and Beam ${BRIEF_WEAPON_TABLE.beam[i]})`, says: b } });
  }
  // 2. the brief's threat table against the game's
  for (const r of threatComparison()) {
    const g = { threat: r.game, hp: r.gameHp, speed: r.gameSpeed };
    for (const k of ['threat', 'hp', 'speed'] as const) if (r.brief[k] !== g[k]) {
      out.push({ topic: `${r.enemy} ${k}`, a: { source: `${BRIEF} section 12.1`, says: String(r.brief[k]) }, b: { source: `src/rpg/data/waves/index.ts ARCHETYPES (waves.archetype.${r.enemy}.${k})`, says: String(g[k]) } });
    }
  }
  // 3. the brief's limits against the game's
  for (const l of limitComparison()) if (l.within === false && l.game) {
    out.push({ topic: l.topic, a: { source: `${BRIEF} section 14`, says: l.brief.words }, b: { source: `the game (${l.game.path})`, says: l.game.words } });
  }
  // 4. numbers the game keeps twice
  const twice = (topic: string, a: string, av: number, b: string, bv: number, note: string) => {
    if (av !== bv) out.push({ topic, a: { source: a, says: String(av) }, b: { source: b, says: String(bv) }, note });
  };
  for (const id of ARCHETYPE_IDS) {
    twice(`${id} threat`, `enemy data (enemy.${id}.threat)`, ENEMIES[id].threat, `waves data (waves.archetype.${id}.threat)`, ARCHETYPES[id].threat, 'The generator buys by the waves data; the enemy data\'s threat is not read by the fight.');
    twice(`${id} health`, `enemy data (enemy.${id}.hp)`, ENEMIES[id].hp, `waves data (waves.archetype.${id}.hp)`, ARCHETYPES[id].hp, 'Campaign waves size by the waves data; test spawns by the enemy data.');
    twice(`${id} speed`, `enemy data (enemy.${id}.speed)`, ENEMIES[id].speed, `waves data (waves.archetype.${id}.speed)`, ARCHETYPES[id].speed, 'The fight walks by the enemy data; the waves data paces the spawning plan.');
  }
  for (const m of MODIFIER_IDS) {
    twice(`${m} threat`, `enemy data (modifier.${m}.threat)`, ENEMY_MODIFIERS[m].threat, `waves data (waves.modifier.${m}.threatMult)`, WAVE_MODIFIERS[m].threatMult, 'The generator uses the waves data.');
    twice(`${m} first wave`, `enemy data (modifier.${m}.from)`, ENEMY_MODIFIERS[m].from, `waves data (waves.modifier.${m}.debut)`, WAVE_MODIFIERS[m].debut, 'The generator uses the waves data (a modifier appears after its debut wave).');
  }
  for (const t of TIER_IDS) {
    twice(`${t} health x`, `enemy data (tier.${t}.hp)`, ENEMY_TIERS[t].hp, `waves data (waves.tier.${t}.hpMult)`, WAVE_TIERS[t].hpMult, 'Both are read: the fight composes by the enemy data, the generator sizes by the waves data.');
    twice(`${t} first wave`, `enemy data (tier.${t}.from)`, ENEMY_TIERS[t].from, `waves data (waves.tier.${t}.from)`, WAVE_TIERS[t].from, 'The generator uses the waves data.');
  }
  twice('Reinforced health x', 'enemy data (modifier.reinforced.hp)', ENEMY_MODIFIERS.reinforced.hp ?? 1, 'waves data (waves.numbers.reinforcedHp)', WAVE_NUMBERS.reinforcedHp, 'Both are read: change them together.');
  const sparks = ENEMY_MODIFIERS.volatile.abilities?.find((a) => a.id === 'onDeath')?.count;
  twice('Volatile Sparks', 'enemy data (modifier.volatile.abilities.onDeath.count)', Number(sparks), 'waves data (waves.numbers.volatileSparks)', WAVE_NUMBERS.volatileSparks, 'Both are read: change them together.');
  return out;
}
