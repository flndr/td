// A machine's Lance must not aim worse once it owns a tier. A Lance without a tier is fired by the core, which
// compares the lines through its first three candidates; with any tier the family's own fire function takes
// over. Before round 3 of the balance work that function aimed at the favourite alone (unless Line Up was
// owned), so the first tier of any Lance path cost the machine 13 to 19% of its worth (Horizon, Paint).
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import { spineId as S, tierNodeId as T } from '../src/mastery/contract';
import type { NodeId } from '../src/mastery/contract';
import type { Enemy, Machine } from '../src/types';
import { spots } from '../scripts/bots';
import { run } from './helpers';

type Poke = { gold: number; lives: number; started: boolean; nextWaveIn: number };
const poke = (g: Game) => g as unknown as Poke;

/** A machine with a Lance (and `extra` nodes), a lone favourite far along the lane and a pack of five behind it on
 *  another line, all in range and standing still; the Lance fires once. Returns what each lost. */
function shot(extra: readonly NodeId[]): { lone: number; pack: number[]; angle: number } {
  const g = new Game({ seed: 7, clock: CLOCK_MASTERY });
  poke(g).gold = 1e9; poke(g).lives = 1e9;
  poke(g).started = true; poke(g).nextWaveIn = Infinity; // the clock runs, no wave is sent
  const sp = spots(g, 2.5)[0];
  const m: Machine = g.buildMachine(sp.c, sp.r)!;
  g.buyLevel(m, 9);
  for (const id of [S('marksman', 0), ...extra]) expect(g.buyNode(m, id)).toBe(true);
  const lance = g.moduleOf(m, 'marksman')!;
  // the lane points inside its range: the favourite ("first") is the one furthest along, the pack the one least far
  const p = g.path;
  let dMin = Infinity, dMax = -Infinity;
  for (let i = 0; i < p.n; i++) {
    if (Math.hypot(p.px[i] - m.x, p.py[i] - m.y) > lance.s.range - 0.6) continue;
    const d = i * 0.05;
    if (d < dMin) dMin = d;
    if (d > dMax) dMax = d;
  }
  const still = (d: number): Enemy => { const e = g.spawnAt('mite', d, 0, 1); e.speed = 0; e.hp = e.maxHp = 1e9; e.armor = 0; e.shield = 0; return e; };
  const lone = still(dMax);
  const pack = [0, 1, 2, 3, 4].map(() => still(dMin));
  const angle = Math.abs(Math.atan2(lone.y - m.y, lone.x - m.x) - Math.atan2(pack[0].y - m.y, pack[0].x - m.x));
  run(g, 1 / lance.s.rate + 0.2); // one shot
  return { lone: 1e9 - lone.hp, pack: pack.map((e) => 1e9 - e.hp), angle };
}

describe('a machine\'s Lance aims along the best of its first lines, with or without a tier', () => {
  test('without a tier the core picks the line through the pack, not the lone favourite', () => {
    const r = shot([]);
    expect(r.angle).toBeGreaterThan(0.3); // two different lines from the machine (the scene's premise)
    expect(r.pack.every((v) => v > 0)).toBe(true);
    expect(r.lone).toBe(0);
  });

  test('with a first tier (Paint, Horizon, Heavy Slug) it still does', () => {
    for (const tier of ['marksman.painter.1', 'marksman.lance.1', 'marksman.executioner.1'] as const) {
      const r = shot([S('marksman', 1), T(tier)]);
      expect(r.pack.every((v) => v > 0)).toBe(true);
      expect(r.lone).toBe(0);
    }
  });
});
