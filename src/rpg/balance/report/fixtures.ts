// HAND-MADE example results (owner: REPORTS): one BenchmarkResult of every kind of the build brief's table and a
// findings report, with made-up numbers, for the reports' tests and for trying the report page before the benchmark
// agents have written real results. Every title starts with "EXAMPLE" and every summary says the numbers are made
// up, so a page built from these can never be mistaken for a measurement. Browser-safe.
import { BENCH_SCHEMA, type BenchCell, type BenchColumn, type BenchmarkResult, type BenchRow, type BenchTable, type BenchView, type Repro } from '../bench/types';
import { createRng } from '../stats';
import { hashOf } from '../run/hash';
import { FINDINGS_SCHEMA, type Finding, type FindingFigure, type FindingsReport } from '../findings/types';

const ENEMIES = ['grunt', 'swarm', 'runner', 'juggernaut', 'bulwark', 'sentinel', 'revenant', 'phantom', 'splitter', 'carrier', 'broodmother', 'medic', 'guardian'];
const GUNS = ['gunner', 'cannon', 'missile', 'arc', 'beam', 'railgun'];
const ELEMENTS = ['fire', 'frost', 'poison', 'electricity', 'gravity', 'corrosion', 'radiation', 'light'];
const GRADES = ['--', '-', '~', '+', '++'];
const ENGINE = 'example0engine00';
const CONFIG = { id: 'production', hash: 'c5697a98322bee1c' };
const MADE_UP = 'EXAMPLE DATA: every number here is made up by hand for the reports\' tests; nothing was simulated.';

const r2 = (v: number) => Math.round(v * 100) / 100;

function result(kind: string, id: string, title: string, tables: BenchTable[], extra: Partial<BenchmarkResult> = {}): BenchmarkResult {
  const seeds = extra.seeds ?? [1, 2, 3, 4, 5];
  const repro: Repro[] = extra.repro ?? [{ scenario: `${id}-1`, scenarioHash: hashOf(id).slice(0, 16), seed: 1, config: CONFIG.id, command: `bun scripts/balance.ts simulate ${id}-1 --seed=1`, resultHash: hashOf(`${id}r`) }];
  const body: Omit<BenchmarkResult, 'hash' | 'meta'> = {
    schema: BENCH_SCHEMA, kind, id, title: `EXAMPLE ${title}`, summary: `${MADE_UP} ${extra.summary ?? ''}`.trim(),
    command: `bun scripts/balance.ts ${kind.split('.')[0]} --type=${kind.split('.')[1]} --quick`, engine: extra.engine ?? ENGINE, config: extra.config ?? CONFIG,
    seeds, runs: extra.runs ?? seeds.length * tables.reduce((a, t) => a + t.rows.length, 0), tables, notes: extra.notes ?? ['Made-up numbers: only the shape is real.'], repro,
  };
  return { ...body, hash: hashOf(body), meta: { ms: (extra.runs ?? 40) * 37, jobs: 2, cached: 0 } };
}

const col = (key: string, label: string, provenance: BenchColumn['provenance'], unit = '', description?: string): BenchColumn => ({ key, label, provenance, unit, ...(description ? { description } : {}) });

/** The guns against enemies: 24 rows (six guns at four levels) by 13 archetypes, ratios against the median of the
 *  comparable builds with an interval, the band, the owner's grade as the target and whether it is met. */
export function exampleTowerEnemy(seed = 1): BenchmarkResult {
  const rng = createRng(seed);
  const rows: BenchRow[] = [];
  for (const g of GUNS) for (const lv of [1, 10, 20, 30]) {
    const cells: Record<string, BenchCell> = {};
    for (const e of ENEMIES) {
      const v = r2(0.35 + rng.next() * 1.9);
      const w = r2(0.05 + rng.next() * 0.2);
      const grade = v >= 1.3 ? '++' : v >= 1.05 ? '+' : v >= 0.9 ? '~' : v >= 0.6 ? '-' : '--';
      const target = GRADES[Math.floor(rng.next() * 5)];
      const cell: BenchCell = { value: v, n: 5, low: r2(v - w), high: r2(v + w), sd: r2(w * 1.2), band: grade, target, meets: Math.abs(GRADES.indexOf(grade) - GRADES.indexOf(target)) <= 1 };
      if (g === 'beam' && e === 'phantom' && lv === 1) { cells[e] = { value: null, note: 'Every run hit the time limit with no kill: no ratio.' }; continue; }
      cells[e] = cell;
    }
    rows.push({ key: `${g}/base@${lv}`, label: `${g[0].toUpperCase()}${g.slice(1)} level ${lv}`, group: g, cells });
  }
  return result('matrix.tower-enemy', 'tower-enemy-quick', 'Guns against enemies', [{
    id: 'relative', title: 'Damage to health per second, relative to the median gun', rowLabel: 'gun', view: 'heatmap',
    description: 'Each gun alone on the straight lane against ten of one archetype of wave 20. A cell is the gun\'s damage per second over the median of the six guns at the same level (1x is the median), with its 95% interval; the target is the owner\'s grade.',
    columns: ENEMIES.map((e) => col(e, e[0].toUpperCase() + e.slice(1), 'derived', 'x', 'ratio of measured damage per second to the median gun')), rows,
  }], { runs: 24 * 13 * 5, summary: 'Six guns at four levels against the thirteen archetypes.' });
}

export function exampleElementEnemy(seed = 2): BenchmarkResult {
  const rng = createRng(seed);
  const rows: BenchRow[] = [];
  for (const el of ELEMENTS) for (const br of ['root', 'branch A', 'branch B']) {
    const cells: Record<string, BenchCell> = {};
    for (const e of ENEMIES) {
      const g = GRADES[Math.floor(rng.next() * 5)];
      const t = GRADES[Math.floor(rng.next() * 5)];
      cells[e] = { value: g, n: 5, target: t, meets: g === t };
    }
    rows.push({ key: `${el}/${br}`, label: `${el} ${br}`, group: el, cells });
  }
  return result('matrix.element-enemy', 'element-enemy-quick', 'Elements against enemies', [{
    id: 'grades', title: 'Measured grade of each element branch against each archetype', rowLabel: 'element', view: 'heatmap',
    description: 'A Gunner at level 20 with the element against ten of one archetype. The cell is the grade of its relative effectiveness; the target is the brief\'s expectation (a hypothesis).',
    columns: ENEMIES.map((e) => col(e, e[0].toUpperCase() + e.slice(1), 'derived', '', 'grade from the measured ratio')), rows,
  }]);
}

function simpleTable(id: string, title: string, rowLabel: string, view: BenchView, columns: BenchColumn[], rows: [string, string, Record<string, BenchCell | number | string | null>, string?][], description = 'Made-up example.'): BenchTable {
  return { id, title, rowLabel, view, description, columns, rows: rows.map(([key, label, cells, group]) => ({ key, label, cells, ...(group ? { group } : {}) })) };
}

const m = (v: number, sd: number, n = 5): BenchCell => ({ value: v, n, sd, low: r2(v - 1.4 * sd), high: r2(v + 1.4 * sd) });

export function exampleResults(): BenchmarkResult[] {
  const out: BenchmarkResult[] = [exampleTowerEnemy(), exampleElementEnemy()];
  out.push(result('matrix.formation', 'formation-quick', 'Towers against formations', [simpleTable('formations', 'Threat eliminated against formations', 'tower', 'table',
    [col('dense', 'Dense swarm', 'measured', '%'), col('spread', 'Spread swarm', 'measured', '%'), col('escort', 'Escorted tank', 'measured', '%')],
    GUNS.map((g, i) => [g, g, { dense: m(60 + i * 6, 4), spread: m(55 + i * 3, 5), escort: m(70 - i * 4, 3) }]))]));
  out.push(result('invest.forms', 'forms-quick', 'The 18 forms', [simpleTable('forms', 'Each form against the plain gun of the same cost', 'form', 'bars',
    [col('ratio', 'Against plain', 'derived', 'x'), col('dps', 'Damage per second', 'measured', 'dps')],
    Array.from({ length: 18 }, (_, i) => [`form-${i}`, `${GUNS[i % 6]} form ${Math.floor(i / 6) + 1}`, { ratio: { ...m(r2(0.8 + (i % 7) * 0.12), 0.06), target: 1.1, meets: 0.8 + (i % 7) * 0.12 >= 1.1 }, dps: m(400 + i * 20, 15) }, GUNS[i % 6]] as [string, string, Record<string, BenchCell>, string]))]));
  out.push(result('invest.keystones', 'keystones-quick', 'The 24 element keystones', [simpleTable('keystones', 'Keystones in their intended scenario and in an unrelated one', 'keystone', 'table',
    [col('intended', 'Intended', 'derived', 'x'), col('unrelated', 'Unrelated', 'derived', 'x'), col('perPoint', 'Per point', 'derived', 'x'), col('brief', 'Brief\'s expectation', 'hypothesis', 'x')],
    Array.from({ length: 24 }, (_, i) => [`ks-${i}`, `${ELEMENTS[i % 8]} keystone ${Math.floor(i / 8) + 1}`, { intended: m(r2(1 + (i % 5) * 0.15), 0.05), unrelated: m(r2(0.8 + (i % 4) * 0.1), 0.05), perPoint: r2(0.05 + (i % 3) * 0.01), brief: 1.3 }, ELEMENTS[i % 8]] as [string, string, Record<string, BenchCell | number>, string]))]));
  out.push(result('invest.equal', 'equal-quick', 'Many cheap towers against few trained ones', [simpleTable('equal', 'Threat eliminated at 1500 gold', 'defence', 'bars',
    [col('threat', 'Threat eliminated', 'measured', 'threat'), col('gold', 'Gold spent', 'measured', 'gold')],
    [['wide', 'Four towers', { threat: m(31, 2), gold: 1500 }], ['tall', 'One trained tower', { threat: m(27, 3), gold: 1500 }], ['mid', 'Two towers', { threat: m(30, 2), gold: 1500 }]])]));
  out.push(result('invest.marginal', 'marginal-quick', 'Marginal value of each upgrade step', [simpleTable('steps', 'Added damage per added gold, level by level', 'level', 'curve',
    [col('gunner', 'Gunner', 'measured', 'dmg/gold'), col('cannon', 'Cannon', 'measured', 'dmg/gold')],
    Array.from({ length: 12 }, (_, i) => [`l${i * 3 + 1}`, String(i * 3 + 1), { gunner: m(r2(4 - i * 0.25), 0.2), cannon: m(r2(3.5 - i * 0.18), 0.25) }]))]));
  out.push(result('invest.search', 'search-quick', 'Builds that beat others everywhere', [simpleTable('front', 'Builds no other build beats in every scenario', 'build', 'table',
    [col('beats', 'Builds it beats', 'measured'), col('scenarios', 'Scenarios', 'measured')],
    [['b1', 'railgun/spec/hypervelocity', { beats: 7, scenarios: 6 }], ['b2', 'cannon/spec/heavy/el:fire', { beats: 4, scenarios: 6 }]])]));
  out.push(result('support.counterfactual', 'counterfactual-quick', 'What support towers add', [simpleTable('with-without', 'Threat eliminated by the defence with and without the effect', 'support', 'bars',
    [col('added', 'Added', 'derived', 'threat'), col('with', 'With', 'measured', 'threat'), col('without', 'Without', 'measured', 'threat')],
    ELEMENTS.slice(0, 4).map((e, i) => [e, `${e} support`, { added: { ...m(r2(2 + i * 1.5), 0.6), verdict: i ? 'clearly-higher' : 'no-clear-difference' }, with: m(40 + i, 2), without: m(38 - i, 2) }]))]));
  out.push(result('support.opportunity', 'opportunity-quick', 'The same pads given to a damage tower', [simpleTable('opp', 'Support tower against a second damage tower on the same pad', 'support', 'table',
    [col('support', 'With the support', 'measured', 'threat'), col('damage', 'With a damage tower', 'measured', 'threat'), col('diff', 'Difference', 'derived', 'threat')],
    ELEMENTS.slice(0, 4).map((e, i) => [e, e, { support: m(40 + i, 2), damage: m(41, 2), diff: { value: i - 1, verdict: 'no-clear-difference' } }]))]));
  out.push(result('support.synergy', 'synergy-quick', 'Interaction values of pairs', [simpleTable('pairs', 'Interaction value of element pairs (threat eliminated)', 'pair', 'heatmap',
    ELEMENTS.slice(0, 5).map((e) => col(e, e, 'derived', 'threat')),
    ELEMENTS.slice(0, 5).map((a, i) => [a, a, Object.fromEntries(ELEMENTS.slice(0, 5).map((b, j) => [b, i === j ? null : { ...m(r2(((i * 7 + j * 3) % 9) - 3), 0.8), verdict: ((i * 7 + j * 3) % 9) - 3 > 1 ? 'synergy' : 'no clear interaction' }]))]))]));
  out.push(result('progress.waves', 'waves-quick', 'Wave difficulty curve', [simpleTable('curve', 'Gate lost per wave against three defences', 'wave', 'curve',
    [col('light', 'Light defence', 'measured', 'gate'), col('medium', 'Medium defence', 'measured', 'gate'), col('heavy', 'Heavy defence', 'measured', 'gate'), col('hope', 'Intended rhythm', 'hypothesis', 'gate')],
    Array.from({ length: 30 }, (_, i) => [`w${i + 1}`, String(i + 1), { light: m(r2(2 + i * 1.1 + (i % 10 === 9 ? 8 : 0)), 1.5), medium: m(r2(1 + i * 0.6 + (i % 10 === 9 ? 5 : 0)), 1), heavy: m(r2(i * 0.25), 0.6), hope: r2(1 + i * 0.7) }]))]));
  out.push(result('progress.game', 'game-quick', 'Full games by policy', [simpleTable('policies', 'Waves reached by each policy', 'policy', 'bars',
    [col('waves', 'Waves cleared', 'measured', 'waves'), col('gate', 'Gate left', 'measured', 'gate')],
    ['generalist', 'specialist', 'swarm', 'heavy', 'control', 'synergy', 'economy', 'reference'].map((p, i) => [p, p, { waves: m(18 + ((i * 5) % 11), 1.5), gate: m(40 + i * 3, 6) }]))]));
  out.push(result('progress.threat', 'threat-quick', 'Threat calibration', [simpleTable('threat', 'Threat cost: the game\'s, the brief\'s, and what the measurements suggest', 'enemy', 'table',
    [col('game', 'Game\'s cost', 'game', 'threat', 'the threat the game\'s wave generator buys with (the game\'s own data, not a measurement)'), col('brief', 'Brief 12.1', 'hypothesis', 'threat'), col('measured', 'Suggested by runs', 'derived', 'threat')],
    ENEMIES.map((e, i) => [e, e, { game: [1, 0.3, 2, 3.5, 3.5, 3, 2.3, 2, 2.5, 3, 5, 4, 7.5][i], brief: [1, 0.1, 1.5, 10, 5, 4, 4, 2, 3, 3, 8, 3, 5][i], measured: m(r2(1 + (i % 6) * 0.9), 0.3) }]))]));
  out.push(result('progress.economy', 'economy-quick', 'Gold and unlock waves', [simpleTable('gold', 'Gold in hand at the end of each wave (generalist)', 'wave', 'curve',
    [col('gold', 'Gold in hand', 'measured', 'gold'), col('spent', 'Gold spent', 'measured', 'gold')],
    Array.from({ length: 20 }, (_, i) => [`w${i + 1}`, String(i + 1), { gold: m(100 + i * 40, 20), spent: m(200 + i * 60, 25) }])),
  simpleTable('unlocks', 'Wave at which each unlock was reached', 'unlock', 'table', [col('wave', 'Wave reached', 'measured', 'waves'), col('target', 'Intended', 'target', 'waves')],
    [['second', 'Second weapon (level 8)', { wave: m(6, 0.5), target: 6 }], ['form', 'Form (level 12)', { wave: { ...m(11, 1), target: 9, meets: false }, target: 9 }], ['element', 'Element (level 14)', { wave: m(13, 1), target: 12 }]])]));
  out.push(result('regress.balance', 'regress-quick', 'Regression scenarios against their baselines', [simpleTable('checks', 'Stored baselines against today', 'scenario', 'table',
    [col('baseline', 'Baseline', 'measured', 'threat'), col('now', 'Now', 'measured', 'threat'), col('verdict', 'Verdict', 'derived')],
    [['gunner-vs-grunt', 'gunner-vs-grunt', { baseline: 1, now: 1, verdict: 'pass' }], ['wave-15-vs-defence', 'wave-15-vs-defence', { baseline: 54.2, now: 53.1, verdict: 'warn' }]])]));
  out.push(result('regress.stress', 'stress-quick', 'Stress and performance', [simpleTable('perf', 'Time per tick under load', 'scenario', 'bars',
    [col('msTick', 'Time per tick', 'measured', 'ms'), col('peak', 'Peak enemies', 'measured')],
    [['late-swarm', 'late-game swarm', { msTick: m(0.09, 0.01), peak: 400 }], ['towers40', 'forty towers', { msTick: m(0.05, 0.004), peak: 120 }]])]));
  return out;
}

function finding(id: string, severity: Finding['severity'], side: Finding['side'], rule: string, title: string, seen: string, figures: FindingFigure[], repro: string[], seeds: number[], source: string): Finding {
  return {
    id, key: `${rule}|${source}|${id}`, rule, section: side === 'strong' ? '18.1' : side === 'weak' ? '18.2' : '13', side, title: `EXAMPLE ${title}`, seen: `Made-up example: ${seen}`,
    subject: id.slice(2), scenario: source, baseline: 'the median of comparable builds', figures, config: { id: CONFIG.id, hash: CONFIG.hash, version: null }, engine: ENGINE, seeds,
    severity, severityReason: 'Made up for the reports\' tests.', confidence: { basis: 'interval', level: 0.95, n: 5, text: 'Made up.' }, repro,
    sources: [{ kind: source.split('/')[0], id: source.split('/')[1] ?? '', hash: '', table: 'relative' }],
  };
}

/** A findings report in FINDINGS' shape (src/rpg/balance/findings/types.ts), made up. */
export function exampleFindings(): FindingsReport {
  const findings: Finding[] = [
    finding('F-example00001', 'serious', 'strong', 'strong.across', 'Railgun level 30 above 1.3x the median against 11 of 13 archetypes', 'Railgun level 30 measured above 1.3x the median of the six guns against 11 of 13 archetypes.',
      [{ label: 'archetypes above 1.3x', value: 11, provenance: 'derived' }, { label: 'median ratio', value: 1.42, unit: 'x', provenance: 'derived', low: 1.35, high: 1.5, n: 5 }],
      ['bun scripts/balance.ts simulate tower-enemy-railgun-juggernaut --seeds=5'], [1, 2, 3, 4, 5], 'matrix.tower-enemy/tower-enemy-quick'),
    finding('F-example00002', 'look', 'target', 'target.counter', 'Cannon against Bulwark below the owner\'s grade', 'Cannon level 20 measured 0.97x (grade ~) against Bulwark; the owner\'s table hopes for ++.',
      [{ label: 'measured ratio', value: 0.97, unit: 'x', provenance: 'derived', low: 0.9, high: 1.04, n: 5, band: '~' }, { label: 'owner\'s grade', value: '++', provenance: 'target' }],
      ['bun scripts/balance.ts simulate cannon-vs-bulwark --seeds=3'], [1, 2, 3], 'matrix.tower-enemy/tower-enemy-quick'),
    finding('F-example00003', 'note', 'weak', 'weak.gold-bank', 'Gold piles up after wave 15 for the economy policy', 'The economy policy held over half of its gold unspent from wave 15 to 20.',
      [{ label: 'gold at wave 20', value: 860, unit: 'gold', provenance: 'measured' }], ['bun scripts/balance.ts simulate game-economy --seed=4'], [4], 'progress.economy/economy-quick'),
    finding('F-example00004', 'note', 'fact', 'limit.outside', 'Combined vulnerability cap: the game +100%, the brief +50%', 'The game\'s limit is +100% against the brief\'s starting value of +50%.',
      [{ label: 'the brief', value: '+50%', provenance: 'hypothesis' }], ['bun scripts/balance.ts config targets'], [], 'targets/targets'),
  ];
  return {
    schema: FINDINGS_SCHEMA, inputs: [], thresholds: { hash: 'example', values: {} },
    rulesRan: [{ rule: 'strong.across', title: 'Strong across unrelated archetypes', section: '18.1', side: 'strong', inputs: ['matrix.tower-enemy/tower-enemy-quick'], checked: 312, fired: 1, luck: { level: 0.99, expected: 3.1, text: '312 comparisons at 99%: about 3.1 flags would come from luck alone if nothing were there.' } }],
    rulesSkipped: [{ rule: 'strong.boss', title: 'Bosses made trivial', section: '18.1', needs: ['progress.waves'], reason: 'no boss wave in the input' }],
    findings, counts: { serious: 1, look: 1, note: 2 }, hash: 'example0findings',
  };
}
