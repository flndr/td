// audio-map.ts — pure mapping from game concepts (tower family, age, event) to sound names.
//
// The simulation and UI call these instead of knowing sound names, e.g.
//   audio.play(fireSound(tower.family, tower.age));
//   audio.play(deathSound(world.age, enemy.large));
//
// No side effects, no Web Audio: only a type import from ./audio.

import type { SoundName } from './audio';

export type Family =
  | 'shooter' | 'bombard' | 'snare' | 'treasury'
  | 'marksman' | 'rally' | 'plague' | 'storm';

export type Age = 'stone' | 'bronze' | 'medieval' | 'industrial' | 'modern' | 'future';

/** Ages in order, index 0 to 5. */
export const AGES: readonly Age[] = ['stone', 'bronze', 'medieval', 'industrial', 'modern', 'future'];

export const FAMILIES: readonly Family[] =
  ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];

const FROM_BRONZE = ['bronze', 'medieval', 'industrial', 'modern', 'future'] as const;
const FROM_MEDIEVAL = ['medieval', 'industrial', 'modern', 'future'] as const;
const FROM_INDUSTRIAL = ['industrial', 'modern', 'future'] as const;

/**
 * Narrow `age` to the ages a family exists in. An age before the family's first
 * form (which the game should not produce) resolves to that first form.
 */
function atLeast<A extends Age>(age: Age, allowed: readonly A[]): A {
  return (allowed as readonly Age[]).includes(age) ? (age as A) : allowed[0];
}

/** Firing / activation sound of a tower family's form in the given age. */
export function fireSound(family: Family, age: Age): SoundName {
  switch (family) {
    case 'shooter': return `shooter_${age}`;
    case 'bombard': return `bombard_${age}`;
    case 'snare': return `snare_${age}`;
    case 'treasury': return payoutSound(age);
    case 'marksman': return `marksman_${atLeast(age, FROM_BRONZE)}`;
    case 'rally': return `rally_${atLeast(age, FROM_BRONZE)}`;
    case 'plague': return `plague_${atLeast(age, FROM_MEDIEVAL)}`;
    case 'storm': return `storm_${atLeast(age, FROM_INDUSTRIAL)}`;
  }
}

/**
 * Impact sound of a family's projectile in the given age, or null when the
 * family has no separate impact (snare, treasury, rally: the fire sound is the
 * effect; storm: the zap already is the hit).
 */
export function impactSound(family: Family, age: Age): SoundName | null {
  switch (family) {
    case 'bombard': return `bombard_hit_${age}`;
    case 'plague': return `plague_hit_${atLeast(age, FROM_MEDIEVAL)}`;
    case 'shooter':
    case 'marksman':
      if (age === 'future') return 'hit_energy';
      if (age === 'industrial' || age === 'modern') return 'hit';
      return 'hit_dry';
    case 'snare':
    case 'treasury':
    case 'rally':
    case 'storm':
      return null;
  }
}

/** Treasury payout in the given age. */
export function payoutSound(age: Age): SoundName {
  return `treasury_${age}`;
}

/** Spawn of the age boss (mammoth ... alien walker). */
export function bossSpawnSound(age: Age): SoundName {
  return `boss_${age}`;
}

/** Enemy death: soft pop for foot soldiers, heavier for large units and vehicles. */
export function deathSound(age: Age, large: boolean): SoundName {
  return large ? `death_big_${age}` : `death_${age}`;
}

/** A tower advancing; `age` is the age it has just reached ('stone' resolves to bronze). */
export function advanceSound(age: Age): SoundName {
  return `advance_${atLeast(age, FROM_BRONZE)}`;
}

/** An ability taken; `showpiece` for the bigger showpiece abilities. */
export function abilitySound(showpiece = false): SoundName {
  return showpiece ? 'ability_big' : 'ability';
}

/** The player's tech level went up. */
export function techLevelSound(): SoundName {
  return 'tech_level';
}

/** The world (board and swarm) enters a new age. */
export function worldAgeSound(): SoundName {
  return 'world_age';
}

/** Soft reminder that an ability or perk pick is waiting. */
export function pickReadySound(): SoundName {
  return 'pick_ready';
}

/**
 * A tower's ability going off in combat (a proc), as opposed to taking a pick.
 * `big` for showpiece effects (Thunderclap, a Wonder, a Carpet). Short and mid-level,
 * because procs repeat during waves; 'ability'/'ability_big' are fanfares for picks.
 */
export function procSound(big = false): SoundName {
  return big ? 'proc_big' : 'proc';
}

/** Deaths in one simulation step below this play no mass-kill sound (the single pops cover them). */
export const MASS_KILL_MIN = 12;

/**
 * Many enemies dying in one simulation step: null below MASS_KILL_MIN, then three sizes
 * (12-35, 36-119, 120 and more). One set for all ages; `age` is accepted so a per-age set
 * can be added without changing callers. Plays on top of (not instead of) the single deaths.
 */
export function massKillSound(count: number, age: Age): SoundName | null {
  void age;
  if (!(count >= MASS_KILL_MIN)) return null;
  if (count < 36) return 'mass_kill_small';
  if (count < 120) return 'mass_kill_mid';
  return 'mass_kill_big';
}

/** An age boss (mammoth ... alien walker) dying; bigger than the champion's 'boss_die'. */
export function ageBossDeathSound(age: Age): SoundName {
  return `boss_die_${age}`;
}

/** An epic perk pick was queued (tech level or a Wonder). */
export function epicQueuedSound(): SoundName {
  return 'epic_queued';
}
