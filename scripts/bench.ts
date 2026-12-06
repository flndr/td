// Step benchmark: ~400 live enemies, 40 mixed towers. bun run scripts/bench.ts
// Module benchmark (mastery rework, stage 0d): bun run scripts/bench.ts --modules 1,2,4 [--steps 1500] [--reps 3]
//   88 machines (every buildable tile) with K modules each at the live cap, per step and per recompute.
import { Game } from '../src/game';
import { COLS, ROWS, TOWER_ORDER } from '../src/config';
import type { Tower, TowerId } from '../src/types';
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

// ------------------------------------------------------------------ machines with K modules

/** Family of the module on machine i in layer k: every machine gets K different families, the board all eight. */
const MODULE_FAMILIES: readonly TowerId[] = ['shooter', 'bombard', 'storm', 'marksman', 'plague', 'snare', 'rally', 'treasury'];

/** A tower on every buildable tile, families in turn from `offset`; with `abilities` each one is advanced to
 *  Future with its picks spread over the three paths (as bench() does), otherwise as built. */
function fillBoard(g: Game, offset: number, abilities: boolean): Tower[] {
  const w = g as unknown as { gold: number; techLevel: number };
  w.gold = 1e15;
  w.techLevel = 5;
  const out: Tower[] = [];
  let i = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!g.canBuild(c, r)) continue;
    const t = g.build(MODULE_FAMILIES[(i + offset) % MODULE_FAMILIES.length], c, r);
    i++;
    if (!t) continue;
    let k = i + offset;
    const path = () => (k++ % 3) as 0 | 1 | 2;
    if (abilities) {
      while (t.pendingPicks > 0) g.pick(t, path());
      while (t.age < 5) { g.upgrade(t, 0, 5 - t.ageUps); g.advance(t, path()); }
    }
    out.push(t);
  }
  return out;
}

export interface ModuleBench { K: number; abilities: boolean; machines: number; modules: number; avgMs: number; p99Ms: number; live: number; recomputeMs: number }

/**
 * 88 machines with K modules each (the measurement of concept/docs/MASTERY_BUILD_PLAN.md 2.3): layer 0 is built
 * on the board, every further layer is built on a scratch game with the families shifted by three and stacked
 * onto the machine of the same tile (Game.stackModule), so a machine carries K different families. Wave 120,
 * the board held at the live cap (waves are called while fewer than 430 are alive; HARD_CAP is 450).
 */
export function benchModules(K: number, abilities: boolean, steps = 1500): ModuleBench {
  const g = new Game({ seed: 99 });
  const base = fillBoard(g, 0, abilities);
  for (let k = 1; k < K; k++) {
    const h = new Game({ seed: 99 });
    const layer = fillBoard(h, k * 3, abilities);
    for (let i = 0; i < layer.length; i++) {
      const m = g.machineAt(layer[i].c, layer[i].r);
      if (!m || !g.stackModule(m, layer[i])) throw new Error(`could not stack a module on (${layer[i].c}, ${layer[i].r})`);
    }
  }
  if (g.machines.length !== base.length || g.towers.length !== base.length * K) throw new Error('board does not hold K modules per machine');
  const w = g as unknown as { gold: number; lives: number; wave: number; recompute(): void };
  // recompute(): runs on every purchase and whenever an ability marks the board dirty
  for (let i = 0; i < 5; i++) w.recompute();
  const r0 = performance.now();
  for (let i = 0; i < 50; i++) w.recompute();
  const recomputeMs = (performance.now() - r0) / 50;
  w.gold = 0;
  w.lives = 1e12;
  w.wave = 120;
  g.start();
  let guard = 0;
  while (g.enemies.length < 430 && guard++ < 60 * 900) {
    g.step(1 / 60);
    if (g.canCall) g.callWave();
  }
  const times: number[] = [];
  let live = 0;
  for (let i = 0; i < steps; i++) {
    if (g.canCall && g.enemies.length < 430) g.callWave();
    const t0 = performance.now();
    g.step(1 / 60);
    times.push(performance.now() - t0);
    live += g.enemies.length;
  }
  times.sort((a, b) => a - b);
  return {
    K, abilities, machines: g.machines.length, modules: g.towers.length,
    avgMs: times.reduce((a, b) => a + b, 0) / steps, p99Ms: times[Math.floor(steps * 0.99)], live: live / steps, recomputeMs,
  };
}

if (import.meta.main && process.argv.includes('--modules')) {
  const args = process.argv.slice(2);
  const opt = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
  const ks = opt('--modules', '1,2,4').split(',').map(Number).filter((k) => k >= 1);
  const steps = Number(opt('--steps', '1500')), reps = Math.max(1, Number(opt('--reps', '3')));
  const median = (v: number[]) => v.slice().sort((a, b) => a - b)[v.length >> 1];
  benchModules(1, true, 300); // warm-up
  console.log(`machines with K modules at the live cap, wave 120, ${steps} steps, median of ${reps} run(s)`);
  for (const ab of [false, true]) for (const K of ks) {
    const rs: ModuleBench[] = [];
    for (let i = 0; i < reps; i++) rs.push(benchModules(K, ab, steps));
    const r = rs[0];
    console.log(`${ab ? 'tiers   ' : 'no tiers'} ${K} module(s) x ${r.machines} machines = ${String(r.modules).padStart(3)} modules: step avg ${median(rs.map((x) => x.avgMs)).toFixed(3)} ms, p99 ${median(rs.map((x) => x.p99Ms)).toFixed(3)} ms, live ${median(rs.map((x) => x.live)).toFixed(0)}; recompute ${median(rs.map((x) => x.recomputeMs)).toFixed(3)} ms`);
  }
} else if (import.meta.main) {
  bench(600); // warm-up
  for (const ab of [false, true]) for (const sw of [40, 60, 90]) {
    const r = bench(3000, sw, ab);
    console.log(`${ab ? 'abilities' : 'plain    '} start wave ${sw}: avg ${r.avgMs.toFixed(3)} ms/step, p99 ${r.p99Ms.toFixed(3)} ms, avg live enemies ${r.live.toFixed(0)}, towers ${r.towers}, kills during run ${r.shots}`);
  }
}
