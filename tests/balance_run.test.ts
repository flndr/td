// The balancing framework's runner (RUNNER; concept/docs/balance/SCENARIOS.md): reproducibility, serial equals
// parallel, the cache, validation, build keys, equivalence with the game (frame() with irregular steps, recorded,
// replayed with step()), and configurations applied and restored.
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { activeConfig, productionSnapshot, snapshot } from '../src/rpg/balance/config/apply';
import type { BalanceConfig } from '../src/rpg/balance/config/types';
import { runBatch } from '../src/rpg/balance/io/batch';
import { cacheKey } from '../src/rpg/balance/io/cache';
import { engineHash } from '../src/rpg/balance/io/engine';
import { loadScenarios } from '../src/rpg/balance/io/scenarios';
import { planBatch } from '../src/rpg/balance/run/batch';
import { recordFight, replaySession } from '../src/rpg/balance/run/record';
import { expandSchedule, runScenario } from '../src/rpg/balance/run/run';
import type { RunResult } from '../src/rpg/balance/run/types';
import { parseBuild, parseBuildKey, placeBuild, pointsSpent } from '../src/rpg/balance/scenario/build';
import type { BalanceScenario } from '../src/rpg/balance/scenario/types';
import { ScenarioError, parseScenario, scenarioHash, serialiseScenario, validateScenario } from '../src/rpg/balance/scenario/validate';
import { createFight, createTestFight } from '../src/rpg/sim/fight';

const micro: BalanceScenario = {
  id: 'test-frost-runners', description: 'a Frost Gatling against runners', mode: 'micro', wave: 25,
  towers: [{ build: 'gunner/spec/rapid/el:frost', level: 20 }], enemies: [{ enemy: 'runner', count: 6, every: 0.4 }], stop: { time: 20 },
};
/** A result without its wall clock (perf, and the telemetry's own timing). */
const strip = (r: RunResult) => ({ ...r, perf: null, telemetry: r.telemetry ? { ...r.telemetry, performance: null } : null });

describe('runScenario', () => {
  test('the same scenario, seed and configuration give the same result, bit for bit', () => {
    const a = runScenario(micro, { seed: 3 });
    const b = runScenario(micro, { seed: 3 });
    expect(a.hash).toBe(b.hash);
    expect(a.stateHash).toBe(b.stateHash);
    expect(strip(a)).toEqual(strip(b));
    expect(a.outcome.enemies.introduced).toBe(6);
    const o = a.outcome;
    expect(o.enemies.introduced).toBe(o.enemies.eliminated + o.enemies.escaped + o.enemies.remaining);
    expect(o.threat.introduced).toBeCloseTo(o.threat.eliminated + o.threat.escaped + o.threat.remaining, 6);
    expect(a.towers[0].investment.level).toBe(20);
    expect(a.towers[0].investment.elementPoints).toBeGreaterThan(0);
  });

  test('telemetry on or off changes no outcome', () => {
    const off = runScenario(micro, { detail: 'off' });
    const full = runScenario(micro, { detail: 'full' });
    expect(off.telemetry).toBeNull();
    expect(full.telemetry).not.toBeNull();
    expect(full.stateHash).toBe(off.stateHash);
    expect(full.outcome.enemies).toEqual(off.outcome.enemies);
  });

  test('a campaign wave against a set defence, from a later wave', () => {
    const r = runScenario({ id: 'test-wave', description: 'wave 12', mode: 'wave', towers: [{ build: 'cannon/spec/heavy', level: 15 }, { build: 'gunner/spec/rapid', level: 15 }], waves: { from: 12, to: 12 } });
    expect(r.outcome.wavesCleared).toBe(1);
    expect(r.outcome.stoppedBy).toBe('waves');
    expect(r.outcome.enemies.introduced).toBeGreaterThan(10);
  });

  test('custom lanes and the schedule', () => {
    const r = runScenario({ ...micro, id: 'test-lane', board: { lane: 'straight' } });
    expect(r.outcome.enemies.introduced).toBe(6);
    const s = expandSchedule([{ enemy: 'grunt', count: 2, every: 1, repeat: 2, period: 5, at: 1 }]);
    expect(s.map((x) => x.t)).toEqual([1, 2, 6, 7]);
  });
});

describe('batches', () => {
  test('in parallel the results are those of a serial run, in the same order; the cache gives them back', async () => {
    const scenarios: BalanceScenario[] = [
      micro,
      { id: 'test-grunt', description: 'gunner and grunts', mode: 'micro', towers: [{ build: 'gunner/base' }], enemies: [{ enemy: 'grunt', count: 3, every: 1 }], stop: { time: 15 } },
    ];
    const plan = planBatch(scenarios, [1, 2]);
    const dir = mkdtempSync(join(tmpdir(), 'balance-cache-'));
    try {
      const serial = await runBatch(plan, { jobs: 1, cache: false, collect: true, detail: 'off' });
      const seen: number[] = [];
      const parallel = await runBatch(plan, { jobs: 2, cache: true, cacheDir: dir, collect: true, detail: 'off', onResult: (_r, _j, i) => seen.push(i) });
      expect(seen).toEqual([0, 1, 2, 3]);
      expect(parallel.failed).toEqual([]);
      expect(parallel.results!.map((r) => r.hash)).toEqual(serial.results!.map((r) => r.hash));
      expect(parallel.results!.map((r) => r.stateHash)).toEqual(serial.results!.map((r) => r.stateHash));
      const again = await runBatch(plan, { jobs: 2, cache: true, cacheDir: dir, collect: true, detail: 'off' });
      expect(again.cached).toBe(4);
      expect(again.results!.map((r) => r.hash)).toEqual(serial.results!.map((r) => r.hash));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('a change of a source under src/rpg/{sim,data,model} changes the engine hash, and so the cache key', () => {
    const root = mkdtempSync(join(tmpdir(), 'balance-engine-'));
    try {
      mkdirSync(join(root, 'src/rpg/sim'), { recursive: true });
      writeFileSync(join(root, 'src/rpg/sim/a.ts'), 'export const A = 1;\n');
      const a = engineHash(true, root);
      writeFileSync(join(root, 'src/rpg/sim/a.ts'), 'export const A = 2;\n');
      const b = engineHash(true, root);
      expect(b).not.toBe(a);
      const k = { config: 'c', scenario: 's', seed: 1, detail: 'off' as const, maxTicks: 10 };
      expect(cacheKey({ ...k, engine: a })).not.toBe(cacheKey({ ...k, engine: b }));
      expect(engineHash()).toMatch(/^[0-9a-f]{16}$/);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});

describe('scenarios', () => {
  test('unknown fields and impossible values are refused with the path and the reason', () => {
    const bad = { ...micro, colour: 'red', towers: [{ build: 'gunner/spec/rapid', level: 41, at: [3, 99] }, { build: 'laser/spec/x' }], enemies: [{ enemy: 'grunt', count: 0, modifiers: ['hardened', 'hardened'] }], stop: { time: -1 } };
    const paths = validateScenario(bad).map((i) => i.path);
    expect(paths).toContain('colour');
    expect(paths).toContain('towers[0].level');
    expect(paths).toContain('towers[0].at');
    expect(paths).toContain('towers[1].build');
    expect(paths).toContain('enemies[0].count');
    expect(paths).toContain('enemies[0].modifiers');
    expect(paths).toContain('stop.time');
    expect(() => parseScenario(bad)).toThrow(ScenarioError);
    expect(validateScenario({ ...micro, mode: 'game' }).map((i) => i.path)).toContain('policy');
    expect(validateScenario({ ...micro, difficulty: 2 }).map((i) => i.path)).toEqual(['difficulty']);
    expect(validateScenario(micro)).toEqual([]);
  });

  test('every stored scenario is valid, ids are unique, serialising keeps the hash', () => {
    const all = loadScenarios();
    expect(all.length).toBeGreaterThanOrEqual(10);
    for (const { scenario } of all) expect(scenarioHash(JSON.parse(serialiseScenario(scenario)))).toBe(scenarioHash(scenario));
    expect(scenarioHash({ ...micro, description: 'other words', seed: 9 })).toBe(scenarioHash(micro));
    expect(scenarioHash({ ...micro, wave: 26 })).not.toBe(scenarioHash(micro));
  });
});

describe('build keys', () => {
  test('the old keys read as before; the new parts', () => {
    expect(parseBuild('cannon/spec/heavy/el:poison:wasteland+rupture')).toEqual({ weapon: 'cannon', form: 'heavy', lanes: undefined, element: 'poison', branches: ['wasteland', 'rupture'] });
    expect(parseBuild('gunner/hyb/arc/thunderstorm').secondary).toBe('arc');
    expect(parseBuildKey('railgun/spec/velocity/t:strong').targeting).toBe('strong');
    expect(parseBuildKey('gunner/base').kind).toBe('base');
    expect(parseBuildKey('railgun/ranks/power@9+hypervelocity').ranks).toEqual([{ node: 'p:railgun/power', rank: 9 }, { node: 'p:railgun/hypervelocity', rank: 1 }]);
    expect(() => parseBuildKey('gunner/spec/nothing')).toThrow(/no form/);
    expect(() => parseBuildKey('gunner/base/t:sideways')).toThrow(/targeting/);
  });

  test('points are counted as the game charges them (a free root costs nothing): the sheet\'s own figures', () => {
    const f = createTestFight({ seed: 1, defaultTargeting: true });
    for (const [build, level] of [['gunner/base', 1], ['gunner/spec/rapid', 20], ['gunner/hyb/arc/thunderstorm', 30], ['cannon/spec/heavy/el:poison', 40], ['arc/spec/chain/el:electricity', 20]] as const) {
      const p = placeBuild(f, { build, level });
      expect(p.investment.weaponPoints).toBe(p.tower.sheet.pointsSpent);
      expect(p.investment.elementPoints).toBe(p.tower.sheet.element?.pointsSpent ?? 0);
      expect(pointsSpent(p.tower.build.ranks)).toEqual({ weapon: p.tower.sheet.pointsSpent, element: p.tower.sheet.element?.pointsSpent ?? 0 });
    }
    const r = runScenario(micro);
    expect(r.towers[0].investment.weaponPoints).toBe(20);
  });

  test("placing follows the game's rules: a form needs level 12", () => {
    const f = createTestFight({ seed: 1, defaultTargeting: true });
    expect(() => placeBuild(f, { build: 'railgun/ranks/power@9+hypervelocity', level: 9, at: [4, 3] })).toThrow(/hypervelocity/);
    const p = placeBuild(f, { build: 'railgun/ranks/power@9+hypervelocity/t:first', level: 12, at: [5, 3] });
    expect(p.tower.build.ranks['p:railgun/hypervelocity']).toBe(1);
    expect(p.tower.targeting).toBe('first');
    expect(p.investment.weaponPoints).toBeGreaterThanOrEqual(10);
  });
});

describe('equivalence with the game', () => {
  test('a game played through frame() with irregular steps, recorded, replays with step() to the same state', () => {
    const f = createFight({ seed: 77 });
    f.setSpeed(2);
    const rec = recordFight(f);
    let x = 12345;
    const rnd = () => ((x = (Math.imul(x, 1103515245) + 12345) >>> 0) / 4294967296);
    let frames = 0;
    let tower = -1;
    while (f.time < 75 && !f.over) {
      const dt = frames % 97 === 50 ? 0.4 : 0.004 + rnd() * 0.06;   // a phone's frames, and now and then a stall
      f.frame(dt);
      frames++;
      if (frames === 5) { const p = f.place('gunner', 4, 3); if (p.ok) tower = p.tower.id; }
      if (frames === 9) f.callWave();
      if (frames === 40) f.place('cannon', 5, 3);
      if (tower >= 0 && frames % 120 === 0) f.buy(tower, 'p:gunner/speed');
      if (tower >= 0 && frames === 600) f.train(tower, 1);
      if (tower >= 0 && frames === 700) f.setTargeting(tower, 'strong');
      if (frames % 400 === 0 && f.canCall) f.callWave();
    }
    const log = rec.log();
    rec.stop();
    expect(log.commands.length).toBeGreaterThan(5);
    expect(log.endTick).toBe(f.tick);
    const again = replaySession(JSON.parse(JSON.stringify(log)));
    expect(again.same).toBe(true);
    expect(again.fight.tick).toBe(f.tick);
    expect(again.fight.gold).toBe(f.gold);
    expect(again.fight.stats.dealt).toBe(f.stats.dealt);
  });
});

describe('configurations', () => {
  const cheap: BalanceConfig = { schema: 1, id: 'test-strong-gunner', version: 1, description: 'gunner damage x3', set: [{ path: 'weapon.gunner.base.damage', value: 120 }] };
  const plain: BalanceScenario = { id: 'test-cfg', description: 'gunner and grunts', mode: 'micro', towers: [{ build: 'gunner/base' }], enemies: [{ enemy: 'grunt', count: 4, every: 0.5, wave: 5 }], stop: { time: 20, defeat: false } };

  test('a configuration is applied for the run and restored after it, also when the run fails', () => {
    const prod = productionSnapshot().hash;
    const before = runScenario(plain);
    const changed = runScenario(plain, { config: cheap });
    expect(changed.config.id).toBe('test-strong-gunner');
    expect(changed.config.hash).not.toBe(before.config.hash);
    expect(changed.towers[0].sheetDps).toBeGreaterThan(before.towers[0].sheetDps);
    expect(changed.stateHash).not.toBe(before.stateHash);
    expect(snapshot().hash).toBe(prod);
    expect(activeConfig()).toBeNull();
    expect(runScenario(plain).hash).toBe(before.hash);
    expect(() => runScenario({ ...plain, towers: [{ build: 'gunner/base', at: [1, 1] }] }, { config: cheap })).toThrow();
    expect(activeConfig()).toBeNull();
    expect(snapshot().hash).toBe(prod);
  });
});
