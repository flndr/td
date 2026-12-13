// support.opportunity (owner: SUPPORT): the owner's Scenario A against Scenario C (section 11). The same pads, the
// same surrounding towers and the same level on the support's pad, but another tower there instead of the support
// tower: what choosing the support costs or gains against putting more direct damage on that pad. Paired over
// seeds with STATS (comparePaired). Every investment amount is shown apart (gold, weapon points, element points,
// level, pads): the game's element points are a pool of their own that no damage tower can spend, so "the same
// investment" is the same pad and the same level, and the table shows where the amounts still differ.
//
// Browser-safe: plan and finish are pure.
import { comparePaired } from '../../stats';
import type { RunResult } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import type { BenchColumn, BenchRow, BenchmarkResult } from '../types';
import { compId, composition } from './cases';
import { HEADLINE } from './counterfactual';
import { METRICS, metricOf } from './metrics';
import { comparisonCell, finishResult, ReproBook, sampleCell, scenariosFile, verdictWords } from './result';
import { defenceScenario, slug } from './scenario';
import type { CompositionRef, DefenceTower, SupportCase, SupportPlan, SupportSettings } from './types';

export const OPPORTUNITY_KIND = 'support.opportunity';

export interface OpportunityOptions extends SupportSettings {
  cases: readonly SupportCase[];
  compositions?: readonly CompositionRef[];
  /** Alternatives for every case instead of the default ones (build keys; the support's level is used). */
  alternatives?: readonly string[];
  id?: string;
}

/** The build key without its element part: the same tower, the element points left unspent. */
export function withoutElement(build: string): string {
  return build.split('/').filter((p) => !p.startsWith('el:')).join('/');
}

/** The default alternatives of a case: the same tower without its element, and a copy of each distinct
 *  surrounding tower, all at the support's level. */
export function defaultAlternatives(c: SupportCase): string[] {
  const out: string[] = [];
  const plain = withoutElement(c.support.build);
  if (plain !== c.support.build) out.push(plain);
  for (const p of c.partners) if (!out.includes(p.build) && p.build !== c.support.build) out.push(p.build);
  return out;
}

interface Arm { scenario: BalanceScenario; from: number }
interface Group { c: SupportCase; comp: string; support: Arm; alts: { build: string; arm: Arm }[] }

export function planOpportunity(o: OpportunityOptions): SupportPlan<BenchmarkResult> {
  if (!o.cases.length) throw new Error('support.opportunity: no case');
  const jobs: SupportPlan<BenchmarkResult>['jobs'] = [];
  const add = (scenario: BalanceScenario): Arm => { const from = jobs.length; for (const seed of o.seeds) jobs.push({ scenario, seed, config: o.config }); return { scenario, from }; };
  const groups: Group[] = [];
  for (const c of o.cases) {
    for (const ref of o.compositions ?? c.compositions) {
      const comp = compId(ref);
      const partners = c.partners.map((tower, i) => ({ tower, pad: i + 1 }));
      const base = `support-op-${c.id}-${comp}-${o.lane}`;
      const scen = (tag: string, t: DefenceTower, what: string) => defenceScenario(`${base}-${tag}`, `${what} on the support's pad, with ${c.partners.map((p) => p.build).join(', ')}, against ${composition(ref).label}.`, [{ tower: t, pad: 0 }, ...partners], ref, o.lane, o.time);
      const support = add(scen('support', c.support, `${c.support.build} at level ${c.support.level} (the support)`));
      const alts = (o.alternatives ?? defaultAlternatives(c)).map((build, i) => {
        const t = { build, level: c.support.level };
        return { build, arm: add(scen(`alt${i}-${slug(build)}`, t, `${build} at level ${t.level} (an alternative)`)) };
      });
      groups.push({ c, comp, support, alts });
    }
  }
  const id = o.id ?? slug(`${o.cases.map((c) => c.id).join('+')}-${o.compositions ? o.compositions.map(compId).join('+') : 'home'}-${o.lane}-seeds-${o.seeds[0]}-${o.seeds.length}${o.config ? `-${o.config.id}` : ''}`);
  return { jobs, finish: (results) => finishOpportunity(o, id, groups, results) };
}

function finishOpportunity(o: OpportunityOptions, id: string, groups: readonly Group[], results: readonly RunResult[]): BenchmarkResult {
  const n = o.seeds.length;
  const book = new ReproBook(scenariosFile(OPPORTUNITY_KIND, id), o.config?.id ?? 'production');
  const arm = (a: Arm) => results.slice(a.from, a.from + n);
  const reproOf = (a: Arm) => arm(a).map((r) => book.add(a.scenario, r));
  const inv = (r: RunResult) => r.towers.find((t) => t.index === 0)!.investment;

  const cols: BenchColumn[] = [
    { key: 'tower', label: 'tower on the pad', provenance: 'measured', description: 'The build key on the support\'s pad.' },
    { key: 'gold', label: 'gold', unit: 'gold', provenance: 'measured', description: 'Price and training (the game\'s quote for the level at the composition\'s wave) of the tower on the pad.' },
    { key: 'weaponPoints', label: 'weapon points', unit: 'points', provenance: 'measured', description: 'Weapon points it spent.' },
    { key: 'elementPoints', label: 'element points', unit: 'points', provenance: 'measured', description: 'Element points it spent (a pool of their own in the game).' },
    { key: 'level', label: 'level', provenance: 'measured' },
    { key: 'threat', label: 'threat eliminated', unit: '%', provenance: 'measured', higherIsBetter: true, description: 'Mean over seeds of the defence\'s threat eliminated with this tower on the pad.' },
    ...HEADLINE.map((m): BenchColumn => ({
      key: `d_${m}`, label: `support minus this: ${METRICS[m].label}`, unit: METRICS[m].unit, provenance: 'derived', higherIsBetter: METRICS[m].higherIsBetter,
      description: `The defence with the support on the pad minus the defence with this tower there, paired by seed (STATS comparePaired). ${METRICS[m].description}`,
    })),
  ];
  const rows: BenchRow[] = [];
  const lines: string[] = [];
  for (const g of groups) {
    const s = arm(g.support);
    const sr = reproOf(g.support);
    const head = (rs: readonly RunResult[], build: string, repro: number[]): BenchRow['cells'] => {
      const iv = inv(rs[0]);
      return { tower: build, gold: iv.gold, weaponPoints: iv.weaponPoints, elementPoints: iv.elementPoints, level: iv.level, threat: sampleCell(rs.map((r) => metricOf(r, 'threat')), repro) };
    };
    rows.push({ key: `${g.c.id}/${g.comp}/support`, label: `${g.c.label} vs ${g.comp}: the support`, group: `${g.c.id}/${g.comp}`, cells: head(s, g.c.support.build, sr) });
    for (const a of g.alts) {
      const rs = arm(a.arm);
      const repro = [...sr, ...reproOf(a.arm)];
      const cells = head(rs, a.build, reproOf(a.arm));
      for (const m of HEADLINE) cells[`d_${m}`] = comparisonCell(comparePaired(s.map((r) => metricOf(r, m)), rs.map((r) => metricOf(r, m))), repro);
      rows.push({ key: `${g.c.id}/${g.comp}/${a.build}`, label: `${g.c.label} vs ${g.comp}: ${a.build} instead`, group: `${g.c.id}/${g.comp}`, cells });
      const d = cells.d_threat as { value: number | null; verdict?: string };
      lines.push(`${g.c.id} vs ${g.comp} against ${a.build}: ${d.value === null ? 'unknown' : `${d.value >= 0 ? '+' : ''}${d.value}`} (${verdictWords(d.verdict)})`);
    }
  }
  const summary = [
    `The support tower's pad was given to another tower at the same level, the rest of the defence and the seeds unchanged (${n} paired seeds).`,
    `Threat eliminated, support minus the alternative, in points (measured, derived difference): ${lines.join('; ')}.`,
    'The investment columns show what each tower on the pad cost, amount by amount; they are never merged.',
  ].join(' ');
  return finishResult({
    kind: OPPORTUNITY_KIND, id, title: 'What choosing a support tower costs or gains against more direct damage', summary, command: o.command, seeds: [...o.seeds], runs: results.length,
    tables: [{
      id: 'opportunity', title: 'The support against other towers on its pad', rowLabel: 'case, enemies and tower', columns: cols, rows, view: 'table',
      description: 'Rows come in groups of one defence and one enemy mix: first the support on its pad, then each alternative on the same pad at the same level. A "support minus this" cell is positive in threat when the support did better. Gold differs where the weapons\' prices differ; element points cannot be spent by a tower without an element.',
    }],
    notes: [
      'Same pad and same level is the comparison; the gold of the towers on the pad differs by their price and is shown, not corrected for.',
      'The alternative without an element keeps the element points unspent: the game has no way to turn them into damage.',
      `One lane shape (${o.lane}), fixed pads, hand-made enemies at a fixed wave scale; the gate is held at full and its loss counted.`,
    ],
    scenarios: book.scenarios, repro: book.repro,
  }, results);
}
