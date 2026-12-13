// The Balance Lab (owner: LAB; concept/docs/balance/LAB.md): the page's run path is RUNNER's, a candidate is
// restored after each run, and the scenario editor's build keys read with RUNNER's parser.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { productionSnapshot, snapshot, configHash, activeConfig } from '../src/rpg/balance/config/apply';
import type { BalanceConfig } from '../src/rpg/balance/config/types';
import { runScenario } from '../src/rpg/balance/run/run';
import { parseBuildKey } from '../src/rpg/balance/scenario/build';
import type { BalanceScenario } from '../src/rpg/balance/scenario/types';
import { LAB_BENCHES } from '../src/rpg/balance/lab/core/benches';
import { pairedFigures } from '../src/rpg/balance/lab/core/compare';
import { DEFAULT_PARTS, checkKey, readKey, writeKey, type KeyParts } from '../src/rpg/balance/lab/core/key';
import type { FromWorker, ToWorker } from '../src/rpg/balance/lab/core/protocol';
import { labRun } from '../src/rpg/balance/lab/core/run';
import { startWorker } from '../src/rpg/balance/lab/core/worker';

const EX = join(import.meta.dir, '..', 'balance', 'scenarios', 'examples');
const stored = (f: string) => JSON.parse(readFileSync(join(EX, f), 'utf8')) as BalanceScenario;

const CANDIDATE: BalanceConfig = {
  schema: 1, id: 'lab-test', version: 1, description: 'test: a weaker Gunner', basedOn: productionSnapshot().hash,
  set: [{ path: 'weapon.gunner.base.damage', value: 30 }],
};

describe('the lab runs what the command line runs', () => {
  test('labRun gives runScenario\'s result hash for a stored example', () => {
    const s = stored('frost-vs-runners.json');
    const direct = runScenario(s, { seed: 2, detail: 'totals', engine: 'e' });
    const lab = labRun({ scenario: s, seed: 2, config: null, detail: 'totals', engine: 'e' });
    expect(lab.result.hash).toBe(direct.hash);
    expect(lab.result.stateHash).toBe(direct.stateHash);
    expect(lab.waves).toBeNull();
  });

  test('the worker\'s message path gives the same hashes, in order', async () => {
    const s = stored('gunner-vs-grunt.json');
    const got: FromWorker[] = [];
    let handler: ((e: MessageEvent<ToWorker>) => void) | null = null;
    startWorker({ postMessage: (m) => got.push(m), addEventListener: (_t, fn) => { handler = fn; } });
    handler!({ data: { id: 7, type: 'runs', scenario: s, seeds: [1, 2], configs: [null], detail: 'totals', engine: '' } } as MessageEvent<ToWorker>);
    const runs = got.filter((m): m is Extract<FromWorker, { type: 'run' }> => m.type === 'run');
    expect(runs.map((r) => r.run.result.hash)).toEqual([1, 2].map((seed) => runScenario(s, { seed, detail: 'totals' }).hash));
    expect(got[got.length - 1].type).toBe('done');
  });

  test('a game\'s wave readings change nothing (observe is read only)', () => {
    const s: BalanceScenario = { ...stored('game-generalist-short.json'), waves: { from: 1, to: 3 } };
    const lab = labRun({ scenario: s, seed: 1, config: null, detail: 'totals', engine: '' });
    expect(lab.result.hash).toBe(runScenario(s, { seed: 1, detail: 'totals' }).hash);
    expect(lab.waves!.length).toBe(lab.result.outcome.wavesSent);
    expect(lab.waves![0].wave).toBe(1);
  });
});

describe('a candidate configuration', () => {
  test('is applied for the run and restored afterwards', () => {
    const s = stored('frost-vs-runners.json');
    const before = snapshot().hash;
    expect(before).toBe(productionSnapshot().hash);
    const prod = labRun({ scenario: s, seed: 1, config: null, detail: 'totals', engine: '' });
    const cand = labRun({ scenario: s, seed: 1, config: CANDIDATE, detail: 'totals', engine: '' });
    expect(cand.side).toBe('lab-test');
    expect(cand.result.config.hash).toBe(configHash(CANDIDATE));
    expect(cand.result.config.hash).not.toBe(prod.result.config.hash);
    expect(cand.result.hash).not.toBe(prod.result.hash);
    // restored: the data is production again, nothing is left applied, and production runs as before
    expect(snapshot().hash).toBe(before);
    expect(activeConfig()).toBeNull();
    expect(labRun({ scenario: s, seed: 1, config: null, detail: 'totals', engine: '' }).result.hash).toBe(prod.result.hash);
    // the side-by-side figures are STATS' paired comparison over the same seed
    const figs = pairedFigures([prod.result], [cand.result]);
    expect(figs.map((f) => f.metric.id)).toContain('threat');
    expect(figs.every((f) => f.seeds.join() === '1')).toBe(true);
  });

  test('is restored also when the run fails', () => {
    const bad: BalanceScenario = { id: 'lab-bad', description: 'a key the parser refuses', mode: 'micro', towers: [{ build: 'gunner/spec/nothing' }], enemies: [{ enemy: 'grunt' }] };
    expect(() => labRun({ scenario: bad, seed: 1, config: CANDIDATE, detail: 'totals', engine: '' })).toThrow();
    expect(snapshot().hash).toBe(productionSnapshot().hash);
    expect(activeConfig()).toBeNull();
  });
});

describe('the scenario editor\'s build keys', () => {
  const picks: Partial<KeyParts>[] = [
    {},
    { kind: 'spec', weapon: 'cannon', form: 'heavy' },
    { kind: 'spec', weapon: 'gunner', form: 'rapid', lanes: ['speed', 'spread'], element: 'frost', targeting: 'strong' },
    { kind: 'spec', weapon: 'cannon', form: 'heavy', element: 'poison', branches: ['toxic-wasteland'] },
    { kind: 'spec', weapon: 'arc', form: '', element: 'gravity', branches: ['root'] },
    { kind: 'hyb', weapon: 'gunner', second: 'arc', synergy: 'thunderstorm' },
    { kind: 'hyb', weapon: 'railgun', second: 'missile', synergy: '', form: '', element: 'void', branches: ['rift', 'collapse'] },
    { kind: 'ranks', weapon: 'railgun', ranks: 'power@9+hypervelocity+speed@3' },
  ];
  for (const p of picks) {
    const key = writeKey({ ...DEFAULT_PARTS, ...p });
    test(`${key} reads with RUNNER's parser and back into the same pickers`, () => {
      expect(checkKey(key)).toBeNull();
      const k = parseBuildKey(key);
      expect(k.weapon).toBe(p.weapon ?? 'gunner');
      expect(writeKey(readKey(key))).toBe(key);
    });
  }
  test('a key the parser refuses is reported with its reason', () => {
    expect(checkKey('gunner/spec/nothing')).toMatch(/no form 'nothing'/);
  });
});

test('the lab offers each benchmark kind once', () => {
  const kinds = LAB_BENCHES.map((b) => b.kind);
  expect(new Set(kinds).size).toBe(kinds.length);
  for (const b of LAB_BENCHES) expect(b.command('production')).toMatch(/^bun scripts\/balance\.ts .* --quick$/);
});
