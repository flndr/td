// The enemy situations INVEST measures builds in (owner: INVEST). Hand-made mixes of one kind of pressure each
// (crowds, armour, shields, speed, healing, spawners, one big enemy) and campaign wave ranges, as RUNNER scenarios.
// The counts are the benchmark's design (how hard a situation is for one tower), never a game number: health, armour,
// speed and threat are the game's own at the given wave.
//
// Browser-safe: no files, no processes.
import { PACE, expectedTowers } from '../../../sim/rules';
import type { BalanceScenario, EnemyGroupSpec, LaneShape, TowerSpec } from '../../scenario/types';

/** One situation: hand-made groups on a lane, or campaign waves. */
export interface Situation {
  /** Short id, used in scenario ids and table columns ('crowd', 'armour' ...). */
  id: string;
  label: string;
  /** What it presses on, in the words of the game's `best` chips and the elements' counters. */
  tags: readonly string[];
  /** Hand-made groups (their wave is the scenario's). */
  groups?: readonly EnemyGroupSpec[];
  /** Campaign waves from the situation's wave, this many of them (the game's lane only). */
  campaignWaves?: number;
  /** Seconds of fight time before the run stops (default 60; campaign ranges stop when their waves are done). */
  time?: number;
  lane?: LaneShape;
}

/** The hand-made mixes, at the wave the game's pace gives the tower's level. The counts and spacing were chosen once
 *  (2026-12-13, measured, INVEST.md) so that the median of the 18 forms at level 20 eliminates roughly half to three
 *  quarters of the threat of each mix: dense enough that one tower is pressed, never a game number. */
export const SITUATIONS: readonly Situation[] = [
  {
    id: 'crowd', label: 'Swarm packs', tags: ['crowds', 'swarms'],
    groups: [{ enemy: 'swarm', count: 240, every: 0.01, repeat: 4, period: 7, spread: 0.3 }],
  },
  {
    id: 'column', label: 'Grunt column', tags: ['crowds', 'tough'],
    groups: [{ enemy: 'grunt', count: 480, every: 0.028, spread: 0.2 }],
  },
  {
    id: 'armour', label: 'Bulwarks and Juggernauts', tags: ['armour', 'tough'],
    groups: [{ enemy: 'bulwark', count: 72, every: 0.21 }, { enemy: 'juggernaut', count: 36, every: 0.42, at: 4 }],
  },
  {
    id: 'shield', label: 'Sentinels and Guardians', tags: ['shields'],
    groups: [{ enemy: 'sentinel', count: 80, every: 0.18 }, { enemy: 'guardian', count: 16, every: 0.75, at: 3 }],
  },
  {
    id: 'fast', label: 'Runners and Phantoms', tags: ['fast'],
    groups: [{ enemy: 'runner', count: 360, every: 0.03 }, { enemy: 'phantom', count: 120, every: 0.075, at: 2 }],
  },
  {
    id: 'heal', label: 'Revenants and Medics', tags: ['healing'],
    groups: [{ enemy: 'revenant', count: 162, every: 0.083 }, { enemy: 'medic', count: 54, every: 0.22, at: 1 }],
  },
  {
    id: 'spawn', label: 'Carriers and Splitters', tags: ['spawners', 'crowds'],
    groups: [{ enemy: 'carrier', count: 48, every: 0.33 }, { enemy: 'splitter', count: 72, every: 0.17, at: 1 }],
  },
  {
    id: 'boss', label: 'Harvesters one after another', tags: ['bosses', 'one-big'],
    groups: [{ enemy: 'harvester', count: 48, every: 0.75 }],
    time: 75, lane: 'straight',
  },
  {
    id: 'mixed', label: 'A mixed column', tags: ['mixed'],
    groups: [
      { enemy: 'grunt', count: 120, every: 0.06 }, { enemy: 'runner', count: 60, every: 0.1, at: 3 },
      { enemy: 'bulwark', count: 20, every: 0.5, at: 5 }, { enemy: 'sentinel', count: 30, every: 0.33, at: 6 },
      { enemy: 'swarm', count: 200, every: 0.008, at: 10, spread: 0.3 },
    ],
  },
  { id: 'waves', label: 'Campaign waves (three in a row)', tags: ['campaign'], campaignWaves: 3 },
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
 *  scaled by `density` (default densityAt(wave)) with the same spawning window. */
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
    s.enemies = (sit.groups ?? []).map((g) => {
      const count = g.count ?? 1;
      const n = Math.max(1, Math.round(count * density));
      const out: EnemyGroupSpec = { ...g, count: n };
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
  if (/spread-out/.test(b)) out.push('mixed');
  return out.filter((x, i, a) => a.indexOf(x) === i);
}
