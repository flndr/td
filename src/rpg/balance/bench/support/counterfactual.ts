// support.counterfactual (owner: SUPPORT): the owner's Scenario A against Scenario B (section 11). The same defence
// on the same seeds, once whole and once with ONE tower's element effects (or named mechanics) switched off by
// ENGINE's mute: the tower keeps its build, sheet, cost and plain attack. The difference in defensive performance is
// that tower's marginal contribution, paired over seeds with STATS (marginalContribution, comparePaired). Beside it,
// the measurements of 11.1 to 11.4 for the case's element, read from the telemetry of both arms.
//
// Browser-safe: plan and finish are pure; the command runs the jobs with RUNNER's runBatch.
import { comparePaired, marginalContribution } from '../../stats';
import type { RunResult } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import type { BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../types';
import { compId, composition } from './cases';
import { ELEMENT_FIGURES, FIGURES, GENERIC_FIGURES, METRICS, metricOf } from './metrics';
import { comparisonCell, finishResult, ReproBook, sampleCell, scenariosFile, verdictWords } from './result';
import { defenceScenario, slug } from './scenario';
import type { CompositionRef, MetricId, SupportCase, SupportPlan, SupportSettings } from './types';

export const COUNTERFACTUAL_KIND = 'support.counterfactual';

/** The headline metrics of the contribution table, in order. */
export const HEADLINE: readonly MetricId[] = ['threat', 'escaped', 'gate', 'time', 'walked'];

export interface CounterfactualOptions extends SupportSettings {
  cases: readonly SupportCase[];
  /** Compositions for every case instead of each case's own. */
  compositions?: readonly CompositionRef[];
  /** The result's id (default: made from the cases, compositions and seeds). */
  id?: string;
}

interface Arm { scenario: BalanceScenario; from: number }
interface Cell { caseId: string; label: string; element: SupportCase['element']; comp: string; whole: Arm; muted: Arm }

/** The two scenarios of one case against one composition. */
export function counterfactualPair(c: SupportCase, ref: CompositionRef, o: Pick<SupportSettings, 'lane' | 'time'>): { whole: BalanceScenario; muted: BalanceScenario } {
  const partners = c.partners.map((tower, i) => ({ tower, pad: i + 1 }));
  const comp = compId(ref);
  const base = `support-cf-${c.id}-${comp}-${o.lane}`;
  const desc = (what: string) => `${c.label} (${c.support.build} at level ${c.support.level}) with ${c.partners.map((p) => p.build).join(', ')} against ${composition(ref).label}: ${what}.`;
  return {
    whole: defenceScenario(`${base}-whole`, desc('the whole defence'), [{ tower: c.support, pad: 0 }, ...partners], ref, o.lane, o.time),
    muted: defenceScenario(`${base}-muted`, desc(`the support tower with ${c.mute.join(', ')} switched off`), [{ tower: c.support, pad: 0, mute: c.mute }, ...partners], ref, o.lane, o.time),
  };
}

export function planCounterfactual(o: CounterfactualOptions): SupportPlan<BenchmarkResult> {
  if (!o.cases.length) throw new Error('support.counterfactual: no case');
  if (!o.seeds.length) throw new Error('support.counterfactual: no seed');
  const cells: Cell[] = [];
  const jobs: SupportPlan<BenchmarkResult>['jobs'] = [];
  const add = (scenario: BalanceScenario): Arm => {
    const from = jobs.length;
    for (const seed of o.seeds) jobs.push({ scenario, seed, config: o.config });
    return { scenario, from };
  };
  for (const c of o.cases) {
    for (const ref of o.compositions ?? c.compositions) {
      const comp = compId(ref);
      const pair = counterfactualPair(c, ref, o);
      cells.push({ caseId: c.id, label: c.label, element: c.element, comp, whole: add(pair.whole), muted: add(pair.muted) });
    }
  }
  const id = o.id ?? slug(`${o.cases.map((c) => c.id).join('+')}-${o.compositions ? o.compositions.map(compId).join('+') : 'home'}-${o.lane}-seeds-${o.seeds[0]}-${o.seeds.length}${o.config ? `-${o.config.id}` : ''}`);
  return { jobs, finish: (results) => finishCounterfactual(o, id, cells, results) };
}

function finishCounterfactual(o: CounterfactualOptions, id: string, cells: readonly Cell[], results: readonly RunResult[]): BenchmarkResult {
  const n = o.seeds.length;
  const book = new ReproBook(scenariosFile(COUNTERFACTUAL_KIND, id), o.config?.id ?? 'production');
  const arm = (a: Arm) => results.slice(a.from, a.from + n);
  const reproOf = (a: Arm) => arm(a).map((r) => book.add(a.scenario, r));

  // Table 1: the marginal contribution in defensive performance.
  const cols: BenchColumn[] = [
    { key: 'threatWhole', label: 'threat eliminated, whole', unit: '%', provenance: 'measured', higherIsBetter: true, description: 'Mean over seeds of the threat eliminated by the whole defence, as a share of the threat introduced.' },
    { key: 'threatMuted', label: 'threat eliminated, switched off', unit: '%', provenance: 'measured', higherIsBetter: true, description: 'The same with the support tower\'s effects switched off (it still fires and costs the same).' },
    ...HEADLINE.map((m): BenchColumn => ({
      key: `d_${m}`, label: `contribution: ${METRICS[m].label}`, unit: METRICS[m].unit, provenance: 'derived', higherIsBetter: METRICS[m].higherIsBetter,
      description: `Whole minus switched off, paired by seed (STATS marginalContribution): ${METRICS[m].description}`,
    })),
    { key: 'subjectShare', label: 'own damage share', unit: '%', provenance: 'measured', description: 'The support tower\'s own effective damage as a share of the whole defence\'s, whole arm.' },
  ];
  const rows: BenchRow[] = cells.map((c) => {
    const w = arm(c.whole), m = arm(c.muted);
    const repro = [...reproOf(c.whole), ...reproOf(c.muted)];
    const out: BenchRow['cells'] = {
      threatWhole: sampleCell(w.map((r) => metricOf(r, 'threat'))),
      threatMuted: sampleCell(m.map((r) => metricOf(r, 'threat'))),
    };
    for (const k of HEADLINE) {
      const mc = marginalContribution(w.map((r) => metricOf(r, k)), m.map((r) => metricOf(r, k)));
      out[`d_${k}`] = comparisonCell(mc.comparison, repro);
    }
    out.subjectShare = sampleCell(w.map((r) => { const own = FIGURES.subjectDamage.read(r, 0, null) ?? 0; return r.outcome.dealt > 0 ? (100 * own) / r.outcome.dealt : 0; }));
    return { key: `${c.caseId}/${c.comp}`, label: `${c.label} vs ${c.comp}`, group: c.caseId, cells: out };
  });
  const tables: BenchTable[] = [{
    id: 'contribution', title: 'Marginal contribution of the support tower (whole against switched off)', rowLabel: 'case and enemies', columns: cols, rows, view: 'table',
    description: 'Each row is one defence run twice on the same seeds: whole, and with the support tower\'s element (or named mechanics) switched off by the engine\'s mute, its build, sheet, cost and plain attack unchanged. A contribution cell is whole minus switched off, with its 95% interval over seeds and STATS\' verdict. It is what this tower\'s effects add to THIS defence against THESE enemies; it is not a property of the tower alone.',
  }];

  // One table per element: the measurements of 11.1 to 11.4.
  const elements = [...new Set(cells.map((c) => c.element ?? 'none'))];
  for (const e of elements) {
    const mine = cells.filter((c) => (c.element ?? 'none') === e);
    const figs = (e !== 'none' && ELEMENT_FIGURES[e as keyof typeof ELEMENT_FIGURES]) || GENERIC_FIGURES;
    const ecols: BenchColumn[] = [
      ...figs.delta.map((f): BenchColumn => ({ key: `d_${f}`, label: `extra ${FIGURES[f].label}`, unit: FIGURES[f].unit, provenance: 'derived', description: `Whole minus switched off, paired by seed (STATS comparePaired). ${FIGURES[f].description}` })),
      ...figs.whole.map((f): BenchColumn => ({ key: f, label: FIGURES[f].label, unit: FIGURES[f].unit, provenance: 'measured', description: `Whole defence, mean over seeds. ${FIGURES[f].description}` })),
    ];
    const erows: BenchRow[] = mine.map((c) => {
      const w = arm(c.whole), m = arm(c.muted);
      const repro = [...reproOf(c.whole), ...reproOf(c.muted)];
      const out: BenchRow['cells'] = {};
      for (const f of figs.delta) {
        const fw = w.map((r) => FIGURES[f].read(r, 0, c.element));
        const fm = m.map((r) => FIGURES[f].read(r, 0, c.element));
        if (fw.some((x) => x === null) || fm.some((x) => x === null)) { out[`d_${f}`] = { value: null, note: 'not in this run\'s telemetry (needs detail full)' }; continue; }
        out[`d_${f}`] = comparisonCell(comparePaired(fw as number[], fm as number[]), repro);
      }
      for (const f of figs.whole) {
        const fw = w.map((r) => FIGURES[f].read(r, 0, c.element));
        out[f] = fw.some((x) => x === null) ? { value: null, note: 'not in this run\'s telemetry' } : sampleCell(fw as number[], reproOf(c.whole));
      }
      return { key: `${c.caseId}/${c.comp}`, label: `${c.label} vs ${c.comp}`, group: c.caseId, cells: out };
    });
    tables.push({
      id: `element-${e}`, title: e === 'none' ? 'Measurements of the cases without an element' : `${e[0].toUpperCase()}${e.slice(1)}: the measurements of the owner's brief section 11`,
      rowLabel: 'case and enemies', columns: ecols, rows: erows, view: 'table',
      description: 'Columns marked "extra" are whole minus switched off on the same seeds (an escape prevented shows as a negative extra escaped). The other columns are the whole defence\'s own telemetry figures. Effects on the support tower\'s own attacks are inside "whole"; the surrounding towers are every tower but the support tower.',
    });
  }

  const lines = rows.map((r) => {
    const d = r.cells.d_threat as { value: number | null; verdict?: string };
    return `${r.label}: threat eliminated ${d.value === null ? 'unknown' : `${d.value >= 0 ? '+' : ''}${d.value} points`} (${verdictWords(d.verdict)})`;
  });
  const summary = [
    `Each support tower was run with and without its effects on ${n} paired seeds, against ${[...new Set(cells.map((c) => c.comp))].join(', ')} enemies, the gate held so every run lasts until its enemies are gone.`,
    `Contribution to threat eliminated (measured, whole minus switched off): ${lines.join('; ')}.`,
    'A contribution belongs to this defence and these enemies; contributions of several supports do not add up (see support.synergy).',
  ].join(' ');
  return finishResult({
    kind: COUNTERFACTUAL_KIND, id, title: 'What a support tower adds: with and without its effects', summary, command: o.command, seeds: [...o.seeds], runs: results.length, tables,
    notes: [
      `One lane shape (${o.lane}), fixed pads, towers at the stated levels, hand-made enemies at a fixed wave scale; the gate is held at full so the run goes on, and the gate lost is still counted.`,
      'The switched-off tower keeps its stat bonuses from its element\'s nodes (ENGINE\'s mute switches off effects, not stats).',
      'Slows are not attributed to elements in the telemetry: movement lost is the whole defence\'s, and its difference between the arms is the support\'s share.',
      'Time under fire and density are sampled by the telemetry (every 0.1 s and 0.5 s); every other figure is counted at the event.',
      'When two towers carry the same element, the element\'s own figures (freezes, armour removed ...) are theirs together.',
    ],
    scenarios: book.scenarios, repro: book.repro,
  }, results);
}

/** The value of the first threat contribution in a result (for tests and summaries). */
export function threatContribution(b: BenchmarkResult, row: string): number | null {
  const r = b.tables[0].rows.find((x) => x.key === row);
  const c = r?.cells.d_threat;
  return c && typeof c === 'object' ? (typeof c.value === 'number' ? c.value : null) : null;
}

