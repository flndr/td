// FINDINGS (concept/docs/balance/FINDINGS.md): every rule fires on a hand-made case and stays silent on its near
// miss; noise does not fire; ids are stable; a later report says new, still there, gone. Hand-made results only:
// no fight is run here.
import { describe, expect, test } from 'bun:test';
import { BENCH_SCHEMA, type BenchCell, type BenchColumn, type BenchRow, type BenchTable, type BenchmarkResult } from '../src/rpg/balance/bench/types';
import {
  DEFAULT_THRESHOLDS, RULES, asBenchmark, compareFindings, formatReport, preferFull, runFindings, type Finding, type FindingsOptions, type FindingsReport,
} from '../src/rpg/balance/findings';
import { judge } from '../src/rpg/balance/findings/read';

/* ---------------- builders ---------------- */

let made = 0;
function bench(kind: string, tables: BenchTable[], o: { id?: string; seeds?: number[]; config?: string } = {}): BenchmarkResult {
  const seeds = o.seeds ?? [1, 2, 3, 4, 5, 6, 7, 8];
  return {
    schema: BENCH_SCHEMA, kind, id: o.id ?? `test-${++made}`, title: `hand-made ${kind}`, summary: 'Hand-made for the tests.',
    command: `bun scripts/balance.ts ${kind.replace('.', '-')} --quick`, engine: 'e0', config: { id: o.config ?? 'production', hash: 'c0' },
    seeds, runs: seeds.length, tables, notes: [],
    repro: [{ scenario: 'sc-1', scenarioHash: 'h1', seed: 3, config: 'production', command: 'bun scripts/balance.ts simulate sc-1 --seed=3' }],
    hash: `h-${made}`,
  };
}
const col = (key: string, extra: Partial<BenchColumn> = {}): BenchColumn => ({ key, label: key, provenance: 'derived', ...extra });
const row = (key: string, cells: BenchRow['cells'], extra: Partial<BenchRow> = {}): BenchRow => ({ key, label: key, cells, ...extra });
const table = (id: string, columns: BenchColumn[], rows: BenchRow[], view?: BenchTable['view']): BenchTable => ({ id, title: `table ${id}`, description: '', rowLabel: 'row', columns, rows, ...(view ? { view } : {}) });
/** A cell with an interval of 8 runs. */
const iv = (value: number, low: number, high: number, extra: Partial<BenchCell> = {}): BenchCell => ({ value, low, high, n: 8, repro: [0], ...extra });

function run(results: BenchmarkResult[], o: FindingsOptions = {}): FindingsReport { return runFindings(results, o); }
const of = (r: FindingsReport, rule: string): Finding[] => r.findings.filter((f) => f.rule === rule);

/** The matrix grade table: rows builds, columns enemies, cells with target and meets. */
function grades(rows: BenchRow[], enemies = ['grunt', 'swarm', 'runner', 'juggernaut', 'bulwark']): BenchmarkResult {
  return bench('matrix.tower-enemy', [table('grades', enemies.map((e) => col(e, { unit: 'x', higherIsBetter: true })), rows, 'heatmap')]);
}

/* ---------------- rules ---------------- */

describe('target.counter', () => {
  test('fires below the target, serious two grades down; a near miss is a note; meets is silent', () => {
    const r = run([grades([
      row('cannon/ranks/root@20', { runner: iv(0.5, 0.42, 0.58, { target: '++', meets: false, band: '<-' }) }, { group: 'level 20 plain' }),
      row('gunner/ranks/root@20', { runner: iv(1.2, 1.0, 1.4, { target: '++', meets: false, band: '+' }) }, { group: 'level 20 plain' }),
      row('arc/ranks/root@20', { runner: iv(1.4, 1.35, 1.45, { target: '+', meets: true, band: '++' }) }, { group: 'level 20 plain' }),
    ])]);
    const f = of(r, 'target.counter');
    expect(f.length).toBe(2);
    const cannon = f.find((x) => x.subject.startsWith('cannon'))!;
    expect(cannon.severity).toBe('serious');
    expect(cannon.seen).toContain('measured 50% of the median');
    expect(cannon.figures.some((g) => g.provenance === 'target' && g.value === '++')).toBe(true);
    expect(f.find((x) => x.subject.startsWith('gunner'))!.severity).toBe('note'); // the interval reaches ++
  });
  test('a specialised build is only a note', () => {
    const r = run([grades([row('cannon/spec/heavy@20', { runner: iv(0.5, 0.42, 0.58, { target: '++', meets: false }) }, { group: 'level 20 form' })])]);
    expect(of(r, 'target.counter')[0].severity).toBe('note');
  });
});

describe('strong.weakness-gone', () => {
  test('a plain gun clearly effective where the target is a weakness', () => {
    const r = run([grades([
      row('gunner/ranks/root@20', { bulwark: iv(1.2, 1.0, 1.4, { target: '-', meets: false }) }, { group: 'level 20 plain' }),
      row('arc/ranks/root@20', { bulwark: iv(1.0, 0.8, 1.2, { target: '-', meets: false }) }, { group: 'level 20 plain' }),
    ])]);
    const f = of(r, 'strong.weakness-gone');
    expect(f.map((x) => x.subject)).toEqual(['gunner/ranks/root@20']);
    expect(f[0].severity).toBe('look');
  });
});

describe('strong.unrelated', () => {
  const cells = (n: number) => Object.fromEntries(['swarm', 'runner', 'juggernaut', 'bulwark'].slice(0, n).map((e) => [e, iv(1.6, 1.4, 1.8, { target: '~' })]));
  test('strong against three unrelated enemies fires; two does not', () => {
    expect(of(run([grades([row('beam/ranks/root@20', cells(3))])]), 'strong.unrelated').length).toBe(1);
    expect(of(run([grades([row('beam/ranks/root@20', cells(2))])]), 'strong.unrelated').length).toBe(0);
  });
});

describe('strong.neutral', () => {
  test('above 200% in a neutral column fires; the interval reaching below does not; the intended column never', () => {
    const r1 = run([grades([row('gunner/ranks/root@20', { grunt: iv(2.5, 2.2, 2.8) })])]);
    expect(of(r1, 'strong.neutral').length).toBe(1);
    const r2 = run([grades([row('gunner/ranks/root@20', { grunt: iv(2.5, 1.9, 3.1) })])]);
    expect(of(r2, 'strong.neutral').length).toBe(0);
    const ks = bench('invest.keystones', [table('k', [col('intended', { unit: 'x' })], [row('e:fire/inferno', { intended: iv(2.6, 2.3, 2.9) })])]);
    expect(of(run([ks]), 'strong.neutral').length).toBe(0);
  });
});

describe('strong.across and weak.equal', () => {
  const t = (verdicts: string[], value: number) => bench('invest.forms', [table('forms', ['s1', 's2', 's3', 's4'].map((k) => col(k, { unit: 'x' })),
    [row('cannon/spec/heavy', Object.fromEntries(verdicts.map((v, i) => [`s${i + 1}`, iv(value, value - 0.05, value + 0.05, { verdict: v })])))])]);
  test('clearly above in all four scenarios is serious', () => {
    const f = of(run([t(['clearly-higher', 'clearly-higher', 'clearly-higher', 'clearly-higher'], 1.3)]), 'strong.across');
    expect(f.length).toBe(1);
    expect(f[0].severity).toBe('serious');
  });
  test('two of four is not "most scenarios"', () => {
    expect(of(run([t(['clearly-higher', 'clearly-higher', 'no-clear-difference', 'no-clear-difference'], 1.3)]), 'strong.across').length).toBe(0);
  });
  test('clearly below in three of four fires weak.equal', () => {
    const f = of(run([t(['clearly-lower', 'clearly-lower', 'clearly-lower', 'no-clear-difference'], 0.7)]), 'weak.equal');
    expect(f.length).toBe(1);
    expect(f[0].severity).toBe('look');
  });
});

describe('strong.synergy', () => {
  const syn = (relative: number, verdict = 'synergy', hib = true) => bench('support.synergy', [table('interaction', [
    col('base', { unit: '%', provenance: 'measured', higherIsBetter: hib }), col('interaction', { unit: '%' }), col('relative', { unit: 'x' }),
  ], [row('gravity-missiles/crowd', { base: { value: 15, n: 8, sd: 1 }, interaction: { value: hib ? 40 : -40, low: hib ? 30 : -50, high: hib ? 50 : -30, sd: null, verdict, repro: [0] }, relative: hib ? relative : -relative })])]);
  test('an interaction above the larger part fires; below it does not', () => {
    expect(of(run([syn(1.6)]), 'strong.synergy').length).toBe(1);
    expect(of(run([syn(2.4)]), 'strong.synergy')[0].severity).toBe('serious');
    expect(of(run([syn(0.6)]), 'strong.synergy').length).toBe(0);
  });
  test('lower is better: interference is the good side', () => {
    expect(of(run([syn(1.6, 'interference', false)]), 'strong.synergy').length).toBe(1);
    expect(of(run([syn(1.6, 'synergy', false)]), 'strong.synergy').length).toBe(0);
  });
  test('copies: a later copy gaining clearly more fires', () => {
    const lim = (verdict: string, low: number, high: number) => bench('support.limits', [table('copies', [col('figure'), col('accel2'), col('accel3')],
      [row('frost/fast/threat', { figure: 'threat eliminated (%)', accel2: iv(2, low, high, { verdict }), accel3: iv(0.1, -1, 1.2, { verdict: 'no-clear-difference' }) })], 'curve')]);
    expect(of(run([lim('clearly-higher', 1, 3)]), 'strong.synergy').length).toBe(1);
    expect(of(run([lim('no-clear-difference', -1, 3)]), 'strong.synergy').length).toBe(0);
  });
});

describe('strong.immobile', () => {
  const ctl = (held: number, stuck: number) => bench('support.limits', [table('control', [col('heldShare', { unit: '%' }), col('stuckAtEnd', { unit: 'enemies' })],
    [row('frost/fast/x3', { heldShare: { value: held, n: 8, sd: 1 }, stuckAtEnd: { value: stuck, n: 8 } })])]);
  test('held 95% of the time fires; 85% does not; stuck enemies fire', () => {
    expect(of(run([ctl(95, 0)]), 'strong.immobile').length).toBe(1);
    expect(of(run([ctl(85, 0)]), 'strong.immobile').length).toBe(0);
    expect(of(run([ctl(10, 2)]), 'strong.immobile').length).toBe(1);
  });
});

describe('strong.gold', () => {
  const eco = (shares: number[]) => bench('progress.economy', [table('bank', [col('bankShare', { unit: '%' })],
    shares.map((s, i) => row(`w${i + 1}`, { bankShare: { value: s, n: 8, sd: 2 } })), 'curve')]);
  test('half the gold unspent three waves running fires; broken runs do not', () => {
    expect(of(run([eco([10, 60, 65, 70, 20])]), 'strong.gold').length).toBe(1);
    expect(of(run([eco([10, 60, 20, 70, 65])]), 'strong.gold').length).toBe(0);
  });
  test('gold in hand against the next price, per policy', () => {
    const g = (hand: number) => bench('progress.economy', [table('gold', [col('generalist.hand', { unit: 'gold' }), col('generalist.price', { unit: 'gold' })],
      [1, 2, 3, 4].map((w) => row(`w${w}`, { 'generalist.hand': { value: hand, n: 1 }, 'generalist.price': 100 })), 'curve')]);
    expect(of(run([g(500)]), 'strong.gold').length).toBe(1);
    expect(of(run([g(150)]), 'strong.gold').length).toBe(0);
  });
});

describe('strong.boss and wave.step', () => {
  const waves = (shares: Record<number, number>, boss: number | null) => bench('progress.waves', [table('curve', [col('kind'), col('share', { unit: '%', provenance: 'measured', higherIsBetter: true })],
    Object.entries(shares).map(([w, s]) => row(`w${w}`, { kind: Number(w) === boss ? 'boss' : 'normal', share: iv(s, s - 2, s + 2) })), 'curve')]);
  test('a boss wave no harder than the waves before it fires', () => {
    expect(of(run([waves({ 11: 90, 12: 88, 13: 91, 14: 89, 15: 90, 16: 96 }, 16)]), 'strong.boss').length).toBe(1);
    expect(of(run([waves({ 11: 90, 12: 88, 13: 91, 14: 89, 15: 90, 16: 60 }, 16)]), 'strong.boss').length).toBe(0);
  });
  test('a defence that clears everything says nothing about the boss', () => {
    expect(of(run([waves({ 11: 100, 12: 100, 13: 100, 14: 100, 15: 100, 16: 100 }, 16)]), 'strong.boss').length).toBe(0);
  });
  test('a jump of 30 points between neighbouring waves is serious; 8 points is silent; a boss step is a note', () => {
    const f = of(run([waves({ 5: 100, 6: 70, 7: 72 }, null)]), 'wave.step');
    expect(f.length).toBe(1);
    expect(f[0].severity).toBe('serious');
    expect(of(run([waves({ 5: 100, 6: 92 }, null)]), 'wave.step').length).toBe(0);
    expect(of(run([waves({ 5: 100, 6: 70 }, 6)]), 'wave.step')[0].severity).toBe('note');
  });
  test('waves five apart are not neighbours', () => {
    expect(of(run([waves({ 5: 100, 10: 50 }, null)]), 'wave.step').length).toBe(0);
  });
});

describe('strong.persistent and strong.cheap', () => {
  test('mostly lasting damage on a strong build fires; on an ordinary build it does not', () => {
    const m = (rel: number) => bench('matrix.element-enemy', [table('cells', [col('lastingShare', { unit: '%' }), col('relative', { unit: 'x' })],
      [row('missile/spec/cruise/el:poison', { lastingShare: iv(75, 70, 80), relative: iv(rel, rel - 0.1, rel + 0.1) })])]);
    expect(of(run([m(1.6)]), 'strong.persistent').length).toBe(1);
    expect(of(run([m(1.0)]), 'strong.persistent').length).toBe(0);
  });
  test('a cheap step with several times the median gain per cost fires', () => {
    const mg = (top: number) => bench('invest.marginal', [table('steps', [col('efficiency', { unit: 'x' }), col('cost', { unit: 'points' })],
      [1, 1.1, 0.9, 1, top].map((e, i) => row(`gunner/step${i}`, { efficiency: iv(e, e * 0.9, e * 1.1), cost: 1 }, { group: 'gunner' })))]);
    expect(of(run([mg(6)]), 'strong.cheap').length).toBe(1);
    expect(of(run([mg(2)]), 'strong.cheap').length).toBe(0);
  });
});

describe('18.2', () => {
  test('weak.role: clearly below generally effective in its own scenario', () => {
    const ks = (low: number, high: number) => bench('invest.keystones', [table('k', [col('intended', { unit: 'x' })], [row('e:frost/deep-freeze', { intended: iv((low + high) / 2, low, high) })])]);
    expect(of(run([ks(0.5, 0.7)]), 'weak.role')[0].severity).toBe('look');
    expect(of(run([ks(0.4, 0.6)]), 'weak.role')[0].severity).toBe('serious');
    expect(of(run([ks(0.8, 1.0)]), 'weak.role').length).toBe(0);
  });
  test('weak.negligible: a contribution surely under 5 points fires; at the ceiling or uncertain it does not', () => {
    const cf = (d: [number, number, number], muted: number) => bench('support.counterfactual', [table('contribution', [col('threatMuted', { unit: '%' }), col('d_threat', { unit: '%' })],
      [row('frost/fast', { threatMuted: { value: muted, n: 8, sd: 1 }, d_threat: iv(d[0], d[1], d[2], { verdict: 'no-clear-difference' }) })])]);
    expect(of(run([cf([0.5, -1, 2], 70)]), 'weak.negligible').length).toBe(1);
    expect(of(run([cf([0.5, -1, 2], 99)]), 'weak.negligible').length).toBe(0);
    expect(of(run([cf([2, -4, 8], 70)]), 'weak.negligible').length).toBe(0);
  });
  test('weak.negligible: the support worse than another tower on its pad, and better on nothing', () => {
    const op = (v2: string) => bench('support.opportunity', [table('opportunity', [col('d_threat', { unit: '%', higherIsBetter: true }), col('d_walked', { unit: 'tiles', higherIsBetter: false })], [
      row('gravity/crowd/support', {}, { group: 'gravity/crowd' }),
      row('gravity/crowd/cannon/spec/heavy', { d_threat: iv(-15, -25, -5, { verdict: 'clearly-lower' }), d_walked: iv(-1, -2, -0.5, { verdict: v2 }) }, { group: 'gravity/crowd', label: 'gravity vs crowd: cannon/spec/heavy instead' }),
    ])]);
    expect(of(run([op('no-clear-difference')]), 'weak.negligible').length).toBe(1);
    expect(of(run([op('clearly-lower')]), 'weak.negligible').length).toBe(0); // better on walked: a trade-off
  });
  test('weak.rare: a share surely under 2% or a count of zero', () => {
    const t = (share: number, count: number) => bench('matrix.element-enemy', [table('cells', [col('triggerShare', { unit: '%' }), col('triggers')],
      [row('cannon/el:fire', { triggerShare: iv(share, share * 0.5, share * 1.5), triggers: { value: count, n: 8, sd: 0 } })])]);
    expect(of(run([t(1, 5)]), 'weak.rare').length).toBe(1);
    expect(of(run([t(10, 0)]), 'weak.rare').length).toBe(1);
    expect(of(run([t(3, 5)]), 'weak.rare').length).toBe(0);
  });
  test('weak.formation: strong only in dense formations', () => {
    const f = (real: number) => bench('matrix.formation', [table('f', [col('dense', { unit: 'x' }), col('realistic', { unit: 'x' })],
      [row('cannon/spec/heavy', { dense: iv(1.5, 1.4, 1.6), realistic: iv(real, real - 0.05, real + 0.05) })])]);
    expect(of(run([f(0.5)]), 'weak.formation').length).toBe(1);
    expect(of(run([f(0.75)]), 'weak.formation').length).toBe(0);
  });
  test('weak.fading: from the median to far below it', () => {
    const c = (end: number) => bench('progress.game', [table('builds', ['a', 'b', 'c'].map((k) => col(k, { unit: 'x', higherIsBetter: true })),
      [1, 10, 20].map((w, i) => row(`w${w}`, { a: iv(i === 2 ? end : 1, (i === 2 ? end : 1) - 0.05, (i === 2 ? end : 1) + 0.05), b: iv(1, 0.95, 1.05), c: iv(1, 0.95, 1.05) })), 'curve')]);
    expect(of(run([c(0.4)]), 'weak.fading').map((f) => f.subject)).toEqual(['a']);
    expect(of(run([c(0.7)]), 'weak.fading').length).toBe(0);
  });
  test('weak.dominated: beaten on every measure by a branch of the same group', () => {
    const d = (y2: number) => bench('invest.keystones', [table('k', [col('share:swarm', { unit: 'share', higherIsBetter: true }), col('share:tank', { unit: 'share', higherIsBetter: true }), col('total', { higherIsBetter: true })], [
      row('e:fire/a', { 'share:swarm': iv(1.0, 0.98, 1.02), 'share:tank': iv(1.0, 0.98, 1.02), total: 9 }, { group: 'fire' }),
      row('e:fire/b', { 'share:swarm': iv(1.4, 1.38, 1.42), 'share:tank': iv(y2, y2 - 0.02, y2 + 0.02), total: 1 }, { group: 'fire' }),
      row('fire-none', { 'share:swarm': iv(2, 1.98, 2.02), 'share:tank': iv(2, 1.98, 2.02), total: 9 }, { group: 'fire' }), // the reference, not a branch
    ])]);
    expect(of(run([d(1.3)]), 'weak.dominated').map((f) => f.subject)).toEqual(['e:fire/a']);
    expect(of(run([d(0.8)]), 'weak.dominated').length).toBe(0); // a trade-off
  });
});

describe('threat.cost and facts', () => {
  test('a game cost far outside the measured interval fires; inside it does not; a zero measurement gives no ratio', () => {
    const t = (m: number, lo: number, hi: number) => bench('progress.threat', [table('threat', [col('gameThreat', { provenance: 'target' }), col('measuredThreat', { provenance: 'measured' })],
      [row('juggernaut', { gameThreat: 3.5, measuredThreat: iv(m, lo, hi) })])]);
    const f = of(run([t(8, 7, 9)]), 'threat.cost');
    expect(f.length).toBe(1);
    expect(f[0].severity).toBe('serious');
    expect(f[0].figures[0].provenance).toBe('game');
    expect(of(run([t(4, 3, 5)]), 'threat.cost').length).toBe(0);
    expect(of(run([t(0.5, -0.5, 1.5)]), 'threat.cost').length).toBe(0);
  });
  test('the range over the portfolio: every defence on one side; two defences are at most look; units must agree', () => {
    const t = (n: number, unit = 'Grunts') => bench('progress.threat', [table('threat', [col('game', { unit }), col('measured', { unit: 'Grunts' }), col('low', { unit: 'Grunts' }), col('high', { unit: 'Grunts' })],
      [row('medic', { game: 4, measured: { value: 1.9, n, sd: 0.5 }, low: 1.4, high: 2.3 })])]);
    expect(of(run([t(2)]), 'threat.cost')[0].severity).toBe('look');
    expect(of(run([t(4)]), 'threat.cost').length).toBe(1);
    expect(of(run([t(2, 'x')]), 'threat.cost').length).toBe(0);
  });
  test('source differences and limits outside the brief are notes, facts for the owner', () => {
    const r = run([], {
      facts: {
        sourceDifferences: [{ topic: 'juggernaut threat', a: { source: 'concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md section 12.1', says: '10' }, b: { source: 'src/rpg/data/waves/index.ts', says: '3.5' } }],
        limits: [
          { topic: '14.1 propagation depth', brief: { max: 3, words: 'at most 3' }, game: { path: 'sim.elementLimits.depth', value: 4, words: '4 steps' }, within: false },
          { topic: '14.3 slow cap', brief: { max: 70, words: '70%' }, game: { path: 'sim.caps.slow', value: 0.6, words: '60%' }, within: true },
        ],
      },
    });
    expect(of(r, 'source.differ').length).toBe(1);
    expect(of(r, 'limit.outside').length).toBe(1);
    expect(r.findings.every((f) => f.severity === 'note' && f.side === 'fact')).toBe(true);
  });
});

/* ---------------- the care of sections 13 and 19 ---------------- */

describe('noise and care', () => {
  test('noise does not fire: every figure with an interval across its threshold stays silent', () => {
    const r = run([
      grades([row('cannon/ranks/root@20', { runner: iv(0.8, 0.5, 1.4, { target: '++', meets: false }), bulwark: iv(1.0, 0.5, 1.5, { target: '-' }), grunt: iv(2.1, 1.2, 3.0) }, { group: 'level 20 plain' })]),
      bench('invest.forms', [table('forms', ['s1', 's2', 's3'].map((k) => col(k, { unit: 'x' })), [row('x', { s1: iv(1.1, 0.9, 1.3, { verdict: 'no-clear-difference' }), s2: iv(1.1, 0.9, 1.3, { verdict: 'no-clear-difference' }), s3: iv(1.1, 0.9, 1.3, { verdict: 'no-clear-difference' }) })])]),
      bench('support.limits', [table('control', [col('heldShare', { unit: '%' })], [row('x', { heldShare: iv(88, 70, 99) })])]),
    ]);
    expect(r.findings.filter((f) => f.severity !== 'note')).toEqual([]);
  });
  test('a figure without spread is kept at note, whatever its size', () => {
    const r = run([grades([row('cannon/ranks/root@20', { runner: { value: 0.2, n: 1, target: '++', meets: false, band: '<-' } }, { group: 'level 20 plain' })])]);
    const f = of(r, 'target.counter')[0];
    expect(f.severity).toBe('note');
    expect(f.confidence.basis).toBe('no-spread');
    expect(f.severityReason).toContain('noise is unknown');
  });
  test('too few runs: no judgement at all', () => {
    expect(judge({ value: 2, n: 2, low: 1.9, high: 2.1 }, { level: 0.95, base: 0.95, minSamples: 3 })).toBeNull();
    expect(judge({ value: 2, n: 8, verdict: 'too-few-samples' }, { level: 0.95, base: 0.95, minSamples: 3 })).toBeNull();
  });
  test('many comparisons use the stricter level, and say how many flags luck would give', () => {
    const rows = Array.from({ length: 25 }, (_, i) => row(`r${i}`, { runner: iv(1, 0.9, 1.1, { target: '+', meets: false }) }, { group: 'level 20 plain' }));
    const r = run([grades(rows)]);
    const ran = r.rulesRan.find((x) => x.rule === 'target.counter')!;
    expect(ran.checked).toBe(25);
    expect(ran.luck!.level).toBe(DEFAULT_THRESHOLDS.strictLevel);
    expect(ran.luck!.expected).toBeCloseTo(0.13, 2);
    // the stricter level widens a 95% interval: 1.0 to 1.2 clears 0.9 at 95% but not at 99% with 3 runs
    expect(judge({ value: 1.1, low: 1.0, high: 1.2, n: 3 }, { level: 0.99, base: 0.95, minSamples: 3 })!.low).toBeLessThan(0.9);
  });
  test('findings never propose a number: no advice words, no dashes as punctuation', () => {
    const all = [
      run([grades([row('cannon/ranks/root@20', { runner: iv(0.5, 0.42, 0.58, { target: '++', meets: false }), bulwark: iv(1.2, 1.0, 1.4, { target: '-' }), grunt: iv(2.5, 2.2, 2.8) }, { group: 'level 20 plain' })])]),
      run([bench('progress.threat', [table('threat', [col('gameThreat'), col('measuredThreat')], [row('juggernaut', { gameThreat: 3.5, measuredThreat: iv(8, 7, 9) })])])]),
    ].flatMap((r) => r.findings);
    expect(all.length).toBeGreaterThan(2);
    for (const f of all) for (const text of [f.title, f.seen, f.severityReason, f.baseline]) {
      expect(text).not.toMatch(/\b(raise|lower(ed|ing)?|increase|decrease|reduce|nerf|buff|should|must)\b/i);
      expect(text).not.toMatch(/ [-–—] /);
    }
  });
});

/* ---------------- ids, de-duplication, comparison, the report ---------------- */

describe('ids and reports', () => {
  const miss = (n: number, seeds: number[], id: string) => bench('matrix.tower-enemy', [table('grades', [col('runner', { unit: 'x' })],
    [row('cannon/ranks/root@20', { runner: { value: 0.5, low: 0.45, high: 0.55, n, target: '++', meets: false, repro: [0] } }, { group: 'level 20 plain' })])], { id, seeds });
  test('the same thing in two runs has the same id, whatever the seeds and the sample', () => {
    const a = of(run([miss(8, [1, 2, 3, 4, 5, 6, 7, 8], 'quick')]), 'target.counter')[0];
    const b = of(run([miss(20, Array.from({ length: 20 }, (_, i) => i + 100), 'full')]), 'target.counter')[0];
    expect(a.id).toBe(b.id);
    expect(a.id).toMatch(/^F-[0-9a-f]{12}$/);
  });
  test('found in two results at once: one finding, both sources', () => {
    const r = run([miss(8, [1, 2, 3, 4, 5, 6, 7, 8], 'quick'), miss(20, [1, 2], 'full')]);
    const f = of(r, 'target.counter');
    expect(f.length).toBe(1);
    expect(f[0].sources.map((s) => s.id).sort()).toEqual(['full', 'quick']);
    expect(f[0].confidence.n).toBe(20);
  });
  test('against an earlier report: new, still there, gone; a rule that did not run is not "gone"', () => {
    const earlier = run([miss(8, [1], 'q'), grades([row('gunner/ranks/root@20', { bulwark: iv(1.2, 1.0, 1.4, { target: '-' }) }, { group: 'level 20 plain' })])], {
      facts: { limits: [{ topic: 't', brief: { max: 3, words: '3' }, game: { path: 'p', value: 4, words: '4' }, within: false }] },
    });
    const now = run([miss(8, [1], 'q'), grades([row('arc/ranks/root@20', { swarm: iv(0.4, 0.35, 0.45, { target: '++', meets: false }) }, { group: 'level 20 plain' })])]);
    const c = compareFindings(now, earlier, 'before.json').comparison!;
    expect(c.counts['still-there']).toBe(1);
    expect(c.counts.new).toBe(1);
    expect(c.gone.map((f) => f.rule)).toEqual(['strong.weakness-gone']); // limit.outside did not run now
  });
  test('rules without input are listed as not run; the report hash is stable; the text prints', () => {
    const a = run([miss(8, [1], 'q')]);
    const b = run([miss(8, [1], 'q')]);
    expect(a.hash).toBe(b.hash);
    expect(a.rulesSkipped.map((s) => s.rule)).toContain('threat.cost');
    expect(a.rulesRan.map((s) => s.rule)).toContain('target.counter');
    expect(a.rulesRan.length + a.rulesSkipped.length).toBe(RULES.length);
    const text = formatReport(a);
    expect(text).toContain('== serious (1) ==');
    expect(text).toContain('repro: bun scripts/balance.ts simulate sc-1 --seed=3');
    expect(text).toContain('could not run threat.cost');
  });
  test('only the rules asked for; a finding carries what 18.3 asks', () => {
    const r = run([miss(8, [1], 'q')], { rules: ['strong.'], configVersions: { production: 1 } });
    expect(r.rulesRan.every((x) => x.rule.startsWith('strong.'))).toBe(true);
    const f = of(run([miss(8, [3], 'q')], { configVersions: { production: 1 } }), 'target.counter')[0];
    expect(f.subject).toBe('cannon/ranks/root@20');
    expect(f.scenario).toContain('sc-1');
    expect(f.baseline).toContain('++');
    expect(f.figures.length).toBeGreaterThan(0);
    expect(f.config).toEqual({ id: 'production', hash: 'c0', version: 1 });
    expect(f.seeds).toEqual([3]);
    expect(f.repro[0]).toBe('bun scripts/balance.ts simulate sc-1 --seed=3');
  });
  test('asBenchmark refuses what is not a result', () => {
    expect(asBenchmark({ scenarios: {} }).ok).toBe(false);
    expect(asBenchmark(miss(8, [1], 'q')).ok).toBe(true);
  });
});

/* ---------------- second pass: the real keys, zeros, kinds of wave, floods ---------------- */

describe('second pass', () => {
  test('wave.kind: one finding for boss waves far harder than every other kind; the steps into them are not listed again', () => {
    const shares: Record<number, [string, number]> = {};
    for (let w = 1; w <= 40; w++) shares[w] = w % 10 === 0 ? ['boss', 50 + (w / 10)] : [w % 3 ? 'normal' : w % 2 ? 'mixed' : 'elite', 100];
    const r = run([bench('progress.waves', [table('curve', [col('kind'), col('share', { unit: '%', provenance: 'measured', higherIsBetter: true }), col('gateLost', { unit: 'gate', higherIsBetter: false })],
      Object.entries(shares).map(([w, [k, v]]) => row(`w${w}`, { kind: k, share: iv(v, v - 1, v + 1), gateLost: k === 'boss' ? { value: 15, n: 8, sd: 2 } : { value: 0, n: 8, sd: 0 } })), 'curve')])]);
    const k = of(r, 'wave.kind');
    expect(k.length).toBe(1);
    expect(k[0].seen).toContain('100% of all the gate lost');
    expect(k[0].seen).toContain('4 of the 4 large steps');
    expect(of(r, 'wave.step').length).toBe(0);
  });
  test('weak.zero: nothing in the intended situation is serious; a group of exact zero gains is one serious finding', () => {
    const sit = ['crowd', 'boss', 'armour', 'fast'];
    const f = bench('invest.forms', [table('forms', [col('intended'), ...sit.map((x) => col(`threatShare:${x}`, { unit: 'share', higherIsBetter: true }))],
      [row('beam-focus', { intended: 'boss', ...Object.fromEntries(sit.map((x) => [`threatShare:${x}`, { value: x === 'crowd' ? 0.3 : 0, n: 3, sd: 0 }])) }),
        row('beam-sweep', { intended: 'crowd', ...Object.fromEntries(sit.map((x) => [`threatShare:${x}`, { value: 0.5, n: 3, sd: 0.01 }])) })])]);
    const z = of(run([f]), 'weak.zero');
    expect(z.map((x) => [x.subject, x.severity])).toEqual([['beam-focus', 'serious']]);
    const noNoise = { value: 0, n: 3, low: null, high: null, verdict: 'no-clear-difference', note: 'every one of 3 seeds gave the same difference: there is no noise' };
    const k = (room: number) => bench('invest.keystones', [table('keystones', [col('rootIntended', { unit: 'share' }), col('damagePerPoint', { unit: 'damage' })], [
      row('fire-a', { rootIntended: room, damagePerPoint: noNoise }, { group: 'fire' }), row('fire-b', { rootIntended: room, damagePerPoint: noNoise }, { group: 'fire' }),
      row('frost-a', { rootIntended: room, damagePerPoint: iv(100, 80, 120) }, { group: 'frost' }),
    ])]);
    const g = of(run([k(0.65)]), 'weak.zero');
    expect(g.length).toBe(1);
    expect(g[0].severity).toBe('serious');
    expect(g[0].subject).toBe('fire');
    expect(of(run([k(1)]), 'weak.zero').length).toBe(0); // at the ceiling: nothing to add
  });
  test('threat.cost defence by defence: most defences on one side fires; a split portfolio does not', () => {
    const t = (vals: number[]) => bench('progress.threat', [table('portfolio', [col('game', { provenance: 'game', unit: 'Grunts' }), ...['a', 'b', 'c', 'd'].map((d) => col(d, { provenance: 'measured', unit: 'Grunts' }))],
      [row('revenant', { game: 2, ...Object.fromEntries(vals.map((v, i) => [['a', 'b', 'c', 'd'][i], { value: v, n: 3, sd: 0.1 }])) })])]);
    expect(of(run([t([5, 6, 7, 8])]), 'threat.cost')[0].severity).toBe('serious');
    expect(of(run([t([3.5, 6, 1, 1])]), 'threat.cost').length).toBe(0);
  });
  test('strong.cheap refuses a median of a group whose steps mostly add nothing', () => {
    const mg = bench('invest.marginal', [table('steps', [col('efficiency', { unit: 'x' }), col('cost')],
      [0, 0, 0, 0.01, 5].map((e, i) => row(`void/step${i}`, { efficiency: e ? iv(e, e * 0.9, e * 1.1) : { value: 0, n: 3, sd: 0 }, cost: 1 }, { group: 'void' })))]);
    expect(of(run([mg]), 'strong.cheap').length).toBe(0);
  });
  test('a flood becomes one grouped finding with every member, and its id is stable', () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(`cannon/ranks/root@${i}`, { runner: iv(0.5, 0.42, 0.58, { target: '++', meets: false }) }, { group: 'level 20 plain' }));
    const a = run([grades(rows)]), b = run([grades(rows.slice(0, 15))]);
    const fa = of(a, 'target.counter');
    expect(fa.length).toBe(1);
    expect(fa[0].members!.length).toBe(20);
    expect(fa[0].id).toBe(of(b, 'target.counter')[0].id);
    const c = compareFindings(b, a).comparison!;
    expect(c.counts['still-there']).toBe(1);
    expect(c.gone.length).toBe(0);
  });
  test('a quick result is left out when a full one of the same kind is there', () => {
    const q = bench('matrix.tower-enemy', [], { id: 'quick' }), f = bench('matrix.tower-enemy', [], { id: 'full' }), o = bench('support.limits', [], { id: 'quick' });
    const p = preferFull([q, f, o]);
    expect(p.kept.map((r) => r.id)).toEqual(['full', 'quick']);
    expect(p.leftOut.map((r) => `${r.kind}/${r.id}`)).toEqual(['matrix.tower-enemy/quick']);
  });
  test('the game\'s own figures are marked game', () => {
    const r = run([], { facts: { limits: [{ topic: '14.4 combined vulnerability cap', brief: { max: 50, words: '+50%' }, game: { path: 'sim.caps.damageTaken', value: 1, words: '+100%' }, within: false }] } });
    expect(r.findings[0].figures[0].provenance).toBe('game');
  });
});
