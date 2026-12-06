// Scrap Volley on a machine (Salvage, Ordnance 1; the old Mercenaries tier): the volley's damage is the gold fired
// x the tier's own damage per gold, never a share of the wave. Before round 3 of the balance work it was pegged
// to the wave's health per kill gold whenever the board had no weapon to measure, and a machine's payouts are
// far larger than a tower's were: one volley took the same share of any wave, the age boss included.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import { TIERS } from '../src/data/abilities';
import { TOWERS } from '../src/config';
import { spineId as S, tierNodeId as T } from '../src/mastery/contract';
import type { NodeId } from '../src/mastery/contract';
import type { Enemy, Machine } from '../src/types';
import type { SimTower } from '../src/abilities/api';
import { spots } from '../scripts/bots';
import { dummy, run } from './helpers';

type Poke = { gold: number; lives: number; worldAge: number; wave: number; started: boolean; nextWaveIn: number; measureWave(d: unknown): void; waveDef(w: number): unknown };
const poke = (g: Game) => g as unknown as Poke;
const tierNum = (id: keyof typeof TIERS, key: string): number => (TIERS[id].numbers as unknown as Record<string, number>)[key];
const RATIO = tierNum('treasury.mercenaries.1', 'ratio');
const SHARE = tierNum('treasury.mercenaries.1', 'share');
const PER_GOLD = tierNum('treasury.mercenaries.1', 'damage_per_gold');
const PERIOD = 1 / TOWERS.treasury.base.rate;
/** a equals b within one part in a million (health is counted in floats). */
const same = (a: number, b: number): void => { expect(Math.abs(a / b - 1)).toBeLessThan(1e-6); };

/** A mastery board in tree age `age` whose next wave is `wave`. */
function world(age: number, wave: number): Game {
  const g = new Game({ seed: 11, clock: CLOCK_MASTERY });
  poke(g).gold = 1e12;
  poke(g).lives = 1e9;
  poke(g).worldAge = 3 + age;
  poke(g).wave = wave;
  poke(g).measureWave(poke(g).waveDef(wave)); // the pegs of that wave (health and kill gold)
  poke(g).started = true; poke(g).nextWaveIn = Infinity; // the clock runs, no wave is sent: only the test's enemies
  return g;
}

function machine(g: Game, level: number, nodes: readonly NodeId[]): Machine {
  const sp = spots(g, 2.5)[0];
  const m = g.buildMachine(sp.c, sp.r)!;
  expect(m).not.toBe(null);
  g.buyLevel(m, level - m.level);
  for (const id of nodes) expect(g.buyNode(m, id)).toBe(true);
  return m;
}

/** One stationary enemy with `hp` health and no armour or shield, anywhere on the lane. */
function target(g: Game, m: Machine, hp: number, type: 'boss' | 'mite' = 'boss'): Enemy {
  const e = dummy(g, type, m.x, m.y);
  e.hp = e.maxHp = hp; e.armor = 0; e.shield = 0;
  return e;
}

/** Damage of the first volley of a level-40 Salvage with Scrap Volley against one enemy of `hp`, wave `wave`. */
function firstVolley(wave: number, hp: number): { dealt: number; income: number; alive: boolean } {
  const g = world(1, wave);
  const m = machine(g, 40, [S('treasury', 0), S('treasury', 1), T('treasury.mercenaries.1')]);
  const rig = g.moduleOf(m, 'treasury') as SimTower;
  const e = target(g, m, hp);
  run(g, PERIOD + 0.25); // its first payout comes one full period after the rig was installed
  return { dealt: hp - Math.max(0, e.hp), income: rig.s.income, alive: e.alive };
}

describe('Scrap Volley on a machine', () => {
  test('a volley deals the gold fired x the tier\'s damage per gold: the same on every wave, whatever the health', () => {
    const a = firstVolley(61, 1e10);
    expect(a.dealt).toBeGreaterThan(0);
    // half the payout, at the tier's ratio and damage per gold (the payout carries level, grade and Focus)
    same(a.dealt, RATIO * SHARE * a.income * PER_GOLD);
    // a later wave has far more health per kill gold: the volley does not follow it
    const b = firstVolley(119, 1e10);
    same(b.dealt, a.dealt);
    // nor the health of what it hits
    const c = firstVolley(61, 1e12);
    same(c.dealt, a.dealt);
  });

  test('it is a weapon of its machine, not a share of the wave: less than a bare Gun of the same level and grade deals', () => {
    // (pegged to the wave, a level-20 rig's volleys dealt hundreds of times what a level-20 gun does at wave 60,
    // and thousands of times at wave 120: 5% to 50% of the whole wave's health each)
    for (const [age, wave, level] of [[0, 60, 20], [1, 120, 40]] as const) {
      const dealt = (lane: 'treasury' | 'shooter'): number => {
        const g = world(age, wave);
        const nodes: NodeId[] = [S(lane, 0), S(lane, 1)];
        if (lane === 'treasury') nodes.push(T('treasury.mercenaries.1'));
        const m = machine(g, level, nodes);
        const e = target(g, m, 1e12);
        run(g, 3 * PERIOD + 0.25); // three payouts, three volleys; the gun fires all the while
        return 1e12 - e.hp;
      };
      const volleys = dealt('treasury'), gun = dealt('shooter');
      expect(gun).toBeGreaterThan(0);
      expect(volleys).toBeGreaterThan(0.05 * gun);
      expect(volleys).toBeLessThan(gun);
    }
  });

  test('with no enemy on the board the fired gold waits, then leaves as one volley of the same worth per gold', () => {
    const g = world(1, 61);
    const m = machine(g, 40, [S('treasury', 0), S('treasury', 1), T('treasury.mercenaries.1')]);
    const rig = g.moduleOf(m, 'treasury') as SimTower;
    run(g, 2 * PERIOD + 0.25); // two payouts banked
    const e = target(g, m, 1e10);
    run(g, PERIOD); // the third payout fires all three
    same(1e10 - e.hp, 3 * RATIO * SHARE * rig.s.income * PER_GOLD);
  });
});
