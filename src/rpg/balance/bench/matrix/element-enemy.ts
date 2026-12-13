// matrix.element-enemy (owner: MATRIX; the owner's brief sections 8.2, 3.3, 10.2 to 10.4, 13): the eight elements,
// root only and each of the three branches up to and including its keystone, on two carrier guns, against the
// archetypes, beside the same carrier without an element. Two kinds of figure per cell, both from the runs:
//  - direct effect: the damage and the share of threat eliminated the element adds (paired over seeds against the
//    carrier without it; STATS comparePaired), and the element's own damage (telemetry);
//  - tactical contribution: the element section of the telemetry (status time, freezes, pulls, armour removed,
//    extra damage through vulnerability, healing prevented, spreads, explosions, chains, zones) and the walking the
//    enemies lost, beside the carrier without it.
//
// The carriers (a choice of this benchmark): the Gatling (gunner/spec/rapid) and the Heavy Artillery cannon
// (cannon/spec/heavy). An element is applied by a tower's hits, and these two are the two ways of hitting: the
// Gatling many small hits on one target, the Heavy Artillery fewer hits on everything in a blast. Both are the
// carriers of the game's older element report (scripts/rpg-balance.ts ELEMENT_PARTNERS), so the figures compare.
// Level 38: 13 element points, exactly one whole branch (ELEMENT_RULES.branchCost), so a branch row holds its
// keystone and nothing of another branch; the root rows spend no element point.
//
// Browser-safe.
import { ELEMENT_IDS, type ArchetypeId, type ElementId, type WeaponId } from '../../../contract';
import { ELEMENTS } from '../../../data';
import { BRIEF_ELEMENT_EXPECTATIONS } from '../../targets';
import type { BalanceScenario } from '../../scenario/types';
import { BENCH_SCHEMA, type BenchCell, type BenchColumn, type BenchmarkResult, type BenchRow, type Repro } from '../types';
import { bySeed, cellFigures, gradedOf, firstRuns, relativeCell, seedCell, optionsTag, pairedAgainst, perSeed, r6, relative, reproOf, runShare, samplesByCell, scenarioFileOf, seal } from './cells';
import { ENEMIES_13, buildLabel, formKey, scenarioId, streamScenario, variationTag, variations, waveForLevel } from './generate';
import { verdict } from './grade';
import { panelOf, runPlan } from './run';
import { MIN_REFERENCE, type AssembleOptions, type MatrixCommon, type MatrixPlan, type PlannedRun, type RunSample, type VariationPanel } from './types';
import { mean } from '../../stats';

export const ELEMENT_ENEMY_KIND = 'matrix.element-enemy';

/** The carriers and why (see the header). */
export const CARRIERS: readonly { key: string; reason: string }[] = [
  { key: formKey('gunner', 'rapid'), reason: 'many small hits on one target (the Gatling): an element applied often' },
  { key: formKey('cannon', 'heavy'), reason: 'hits on every enemy in a blast (the Heavy Artillery): an element applied to a group' },
];
export const ELEMENT_LEVEL = 38;

/** The game's own words of what each element is good against (src/rpg/data/elements `counters`), read as
 *  archetypes by this benchmark: a claim to compare with, never a measurement. */
export const COUNTER_ARCHETYPES: Readonly<Record<string, readonly ArchetypeId[]>> = {
  'Crowds': ['swarm', 'splitter', 'carrier', 'broodmother'],
  'Tough enemies': ['juggernaut', 'revenant', 'guardian'],
  'Fast enemies': ['runner', 'phantom'],
  'Armour': ['bulwark', 'guardian'],
  'Shields': ['sentinel', 'guardian'],
  'Healing': ['revenant', 'medic'],
  'Bosses': ['juggernaut'],
};
export function expectedArchetypes(el: ElementId): ArchetypeId[] {
  return [...new Set(ELEMENTS[el].counters.flatMap((c) => COUNTER_ARCHETYPES[c] ?? []))];
}

export interface ElementEnemyOptions extends MatrixCommon {
  carriers?: string[];
  elements?: ElementId[];
  /** 'root' and branch ids (or words of their names); default the root and every branch. */
  variants?: string[];
  enemies?: string[];
  level?: number;
}

/** Heavier streams than tower-enemy's: the level-38 carriers eliminate the whole of lighter ones, and an element's
 *  effect on the share eliminated only shows where the carrier alone does not. */
export const ELEMENT_ENEMY_QUICK: VariationPanel = { lanes: ['straight'], densities: [16], spacings: ['stream'], placements: ['best'], speeds: [1] };
export const ELEMENT_ENEMY_FULL: VariationPanel = { lanes: ['game', 'straight', 'bends'], densities: [16, 32], spacings: ['stream'], placements: ['best'], speeds: [1] };
/** The quick setting's columns: the neutral Grunt and one archetype for each word of the elements' counters. */
export const ELEMENT_ENEMY_QUICK_ENEMIES: readonly ArchetypeId[] = ['grunt', 'swarm', 'runner', 'juggernaut', 'bulwark', 'sentinel', 'revenant', 'medic', 'carrier'];

export interface ElementEnemyCell {
  row: string;
  carrier: string;
  build: string;
  label: string;
  element: ElementId | null;
  /** 'none' (the carrier alone), 'root', or a branch id. */
  variant: string;
  enemy: string;
  level: number;
  wave: number;
}

export function planElementEnemy(o: ElementEnemyOptions = {}): MatrixPlan<ElementEnemyCell> {
  const quick = !!o.quick;
  const seeds = o.seeds?.length ? o.seeds : quick ? [1] : [1, 2, 3];
  const level = o.level ?? ELEMENT_LEVEL;
  const wave = waveForLevel(level);
  const carriers = o.carriers?.length ? o.carriers : CARRIERS.map((c) => c.key);
  const elements = o.elements?.length ? o.elements : [...ELEMENT_IDS];
  for (const e of elements) if (!ELEMENT_IDS.includes(e)) throw new Error(`no element '${e}' (${ELEMENT_IDS.join(', ')})`);
  const enemies = o.enemies?.length ? o.enemies : quick ? [...ELEMENT_ENEMY_QUICK_ENEMIES] : [...ENEMIES_13];
  const panel = panelOf(o, ELEMENT_ENEMY_QUICK, ELEMENT_ENEMY_FULL);
  const vars = variations(panel);
  const configId = o.config ?? 'production';
  const custom = !!(o.carriers?.length || o.elements?.length || o.variants?.length || o.enemies?.length || o.level || o.seeds?.length || o.lanes?.length || o.densities?.length || o.sizing);
  const id = `${quick ? 'quick' : 'full'}${custom ? `-${optionsTag({ c: o.carriers, e: o.elements, v: o.variants, n: o.enemies, l: o.level, s: o.seeds, p: panel, z: o.sizing })}` : ''}${configId !== 'production' ? `-${configId}` : ''}`;
  const cells: ElementEnemyCell[] = [];
  const runs: PlannedRun[] = [];
  for (const carrier of carriers) {
    const rows: { build: string; element: ElementId | null; variant: string }[] = [{ build: carrier, element: null, variant: 'none' }];
    for (const el of elements) {
      const all = ['root', ...ELEMENTS[el].branches.map((b) => b.id)];
      const want = o.variants?.length ? all.filter((v) => o.variants!.some((w) => v === w || v.includes(w))) : all;
      for (const v of want) rows.push({ build: `${carrier}/el:${el}:${v}`, element: el, variant: v });
    }
    for (const r of rows) for (const enemy of enemies) {
      const cell = cells.length;
      cells.push({ row: `${r.build}@${level}`, carrier, build: r.build, label: r.element ? `${buildLabel(carrier)} + ${ELEMENTS[r.element].name} ${r.variant === 'root' ? 'root' : ELEMENTS[r.element].branches.find((b) => b.id === r.variant)?.name ?? r.variant}` : `${buildLabel(carrier)} (no element)`, element: r.element, variant: r.variant, enemy, level, wave });
      for (const v of vars) {
        const sid = scenarioId('mx-ee', r.build, `l${level}`, enemy, variationTag(v), o.sizing === 'health' ? 'hp' : '');
        const scenario = streamScenario({ id: sid, towers: [{ build: r.build, level }], enemy, wave, variation: v, sizing: o.sizing, config: configId, tags: ['matrix', 'element-enemy'] });
        for (const seed of seeds) runs.push({ cell, variation: v, scenario, seed });
      }
    }
  }
  return {
    kind: ELEMENT_ENEMY_KIND, id,
    title: `Elements against enemies (${quick ? 'quick' : 'full'}: level ${level}, ${carriers.length} carrier(s), ${seeds.length} seed(s), ${vars.length} variation(s))`,
    command: o.command ?? `bun scripts/balance.ts matrix element-enemy${quick ? ' --quick' : ''}`,
    configId, seeds, panel, cells, runs, detail: 'totals',
    notes: [
      `Carriers: ${CARRIERS.map((c) => `${c.key} (${c.reason})`).join('; ')}. The same streams as tower-enemy, at level ${level} (wave ${wave}).`,
      `Level ${level}: 13 element points, one whole branch with its keystone; a root row spends no element point. The carrier without an element is the reference of every row.`,
      'Direct effect: what the element adds to effective damage and to the share of threat eliminated, paired over seeds against the carrier without it (STATS comparePaired); with fewer than 3 seeds the verdict is "too few samples".',
      'Tactical contribution: the telemetry\'s element section and the tiles of walking the enemies lost, beside the carrier without the element. Slows are not attributed to an element by the engine; with one tower on the board, the difference to the carrier alone is the element\'s.',
      `Relative effectiveness: the removal rate (threat eliminated per second the tower had a target) against the median of the comparable rows in the column (root rows together, branch rows together, on the same carrier); at or below ${MIN_REFERENCE} no ratio.`,
      'Expected: the archetypes the element\'s own picker text names (data counters, read as archetypes here), and the brief\'s words (section 13): both claims (hypothesis), not targets with a grade.',
    ],
  };
}

export function assembleElementEnemy(plan: MatrixPlan<ElementEnemyCell>, samples: readonly RunSample[], o: AssembleOptions = {}): BenchmarkResult {
  const byCell = samplesByCell(plan, samples);
  const first = firstRuns(plan);
  const file = o.scenarioFile ?? scenarioFileOf(plan.kind, plan.id);
  const figs = plan.cells.map((_, i) => cellFigures(byCell[i], plan.seeds, 'threat'));
  const kindOf = (c: ElementEnemyCell) => (c.variant === 'none' ? 'none' : c.variant === 'root' ? 'root' : 'branch');
  const gk = (c: ElementEnemyCell) => `${c.carrier}|${kindOf(c)}|${c.enemy}`;
  const groups = new Map<string, number[]>();
  plan.cells.forEach((c, i) => { const k = gk(c); groups.set(k, [...(groups.get(k) ?? []), i]); });
  const rels = plan.cells.map((c, i) => relative(figs[i], (groups.get(gk(c)) ?? []).map((j) => gradedOf(figs[j])), c.enemy === 'grunt'));
  const baseOf = plan.cells.map((c) => plan.cells.findIndex((d) => d.carrier === c.carrier && d.variant === 'none' && d.enemy === c.enemy));
  const repro: Repro[] = [];
  const scenarios: Record<string, BalanceScenario> = {};
  const reproIndex = plan.cells.map((_, i) => {
    const r = first[i];
    if (!r) return -1;
    repro.push(reproOf(r, byCell[i][0], plan.configId, file));
    scenarios[r.scenario.id] = r.scenario;
    return repro.length - 1;
  });
  const enemies = [...new Set(plan.cells.map((c) => c.enemy))];
  const rows = [...new Set(plan.cells.map((c) => c.row))];
  /** A measured figure of the element section with its spread over seeds (mean per run within a seed). */
  const elCell = (i: number, f: (e: NonNullable<RunSample['element']>) => number, note?: string): BenchCell =>
    seedCell(bySeed(byCell[i], plan.seeds, (runs) => mean(runs.map((s) => (s.element ? f(s.element) : 0)))), note);

  const gradeRows: BenchRow[] = rows.map((row) => {
    const xs = plan.cells.map((c, i) => ({ c, i })).filter((x) => x.c.row === row);
    const cells: Record<string, BenchCell> = {};
    for (const { c, i } of xs) {
      const rel = rels[i], v = verdict(rel, null);
      const exp = c.element ? expectedArchetypes(c.element).includes(c.enemy as ArchetypeId) : false;
      cells[c.enemy] = {
        ...relativeCell(rel, figs[i]), ...(v.grade ? { band: v.grade } : {}),
        target: c.element ? (exp ? 'expected' : null) : null, meets: null,
        note: rel.ratio.ok ? `${v.note}${exp ? '; one of the archetypes the element\'s picker text names (hypothesis)' : ''}` : rel.ratio.message,
        ...(reproIndex[i] >= 0 ? { repro: [reproIndex[i]] } : {}),
      };
    }
    return { key: row, label: xs[0].c.label, group: `${xs[0].c.carrier} ${kindOf(xs[0].c)}`, cells };
  });

  const cols: BenchColumn[] = [
    { key: 'carrier', label: 'carrier', provenance: 'measured' },
    { key: 'element', label: 'element', provenance: 'measured' },
    { key: 'variant', label: 'variant', provenance: 'measured', description: 'none (the carrier alone), root, or the branch bought whole with its keystone.' },
    { key: 'enemy', label: 'enemy', provenance: 'measured' },
    { key: 'rate', label: 'removal rate', unit: 'threat/s', provenance: 'derived', higherIsBetter: true, description: 'Threat the tower eliminated per second it had a target, per seed over its runs: the graded figure.' },
    { key: 'share', label: 'threat eliminated', unit: '%', provenance: 'derived', higherIsBetter: true, description: 'As in tower-enemy: per seed over the variations, then over the seeds.' },
    { key: 'shareAdded', label: 'share added', unit: '%', provenance: 'derived', higherIsBetter: true, description: 'Share minus the carrier alone\'s, paired over seeds (STATS comparePaired); verdict in the cell.' },
    { key: 'effective', label: 'effective damage', unit: 'damage', provenance: 'measured', higherIsBetter: true, description: 'Health and shield removed by the tower, mean per run.' },
    { key: 'effectiveAdded', label: 'damage added', unit: 'damage', provenance: 'derived', higherIsBetter: true, description: 'Effective damage minus the carrier alone\'s, paired over seeds (STATS comparePaired).' },
    { key: 'elementDamage', label: 'element damage', unit: 'damage', provenance: 'measured', description: 'The element\'s own effective damage (telemetry elements.<id>.damage), mean per run.' },
    { key: 'statusSeconds', label: 'status enemy-s', unit: 's', provenance: 'measured', description: 'Enemy-seconds under the element\'s status, mean per run.' },
    { key: 'freezeSeconds', label: 'freeze s', unit: 's', provenance: 'measured' },
    { key: 'pullTiles', label: 'pulled tiles', unit: 'tiles', provenance: 'measured' },
    { key: 'armourRemoved', label: 'armour removed', unit: 'damage', provenance: 'measured', description: 'Damage regained through the element\'s shred.' },
    { key: 'vulnerability', label: 'vulnerability', unit: 'damage', provenance: 'measured', description: 'Damage added through the element\'s exposed.' },
    { key: 'healingPrevented', label: 'healing prevented', unit: 'hp', provenance: 'measured', description: 'Healing and regeneration the element\'s cuts held back.' },
    { key: 'lastingShare', label: 'lasting share', unit: '%', provenance: 'derived', description: 'Damage over time plus zone damage over the tower\'s effective damage (telemetry damage by cause), per seed over its runs.' },
    { key: 'triggers', label: 'triggers', provenance: 'measured', description: 'The element\'s spreads, explosions and chains together per run (mean; each apart in the note).' },
    { key: 'walkLost', label: 'walking lost', unit: 'tiles', provenance: 'measured', description: 'Tiles of walking all enemies lost to slows and stuns, mean per run.' },
    { key: 'walkLostAdded', label: 'walking lost added', unit: 'tiles', provenance: 'derived', description: 'Minus the carrier alone\'s, paired over seeds (STATS comparePaired).' },
    { key: 'relative', label: 'relative', unit: 'x', provenance: 'derived', description: 'Removal rate over the median of the comparable rows (root or branch rows of the same carrier) in the column.' },
    { key: 'grade', label: 'grade', provenance: 'derived', description: 'Band of the relative effectiveness (BRIEF_BANDS, hypothesis).' },
    { key: 'expected', label: 'expected', provenance: 'hypothesis', description: 'Whether the element\'s picker text names this archetype (data counters as read here).' },
    { key: 'brief', label: 'brief', provenance: 'hypothesis', description: 'The brief\'s words for the element (section 13).' },
  ];
  const longRows: BenchRow[] = plan.cells.map((c, i) => {
    const f = figs[i], b = baseOf[i], rel = rels[i], v = verdict(rel, null);
    const repro = reproIndex[i] >= 0 ? { repro: [reproIndex[i]] } : {};
    const isBase = c.variant === 'none' || b < 0;
    const cmp = (g: (s: RunSample) => number | null) => isBase ? null : pairedAgainst(perSeed(byCell[i], plan.seeds, g), perSeed(byCell[b], plan.seeds, g));
    const sc = cmp((s) => runShare(s, 'threat'));
    const ec = cmp((s) => s.tower.effective);
    const cmpCell = (x: ReturnType<typeof cmp>): BenchCell => (x
      ? { value: r6(x.difference), verdict: x.verdict, low: r6(x.interval.low), high: r6(x.interval.high), sd: r6(x.differences?.sd ?? null), n: x.a.n, note: x.reason }
      : { value: null, note: 'the reference row' });
    const wc = cmp((s) => s.enemies.slowTiles + s.enemies.stunTiles);
    return {
      key: `${c.row}|${c.enemy}`, label: `${c.label} against ${c.enemy}`, group: c.carrier,
      cells: {
        carrier: c.carrier, element: c.element ?? 'none', variant: c.variant, enemy: c.enemy,
        rate: { ...f.stat.rate, ...repro }, share: { ...f.stat.share, ...repro },
        shareAdded: cmpCell(sc), effective: f.stat.effective, effectiveAdded: cmpCell(ec), lastingShare: f.stat.lastingShare,
        elementDamage: elCell(i, (e) => e.effective), statusSeconds: elCell(i, (e) => e.statusSeconds), freezeSeconds: elCell(i, (e) => e.freezeSeconds),
        pullTiles: elCell(i, (e) => e.pullTiles), armourRemoved: elCell(i, (e) => e.armourRemoved), vulnerability: elCell(i, (e) => e.vulnerability),
        healingPrevented: elCell(i, (e) => e.healingPrevented + e.regenerationPrevented),
        triggers: elCell(i, (e) => e.spreads + e.explosions + e.chains, `spreads ${elCell(i, (e) => e.spreads).value} / explosions ${elCell(i, (e) => e.explosions).value} / chains ${elCell(i, (e) => e.chains).value} a run`),
        walkLost: f.stat.walkLost, walkLostAdded: cmpCell(wc),
        relative: relativeCell(rel, f), grade: v.grade,
        expected: c.element ? (expectedArchetypes(c.element).includes(c.enemy as ArchetypeId) ? 'yes' : 'no') : null,
        brief: c.element ? BRIEF_ELEMENT_EXPECTATIONS[c.element] : null,
      },
    };
  });

  // per element and variant: in how many columns it clearly adds to the share (with enough seeds)
  const addRows: BenchRow[] = [];
  for (const row of rows) {
    const xs = plan.cells.map((c, i) => ({ c, i })).filter((x) => x.c.row === row && x.c.variant !== 'none');
    if (!xs.length) continue;
    let up = 0, down = 0, none = 0, few = 0;
    const exp: string[] = [];
    for (const { c, i } of xs) {
      const b = baseOf[i];
      const x = b >= 0 ? pairedAgainst(perSeed(byCell[i], plan.seeds, (s) => runShare(s, 'threat')), perSeed(byCell[b], plan.seeds, (s) => runShare(s, 'threat'))) : null;
      if (!x || x.verdict === 'too-few-samples') few++; else if (x.verdict === 'clearly-higher') up++; else if (x.verdict === 'clearly-lower') down++; else none++;
      if (c.element && expectedArchetypes(c.element).includes(c.enemy as ArchetypeId)) exp.push(c.enemy);
    }
    addRows.push({ key: row, label: xs[0].c.label, group: xs[0].c.carrier, cells: { higher: up, lower: down, noClear: none, tooFew: few, expected: exp.join(', ') || null } });
  }

  const summary = [
    `Measured: ${plan.runs.length} runs, ${rows.length} rows (carriers alone and with each element's root and branches) against ${enemies.length} archetypes, ${plan.seeds.length} seed(s).`,
    'Each cell has the share of threat eliminated (ungraded) and the relative effectiveness of its removal rate, what the element adds against the carrier alone (paired over seeds), and its tactical figures from the telemetry.',
    'Which archetypes an element is expected to counter is the game\'s picker text and the brief\'s words, both claims; nothing here is a target grade.',
  ].join(' ');
  return seal({
    schema: BENCH_SCHEMA, kind: plan.kind, id: plan.id, title: plan.title, summary, command: plan.command,
    engine: o.engine ?? '', config: { id: plan.configId, hash: o.configHash ?? '', ...(o.configVersion !== undefined ? { version: o.configVersion } : {}) }, seeds: plan.seeds, runs: plan.runs.length,
    tables: [
      { id: 'grades', title: 'Elements against enemies: relative effectiveness', rowLabel: 'carrier and element', view: 'heatmap', rows: gradeRows,
        columns: enemies.map((e) => ({ key: e, label: e, unit: 'x', provenance: 'derived' as const, higherIsBetter: true, description: `Removal rate against ${e} (threat eliminated per second with a target) over the median of the comparable rows; band; 'expected' when the element's picker text names it (hypothesis).` })),
        description: 'Each cell: the removal rate relative to the median of the comparable rows (root rows, branch rows, on the same carrier) and its band. The carrier alone is its own group.' },
      { id: 'effects', title: 'Direct effect and tactical contribution', rowLabel: 'element against enemy', view: 'table', columns: cols, rows: longRows,
        description: 'What the element adds (paired against the carrier alone) and what it did (telemetry element section, walking lost).' },
      { id: 'added', title: 'Where the element clearly adds to the share eliminated', rowLabel: 'carrier and element', view: 'table', rows: addRows,
        columns: [
          { key: 'higher', label: 'clearly higher', provenance: 'derived' }, { key: 'lower', label: 'clearly lower', provenance: 'derived' },
          { key: 'noClear', label: 'no clear difference', provenance: 'derived' }, { key: 'tooFew', label: 'too few seeds', provenance: 'derived' },
          { key: 'expected', label: 'expected (picker text)', provenance: 'hypothesis' },
        ],
        description: 'Columns (archetypes) by STATS\' paired verdict on the share of threat eliminated against the carrier alone.' },
    ],
    notes: plan.notes, scenarios, repro,
  });
}

export function elementEnemyMatrix(o: ElementEnemyOptions = {}, run: (plan: MatrixPlan<ElementEnemyCell>) => RunSample[] = (p) => runPlan(p)): BenchmarkResult {
  const plan = planElementEnemy(o);
  return assembleElementEnemy(plan, run(plan), { scenarioFile: o.scenarioFile });
}

export type { WeaponId };
