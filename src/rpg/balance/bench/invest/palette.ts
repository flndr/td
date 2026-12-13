// The enemy situations INVEST measures builds in (owner: INVEST). Hand-made mixes of one kind of pressure each
// (crowds, armour, shields, speed, healing, spawners, one big enemy) and campaign wave ranges, as RUNNER scenarios.
// The counts are the benchmark's design (how hard a situation is for one tower), never a game number: health, armour,
// speed and threat are the game's own at the given wave.
//
// Browser-safe: no files, no processes.
import { ENEMIES } from '../../../data/enemies';
import type { EnemyId } from '../../../contract';
import { PACE, expectedTowers } from '../../../sim/rules';
import { campaignWave } from '../../../sim/waves/index';
import type { BalanceScenario, EnemyGroupSpec, LaneShape, TowerSpec } from '../../scenario/types';

/** A hand-made group, optionally tougher than one of its kind: `toughness` x its own health at the wave (the game's
 *  test-spawn health: its share of the wave's Grunt, bosses x10), given to the runner as an absolute `hp`. */
export type SituationGroup = EnemyGroupSpec & { toughness?: number };

/** One situation: hand-made groups on a lane, or campaign waves. */
export interface Situation {
  /** Short id, used in scenario ids and table columns ('crowd', 'armour' ...). */
  id: string;
  label: string;
  /** What it presses on, in the words of the game's `best` chips and the elements' counters. */
  tags: readonly string[];
  /** Hand-made groups (their wave is the scenario's). */
  groups?: readonly SituationGroup[];
  /** How many enemies stand inside a typical gun's range at once (measured from the spacing and the enemies' speed at
   *  wave 25: a range of 3.5 tiles covers about 7 tiles of lane), in words. */
  crowding: string;
  /** Campaign waves from the situation's wave, this many of them (the game's lane only). */
  campaignWaves?: number;
  /** Seconds of fight time before the run stops (default 60; campaign ranges stop when their waves are done). */
  time?: number;
  lane?: LaneShape;
}

/** Toughness of the spaced single-target situations (x the enemy's own health at the wave). */
export const ARMOUR_T = 6, SHIELD_T = 6, HEAL_T = 8, BOSS_T = 3.5;

/** The hand-made mixes, at the wave the game's pace gives the tower's level. The counts, spacing and toughness were
 *  chosen (2026-12-13, measured, INVEST.md) so that the median of the 18 forms (the six guns' of that day) at level 20 eliminates roughly half to
 *  three quarters of the threat of each mix. Crowd situations press with numbers (dense columns); single-target
 *  situations (armour, shield, heal, boss) press with tough enemies spaced so that a gun meets one to three at a time.
 *  The benchmark's design, never a game number. */
export const SITUATIONS: readonly Situation[] = [
  {
    id: 'crowd', label: 'Swarm packs', tags: ['crowds', 'swarms'],
    crowding: 'packs of 240 Swarm a hundredth of a second apart: a whole pack (hundreds of bodies) inside a range at once',
    groups: [{ enemy: 'swarm', count: 240, every: 0.01, repeat: 4, period: 7, spread: 0.3 }],
  },
  {
    id: 'column', label: 'Grunt column', tags: ['crowds', 'tough'],
    crowding: 'Grunts 0.024 tiles apart: well over a hundred inside a range at once',
    groups: [{ enemy: 'grunt', count: 480, every: 0.028, spread: 0.2 }],
  },
  {
    id: 'armour', label: 'Bulwarks and Juggernauts, spaced', tags: ['armour', 'tough'],
    crowding: 'Bulwarks 3.6 tiles apart and Juggernauts 4.9 tiles apart between them: two or three inside a range at once',
    groups: [{ enemy: 'bulwark', count: 10, every: 7, toughness: ARMOUR_T }, { enemy: 'juggernaut', count: 5, every: 14, at: 3.5, toughness: ARMOUR_T }],
    time: 100,
  },
  {
    id: 'shield', label: 'Sentinels and Guardians, spaced', tags: ['shields'],
    crowding: 'Sentinels 3.5 tiles apart, a Guardian every third gap: two or three inside a range at once',
    groups: [{ enemy: 'sentinel', count: 12, every: 5, toughness: SHIELD_T }, { enemy: 'guardian', count: 4, every: 15, at: 2.5, toughness: SHIELD_T }],
    time: 90,
  },
  {
    id: 'fast', label: 'Runners and Phantoms', tags: ['fast'],
    crowding: 'Runners 0.065 tiles apart: about a hundred inside a range at once, passing through it in about 3 seconds',
    groups: [{ enemy: 'runner', count: 360, every: 0.03 }, { enemy: 'phantom', count: 120, every: 0.075, at: 2 }],
  },
  {
    id: 'heal', label: 'Revenants and Medics, spaced', tags: ['healing'],
    crowding: 'Revenants 3.5 tiles apart with a Medic catching up on every second one: two or three inside a range at once',
    groups: [{ enemy: 'revenant', count: 12, every: 5, toughness: HEAL_T }, { enemy: 'medic', count: 6, every: 10, at: 0.6, toughness: HEAL_T }],
    time: 90,
  },
  {
    id: 'spawn', label: 'Carriers and Splitters', tags: ['spawners', 'crowds'],
    crowding: 'Carriers 0.2 and Splitters 0.12 tiles apart, with their offspring: tens inside a range at once',
    groups: [{ enemy: 'carrier', count: 48, every: 0.33 }, { enemy: 'splitter', count: 72, every: 0.17, at: 1 }],
  },
  {
    id: 'boss', label: 'Tough Harvesters, one at a time', tags: ['bosses', 'one-big'],
    crowding: 'Harvesters 3.5 tiles apart on the straight lane: one or two inside a range at once',
    groups: [{ enemy: 'harvester', count: 8, every: 9, toughness: BOSS_T }],
    time: 130, lane: 'straight',
  },
  {
    id: 'mixed', label: 'A mixed column', tags: ['mixed'],
    crowding: 'a dense column of five kinds: tens inside a range at once',
    groups: [
      { enemy: 'grunt', count: 120, every: 0.06 }, { enemy: 'runner', count: 60, every: 0.1, at: 3 },
      { enemy: 'bulwark', count: 20, every: 0.5, at: 5 }, { enemy: 'sentinel', count: 30, every: 0.33, at: 6 },
      { enemy: 'swarm', count: 200, every: 0.008, at: 10, spread: 0.3 },
    ],
  },
  { id: 'waves', label: 'Campaign waves (three in a row)', tags: ['campaign'], crowding: 'the game\'s own waves, called early', campaignWaves: 3 },
];

export const SITUATION_IDS = SITUATIONS.map((s) => s.id);

export function situation(id: string): Situation {
  const s = SITUATIONS.find((x) => x.id === id);
  if (!s) throw new Error(`no situation '${id}' (${SITUATION_IDS.join(', ')})`);
  return s;
}

/** The first wave at which the game's pace (rules.ts PACE: the level an average tower has reached) reaches `level`.
 *  Used to set the enemies' wave for a tower of that level, so a level-20 tower meets wave-25 enemies. */
export function paceWave(level: number): number {
  for (let k = 1; k < PACE.length; k++) {
    const [w0, l0] = PACE[k - 1], [w1, l1] = PACE[k];
    if (level <= l1) return Math.max(1, Math.round(w0 + ((Math.max(level, l0) - l0) / (l1 - l0)) * (w1 - w0)));
  }
  return PACE[PACE.length - 1][0];
}

/** The wave the hand-made densities were chosen at (one tower at level 20 meets wave 25). */
export const REFERENCE_WAVE = 25;

/** How many of a situation's enemies one scenario sends: the counts were chosen for one tower at the reference wave;
 *  at another wave they follow the game's own expected number of towers (rules.ts expectedTowers), so one tower
 *  keeps meeting about its share of the pressure: counts x expectedTowers(25) / expectedTowers(wave). `towers`
 *  multiplies it for a defence of several towers' worth. */
export function densityAt(wave: number, towers = 1): number {
  return (towers * expectedTowers(REFERENCE_WAVE)) / expectedTowers(wave);
}

/** A scenario of the situation at a wave with a defence. Stops after the situation's time (or its waves) with the
 *  gate held (stop.defeat false), so every alternative is measured over the same stretch. Hand-made counts are
 *  scaled by `density` (default densityAt(wave)) with the same spawning window; spaced groups (with a toughness) keep
 *  their count and spacing and take the density as health instead. */
export function situationScenario(id: string, sit: Situation, wave: number, towers: TowerSpec[], description: string, density = densityAt(wave)): BalanceScenario {
  const s: BalanceScenario = {
    id,
    description,
    mode: 'invest',
    tags: ['invest', `situation-${sit.id}`],
    towers,
  };
  if (sit.campaignWaves) {
    s.waves = { from: wave, to: wave + sit.campaignWaves - 1, callEarly: true };
    s.stop = { defeat: false, time: 600 };
  } else {
    s.wave = wave;
    s.enemies = (sit.groups ?? []).map((sg) => {
      const { toughness, ...g } = sg;
      const count = g.count ?? 1;
      // a spaced group (with a toughness) keeps its count and spacing and takes the density as health instead
      const n = toughness !== undefined ? count : Math.max(1, Math.round(count * density));
      const out: EnemyGroupSpec = { ...g, count: n };
      if (toughness !== undefined) {
        const ed = ENEMIES[g.enemy as EnemyId];
        out.hp = Math.round(toughness * density * ed.hp * campaignWave(wave).gruntHp * (ed.family === 'boss' ? 10 : 1));
      }
      if (n !== count && count > 1) out.every = round3(((g.every ?? 1) * (count - 1)) / Math.max(1, n - 1));
      return out;
    });
    s.stop = { time: sit.time ?? 60, defeat: false };
    if (sit.lane) s.board = { lane: sit.lane };
  }
  return s;
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** The intended situations of a `best` chip of a form or synergy ("Crowds", "Armour", "Bosses", "One big enemy",
 *  "Swarms", "Tough groups", "Lines" ...). Our reading of the chip, marked a hypothesis wherever it is shown. */
export function intendedOfBest(best: string): string[] {
  const b = best.toLowerCase();
  const out: string[] = [];
  if (/swarm|tight group/.test(b)) out.push('crowd');
  if (/crowd/.test(b)) out.push('crowd', 'column');
  if (/group|line|queue|in a row/.test(b)) out.push('column');
  if (/armou?r|tough/.test(b)) out.push('armour');
  if (/boss|one big|big enem/.test(b)) out.push('boss');
  if (/shield/.test(b)) out.push('shield');
  if (/fast/.test(b)) out.push('fast');
  // "hidden enemies" (Plasma Field's chip): the Phantoms, who walk in the 'fast' situation (Runners and Phantoms)
  if (/hidden|phantom/.test(b)) out.push('fast');
  if (/spread-out/.test(b)) out.push('mixed');
  return out.filter((x, i, a) => a.indexOf(x) === i);
}
