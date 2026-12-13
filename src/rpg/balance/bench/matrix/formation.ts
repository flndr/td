// matrix.formation (owner: MATRIX; the owner's brief section 6.2 "formation benchmark", 8.1, 8.4, 10.2 to 10.4):
// guns (their forms) and elements (on the element matrix's carriers) against formations: the game's thirteen
// (src/rpg/data/waves FORMATIONS: parts, shares, group size, intervals, order, synergy) and hand-made ones (a dense
// swarm, tanks with medics, bulwarks with a guardian, carriers). What a formation tests beyond its parts: targeting
// (target switches), density (enemy grouping, area and chain damage), overkill and triggered effects (the
// element's spreads, explosions, chains).
//
// Browser-safe.
import { ELEMENT_IDS, type ElementId, type WeaponId } from '../../../contract';
import { ELEMENTS } from '../../../data';
import type { BalanceScenario } from '../../scenario/types';
import { mean } from '../../stats';
import { BENCH_SCHEMA, type BenchCell, type BenchColumn, type BenchmarkResult, type BenchRow, type Repro } from '../types';
import { cellFigures, firstRuns, optionsTag, r6, relative, reproOf, samplesByCell, scenarioFileOf, seal } from './cells';
import { CARRIERS, ELEMENT_LEVEL } from './element-enemy';
import { FORMATION_KEYS, GUNS, HAND_FORMATIONS, WILDCARDS, buildLabel, formKeys, formationName, formationScenario, scenarioId, variationTag, variations, waveForLevel } from './generate';
import { verdict } from './grade';
import { panelOf, runPlan } from './run';
import { MIN_REFERENCE, type MatrixCommon, type MatrixPlan, type PlannedRun, type RunSample, type VariationPanel } from './types';

export const FORMATION_KIND = 'matrix.formation';

export interface FormationOptions extends MatrixCommon {
  guns?: WeaponId[];
  levels?: number[];
  formations?: string[];
  /** Rows: the guns' forms, element rows on the carriers, or both (default: forms in quick, both in full). */
  rows?: ('forms' | 'elements')[];
  elements?: ElementId[];
}

export const FORMATION_QUICK: VariationPanel = { lanes: ['straight'], densities: [4, 16], spacings: ['stream'], placements: ['best'], speeds: [1] };
export const FORMATION_FULL: VariationPanel = { lanes: ['game', 'straight', 'bends'], densities: [4, 16], spacings: ['stream'], placements: ['best'], speeds: [1] };
/** The element rows' carrier in a formation: the Heavy Artillery (it applies its element to a group). */
export const FORMATION_CARRIER = 'cannon/spec/heavy';

export interface FormationCell {
  row: string;
  build: string;
  label: string;
  group: string;
  level: number;
  formation: string;
  wave: number;
}

export function planFormation(o: FormationOptions = {}): MatrixPlan<FormationCell> {
  const quick = !!o.quick;
  const seeds = o.seeds?.length ? o.seeds : quick ? [1] : [1, 2, 3];
  const levels = o.levels?.length ? o.levels : quick ? [20] : [20, 40];
  const formations = o.formations?.length ? o.formations : [...FORMATION_KEYS];
  for (const f of formations) if (!FORMATION_KEYS.includes(f)) throw new Error(`no formation '${f}' (${FORMATION_KEYS.join(', ')})`);
  const rowKinds = o.rows?.length ? o.rows : quick ? ['forms'] : ['forms', 'elements'];
  const guns = o.guns?.length ? o.guns : [...GUNS];
  const elements = o.elements?.length ? o.elements : [...ELEMENT_IDS];
  const panel = panelOf(o, FORMATION_QUICK, FORMATION_FULL);
  const vars = variations(panel);
  const configId = o.config ?? 'production';
  const custom = !!(o.guns?.length || o.levels?.length || o.formations?.length || o.rows?.length || o.elements?.length || o.seeds?.length || o.lanes?.length || o.densities?.length || o.spacings?.length);
  const id = `${quick ? 'quick' : 'full'}${custom ? `-${optionsTag({ g: o.guns, l: o.levels, f: o.formations, r: o.rows, e: o.elements, s: o.seeds, p: panel })}` : ''}${configId !== 'production' ? `-${configId}` : ''}`;
  const rows: { build: string; level: number; group: string; label: string }[] = [];
  if (rowKinds.includes('forms')) for (const level of levels) {
    if (level < 12) throw new Error(`formation rows are forms: level ${level} is below 12`);
    for (const g of guns) for (const b of formKeys(g)) rows.push({ build: b, level, group: `level ${level} forms`, label: `${buildLabel(b)} L${level}` });
  }
  if (rowKinds.includes('elements')) for (const c of CARRIERS.filter((x) => x.key === FORMATION_CARRIER)) {
    rows.push({ build: c.key, level: ELEMENT_LEVEL, group: `${c.key} elements`, label: `${buildLabel(c.key)} L${ELEMENT_LEVEL} (no element)` });
    for (const el of elements) for (const b of ELEMENTS[el].branches) {
      rows.push({ build: `${c.key}/el:${el}:${b.id}`, level: ELEMENT_LEVEL, group: `${c.key} elements`, label: `${buildLabel(c.key)} + ${ELEMENTS[el].name} ${b.name}` });
    }
  }
  const cells: FormationCell[] = [];
  const runs: PlannedRun[] = [];
  for (const r of rows) for (const formation of formations) {
    const cell = cells.length;
    const wave = waveForLevel(r.level);
    cells.push({ row: `${r.build}@${r.level}`, build: r.build, label: r.label, group: r.group, level: r.level, formation, wave });
    for (const v of vars) {
      const sid = scenarioId('mx-fo', r.build, `l${r.level}`, formation, variationTag(v));
      const scenario = formationScenario({ id: sid, towers: [{ build: r.build, level: r.level }], formation, wave, variation: v, config: configId, tags: ['matrix', 'formation'] });
      for (const seed of seeds) runs.push({ cell, variation: v, scenario, seed });
    }
  }
  return {
    kind: FORMATION_KIND, id,
    title: `Guns and elements against formations (${quick ? 'quick' : 'full'}: ${rows.length} rows, ${formations.length} formations, ${seeds.length} seed(s), ${vars.length} variation(s))`,
    command: o.command ?? `bun scripts/balance.ts matrix formation${quick ? ' --quick' : ''}`,
    configId, seeds, panel, cells, runs, detail: 'full',
    notes: [
      'One tower against a formation at the wave the game\'s pace expects for its level; the formation\'s shape is the game\'s data (parts and their threat shares, group size, interval, pause, order, synergy), its size density x one tower\'s share of that wave\'s threat; the gate is held.',
      'This is not the wave generator\'s own wave (no modifiers, tiers, budget curve or wave multipliers): PROGRESS measures campaign waves.',
      `Wildcard parts: ${Object.entries(WILDCARDS).map(([k, v]) => `${k} takes ${v.join(', ')}`).join('; ')}.`,
      `Hand-made formations (their parts merged as an escort): ${HAND_FORMATIONS.map((h) => `${h.id} (${h.parts.map((p) => `${p.bodies} ${p.archetype}`).join(' : ')})`).join('; ')}.`,
      'The bodies are laid out by the wave generator\'s own rule: packs of the group size, fitted into the formation\'s length x the wave\'s duration (a higher density sends more bodies in the same time). Spacing "packs": half that time.',
      `Element rows: each element\'s three branches with their keystones on ${FORMATION_CARRIER} at level ${ELEMENT_LEVEL} (a carrier that applies its element to a group), beside it without an element.`,
      `Relative effectiveness: the share against the median of the comparable rows in the column (forms of the same level; element rows of the same carrier); at or below ${MIN_REFERENCE} no ratio. No target table exists for formations.`,
      'Grouping (enemies within one tile of an enemy) is sampled by the telemetry at full detail.',
    ],
  };
}

export function assembleFormation(plan: MatrixPlan<FormationCell>, samples: readonly RunSample[], o: { engine?: string; configHash?: string; scenarioFile?: string } = {}): BenchmarkResult {
  const byCell = samplesByCell(plan, samples);
  const first = firstRuns(plan);
  const file = o.scenarioFile ?? scenarioFileOf(plan.kind, plan.id);
  const figs = plan.cells.map((_, i) => cellFigures(byCell[i], plan.seeds, 'threat'));
  const gk = (c: FormationCell) => `${c.group}|${c.formation}`;
  const groups = new Map<string, number[]>();
  plan.cells.forEach((c, i) => { const k = gk(c); groups.set(k, [...(groups.get(k) ?? []), i]); });
  const rels = plan.cells.map((c, i) => relative(figs[i], (groups.get(gk(c)) ?? []).map((j) => figs[j].share.mean), c.formation === 'assault'));
  const repro: Repro[] = [];
  const scenarios: Record<string, BalanceScenario> = {};
  const reproIndex = plan.cells.map((_, i) => {
    const r = first[i];
    if (!r) return -1;
    repro.push(reproOf(r, byCell[i][0], plan.configId, file));
    scenarios[r.scenario.id] = r.scenario;
    return repro.length - 1;
  });
  const formations = [...new Set(plan.cells.map((c) => c.formation))];
  const rows = [...new Set(plan.cells.map((c) => c.row))];
  const m = (i: number, f: (s: RunSample) => number) => r6(mean(byCell[i].map(f)) ?? 0);
  const share = (num: number, den: number): number | null => (den > 0 ? r6(num / den) : null);

  const gradeRows: BenchRow[] = rows.map((row) => {
    const xs = plan.cells.map((c, i) => ({ c, i })).filter((x) => x.c.row === row);
    const cells: Record<string, BenchCell> = {};
    for (const { c, i } of xs) {
      const rel = rels[i], v = verdict(rel, null);
      cells[c.formation] = { value: rel.ratio.ok ? r6(rel.ratio.value) : null, n: figs[i].seeds.length, ...(v.grade ? { band: v.grade } : {}), target: null, meets: null,
        note: rel.ratio.ok ? v.note : rel.ratio.message, ...(reproIndex[i] >= 0 ? { repro: [reproIndex[i]] } : {}) };
    }
    return { key: row, label: xs[0].c.label, group: xs[0].c.group, cells };
  });
  const cols: BenchColumn[] = [
    { key: 'formation', label: 'formation', provenance: 'measured' },
    { key: 'bodies', label: 'bodies', provenance: 'measured', description: 'Bodies introduced per run (offspring included), mean.' },
    { key: 'share', label: 'threat eliminated', unit: '%', provenance: 'derived', higherIsBetter: true },
    { key: 'escaped', label: 'escaped', unit: 'bodies', provenance: 'measured', higherIsBetter: false },
    { key: 'clear', label: 'time to clear', unit: 's', provenance: 'measured', higherIsBetter: false },
    { key: 'effective', label: 'effective damage', unit: 'damage', provenance: 'measured', higherIsBetter: true },
    { key: 'overkill', label: 'overkill', unit: 'damage', provenance: 'measured' },
    { key: 'overkillShare', label: 'overkill share', unit: '%', provenance: 'derived', description: 'Overkill over raw damage attempted (summed means).' },
    { key: 'efficiency', label: 'damage efficiency', unit: 'x', provenance: 'derived', description: 'STATS damageEfficiency over the summed runs.' },
    { key: 'switches', label: 'target switches', provenance: 'measured', description: 'The tower\'s target switches per run (telemetry targets.switched), mean.' },
    { key: 'grouping', label: 'grouping', provenance: 'measured', description: 'Mean other enemies within one tile of an enemy (telemetry, sampled, full detail).' },
    { key: 'areaShare', label: 'area share', unit: '%', provenance: 'derived', description: 'Area damage (explosions and zones) over all effective damage.' },
    { key: 'chainShare', label: 'chain share', unit: '%', provenance: 'derived', description: 'Chain damage over all effective damage.' },
    { key: 'triggers', label: 'spreads / explosions / chains', provenance: 'measured', description: 'The element\'s triggered effects per run (mean); none without an element.' },
    { key: 'relative', label: 'relative', unit: 'x', provenance: 'derived' },
    { key: 'grade', label: 'grade', provenance: 'derived', description: 'Band of the relative effectiveness (BRIEF_BANDS, hypothesis).' },
  ];
  const longRows: BenchRow[] = plan.cells.map((c, i) => {
    const f = figs[i], rel = rels[i], v = verdict(rel, null);
    const repro = reproIndex[i] >= 0 ? { repro: [reproIndex[i]] } : {};
    const eff = m(i, (s) => s.tower.effective) ?? 0;
    const g = byCell[i].map((s) => s.grouping).filter((x): x is number => x !== null);
    const el = (k: 'spreads' | 'explosions' | 'chains') => m(i, (s) => (s.element ? s.element[k] : 0));
    return {
      key: `${c.row}|${c.formation}`, label: `${c.label} against ${formationName(c.formation)}`, group: c.group,
      cells: {
        formation: c.formation, bodies: m(i, (s) => s.bodies.introduced),
        share: { value: f.share.mean, n: f.seeds.length, low: f.share.low, high: f.share.high, ...repro },
        escaped: f.escaped, clear: f.timeToClear === null ? { value: null, note: 'no run eliminated every body' } : { value: f.timeToClear, n: f.clearedRuns },
        effective: f.effective, overkill: f.overkill,
        overkillShare: f.overkill !== null && f.raw ? share(f.overkill, f.raw) : null, efficiency: f.efficiency,
        switches: f.switched, grouping: g.length ? r6(mean(g)) : null,
        areaShare: share(m(i, (s) => s.categories.area) ?? 0, eff), chainShare: share(m(i, (s) => s.categories.chain) ?? 0, eff),
        triggers: `${el('spreads')} / ${el('explosions')} / ${el('chains')}`,
        relative: rel.ratio.ok ? r6(rel.ratio.value) : { value: null, note: rel.ratio.message }, grade: v.grade,
      },
    };
  });
  const summary = [
    `Measured: ${plan.runs.length} runs, ${rows.length} rows against ${formations.length} formations (${formations.map(formationName).join(', ')}), ${plan.seeds.length} seed(s).`,
    'Each cell has the share of threat eliminated and its relative effectiveness against the comparable rows, and what the formation tests: target switches, grouping, area and chain shares, overkill and the element\'s triggered effects.',
    'No target table exists for formations; the bands are the brief\'s hypothesis.',
  ].join(' ');
  return seal({
    schema: BENCH_SCHEMA, kind: plan.kind, id: plan.id, title: plan.title, summary, command: plan.command,
    engine: o.engine ?? '', config: { id: plan.configId, hash: o.configHash ?? '' }, seeds: plan.seeds, runs: plan.runs.length,
    tables: [
      { id: 'grades', title: 'Formations: relative effectiveness', rowLabel: 'build', view: 'heatmap', rows: gradeRows,
        columns: formations.map((f) => ({ key: f, label: formationName(f), unit: 'x', provenance: 'derived' as const, higherIsBetter: true, description: `Share of the ${formationName(f)} formation's threat eliminated over the median of the comparable rows.` })),
        description: 'Each cell: the share of threat eliminated relative to the median of the comparable rows (forms of one level, or element rows of one carrier), and its band.' },
      { id: 'cells', title: 'Targeting, density, overkill and triggered effects', rowLabel: 'build against formation', view: 'table', columns: cols, rows: longRows,
        description: 'Measured and derived figures of every cell.' },
    ],
    notes: plan.notes, scenarios, repro,
  });
}

export function formationMatrix(o: FormationOptions = {}, run: (plan: MatrixPlan<FormationCell>) => RunSample[] = (p) => runPlan(p)): BenchmarkResult {
  const plan = planFormation(o);
  return assembleFormation(plan, run(plan), { scenarioFile: o.scenarioFile });
}
