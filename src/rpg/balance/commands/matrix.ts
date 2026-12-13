// `balance matrix`: the matrices of guns and elements against enemies and formations (owner: MATRIX;
// concept/docs/balance/MATRIX.md). Plans come from src/rpg/balance/bench/matrix (pure), runs go through RUNNER's
// runBatch (workers, cache), results are written to balance/out/bench/<kind>/<id>.json.
import { ELEMENT_IDS, WEAPON_IDS, type ElementId, type WeaponId } from '../../contract';
import { configHash, productionConfig } from '../config/apply';
import { ArgError, parseArgs, seedsOf } from '../io/args';
import { runBatch } from '../io/batch';
import { loadConfig } from '../io/configs';
import { engineHash } from '../io/engine';
import { writeJson } from '../io/json';
import { DIRS, fromRoot, userPath } from '../io/paths';
import { BENCH_DIR, type BenchmarkResult } from '../bench/types';
import {
  PLACEMENTS, SIZINGS, SPACINGS, addedText, assembleElementEnemy, assembleFormation, assembleTowerEnemy, gradeText, planElementEnemy,
  planFormation, planTowerEnemy, sampleOf, scenarioFileOf, towerEnemyText, type AssembleOptions, type MatrixPlan, type RunSample,
} from '../bench/matrix';
import type { BalanceCommand } from '../run/types';
import { LANE_SHAPES, type BalanceScenario, type LaneShape } from '../scenario/types';

const SPEC = {
  type: 'string', quick: 'boolean', seed: 'integer', seeds: 'numbers', jobs: 'integer', config: 'string', out: 'string', json: 'boolean',
  gun: 'list', level: 'numbers', kind: 'list', enemy: 'list', offspring: 'boolean', element: 'list', variant: 'list', carrier: 'list',
  formation: 'list', rows: 'list', lane: 'list', density: 'list', spacing: 'list', placement: 'list', speed: 'list', sizing: 'string',
  fresh: 'boolean', cache: 'boolean', nice: 'boolean', plan: 'boolean',
} as const;
const TYPES = ['tower-enemy', 'element-enemy', 'formation'] as const;
type MatrixType = (typeof TYPES)[number];
/** Above this many runs the result cache is not used unless --cache (a full matrix would fill the disk). */
const CACHE_LIMIT = 5000;

export const command: BalanceCommand = {
  name: 'matrix',
  summary: 'Guns and elements against every enemy archetype and formation: grades beside the owner\'s targets.',
  usage: `bun scripts/balance.ts matrix <tower-enemy | element-enemy | formation> [options]   (or --type=...)

Runs one matrix on the game's fight (every run through runScenario, in worker processes) and prints its table;
writes the benchmark (BenchmarkResult) to balance/out/bench/matrix.<type>/<id>.json and its scenarios beside it
(<id>.scenarios.json, for the reproduction commands). Everything printed is measured or derived from runs, except
the targets (the owner's table: TARGET) and the brief's grades and words (HYPOTHESIS). Nothing is tuned.

  tower-enemy     every gun, plain and each form, at levels 1, 12, 20, 40 against the 13 archetypes
  element-enemy   the 8 elements, root and each branch to its keystone, on the Gatling and the Heavy Artillery
                  at level 38, against the archetypes, beside the carrier without an element
  formation       the guns' forms (and, in the full setting, element rows) against the game's 13 formations and
                  4 hand-made ones

Settings:
  --quick           the quick setting (under a minute on this machine): fewer levels, lanes, seeds, columns
                    (default: the full setting; see concept/docs/balance/MATRIX.md for both)
  --seeds=N | a,b | a..b    seeds (--seeds=3 is seeds 1 to 3); --seed=N one seed
  --config=id       a configuration of balance/configs (default production)
  --jobs=N          worker processes (default 2; at most 2 on the shared machine)
  --out=file.json   where to write the benchmark (default balance/out/bench/<kind>/<id>.json)
  --json            print the benchmark as JSON instead of the tables
  --plan            print how many runs the setting has and stop
  --fresh           do not read the result cache; --cache: use it even above ${CACHE_LIMIT} runs; --nice: workers under nice

Filters (rows shown; the comparable builds of a grade are always run):
  --gun=gunner,cannon     guns (tower-enemy, formation)       --level=1,20     levels (tower-enemy, formation)
  --kind=plain,form       tower-enemy rows                     --enemy=grunt,bulwark   columns (archetypes or offspring)
  --offspring             tower-enemy: add the four offspring as columns (counted in bodies)
  --element=poison,fire   elements                             --variant=root,toxic-wasteland   element variants
  --carrier=gunner/spec/rapid   element carriers               --formation=flood,dense-swarm    formations
  --rows=forms,elements   formation rows

Variations (owner's brief 8.4; every combination is run and averaged per seed):
  --lane=${LANE_SHAPES.join(',')}    --density=1,4,16 (threat of one tower's share of a wave, times)
  --spacing=${SPACINGS.join(',')}    --placement=${PLACEMENTS.join(',')}    --speed=1,1.5    --sizing=${SIZINGS.join('|')}

Examples:
  bun scripts/balance.ts matrix tower-enemy --quick
  bun scripts/balance.ts matrix tower-enemy --gun=railgun --level=20 --enemy=bulwark,swarm --seeds=5
  bun scripts/balance.ts matrix element-enemy --quick --element=corrosion
  bun scripts/balance.ts matrix formation --quick --formation=flood,dense-swarm,carriers
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    const type = (flags.type ?? positional[0]) as MatrixType | undefined;
    if (!type || !TYPES.includes(type)) throw new ArgError(`name a matrix: ${TYPES.join(', ')}`);
    if (positional.length > 1 || (flags.type && positional.length)) throw new ArgError('name exactly one matrix');
    const jobs = flags.jobs ?? 2;
    if (jobs < 1) throw new ArgError('--jobs: at least 1');
    const seeds = flags.seed !== undefined || flags.seeds ? seedsOf(flags.seed, flags.seeds, 1) : undefined;
    const configId = flags.config ?? 'production';
    const config = configId === 'production' ? null : loadConfig(configId);
    const lanes = flags.lane as LaneShape[] | undefined;
    for (const l of lanes ?? []) if (!LANE_SHAPES.includes(l)) throw new ArgError(`--lane: ${l} is not one of ${LANE_SHAPES.join(', ')}`);
    const nums = (name: string, xs: string[] | undefined) => xs?.map((x) => { const v = Number(x); if (!Number.isFinite(v) || v <= 0) throw new ArgError(`--${name}: '${x}' is not a positive number`); return v; });
    for (const s of flags.spacing ?? []) if (!(SPACINGS as readonly string[]).includes(s)) throw new ArgError(`--spacing: ${s} (${SPACINGS.join(', ')})`);
    for (const s of flags.placement ?? []) if (!(PLACEMENTS as readonly string[]).includes(s)) throw new ArgError(`--placement: ${s} (${PLACEMENTS.join(', ')})`);
    if (flags.sizing && !(SIZINGS as readonly string[]).includes(flags.sizing)) throw new ArgError(`--sizing: ${flags.sizing} (${SIZINGS.join(', ')})`);
    for (const g of flags.gun ?? []) if (!(WEAPON_IDS as readonly string[]).includes(g)) throw new ArgError(`--gun: ${g} (${WEAPON_IDS.join(', ')})`);
    for (const e of flags.element ?? []) if (!(ELEMENT_IDS as readonly string[]).includes(e)) throw new ArgError(`--element: ${e} (${ELEMENT_IDS.join(', ')})`);
    const common = {
      quick: !!flags.quick, seeds, config: configId, lanes, densities: nums('density', flags.density), speeds: nums('speed', flags.speed),
      spacings: flags.spacing as ('stream' | 'packs')[] | undefined, placements: flags.placement as ('best' | 'half')[] | undefined,
      sizing: flags.sizing as 'threat' | 'health' | undefined, command: `bun scripts/balance.ts matrix ${args.join(' ')}`.trim(),
    };

    let plan: MatrixPlan<unknown>;
    let assemble: (samples: RunSample[], o: AssembleOptions) => BenchmarkResult;
    if (type === 'tower-enemy') {
      const p = planTowerEnemy({ ...common, guns: flags.gun as WeaponId[] | undefined, levels: flags.level, kinds: flags.kind as ('plain' | 'form')[] | undefined, enemies: flags.enemy, offspring: !!flags.offspring });
      plan = p; assemble = (s, o) => assembleTowerEnemy(p, s, o);
    } else if (type === 'element-enemy') {
      if (flags.level && flags.level.length !== 1) throw new ArgError('--level: element-enemy takes one level');
      const p = planElementEnemy({ ...common, carriers: flags.carrier, elements: flags.element as ElementId[] | undefined, variants: flags.variant, enemies: flags.enemy, level: flags.level?.[0] });
      plan = p; assemble = (s, o) => assembleElementEnemy(p, s, o);
    } else {
      const p = planFormation({ ...common, guns: flags.gun as WeaponId[] | undefined, levels: flags.level, formations: flags.formation, rows: flags.rows as ('forms' | 'elements')[] | undefined, elements: flags.element as ElementId[] | undefined });
      plan = p; assemble = (s, o) => assembleFormation(p, s, o);
    }
    if (flags.plan) {
      console.log(`${plan.kind} ${plan.id}: ${plan.cells.length} cells, ${plan.runs.length} runs (${plan.seeds.length} seed(s) x ${plan.runs.length / Math.max(1, plan.cells.length * plan.seeds.length)} variation(s) a cell)`);
      return 0;
    }

    const scenarioFile = scenarioFileOf(plan.kind, plan.id);
    const unique = new Map<string, BalanceScenario>();
    for (const r of plan.runs) if (!unique.has(r.scenario.id)) unique.set(r.scenario.id, r.scenario);
    writeJson(`${DIRS.out}/${BENCH_DIR}/${plan.kind}/${plan.id}.scenarios.json`, [...unique.values()], true);

    const useCache = !flags.fresh && (flags.cache || plan.runs.length <= CACHE_LIMIT);
    const samples: RunSample[] = new Array(plan.runs.length);
    const t0 = performance.now();
    const sum = await runBatch(plan.runs.map((r) => ({ scenario: r.scenario, seed: r.seed, config })), {
      jobs, detail: plan.detail, cache: useCache, nice: !!flags.nice, progress: true,
      onResult: (r, _job, i) => { samples[i] = sampleOf(r); },
    });
    if (sum.failed.length) {
      for (const f of sum.failed.slice(0, 10)) console.error(`${f.scenario} seed ${f.seed}: ${f.error}`);
      console.error(`${sum.failed.length} of ${plan.runs.length} runs failed`);
      return 1;
    }
    const engine = engineHash();
    const cHash = configHash(config ?? productionConfig());
    const bench: BenchmarkResult = { ...assemble(samples, { engine, configHash: cHash, scenarioFile, ...(config ? { configVersion: config.version } : {}) }), meta: { ms: Math.round(performance.now() - t0), jobs, cached: sum.cached } };
    const out = flags.out ? userPath(flags.out) : `${DIRS.out}/${BENCH_DIR}/${plan.kind}/${plan.id}.json`;
    writeJson(out, bench);
    if (flags.json) { console.log(JSON.stringify(bench, null, 2)); return 0; }
    const text = type === 'tower-enemy' ? towerEnemyText(bench) : type === 'element-enemy' ? `${gradeText(bench)}\n${addedText(bench)}` : gradeText(bench);
    console.log(text);
    console.log(`\n${bench.summary}`);
    console.log(`\n${plan.runs.length} runs (${sum.cached} from the cache) in ${Math.round((performance.now() - t0) / 100) / 10} s with ${jobs} job(s); benchmark ${bench.hash}`);
    console.log(`written: ${fromRoot(out)} (scenarios: ${scenarioFile})`);
    return 0;
  },
};
