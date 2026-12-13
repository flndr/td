// PROGRESS (src/rpg/balance/progress, concept/docs/balance/PROGRESS.md): a board saved inside a policy's game is
// placed again exactly, a wave run against it is reproducible, threat adds up in a wave with spawners, the wave
// kinds follow the game's schedule, the four benchmarks give the one shape with every column marked, and the threat
// table carries the game's figure (target), the brief's (hypothesis) and the measured one side by side.
import { describe, expect, test } from 'bun:test';
import type { BenchmarkResult } from '../src/rpg/balance/bench/types';
import type { BatchJob } from '../src/rpg/balance/run/batch';
import { runScenario } from '../src/rpg/balance/run/run';
import { boardTowers, towerKey, VARIANTS } from '../src/rpg/balance/progress/board';
import { progressEconomy } from '../src/rpg/balance/progress/economy';
import { progressGame } from '../src/rpg/balance/progress/game';
import { waveFacts } from '../src/rpg/balance/progress/kinds';
import { playRecorded } from '../src/rpg/balance/progress/record';
import { PORTFOLIO, progressThreat, threatKinds } from '../src/rpg/balance/progress/threat';
import type { GameRecord, JobRunner, ProgressCommon } from '../src/rpg/balance/progress/types';
import { progressWaves, waveScenario } from '../src/rpg/balance/progress/waves';
import type { FightTest } from '../src/rpg/sim/contract';

const TO = 10;
let rec: GameRecord | null = null;
const game = () => (rec ??= playRecorded('generalist', 1, TO, { boardsFor: 'all' }));
const serial: JobRunner = async (jobs: readonly BatchJob[]) => jobs.map((j) => runScenario(j.scenario, { seed: j.seed, config: j.config, detail: 'totals' }));
const common = (): ProgressCommon => ({ seeds: [1], config: null, configRef: { id: 'production', hash: 'test' }, engine: '', command: 'test', quick: true });
const sortedRanks = (r: Record<string, number>) => JSON.stringify(Object.entries(r).filter(([, v]) => v > 0).sort());

function checkShape(b: BenchmarkResult): void {
  expect(b.schema).toBe(1);
  expect(b.hash).toMatch(/^[0-9a-f]{16}$/);
  expect(b.tables.length).toBeGreaterThan(0);
  for (const t of b.tables) for (const c of t.columns) expect(['measured', 'derived', 'target', 'hypothesis', 'game']).toContain(c.provenance);
  for (const r of b.repro) expect(r.command).toContain('bun scripts/balance.ts');
}

describe('a board saved inside a game', () => {
  test('the observer records every wave sent with its board, and changes nothing', () => {
    const g = game();
    expect(g.moments.length).toBe(TO);
    expect(g.moments.every((m) => m.board && m.board.length === m.towers)).toBe(true);
    const plain = runScenario({ id: 'progress-game-generalist-10', description: 'x', mode: 'game', policy: 'generalist', waves: { from: 1, to: TO } }, { seed: 1, detail: 'totals' });
    expect(plain.hash).toBe(g.result.hash);
  });

  test('placed again at wave N, it is the same board: tiles, levels, ranks, element, targeting', () => {
    const m = game().moments[TO - 1];
    const s = waveScenario(game(), TO, 'base')!;
    let seen: FightTest | null = null;
    runScenario(s, { seed: 1, everyTicks: 1, observe: (f) => { if (!seen) { seen = f; checkBoard(f); } } });
    function checkBoard(f: FightTest) {
      expect(f.towers.length).toBe(m.board!.length);
      f.towers.forEach((t, i) => {
        const b = m.board![i];
        expect([t.c, t.r, t.level, t.targeting, t.build.secondary ?? null, t.build.element ?? null]).toEqual([b.c, b.r, b.level, b.targeting, b.secondary, b.element]);
        expect(sortedRanks(t.build.ranks)).toBe(sortedRanks(b.ranks));
      });
    }
    expect(seen).not.toBeNull();
  });

  test('a key reads back; variants keep the towers and change only what they name', () => {
    const board = game().moments[TO - 1].board!;
    for (const t of board) expect(towerKey(t).startsWith(`${t.weapon}/`)).toBe(true);
    const base = boardTowers(board, 'base')!;
    const moved = boardTowers(board, 'placement');
    if (moved) { expect(moved.map((t) => t.build)).toEqual(base.map((t) => t.build)); expect(moved.map((t) => t.at)).not.toEqual(base.map((t) => t.at)); }
    expect(boardTowers(board, 'target-first')!.every((t) => t.targeting === 'first')).toBe(true);
    expect(VARIANTS[0]).toBe('base');
  });
});

describe('wave runs', () => {
  test('a wave result is reproducible: same board, wave and seed, same hashes', () => {
    const s = waveScenario(game(), 8, 'base')!;
    const a = runScenario(s, { seed: 1 }), b = runScenario(s, { seed: 1 });
    expect(a.hash).toBe(b.hash);
    expect(a.stateHash).toBe(b.stateHash);
  });

  test('threat introduced = eliminated + escaped + remaining in a wave with spawners (Carriers, wave 30)', () => {
    const r = runScenario({ id: 'carriers', description: 'x', mode: 'wave', towers: [{ build: 'cannon/spec/cluster', level: 20 }, { build: 'gunner/spec/rapid', level: 20 }], waves: { from: 30, to: 30 }, stop: { defeat: false } }, { seed: 2 });
    const th = r.telemetry!.threat;
    expect(r.outcome.enemies.offspring).toBeGreaterThan(0);
    expect(Math.abs(th.introduced - th.eliminated - th.escaped - th.remaining)).toBeLessThan(1e-6);
    expect(Math.abs(r.outcome.threat.introduced - r.outcome.threat.eliminated - r.outcome.threat.escaped - r.outcome.threat.remaining)).toBeLessThan(1e-6);
  });

  test("the brief's wave kinds follow the game's schedule", () => {
    const f = new Map(waveFacts(1, 100).map((x) => [x.wave, x]));
    for (const w of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) expect(f.get(w)!.kind).toBe('boss');
    for (const w of [11, 21, 31]) expect(f.get(w)!.kind).toBe('recovery');
    expect(f.get(2)!.kind).toBe('newcomer');
    expect(f.get(71)!.kind).toBe('elite');
  });
});

describe('the benchmarks', () => {
  const games = async () => game();
  test('progress.waves, progress.game and progress.economy give the one shape, reproducibly', async () => {
    const w1 = await progressWaves({ ...common(), waves: [4, 8], policies: ['generalist'], variants: ['target-first'] }, games, serial);
    const w2 = await progressWaves({ ...common(), waves: [4, 8], policies: ['generalist'], variants: ['target-first'] }, games, serial);
    checkShape(w1);
    expect(w1.kind).toBe('progress.waves');
    expect(w1.hash).toBe(w2.hash);
    expect(w1.tables.map((t) => t.id)).toContain('sensitivity');
    const g = await progressGame({ ...common(), policies: ['generalist'], toWave: TO }, games);
    checkShape(g);
    expect(g.tables[0].rows[0].cells.games).toBe(1);
    const e = await progressEconomy({ ...common(), policies: ['generalist'], toWave: TO, buyWaves: [6], span: 2 }, games, serial);
    checkShape(e);
    expect(e.tables.map((t) => t.id)).toEqual(['gold', 'unlocks', 'surplus', 'inflation', 'experience', 'buy-or-train']);
  });

  test('progress.threat: the three columns are there and marked game, hypothesis and measured', async () => {
    const kinds = threatKinds(['archetype']).filter((k) => k.id === 'grunt' || k.id === 'juggernaut');
    const b = await progressThreat({ ...common(), kinds, defences: [PORTFOLIO[0]], setting: { wave: 60, level: 14, window: 10, start: 8, cap: 32, tolerance: 0.5 }, offspring: false }, serial);
    checkShape(b);
    const t = b.tables.find((x) => x.id === 'threat')!;
    const prov = Object.fromEntries(t.columns.map((c) => [c.key, c.provenance]));
    expect(prov).toMatchObject({ game: 'game', brief: 'hypothesis', measured: 'measured' });
    const jug = t.rows.find((r) => r.key === 'juggernaut')!;
    expect(jug.cells.game).toBe(3.5);
    expect(jug.cells.brief).toBe(10);
    expect(jug.cells.measured).toMatchObject({ n: 1 });
    expect(Object.keys(b.scenarios ?? {}).length).toBeGreaterThan(0);
  });
});
