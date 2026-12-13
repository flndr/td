// support.synergy (owner: SUPPORT): the interaction value of the owner's brief 11.5 for pairs of towers or element
// effects over a fixed baseline defence B, across several enemy compositions and seeds:
//   interaction = P(B + A + C) - P(B + A) - P(B + C) + P(B)
// with its noise (STATS interaction, paired: the same seeds in all four arms) and STATS' verdict: synergy (clearly
// above 0), interference (clearly below 0: redundancy or diminishing returns) or no clear interaction.
//
// An addition is a tower on its own pad (A on the pad after B's, C on the next), a baseline tower's element switched
// on (the baseline then has it muted: `unmute`), or nothing. Browser-safe: plan and finish are pure.
import { interaction } from '../../stats';
import type { RunResult } from '../../run/types';
import type { Interaction, InteractionSamples } from '../../stats/types';
import type { BalanceScenario } from '../../scenario/types';
import type { BenchColumn, BenchRow, BenchmarkResult } from '../types';
import { compId, composition } from './cases';
import { METRICS, METRIC_IDS, metricOf } from './metrics';
import { finishResult, interactionCell, r4, ReproBook, sampleCell, scenariosFile, verdictWords } from './result';
import { defenceScenario, slug, type Placement } from './scenario';
import type { CompositionRef, Addition, MetricId, SupportPlan, SupportSettings, SynergyPair } from './types';

export const SYNERGY_KIND = 'support.synergy';

export interface SynergyOptions extends SupportSettings {
  pairs: readonly SynergyPair[];
  /** Compositions for every pair instead of each pair's own. */
  compositions?: readonly CompositionRef[];
  /** The performance figure of 11.5 (default threat eliminated). */
  metric?: MetricId;
  id?: string;
}

/** Reads an addition from the command line: a build key, `unmute:<index of a baseline tower>`, or `none`. */
export function parseAddition(text: string, level: number): Addition {
  if (text === 'none' || text === '') return { kind: 'none' };
  const m = /^unmute:(\d+)$/.exec(text);
  if (m) return { kind: 'unmute', index: Number(m[1]) };
  return { kind: 'tower', tower: { build: text, level } };
}

export function describeAddition(a: Addition, base: SynergyPair['base']): string {
  if (a.kind === 'none') return 'nothing';
  if (a.kind === 'unmute') return `the element of ${base[a.index]?.build ?? `baseline tower ${a.index}`} switched on`;
  return `${a.tower.build} at level ${a.tower.level}`;
}

/** The placements of one arm: the baseline (with the elements that an `unmute` addition switches on muted unless that
 *  addition is in the arm), then A's tower on the pad after the baseline's, then C's on the next. */
export function armPlacements(p: SynergyPair, withA: boolean, withC: boolean): Placement[] {
  for (const a of [p.a, p.c]) if (a.kind === 'unmute' && !(a.index >= 0 && a.index < p.base.length)) throw new Error(`pair ${p.id}: unmute:${a.index} names no baseline tower (0 to ${p.base.length - 1})`);
  const on = new Set<number>();
  if (withA && p.a.kind === 'unmute') on.add(p.a.index);
  if (withC && p.c.kind === 'unmute') on.add(p.c.index);
  const muted = new Set([p.a, p.c].flatMap((a) => (a.kind === 'unmute' ? [a.index] : [])));
  const out: Placement[] = p.base.map((tower, i) => ({ tower, pad: i, ...(muted.has(i) && !on.has(i) ? { mute: ['element'] } : {}) }));
  if (withA && p.a.kind === 'tower') out.push({ tower: p.a.tower, pad: p.base.length });
  if (withC && p.c.kind === 'tower') out.push({ tower: p.c.tower, pad: p.base.length + 1 });
  return out;
}

/** The arm's name by what it really holds: an addition of nothing makes the arm the same as one without it. */
function armTag(p: SynergyPair, withA: boolean, withC: boolean): string {
  return `b${withA && p.a.kind !== 'none' ? 'a' : ''}${withC && p.c.kind !== 'none' ? 'c' : ''}`;
}

/** STATS' interaction of a figure, its verdict always about the defence's performance: for a figure where lower is
 *  better (escaped, gate lost, time, walked) the verdict is STATS' verdict on the figure with its sign turned, so
 *  "synergy" always means the pair together does better than its parts; the value and interval stay in the figure's
 *  own units and sign. */
export function oriented(metric: MetricId, samples: InteractionSamples): Interaction {
  const raw = interaction(samples);
  if (METRICS[metric].higherIsBetter) return raw;
  const neg = (xs: readonly number[]) => xs.map((x) => -x);
  const perf = interaction({ base: neg(samples.base), withA: neg(samples.withA), withC: neg(samples.withC), withBoth: neg(samples.withBoth) });
  return { ...raw, verdict: perf.verdict, reason: `${raw.reason}; fewer is better, so the verdict is on the figure with its sign turned` };
}

interface Arm { scenario: BalanceScenario; from: number }
interface Cell { p: SynergyPair; comp: string; base: Arm; a: Arm; c: Arm; both: Arm }

export function planSynergy(o: SynergyOptions): SupportPlan<BenchmarkResult> {
  if (!o.pairs.length) throw new Error('support.synergy: no pair');
  const jobs: SupportPlan<BenchmarkResult>['jobs'] = [];
  const arms = new Map<string, Arm>();
  const cells: Cell[] = [];
  for (const p of o.pairs) {
    for (const ref of o.compositions ?? p.compositions) {
      const comp = compId(ref);
      const arm = (withA: boolean, withC: boolean): Arm => {
        const id = slug(`support-syn-${p.id}-${comp}-${o.lane}-${armTag(p, withA, withC)}`);
        const have = arms.get(id);
        if (have) return have;
        const what = `baseline ${p.base.map((t) => t.build).join(', ')}${withA ? ` + A (${describeAddition(p.a, p.base)})` : ''}${withC ? ` + C (${describeAddition(p.c, p.base)})` : ''}`;
        const scenario = defenceScenario(id, `Synergy ${p.label}: ${what}, against ${composition(ref).label}.`, armPlacements(p, withA, withC), ref, o.lane, o.time);
        const from = jobs.length;
        for (const seed of o.seeds) jobs.push({ scenario, seed, config: o.config });
        const a = { scenario, from };
        arms.set(id, a);
        return a;
      };
      cells.push({ p, comp, base: arm(false, false), a: arm(true, false), c: arm(false, true), both: arm(true, true) });
    }
  }
  const metric = o.metric ?? 'threat';
  const id = o.id ?? slug(`${o.pairs.map((p) => p.id).join('+')}-${o.compositions ? o.compositions.map(compId).join('+') : 'home'}-${metric}-${o.lane}-seeds-${o.seeds[0]}-${o.seeds.length}${o.config ? `-${o.config.id}` : ''}`);
  return { jobs, finish: (results) => finishSynergy(o, metric, id, cells, results) };
}

function finishSynergy(o: SynergyOptions, metric: MetricId, id: string, cells: readonly Cell[], results: readonly RunResult[]): BenchmarkResult {
  const n = o.seeds.length;
  const book = new ReproBook(scenariosFile(SYNERGY_KIND, id), o.config?.id ?? 'production');
  const arm = (a: Arm) => results.slice(a.from, a.from + n);
  const reproOf = (a: Arm) => arm(a).map((r) => book.add(a.scenario, r));
  const M = METRICS[metric];
  const cols: BenchColumn[] = [
    { key: 'base', label: 'P(B)', unit: M.unit, provenance: 'measured', higherIsBetter: M.higherIsBetter, description: `${M.label} of the baseline alone, mean over seeds. ${M.description}` },
    { key: 'withA', label: 'P(B+A)', unit: M.unit, provenance: 'measured', higherIsBetter: M.higherIsBetter },
    { key: 'withC', label: 'P(B+C)', unit: M.unit, provenance: 'measured', higherIsBetter: M.higherIsBetter },
    { key: 'withBoth', label: 'P(B+A+C)', unit: M.unit, provenance: 'measured', higherIsBetter: M.higherIsBetter },
    { key: 'marginalA', label: 'A alone adds', unit: M.unit, provenance: 'derived', description: 'P(B+A) - P(B).' },
    { key: 'marginalC', label: 'C alone adds', unit: M.unit, provenance: 'derived', description: 'P(B+C) - P(B).' },
    { key: 'interaction', label: 'interaction', unit: M.unit, provenance: 'derived', description: 'P(B+A+C) - P(B+A) - P(B+C) + P(B), paired by seed, 95% t interval (STATS interaction). For a figure where lower is better (escaped, gate, time, walked) a negative value means the pair together does better than the sum of its parts, and the verdict says so: synergy always means better together.' },
    { key: 'relative', label: 'interaction / larger part', unit: 'x', provenance: 'derived', description: 'The interaction over the larger of |A alone| and |C alone| (STATS), or no ratio.' },
  ];
  const rows: BenchRow[] = [];
  const others = METRIC_IDS.filter((m) => m !== metric);
  const ocols: BenchColumn[] = others.map((m) => ({ key: m, label: `interaction: ${METRICS[m].label}`, unit: METRICS[m].unit, provenance: 'derived', description: `The same interaction on ${METRICS[m].label}, in its own units and sign; the verdict is about performance (synergy: better together${METRICS[m].higherIsBetter ? '' : ', here a negative value'}). ${METRICS[m].description}` }));
  const orows: BenchRow[] = [];
  const lines: string[] = [];
  for (const c of cells) {
    const [b, a, cc, bo] = [arm(c.base), arm(c.a), arm(c.c), arm(c.both)];
    const repro = [...reproOf(c.base), ...reproOf(c.a), ...reproOf(c.c), ...reproOf(c.both)];
    const vals = (rs: readonly RunResult[], m: MetricId) => rs.map((r) => metricOf(r, m));
    const it = oriented(metric, { base: vals(b, metric), withA: vals(a, metric), withC: vals(cc, metric), withBoth: vals(bo, metric) });
    const key = `${c.p.id}/${c.comp}`;
    const label = `${c.p.label} vs ${c.comp}`;
    rows.push({
      key, label, group: c.p.id,
      cells: {
        base: sampleCell(vals(b, metric), reproOf(c.base)), withA: sampleCell(vals(a, metric), reproOf(c.a)), withC: sampleCell(vals(cc, metric), reproOf(c.c)), withBoth: sampleCell(vals(bo, metric), reproOf(c.both)),
        marginalA: r4(it.marginalA), marginalC: r4(it.marginalC), interaction: interactionCell(it, repro),
        relative: it.relative.ok ? r4(it.relative.value) : { value: null, note: it.relative.message },
      },
    });
    const oc: BenchRow['cells'] = {};
    for (const m of others) oc[m] = interactionCell(oriented(m, { base: vals(b, m), withA: vals(a, m), withC: vals(cc, m), withBoth: vals(bo, m) }), repro);
    orows.push({ key, label, group: c.p.id, cells: oc });
    lines.push(`${c.p.id} vs ${c.comp} ${it.value === null ? 'unknown' : r4(it.value)} (${verdictWords(it.verdict)})`);
  }
  const summary = [
    `Interaction values of 11.5 on ${M.label} (${M.unit}), each over its baseline, ${n} paired seeds per arm, four arms per row.`,
    `Measured and derived: ${lines.join('; ')}.`,
    'Synergy and interference are STATS\' verdicts on the 95% interval; "no clear interaction" does not prove the parts add up exactly, only that these runs cannot tell.',
  ].join(' ');
  return finishResult({
    kind: SYNERGY_KIND, id, title: 'Synergy: what two additions do together beyond the sum of their parts', summary, command: o.command, seeds: [...o.seeds], runs: results.length,
    tables: [
      {
        id: 'interaction', title: `Interaction value on ${M.label}`, rowLabel: 'pair and enemies', columns: cols, rows, view: 'table',
        description: 'Each row is four defences run on the same seeds: the baseline B, B with A, B with C, B with both. The interaction is what the pair adds beyond A alone and C alone. It holds for this baseline and these enemies only; a pair can work together against one mix and get in each other\'s way against another.',
      },
      {
        id: 'interaction-other', title: 'The same interactions on the other performance figures', rowLabel: 'pair and enemies', columns: ocols, rows: orows, view: 'table',
        description: 'One interaction value per figure, same runs. Threat eliminated stops at 100%: when the baseline with one addition already kills everything, the interaction on threat cannot be positive, and the other figures (walked, time) show what the threat cannot.',
      },
    ],
    notes: [
      `One lane shape (${o.lane}), fixed pads (A on the pad after the baseline's, C on the next), towers at the stated levels, hand-made enemies at a fixed wave scale, the gate held and its loss counted.`,
      'A and C on different pads: part of an interaction can be the pads (two towers covering more of the lane), not their effects.',
      'An `unmute` addition switches a baseline tower\'s element on; that tower stands and fires in all four arms.',
    ],
    scenarios: book.scenarios, repro: book.repro,
  }, results);
}
