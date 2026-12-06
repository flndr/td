// Step benchmark: ~400 live enemies, 40 mixed towers. bun run scripts/bench.ts
import { Game } from '../src/game';
import { TOWER_ORDER } from '../src/config';
import type { TowerId } from '../src/types';
import { spots } from './bots';

/** abilities: false = towers as before ages (no tiers, the five upgrades of their first age); true = every tower
 *  advanced to Future with its picks spread over the three paths (abilities running). */
export function bench(steps = 3000, startWave = 60, abilities = false): { avgMs: number; p99Ms: number; live: number; towers: number; shots: number } {
  const g = new Game({ seed: 99 });
  const w = g as unknown as { gold: number; lives: number; wave: number; techLevel: number };
  w.gold = 1e12;
  w.lives = 1e9;
  w.techLevel = 5;
  const types = TOWER_ORDER;
  const sp = spots(g, 2.5);
  for (let i = 0; i < 40 && i < sp.length; i++) {
    const t = g.build(types[i % types.length] as TowerId, sp[i].c, sp[i].r);
    if (!t) continue;
    let k = i;
    const path = () => (k++ % 3) as 0 | 1 | 2;
    if (abilities) {
      if (t.type === 'treasury') { g.upgrade(t, 0, 2); g.upgrade(t, 1, 2); g.upgrade(t, 2, 1); continue; } // see report: treasury volley bug
      while (t.pendingPicks > 0) g.pick(t, path());
      while (t.age < 5) { g.upgrade(t, 0, 5 - t.ageUps); g.advance(t, path()); }
      g.upgrade(t, 0, 3); g.upgrade(t, 1, 6); g.upgrade(t, 2, 4);
    } else {
      // about the firepower of the old bench (18 levels with Mk III): one age step, banked pick, no tiers
      g.upgrade(t, 0, 3); g.upgrade(t, 1, 2); g.advance(t, null);
      g.upgrade(t, 0, 2); g.upgrade(t, 1, 2); g.upgrade(t, 2, 1);
    }
  }
  w.gold = 0;
  w.wave = startWave; // tanky enough that the board fills up while towers still kill
  g.start();
  let guard = 0;
  while (g.enemies.length < 400 && guard++ < 60 * 600) {
    g.step(1 / 60);
    if (g.canCall) g.callWave();
  }
  const times: number[] = [];
  let live = 0;
  const k0 = g.stats.kills, d0 = g.stats.dealt;
  for (let i = 0; i < steps; i++) {
    if (g.canCall && g.enemies.length < 400) g.callWave();
    const t0 = performance.now();
    g.step(1 / 60);
    times.push(performance.now() - t0);
    live += g.enemies.length;
  }
  times.sort((a, b) => a - b);
  return {
    avgMs: times.reduce((a, b) => a + b, 0) / times.length,
    p99Ms: times[Math.floor(times.length * 0.99)],
    live: live / steps,
    towers: g.towers.length,
    shots: (g.stats.dealt - d0) > 0 ? g.stats.kills - k0 : -1,
  };
}

if (import.meta.main) {
  bench(600); // warm-up
  for (const ab of [false, true]) for (const sw of [40, 60, 90]) {
    const r = bench(3000, sw, ab);
    console.log(`${ab ? 'abilities' : 'plain    '} start wave ${sw}: avg ${r.avgMs.toFixed(3)} ms/step, p99 ${r.p99Ms.toFixed(3)} ms, avg live enemies ${r.live.toFixed(0)}, towers ${r.towers}, kills during run ${r.shots}`);
  }
}
