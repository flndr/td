// `balance invest`: comparisons at equal investment (owner: INVEST; concept/docs/balance/INVEST.md). Subcommands
// equal, forms, keystones, marginal, search; each runs its scenarios through RUNNER's runBatch (workers, cache), writes
// its BenchmarkResult to balance/out/bench/<kind>/<id>.json (and the scenarios behind it to <id>.scenarios.json, for
// the reproduction commands) and prints its tables.
import { ELEMENT_IDS, WEAPON_IDS, type ElementId, type WeaponId } from '../../contract';
import { investEqual, investForms, investKeystones, investMarginal, investSearch, type CommonOptions, type Runner } from '../bench/invest';
import { scenariosFile } from '../bench/invest/common';
import type { BenchCell, BenchmarkResult, BenchValue } from '../bench/types';
import { ArgError, parseArgs } from '../io/args';
import { runBatch } from '../io/batch';
import { loadConfig } from '../io/configs';
import { writeJson } from '../io/json';
import { fromRoot, ROOT, userPath } from '../io/paths';
import { fmt, table } from '../io/table';
import type { BalanceCommand } from '../run/types';

const SPEC = {
  seeds: 'numbers', jobs: 'integer', config: 'string', out: 'string', json: 'boolean', quick: 'boolean', fresh: 'boolean', nice: 'boolean',
  gun: 'list', form: 'list', element: 'list', level: 'integer', budget: 'integer', wave: 'numbers', family: 'list', situations: 'list',
  carriers: 'list', probes: 'list', synergies: 'integer', samples: 'integer', climbs: 'integer', steps: 'integer', neighbours: 'integer',
  kind: 'list', exhaustive: 'string', tolerance: 'number', 'level40': 'boolean', rows: 'integer',
} as const;

const SUBS = ['equal', 'forms', 'keystones', 'marginal', 'search'] as const;

const usage = `bun scripts/balance.ts invest <equal | forms | keystones | marginal | search> [options]

Comparisons at equal investment, measured in the game's fight. Each subcommand writes one benchmark result to
balance/out/bench/invest.<sub>/<id>.json (the scenarios behind it to <id>.scenarios.json, which the reproduction
commands in the result run) and prints its tables. Every column says whether it is measured, derived, a target or a
hypothesis (in the JSON); investment dimensions (gold, experience, points, pads) are never merged.

  equal       alternative defences under the same budget: many plain towers or few trained ones, spread or
              concentrated experience, one lane or four, the form early or late, an element or a further tower
  forms       the 18 forms and each plain gun at the same level and points, in their intended and other
              situations; second weapons and synergies on a sample
  keystones   the 24 element keystones at 7 element points (level 26) against the element's root alone and no
              element; per element point; on several carriers; strictly dominated branches; level 40 (full)
  marginal    the value each lane step, form, upgrade rank and element step adds for what it costs
  search      representative, pairwise, seeded random builds and a seeded hill climb; the dominance front

Common options:
  --quick             the small setting (under a minute on this machine): fewer situations, a sample of the space
  --seeds=N | a,b | a..b   seeds of every arm (default 1..3; search --quick 1..2); --seeds=5 means 1 to 5
  --jobs=N            worker processes (default 2)
  --config=id         a configuration of balance/configs (default production)
  --out=file.json     write the result there instead of balance/out/bench/<kind>/<id>.json
  --json              print the result as JSON instead of the tables
  --fresh             do not use the result cache (balance/.cache)
  --nice              run the workers under nice -n 10
  --rows=N            print at most N rows of each table (default all)
  --situations=a,b    situations (crowd, column, armour, shield, fast, heal, spawn, boss, mixed, waves)

Filters:
  equal:      --gun=gunner --form=rapid --element=poison --wave=10,25,40 --budget=2000 --family=gold,experience,lanes,timing
  forms:      --gun=a,b --level=20 --synergies=N (0: none)
  keystones:  --element=a,b --carriers=gunner/spec/rapid,cannon/spec/cluster --probes=column,armour --level40 --tolerance=0.02
  marginal:   --gun=a,b --form=a,b --element=a,b --kind=lanes,upgrades,element
  search:     --gun=a,b --level=26 --samples=N --climbs=N --steps=N --neighbours=N --exhaustive=<gun> --tolerance=0.02

Examples:
  bun scripts/balance.ts invest forms --quick
  bun scripts/balance.ts invest keystones --quick --element=void
  bun scripts/balance.ts invest equal --gun=cannon --form=cluster --wave=25
  nice -n 15 bun scripts/balance.ts invest search --jobs=2
`;

export const command: BalanceCommand = {
  name: 'invest',
  summary: 'Equal-investment benchmarks: equal budgets, the 18 forms, the 24 keystones, marginal steps, build search.',
  usage,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    const sub = positional[0] as (typeof SUBS)[number];
    if (!sub || !SUBS.includes(sub)) throw new ArgError(`name one of ${SUBS.join(', ')}`);
    if (positional.length > 1) throw new ArgError(`unexpected '${positional[1]}'`);
    const guns = checkList(flags.gun, WEAPON_IDS, 'gun') as WeaponId[] | undefined;
    const elements = checkList(flags.element, ELEMENT_IDS, 'element') as ElementId[] | undefined;
    const config = flags.config && flags.config !== 'production' ? loadConfig(flags.config) : null;
    const seeds = flags.seeds ? (flags.seeds.length === 1 ? Array.from({ length: flags.seeds[0] }, (_, i) => i + 1) : flags.seeds) : undefined;
    const jobs = flags.jobs ?? 2;
    let cached = 0;
    const runner: Runner = async (plan, detail) => {
      const sum = await runBatch(plan, { jobs, detail, cache: !flags.fresh, nice: flags.nice, collect: true, progress: true });
      cached += sum.cached;
      if (sum.failed.length) throw new Error(`${sum.failed.length} run(s) failed; the first: ${sum.failed[0].scenario} seed ${sum.failed[0].seed}: ${sum.failed[0].error}`);
      return sum.results!;
    };
    const common: CommonOptions = { seeds, config, quick: flags.quick, command: `bun scripts/balance.ts invest ${args.filter((a) => !/^--(jobs|out|json|fresh|nice|rows)\b/.test(a)).join(' ')}` };
    const t0 = performance.now();
    let r: BenchmarkResult;
    switch (sub) {
      case 'equal':
        if (guns && guns.length > 1) throw new ArgError('equal takes one --gun');
        if (elements && elements.length > 1) throw new ArgError('equal takes one --element');
        r = await investEqual({ ...common, gun: guns?.[0], form: flags.form?.[0], element: elements?.[0], waves: flags.wave, budget: flags.budget, families: flags.family, situations: flags.situations }, runner);
        break;
      case 'forms':
        r = await investForms({ ...common, guns, level: flags.level, situations: flags.situations, synergies: flags.synergies }, runner);
        break;
      case 'keystones':
        r = await investKeystones({ ...common, elements, carriers: flags.carriers, probes: flags.probes ?? flags.situations, level40: flags.level40, tolerance: flags.tolerance }, runner);
        break;
      case 'marginal':
        r = await investMarginal({ ...common, guns, forms: flags.form, elements, kinds: flags.kind as ('lanes' | 'upgrades' | 'element')[] | undefined, situations: flags.situations }, runner);
        break;
      case 'search':
        r = await investSearch({ ...common, guns, level: flags.level, situations: flags.situations, samples: flags.samples, climbs: flags.climbs, steps: flags.steps, neighbours: flags.neighbours, exhaustive: flags.exhaustive as WeaponId | undefined, tolerance: flags.tolerance }, runner);
        break;
    }
    r.meta = { ms: Math.round(performance.now() - t0), jobs, cached };
    const file = flags.out ? userPath(flags.out) : `${ROOT}/balance/out/bench/${r.kind}/${r.id}.json`;
    writeJson(file, r);
    writeJson(`${ROOT}/${scenariosFile(r.kind, r.id)}`, { scenarios: Object.values(r.scenarios ?? {}) });
    if (flags.json) { console.log(JSON.stringify(r, null, 2)); return 0; }
    console.log(printBenchmark(r, flags.rows));
    console.log(`\n${r.runs} runs (${cached} from the cache) in ${fmt(r.meta.ms! / 1000)} s with ${jobs} job(s); result ${r.hash}`);
    console.log(`written: ${fromRoot(file)} and ${scenariosFile(r.kind, r.id)}`);
    return 0;
  },
};

function checkList(v: string[] | undefined, allowed: readonly string[], what: string): string[] | undefined {
  if (!v) return undefined;
  for (const x of v) if (!allowed.includes(x)) throw new ArgError(`--${what}: no ${what} '${x}' (${allowed.join(', ')})`);
  return v;
}

/** Columns too long to print (they are in the JSON). */
const LONG = new Set(['key', 'with', 'towers', 'reproduce', 'scenario']);
const MARK: Record<string, string> = { 'clearly-higher': ' +', 'clearly-lower': ' -', 'no-clear-difference': ' =', 'too-few-samples': ' ?' };

function cellText(v: BenchValue): string | number | null {
  if (v === null || typeof v === 'number' || typeof v === 'string') return v;
  const c = v as BenchCell;
  if (c.value === null) return '';
  const base = typeof c.value === 'number' ? fmt(c.value) : c.value;
  return c.verdict ? `${base}${MARK[c.verdict] ?? ''}` : typeof c.value === 'number' ? c.value : base;
}

/** The tables of a benchmark as text (measured numbers; + clearly higher, - clearly lower, = no clear difference). */
export function printBenchmark(r: BenchmarkResult, maxRows?: number): string {
  const out: string[] = [`${r.title}`, '', r.summary, ''];
  for (const t of r.tables) {
    const cols = t.columns.filter((c) => !LONG.has(c.key) && !c.key.startsWith('rel:'));
    out.push(`## ${t.title}`, '');
    const rows = t.rows.slice(0, maxRows ?? t.rows.length).map((row) => [row.label, ...cols.map((c) => cellText(row.cells[c.key] ?? null))]);
    out.push(table([t.rowLabel, ...cols.map((c) => c.label)], rows));
    if (maxRows !== undefined && t.rows.length > maxRows) out.push(`(${t.rows.length - maxRows} more rows in the JSON)`);
    out.push('');
  }
  out.push('Per-situation relative columns (rel:<situation>) are in the JSON only.');
  out.push('Marks: + clearly higher, - clearly lower, = no clear difference, ? too few seeds (STATS, paired by seed). Shares are threat eliminated over threat introduced.');
  return out.join('\n');
}
