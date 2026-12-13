// `balance stress`: the stress and performance benchmark (owner: REGRESS; concept/docs/balance/REGRESS.md).
// The extreme scenarios of balance/scenarios/stress run one after the other IN THIS PROCESS (timings must come from
// one process and one load), each after a calibration scenario; counted figures (ticks, peaks, dropped effects by
// reason, the end state) are compared like the regression's, timings as ratios to the calibration. Baselines in
// balance/baselines/stress/<id>.json, changed only with --update --reason.
import { cpus, loadavg, platform } from 'node:os';
import { join } from 'node:path';
import { configHash, productionConfig } from '../config/apply';
import { ArgError, parseArgs } from '../io/args';
import { loadConfig } from '../io/configs';
import { engineHash } from '../io/engine';
import { writeJson } from '../io/json';
import { DIRS, fromRoot, userPath } from '../io/paths';
import { loadSequences } from '../io/sequences';
import { table } from '../io/table';
import { runScenario } from '../run/run';
import type { BalanceCommand, RunConfig, RunResult } from '../run/types';
import { makeBaseline, summarise } from '../regress/compare';
import { stressBenchmark } from '../regress/bench';
import { compareStress, machineSentence, median, perfFigures, perfOf, stressEntry, type TimedRun } from '../regress/stress';
import { STRESS, STRESS_CALIBRATION } from '../regress/suite';
import type { Baseline, MachineNote, ScenarioCompare, StressPerf, SuiteEntry } from '../regress/types';
import { engineLine, loadBaseline, loadTolerances, pickEntries, rowsTable, rowsWhy, saveBaseline, scenarioIndex } from './regress';

const SPEC = {
  quick: 'boolean', only: 'list', update: 'boolean', reason: 'string', repeats: 'integer', calibrate: 'integer', config: 'string',
  json: 'boolean', out: 'string', ci: 'boolean', summary: 'string', dir: 'string', all: 'boolean', jobs: 'integer', seeds: 'numbers',
} as const;

const CALIBRATION_ENTRY: SuiteEntry = { scenario: STRESS_CALIBRATION, section: 'stress', covers: 'the calibration', noDrops: true, quick: true };

/** The machine and how busy it is right now. */
export function machineNote(): MachineNote {
  const c = cpus();
  const load = loadavg()[0];
  return {
    cpus: c.length, model: (c[0]?.model ?? 'unknown').replace(/\s+/g, ' ').trim(), platform: `${platform()}`,
    runtime: typeof Bun !== 'undefined' ? `Bun ${Bun.version}` : `Node ${process.version}`,
    loadPerCore: c.length && Number.isFinite(load) && load > 0 ? Math.round((load / c.length) * 100) / 100 : null,
    note: '',
  };
}

const MB = 1024 * 1024;
const heap = () => process.memoryUsage().heapUsed / MB;
const gc = () => { if (typeof Bun !== 'undefined') Bun.gc(true); };

/** One timed run in this process: full telemetry (peaks of statuses need it), the heap sampled once a second of
 *  fight time. Goes through runScenario like every other run. */
export function timedRun(s: Parameters<typeof runScenario>[0], seed: number, config: RunConfig | null, engine: string, sequences: Readonly<Record<string, unknown>>): TimedRun {
  gc();
  const before = heap();
  let peak = before;
  const result = runScenario(s, { seed, config, detail: 'full', engine, sequences, everyTicks: 60, observe: () => { const h = heap(); if (h > peak) peak = h; } });
  const after = heap();
  return { result, heapPeakMb: Math.round(Math.max(peak, after) * 10) / 10, heapGrowthMb: Math.round((after - before) * 10) / 10 };
}

export const command: BalanceCommand = {
  name: 'stress',
  summary: 'Stress and performance: extreme scenarios, their peaks, dropped effects and timings against baselines.',
  usage: `bun scripts/balance.ts stress [options]

Runs the extreme scenarios of balance/scenarios/stress (a swarm at the cap of 450, late waves filling the board,
overlapping zones, chain reactions, many deaths at once, support enemies, overlapping Gravity fields, elite
formations, late bosses, a long full game) one after the other in this process, with full telemetry, and compares
them with their baselines (balance/baselines/stress/<id>.json):

  counted figures   ticks, peaks (enemies, projectiles, fields, zones, statuses, actions a tick, queues), dropped
                    effects by reason, the outcome, the end state's hash: as the regression does
  timings           ms a tick and the worst tick, as RATIOS to the calibration scenario (st-calibration) run in
                    the same process just before: comparable between machines, only a slowdown counts, generous
                    limits (warn at twice as slow, fail at four times as slow; the worst tick only warns); raw milliseconds and the heap are shown

Prints the table of the scenarios and of every check that did not pass, and the machine's load; exit code 1 only
on a failure. Writes the BenchmarkResult (kind regress.stress) to balance/out/bench/regress.stress/<id>.json.

  --quick             the calibration and four scenarios, each once (under a minute)
  --only=id[,id]      only these stress scenarios (the calibration always runs)
  --repeats=N         runs of each scenario, the median timing counts (default 3; --quick 1)
  --calibrate=N       runs of the calibration at the start (default 5; --quick 3); it also runs once before
                      every scenario, and two untimed runs warm the engine up first
  --config=id         under a configuration (counted figures are then expected to differ)
  --all               print every compared figure
  --json, --out=file.json, --ci [--summary=file], --dir=folder   as regress
  --update --reason="why" [--only=..]   rewrite the stress baselines (recorded in their history)
  --jobs              accepted for symmetry and ignored: timings need one process

Examples:
  nice -n 15 bun scripts/balance.ts stress --quick
  nice -n 15 bun scripts/balance.ts stress
  nice -n 15 bun scripts/balance.ts stress --update --reason="regenerated after the engine round"
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length) throw new ArgError(`no positional arguments (got ${positional.join(' ')})`);
    if (flags.update && !flags.reason?.trim()) throw new ArgError('--update needs --reason="why the baselines change"');
    if (!flags.update && flags.reason) throw new ArgError('--reason goes with --update');
    if (flags.seeds) throw new ArgError('stress runs seed 1 of each scenario (its baseline\'s): --seeds is not taken');
    const config: RunConfig | null = flags.config && flags.config !== 'production' ? loadConfig(flags.config) : null;
    if (flags.update && config) throw new ArgError('baselines are made with the game\'s own numbers: --update takes no --config');
    const dir = flags.dir ? userPath(flags.dir) : DIRS.baselines;
    const quiet = !!flags.ci;
    const say = (s: string) => { if (!quiet) console.log(s); };
    const quick = !!flags.quick;
    const repeats = flags.repeats ?? (quick ? 1 : 3);
    const calRepeats = flags.calibrate ?? (quick ? 3 : 5);
    if (repeats < 1 || calRepeats < 1) throw new ArgError('--repeats and --calibrate are at least 1');
    const entries = pickEntries({ only: flags.only, quick }, STRESS);
    const scen = scenarioIndex();
    for (const e of [CALIBRATION_ENTRY, ...entries]) if (!scen.has(e.scenario)) throw new Error(`no stored scenario '${e.scenario}' (balance/scenarios/stress)`);
    const engine = engineHash();
    const sequences = loadSequences();
    const tolerances = loadTolerances(dir);
    const machine = machineNote();
    const t0 = performance.now();
    say(`stress: ${entries.length} scenarios and the calibration, ${repeats} run(s) each, ${calRepeats} of the calibration; ${machineSentence(machine)}`);

    // the calibration, then every scenario, all in this process
    // two untimed runs warm the engine up (the first runs of a process are slower while the code compiles); then
    // the calibration runs once before every scenario as well as --calibrate times at the start, so that a load
    // that changes during the run shows in the calibration too; its median is the reference
    const cal = scen.get(STRESS_CALIBRATION)!;
    for (let i = 0; i < 2; i++) timedRun(cal, 1, config, engine, sequences);
    const calRuns: TimedRun[] = [];
    for (let i = 0; i < calRepeats; i++) calRuns.push(timedRun(cal, 1, config, engine, sequences));
    const runs = new Map<string, TimedRun[]>([[STRESS_CALIBRATION, calRuns]]);
    for (const e of entries) {
      calRuns.push(timedRun(cal, 1, config, engine, sequences));
      const list: TimedRun[] = [];
      for (let i = 0; i < repeats; i++) list.push(timedRun(scen.get(e.scenario)!, 1, config, engine, sequences));
      runs.set(e.scenario, list);
      say(`  ${e.scenario}: ${list[0].result.outcome.ticks} ticks, ${median(list.map((r) => r.result.telemetry!.performance.msPerTick)).toFixed(4)} ms a tick`);
    }
    const calMs = median(calRuns.map((r) => r.result.telemetry!.performance.msPerTick));
    const calibration: StressPerf['calibration'] = { scenario: STRESS_CALIBRATION, msPerTick: Math.round(calMs * 1e6) / 1e6, repeats: calRuns.length };
    const ms = performance.now() - t0;
    const loadAfter = loadavg()[0] / Math.max(1, machine.cpus);
    machine.note = `load ${loadAfter.toFixed(2)} per core at the end; ${(ms / 1000).toFixed(1)} s in all`;
    const all = [CALIBRATION_ENTRY, ...entries];
    const perfs = new Map<string, StressPerf>(all.map((e) => [e.scenario, perfOf(runs.get(e.scenario)!, calibration, machine)]));

    if (flags.update) {
      const at = new Date().toISOString();
      const failed: string[] = [];
      for (const e of all) {
        const rs = runs.get(e.scenario)!;
        const prev = loadBaseline(dir, 'stress', e.scenario);
        try {
          const perf = perfs.get(e.scenario)!;
          const b = makeBaseline(stressEntry(e, [rs[0].result], null), [rs[0].result], { at, reason: flags.reason!, previous: prev, kind: 'stress', perf, perfFigures: [perfFigures(perf)] });
          const p = saveBaseline(dir, b);
          say(`updated ${fromRoot(p)}: ${prev ? (prev.seeds[0]?.stateHash === b.seeds[0].stateHash ? 'same end state' : 'end state CHANGED') : 'new'}; ratio ${perf.ratio} (was ${prev?.perf?.ratio ?? 'none'})`);
        } catch (err) { failed.push(`${e.scenario}: ${(err as Error).message}`); }
      }
      say(`${all.length - failed.length} stress baseline(s) written, reason: ${flags.reason}`);
      for (const f of failed) console.error(`NOT updated: ${f}`);
      return failed.length ? 1 : 0;
    }

    const compares: ScenarioCompare[] = [];
    const baselines: Baseline[] = [];
    for (const e of all) {
      const b = loadBaseline(dir, 'stress', e.scenario);
      if (b) baselines.push(b);
      compares.push(compareStress(e, b, runs.get(e.scenario)!, perfs.get(e.scenario)!, { tolerances }));
    }
    const results: RunResult[] = all.map((e) => runs.get(e.scenario)![0].result);
    const cfg = { id: config?.id ?? 'production', hash: configHash(config ?? productionConfig()) };
    const summary = summarise('regress.stress', compares, [], { engine, baselineEngines: baselines.map((b) => b.engine), config: cfg, runs: [...runs.values()].reduce((a, l) => a + l.length, 0) });
    const id = `${flags.only ? 'only' : quick ? 'quick' : 'full'}-${cfg.id}`;
    const bench = stressBenchmark(compares, perfs, summary, results, { id, command: `bun scripts/balance.ts stress ${args.join(' ')}`.trim(), engine, config: cfg, seeds: [1], ms, machine: machineSentence(machine) });
    const benchFile = flags.out ? userPath(flags.out) : join(DIRS.out, 'bench', 'regress.stress', `${id}.json`);
    writeJson(benchFile, bench);
    if (flags.ci) {
      const file = flags.summary ? userPath(flags.summary) : join(DIRS.out, 'regress', 'stress-summary.json');
      writeJson(file, { ...summary, machine, seconds: Math.round(ms / 100) / 10, benchmark: fromRoot(benchFile) });
      console.log(`stress ${summary.status.toUpperCase()}: ${summary.counts.scenarios} scenarios, ${summary.counts.pass} pass, ${summary.counts.warn} warn, ${summary.counts.fail} fail; summary in ${fromRoot(file)}`);
      return summary.status === 'fail' ? 1 : 0;
    }
    if (flags.json) { console.log(JSON.stringify(summary, null, 2)); return summary.status === 'fail' ? 1 : 0; }

    const lines: string[] = ['', engineLine(engine, baselines), `calibration ${STRESS_CALIBRATION}: ${calibration.msPerTick.toFixed(4)} ms a tick (median of ${calibration.repeats} runs, after two to warm up); ${machine.note}`, ''];
    lines.push(table(['scenario', 'status', 'ticks', 'peak enemies', 'peak proj.', 'peak zones', 'peak statuses', 'peak actions', 'dropped', 'ms a tick', 'worst ms', 'x calib.', 'worst x', 'heap MB'],
      all.map((e) => {
        const r = runs.get(e.scenario)![0].result, p = r.telemetry!.performance, f = perfs.get(e.scenario)!;
        return [e.scenario, compares.find((c) => c.scenario === e.scenario)!.status.toUpperCase(), p.ticks, p.peakEnemies, p.peakProjectiles, p.peakElementZones, p.peakStatuses, p.peakQueue, r.outcome.dropped,
          Number(f.msPerTick.toFixed(4)), Number(f.maxTickMs.toFixed(2)), Number(f.ratio.toFixed(2)), Number(f.worstRatio.toFixed(1)), f.heapPeakMb];
      })));
    const drops = all.map((e) => [e.scenario, Object.entries(runs.get(e.scenario)![0].result.telemetry!.damage.lost.dropped).map(([k, v]) => `${k} ${v}`).join(', ')] as const).filter(([, d]) => d);
    if (drops.length) { lines.push('', 'dropped effects by reason (the limits at work, counted by the engine):'); lines.push(...drops.map(([s, d]) => `  ${s}: ${d}`)); }
    const rows = compares.flatMap((c) => c.rows);
    const shown = flags.all ? rows.filter((r) => r.class !== 'exact' || r.verdict !== 'pass') : rows.filter((r) => r.verdict === 'fail' || r.verdict === 'warn');
    lines.push('');
    lines.push(shown.length ? rowsTable(shown) : `every one of ${rows.length} checks passed or is shown only (raw milliseconds, the heap)`);
    const why = rowsWhy(rows);
    if (why.length) lines.push('', 'why:', ...why.slice(0, 40));
    const notes = [...new Set(compares.flatMap((c) => c.notes))];
    if (notes.length) lines.push('', 'notes:', ...notes.map((n) => `  ${n}`));
    lines.push('', `result: ${summary.status.toUpperCase()} (${summary.counts.pass} pass, ${summary.counts.warn} warn, ${summary.counts.fail} fail) in ${(ms / 1000).toFixed(1)} s`, `benchmark: ${fromRoot(benchFile)}`);
    console.log(lines.join('\n'));
    return summary.status === 'fail' ? 1 : 0;
  },
};
