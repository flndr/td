// matrix.tower-enemy (owner: MATRIX; the owner's brief sections 8.1, 10.1 to 10.4, 13): every gun (plain, and each
// of its three forms) at representative levels against each of the 13 archetypes (and, when asked, the offspring),
// alone, over a panel of lanes and densities and over seeds. A cell's main figure is the share of the threat the
// tower eliminated (measured); its grade is the relative effectiveness of that share against the median of the
// comparable builds in the same column (same level, plain with plain, forms with forms; STATS), put into the
// brief's bands (hypothesis) and set beside the owner's table (target) and the brief's table (hypothesis).
//
// Browser-safe: planTowerEnemy and assembleTowerEnemy are pure; towerEnemyMatrix runs the plan in this process.
import { OFFSPRING_IDS, type WeaponId } from '../../../contract';
import { scenarioHash } from '../../scenario/validate';
import type { BalanceScenario } from '../../scenario/types';
import { BENCH_SCHEMA, type BenchCell, type BenchColumn, type BenchmarkResult, type BenchRow, type Repro } from '../types';
import { cellFigures, firstRuns, optionsTag, r6, relative, reproOf, samplesByCell, scenarioFileOf, seal, type CellFigures } from './cells';
import { ENEMIES_13, GUNS, buildLabel, formKeys, isOffspring, plainKey, scenarioId, streamCount, streamScenario, variationTag, variations, waveForLevel } from './generate';
import { MATRIX_BANDS, briefTarget, gradeMeets, ownerTarget, verdict, type MeasuredGrade } from './grade';
import { panelOf, runPlan } from './run';
import { MIN_REFERENCE, type MatrixCommon, type MatrixPlan, type PlannedRun, type RunSample, type VariationPanel } from './types';

export const TOWER_ENEMY_KIND = 'matrix.tower-enemy';

export interface TowerEnemyOptions extends MatrixCommon {
  /** Rows shown (comparables of the same level and kind are always run, so the grades stay the same). */
  guns?: WeaponId[];
  levels?: number[];
  /** 'plain', 'form' or both (default both; level 1 has no form). */
  kinds?: ('plain' | 'form')[];
  /** Columns: archetypes (default all 13) and offspring ids when asked. */
  enemies?: string[];
  offspring?: boolean;
}

export const TOWER_ENEMY_QUICK: VariationPanel = { lanes: ['straight', 'bends'], densities: [1, 4, 16], spacings: ['stream'], placements: ['best'], speeds: [1] };
export const TOWER_ENEMY_FULL: VariationPanel = { lanes: ['game', 'straight', 'short', 'bends', 'long'], densities: [1, 4, 16], spacings: ['stream'], placements: ['best'], speeds: [1] };
export const TOWER_ENEMY_LEVELS = { quick: [1, 20], full: [1, 12, 20, 40] } as const;

export interface TowerEnemyCell {
  row: string;
  build: string;
  label: string;
  weapon: WeaponId;
  level: number;
  kind: 'plain' | 'form';
  enemy: string;
  wave: number;
  /** Shown in the tables (false: run only as a comparable). */
  shown: boolean;
  basis: 'threat' | 'bodies';
}

/** Every cell and run of the matrix, in a fixed order (level, kind, gun, build, enemy; variations; seeds). */
export function planTowerEnemy(o: TowerEnemyOptions = {}): MatrixPlan<TowerEnemyCell> {
  const quick = !!o.quick;
  const seeds = o.seeds?.length ? o.seeds : quick ? [1] : [1, 2, 3];
  const levels = o.levels?.length ? o.levels : [...(quick ? TOWER_ENEMY_LEVELS.quick : TOWER_ENEMY_LEVELS.full)];
  const kinds = o.kinds?.length ? o.kinds : ['plain', 'form'] as const;
  const enemies = o.enemies?.length ? o.enemies : [...ENEMIES_13, ...(o.offspring ? OFFSPRING_IDS : [])];
  const shownGuns = o.guns?.length ? o.guns : [...GUNS];
  for (const g of shownGuns) if (!GUNS.includes(g)) throw new Error(`no gun '${g}' (${GUNS.join(', ')})`);
  const panel = panelOf(o, TOWER_ENEMY_QUICK, TOWER_ENEMY_FULL);
  const vars = variations(panel);
  const configId = o.config ?? 'production';
  const custom = !!(o.guns?.length || o.levels?.length || o.kinds?.length || o.enemies?.length || o.offspring || o.seeds?.length || o.lanes?.length || o.densities?.length || o.spacings?.length || o.placements?.length || o.speeds?.length || o.sizing);
  const id = `${quick ? 'quick' : 'full'}${custom ? `-${optionsTag({ g: o.guns, l: o.levels, k: o.kinds, e: o.enemies, o: o.offspring, s: o.seeds, p: panel, z: o.sizing })}` : ''}${configId !== 'production' ? `-${configId}` : ''}`;
  const cells: TowerEnemyCell[] = [];
  const runs: PlannedRun[] = [];
  for (const level of levels) {
    if (!Number.isInteger(level) || level < 1 || level > 40) throw new Error(`level ${level}: 1 to 40`);
    const wave = waveForLevel(level);
    for (const kind of kinds) {
      if (kind === 'form' && level < 12) continue;
      for (const weapon of GUNS) {
        const builds = kind === 'plain' ? [plainKey(weapon, level)] : formKeys(weapon);
        for (const build of builds) for (const enemy of enemies) {
          const cell = cells.length;
          cells.push({ row: `${build}@${level}`, build, label: `${buildLabel(build)} L${level}`, weapon, level, kind, enemy, wave, shown: shownGuns.includes(weapon), basis: isOffspring(enemy) ? 'bodies' : 'threat' });
          for (const v of vars) {
            const sid = scenarioId('mx-te', build, `l${level}`, enemy, variationTag(v), o.sizing === 'health' ? 'hp' : '');
            const scenario = streamScenario({ id: sid, towers: [{ build, level }], enemy, wave, variation: v, sizing: o.sizing, config: configId, tags: ['matrix', 'tower-enemy'] });
            for (const seed of seeds) runs.push({ cell, variation: v, scenario, seed });
          }
        }
      }
    }
  }
  const notes = [
    'One tower alone against a stream of one archetype at the wave the game\'s pace expects for its level (rules.ts PACE read backwards).',
    `The stream: ${o.sizing === 'health' ? 'equal health (Grunt health)' : 'equal threat (the game\'s threat costs)'} of density x one tower's share of that wave (budget / expected towers) over the wave's duration; the gate is held so every body dies or reaches it.`,
    `A cell is the mean over ${vars.length} variation(s) (${panel.lanes.join(', ')} lanes; densities ${panel.densities.join(', ')}${panel.spacings.length > 1 ? `; ${panel.spacings.join(', ')}` : ''}${panel.placements.length > 1 ? `; placements ${panel.placements.join(', ')}` : ''}${panel.speeds.length > 1 ? `; speeds x${panel.speeds.join(', x')}` : ''}) per seed, then over ${seeds.length} seed(s).`,
    'Comparable builds: the same level and kind (the plain guns together, the forms together), all six guns, whatever rows are shown; the build itself is one of them.',
    'Plain: the gun with its points spread evenly over its four lanes, no form. Forms: the game\'s bots\' lanes for the form. No second weapon, no element (element-enemy covers elements).',
    'Arc and Beam cover the owner\'s "Arc / Beam" column together: a plain row meets it when the better of the two plain guns of its level does; a form row is judged alone. The game has no Plasma.',
    'The owner\'s table is about the base weapons: the form rows show their gun\'s target for comparison; the brief says specialisations may alter it.',
    'Grades are bands of the relative effectiveness (BRIEF_BANDS, a hypothesis): ++ 130 to 180%, + 90 to 130%, ~ 65 to 90%, - 30 to 65%; >++ 180% and more and <- under 30% lie outside them; ++ is met by >++ and - by <-.',
    `A median of comparables at or below ${MIN_REFERENCE} (${MIN_REFERENCE * 100}% of the threat) gives no ratio and no verdict; with an interval that reaches bands that meet and bands that miss, no verdict either.`,
    'Bosses are left out. Only one tower: what towers do together is SUPPORT\'s and PROGRESS\'s.',
  ];
  if (o.offspring) notes.push('Offspring spawned by hand carry no threat of their own: their columns count bodies (share of bodies eliminated), sized by health.');
  return {
    kind: TOWER_ENEMY_KIND, id,
    title: `Guns against enemies (${quick ? 'quick' : 'full'}: levels ${levels.join(', ')}, ${seeds.length} seed(s), ${vars.length} variation(s))`,
    command: o.command ?? `bun scripts/balance.ts matrix tower-enemy${quick ? ' --quick' : ''}`,
    configId, seeds, panel, cells, runs, detail: 'totals', notes,
  };
}

const MARK = (m: boolean | null | undefined) => (m === true ? 'meets' : m === false ? 'misses' : 'no verdict');

/** The benchmark from a plan and its samples (in plan order). */
export function assembleTowerEnemy(plan: MatrixPlan<TowerEnemyCell>, samples: readonly RunSample[], o: { engine?: string; configHash?: string; scenarioFile?: string } = {}): BenchmarkResult {
  const byCell = samplesByCell(plan, samples);
  const first = firstRuns(plan);
  const file = o.scenarioFile ?? scenarioFileOf(plan.kind, plan.id);
  const figs: CellFigures[] = plan.cells.map((c, i) => cellFigures(byCell[i], plan.seeds, c.basis));
  // comparables: same level, kind and enemy
  const groupKey = (c: TowerEnemyCell) => `${c.level}|${c.kind}|${c.enemy}`;
  const groups = new Map<string, number[]>();
  plan.cells.forEach((c, i) => { const k = groupKey(c); groups.set(k, [...(groups.get(k) ?? []), i]); });
  const rels = plan.cells.map((c, i) => relative(figs[i], (groups.get(groupKey(c)) ?? []).map((j) => figs[j].share.mean), c.enemy === 'grunt'));
  const verdicts = plan.cells.map((c, i) => {
    const t = ownerTarget(c.weapon, c.enemy);
    return { target: t, ...verdict(rels[i], t?.grade ?? null) };
  });
  // Arc / Beam: a plain row meets the shared column when the better of the two plain guns does
  const joint = plan.cells.map((c, i) => {
    const v = verdicts[i];
    if (c.kind !== 'plain' || (c.weapon !== 'arc' && c.weapon !== 'beam') || !v.target) return { meets: v.meets, note: v.note };
    const other = plan.cells.findIndex((d) => d.kind === 'plain' && d.level === c.level && d.enemy === c.enemy && d.weapon === (c.weapon === 'arc' ? 'beam' : 'arc'));
    const ov = other >= 0 ? verdicts[other] : null;
    const both = [v.meets, ov?.meets ?? null];
    const meets = both.includes(true) ? true : both.every((x) => x === false) ? false : null;
    const og = other >= 0 ? verdicts[other].grade : null;
    return { meets, note: `${v.note}; the column is shared with ${c.weapon === 'arc' ? 'Beam' : 'Arc'} (${og ?? 'no grade'}): ${MARK(meets)}` };
  });
  const repro: Repro[] = [];
  const scenarios: Record<string, BalanceScenario> = {};
  const reproIndex = plan.cells.map((_, i) => {
    const r = first[i];
    if (!r) return -1;
    const s = byCell[i][0];
    repro.push(reproOf(r, s, plan.configId, file));
    scenarios[r.scenario.id] = r.scenario;
    return repro.length - 1;
  });

  const shown = plan.cells.map((c, i) => ({ c, i })).filter((x) => x.c.shown);
  const enemies = [...new Set(plan.cells.map((c) => c.enemy))];
  const rows = [...new Set(shown.map((x) => x.c.row))];

  // the grade table: rows builds, columns enemies
  const gradeColumns: BenchColumn[] = enemies.map((e) => ({ key: e, label: e, unit: 'x', provenance: 'derived', higherIsBetter: true,
    description: `Relative effectiveness against ${e}: the share of its threat this build eliminated over the median of the comparable builds' (STATS relativeEffectiveness); band and grade from the brief's bands (hypothesis); target: the owner's table (TARGET); meets: derived.` }));
  const gradeRows: BenchRow[] = rows.map((row) => {
    const xs = shown.filter((x) => x.c.row === row);
    const c0 = xs[0].c;
    const cells: Record<string, BenchCell> = {};
    for (const { c, i } of xs) {
      const v = verdicts[i], f = figs[i], rel = rels[i];
      const low = rel.ratio.ok && f.share.low !== null ? r6(f.share.low / rel.ratio.reference) : null;
      const high = rel.ratio.ok && f.share.high !== null ? r6(f.share.high / rel.ratio.reference) : null;
      cells[c.enemy] = {
        value: rel.ratio.ok ? r6(rel.ratio.value) : null, n: f.seeds.length, low, high,
        ...(v.grade ? { band: v.grade } : {}), target: v.target?.grade ?? null, meets: joint[i].meets,
        note: v.target?.note ? `${joint[i].note}` : rel.ratio.ok ? v.note : rel.ratio.message,
        ...(reproIndex[i] >= 0 ? { repro: [reproIndex[i]] } : {}),
      };
    }
    return { key: row, label: c0.label, group: `level ${c0.level} ${c0.kind}`, cells };
  });

  // the long table: every figure of every shown cell
  const cols: BenchColumn[] = [
    { key: 'level', label: 'level', provenance: 'measured', description: 'The tower\'s level (set by the test control).' },
    { key: 'kind', label: 'kind', provenance: 'measured', description: 'plain (no form) or form.' },
    { key: 'enemy', label: 'enemy', provenance: 'measured', description: 'The archetype of the stream.' },
    { key: 'wave', label: 'wave', provenance: 'derived', description: 'The wave the enemies take their scale from: the game\'s pace read backwards at the level.' },
    { key: 'bodies', label: 'bodies', provenance: 'measured', description: 'Bodies introduced per run (offspring included), mean.' },
    { key: 'effective', label: 'effective damage', unit: 'damage', provenance: 'measured', higherIsBetter: true, description: 'Health and shield removed, no overkill (telemetry damage.effective), mean per run.' },
    { key: 'overkill', label: 'overkill', unit: 'damage', provenance: 'measured', description: 'Damage beyond the health left on killing hits (telemetry), mean per run.' },
    { key: 'efficiency', label: 'damage efficiency', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'STATS damageEfficiency over the summed runs: (health + shield removed) / raw damage attempted (section 10.3; above 1 with crits and shield multipliers).' },
    { key: 'share', label: 'threat eliminated', unit: '%', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated / threat introduced (bodies for offspring), mean over variations per seed, then over seeds; interval: t over seeds.' },
    { key: 'escaped', label: 'escaped', unit: 'bodies', provenance: 'measured', higherIsBetter: false, description: 'Bodies that reached the gate, mean per run.' },
    { key: 'escapedThreat', label: 'threat escaped', unit: 'threat', provenance: 'measured', higherIsBetter: false, description: 'Threat that reached the gate, mean per run.' },
    { key: 'clear', label: 'time to clear', unit: 's', provenance: 'measured', higherIsBetter: false, description: 'Seconds until the last body was gone, over the runs in which every body was eliminated; null when none was.' },
    { key: 'sheetDps', label: 'sheet DPS', unit: 'dps', provenance: 'measured', description: 'The tower sheet\'s direct DPS (theoretical, the game\'s model: section 10.1), read from the fight.' },
    { key: 'effectiveDps', label: 'effective DPS', unit: 'dps', provenance: 'measured', higherIsBetter: true, description: 'Effective damage over the seconds the tower stood, mean per run.' },
    { key: 'relative', label: 'relative', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'Share over the median share of the comparable builds in this column (STATS relativeEffectiveness), or no ratio with the reason.' },
    { key: 'grade', label: 'grade', provenance: 'derived', description: 'The band of the relative effectiveness (BRIEF_BANDS, a hypothesis).' },
    { key: 'target', label: 'owner target', provenance: 'target', description: 'The owner\'s table of guns against enemies (gunTable(), BFG_ENEMY_SYSTEM_OWNER_SPEC.md 6.1).' },
    { key: 'meets', label: 'meets', provenance: 'derived', description: 'Whether the grade meets the owner\'s target (Arc and Beam plain rows: the better of the two).' },
    { key: 'brief', label: 'brief grade', provenance: 'hypothesis', description: 'The balancing brief\'s section 13 table, for Swarm, Runner, Juggernaut (tank), Bulwark (armour), Sentinel (shield).' },
    { key: 'briefMeets', label: 'meets brief', provenance: 'derived', description: 'Whether the grade meets the brief\'s grade (each gun alone).' },
  ];
  const longRows: BenchRow[] = shown.map(({ c, i }) => {
    const f = figs[i], v = verdicts[i], rel = rels[i];
    const bt = briefTarget(c.weapon, c.enemy);
    const bodies = byCell[i].length ? r6(byCell[i].reduce((a, s) => a + s.bodies.introduced, 0) / byCell[i].length) : null;
    const repro = reproIndex[i] >= 0 ? { repro: [reproIndex[i]] } : {};
    return {
      key: `${c.row}|${c.enemy}`, label: `${c.label} against ${c.enemy}`, group: `level ${c.level} ${c.kind}`,
      cells: {
        level: c.level, kind: c.kind, enemy: c.enemy, wave: c.wave, bodies,
        effective: { value: f.effective, n: f.runs, ...repro }, overkill: f.overkill,
        efficiency: f.efficiency === null ? { value: null, note: 'no ratio: no damage was attempted' } : f.efficiency,
        share: { value: f.share.mean, n: f.seeds.length, low: f.share.low, high: f.share.high, sd: f.share.sd, note: `counted in ${f.share.basis}`, ...repro },
        escaped: f.escaped, escapedThreat: f.escapedThreat,
        clear: f.timeToClear === null ? { value: null, note: 'no run eliminated every body' } : { value: f.timeToClear, n: f.clearedRuns },
        sheetDps: f.sheetDps, effectiveDps: f.effectiveDps,
        relative: rel.ratio.ok ? { value: r6(rel.ratio.value), n: f.seeds.length, note: rel.classification?.note ?? '' } : { value: null, note: rel.ratio.message },
        grade: v.grade, target: v.target?.grade ?? null,
        meets: { value: joint[i].meets === null ? null : joint[i].meets ? 'yes' : 'no', meets: joint[i].meets, note: joint[i].note },
        brief: bt, briefMeets: bt && v.grade ? { value: gradeMeets(v.grade as MeasuredGrade, bt) ? 'yes' : 'no', meets: gradeMeets(v.grade as MeasuredGrade, bt) } : { value: null, meets: null, note: bt ? 'no grade' : 'not in the brief\'s table' },
      },
    };
  });

  // counts of verdicts per level and kind
  const countRows: BenchRow[] = [];
  const keys = [...new Set(shown.map((x) => `${x.c.level}|${x.c.kind}`))];
  for (const k of keys) {
    const xs = shown.filter((x) => `${x.c.level}|${x.c.kind}` === k && verdicts[x.i].target);
    const [level, kind] = k.split('|');
    const meet = xs.filter((x) => joint[x.i].meets === true).length, miss = xs.filter((x) => joint[x.i].meets === false).length;
    countRows.push({ key: k, label: `level ${level} ${kind}`, cells: { cells: xs.length, meets: meet, misses: miss, noVerdict: xs.length - meet - miss } });
  }

  const tot = (f: (x: { i: number }) => boolean) => shown.filter((x) => verdicts[x.i].target && f(x)).length;
  const plainShown = shown.filter((x) => x.c.kind === 'plain');
  const summary = [
    `Measured: ${plan.runs.length} runs of one tower against a stream of one archetype (${rows.length} builds shown at levels ${[...new Set(plan.cells.map((c) => c.level))].join(', ')}, ${enemies.length} enemies, ${plan.seeds.length} seed(s)).`,
    `Against the owner's table (TARGET): ${tot((x) => joint[x.i].meets === true)} cells meet, ${tot((x) => joint[x.i].meets === false)} miss, ${tot((x) => joint[x.i].meets === null)} have no verdict; of the plain rows ${plainShown.filter((x) => joint[x.i].meets === true).length} meet, ${plainShown.filter((x) => joint[x.i].meets === false).length} miss.`,
    'A grade is a band of the share of threat eliminated relative to the median of the comparable builds in its column (same level and kind); the bands are the brief\'s hypothesis.',
    'Every figure comes from runs of the game\'s fight and its telemetry; grades and verdicts are derived; targets are never applied.',
  ].join(' ');

  return seal({
    schema: BENCH_SCHEMA, kind: plan.kind, id: plan.id, title: plan.title, summary, command: plan.command,
    engine: o.engine ?? '', config: { id: plan.configId, hash: o.configHash ?? '' }, seeds: plan.seeds, runs: plan.runs.length,
    tables: [
      { id: 'grades', title: 'Grades against the owner\'s table', rowLabel: 'build', view: 'heatmap', columns: gradeColumns, rows: gradeRows,
        description: 'Each cell: the relative effectiveness (x) of the build\'s share of threat eliminated against the median of the comparable builds in the column, its band (grade), the owner\'s target grade and whether it meets it. It does not say which numbers to change.' },
      { id: 'cells', title: 'Every figure of every cell', rowLabel: 'build against enemy', view: 'table', columns: cols, rows: longRows,
        description: 'The owner\'s brief section 10 figures per build and enemy: measured damage, overkill and escapes, derived efficiency, share and relative effectiveness, the grade beside the targets.' },
      { id: 'verdicts', title: 'Verdicts against the owner\'s table', rowLabel: 'level and kind', view: 'table', rows: countRows,
        columns: [
          { key: 'cells', label: 'cells', provenance: 'derived', description: 'Cells with a target.' },
          { key: 'meets', label: 'meet', provenance: 'derived' }, { key: 'misses', label: 'miss', provenance: 'derived' },
          { key: 'noVerdict', label: 'no verdict', provenance: 'derived', description: 'No ratio, or an interval across bands that meet and miss.' },
        ],
        description: 'How many cells meet, miss or have no verdict, by level and kind.' },
    ],
    notes: plan.notes, scenarios, repro,
  });
}

/** The whole matrix in this process (runScenario one run after the other). */
export function towerEnemyMatrix(o: TowerEnemyOptions = {}, run: (plan: MatrixPlan<TowerEnemyCell>) => RunSample[] = (p) => runPlan(p)): BenchmarkResult {
  const plan = planTowerEnemy(o);
  return assembleTowerEnemy(plan, run(plan), { scenarioFile: o.scenarioFile });
}

/** The bodies a stream will have (for help texts and checks). */
export const towerEnemyCount = (enemy: string, level: number, density: number) => streamCount(enemy, waveForLevel(level), density).count;

export { MATRIX_BANDS, scenarioHash };
