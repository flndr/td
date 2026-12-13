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
import { cellFigures, gradedOf, firstRuns, relativeCell, optionsTag, relative, reproOf, samplesByCell, scenarioFileOf, seal, type CellFigures } from './cells';
import { ENEMIES_13, GUNS, SINGLE_GAP, SINGLE_STRETCH, SINGLE_TARGET, buildLabel, formKeys, isOffspring, plainKey, scenarioId, streamCount, streamScenario, variationTag, variations, waveForLevel } from './generate';
import { MATRIX_BANDS, briefTarget, ownerTarget, verdict } from './grade';
import { median } from '../../stats';
import { panelOf, runPlan } from './run';
import { MIN_REFERENCE, type AssembleOptions, type MatrixCommon, type MatrixPlan, type PlannedRun, type RunSample, type VariationPanel } from './types';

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
    'Graded figure: the removal rate, threat the tower eliminated (its kills and the offspring they left unborn) per second it had a target; it keeps separating builds where the share of threat eliminated reaches 1 for most of them (the saturation table counts those cells). The share stays beside it, ungraded.',
    'Comparable builds: the same level and kind (the plain guns together, the forms together), all seven guns, whatever rows are shown; the build itself is one of them. In the owner-table: the seven plain guns, or the seven guns each at its best form for that enemy (the form with the highest removal rate).',
    'Plain: the gun with its points spread evenly over its four lanes, no form. Forms: every point spent with the lanes written into the key by the form\'s purpose (its keystone\'s `best`): crowd forms Speed, Spread, Power, Reach; armour and boss forms Power, Speed, Reach, Spread (not the bots\' default, which takes Spread early for the boss forms). No second weapon, no element (element-enemy covers elements).',
    `Single-target columns (${SINGLE_TARGET.join(', ')}): bodies at least ${SINGLE_GAP} tiles apart, the stream stretched to at most ${SINGLE_STRETCH} times the wave's duration and its count cut to what fits, so a single-target gun meets them one or two at a time.`,
    'Arc and Beam cover the owner\'s "Arc / Beam" column together: an owner-table cell of either meets it when the better of the two does. Plasma has its own column (the owner\'s Plasma column, back since the owner\'s decision of 13 December 2026). `meets` is judged in the owner-table only; every other table shows the target for reference.',
    'The owner\'s table is about the base weapons: the form rows show their gun\'s target for comparison; the brief says specialisations may alter it.',
    'Grades are bands of the relative effectiveness (BRIEF_BANDS, a hypothesis): ++ 130 to 180%, + 90 to 130%, ~ 65 to 90%, - 30 to 65%; >++ 180% and more and <- under 30% lie outside them; ++ is met by >++ and - by <-.',
    `A median removal rate of the comparables at or below ${MIN_REFERENCE} threat a second gives no ratio and no verdict; with an interval that reaches bands that meet and bands that miss, no verdict either.`,
    'Offspring: a parent\'s threat includes its young (ENGINE\'s accounting; nothing counted twice); the run goes on until every body, young included, has died or reached the gate, so young that escape count against the tower that killed their parent.',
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
export function assembleTowerEnemy(plan: MatrixPlan<TowerEnemyCell>, samples: readonly RunSample[], o: AssembleOptions = {}): BenchmarkResult {
  const byCell = samplesByCell(plan, samples);
  const first = firstRuns(plan);
  const file = o.scenarioFile ?? scenarioFileOf(plan.kind, plan.id);
  const figs: CellFigures[] = plan.cells.map((c, i) => cellFigures(byCell[i], plan.seeds, c.basis));
  // comparables: same level, kind and enemy
  const groupKey = (c: TowerEnemyCell) => `${c.level}|${c.kind}|${c.enemy}`;
  const groups = new Map<string, number[]>();
  plan.cells.forEach((c, i) => { const k = groupKey(c); groups.set(k, [...(groups.get(k) ?? []), i]); });
  const rels = plan.cells.map((c, i) => relative(figs[i], (groups.get(groupKey(c)) ?? []).map((j) => gradedOf(figs[j])), c.enemy === 'grunt'));
  // every cell's grade (the band of its relative effectiveness); the owner's target is shown beside it for
  // reference, `meets` is judged only in the owner-table (the seven guns, plain and at their best form)
  const verdicts = plan.cells.map((c, i) => ({ target: ownerTarget(c.weapon, c.enemy), ...verdict(rels[i], null) }));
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
  const levels = [...new Set(plan.cells.map((c) => c.level))];

  /* ---- the owner-table: the seven guns, plain and at their best form, at the representative levels ---- */
  const ownerLevels = OWNER_LEVELS.filter((l) => levels.includes(l));
  if (!ownerLevels.length && levels.length) ownerLevels.push(Math.max(...levels));
  type Pick = { weapon: WeaponId; i: number; form: string | null };
  const ownerRows: BenchRow[] = [];
  const counted: { level: number; block: string; meets: boolean | null; distance: number | null }[] = [];
  for (const level of ownerLevels) for (const block of ['plain', 'best form'] as const) {
    const picks = new Map<string, Pick[]>();   // by enemy: one pick per gun
    for (const enemy of enemies) {
      const ps: Pick[] = [];
      for (const weapon of GUNS) {
        const cand = plan.cells.map((c, i) => ({ c, i })).filter((x) => x.c.level === level && x.c.enemy === enemy && x.c.weapon === weapon && x.c.kind === (block === 'plain' ? 'plain' : 'form'));
        if (!cand.length) continue;
        let best = cand[0];
        for (const x of cand) if ((gradedOf(figs[x.i]) ?? -1) > (gradedOf(figs[best.i]) ?? -1)) best = x;
        ps.push({ weapon, i: best.i, form: block === 'plain' ? null : best.c.build });
      }
      if (ps.length) picks.set(enemy, ps);
    }
    if (!picks.size) continue;
    // relative effectiveness of each gun's pick against the median of the seven picks in the column
    const judged = new Map<string, { rel: ReturnType<typeof relative>; v: ReturnType<typeof verdict>; target: ReturnType<typeof ownerTarget> }>();
    for (const [enemy, ps] of picks) {
      const comps = ps.map((p) => gradedOf(figs[p.i]));
      for (const p of ps) {
        const t = ownerTarget(p.weapon, enemy);
        const rel = relative(figs[p.i], comps, enemy === 'grunt');
        judged.set(`${enemy}|${p.weapon}`, { rel, v: verdict(rel, t?.grade ?? null), target: t });
      }
    }
    for (const weapon of GUNS) {
      if (!shownGuns(plan).includes(weapon)) continue;
      const cells: Record<string, BenchCell> = {};
      for (const enemy of enemies) {
        const p = picks.get(enemy)?.find((x) => x.weapon === weapon);
        const j = judged.get(`${enemy}|${weapon}`);
        if (!p || !j) continue;
        let meets = j.v.meets, note = j.v.note;
        if (j.target && (weapon === 'arc' || weapon === 'beam')) {
          const other = judged.get(`${enemy}|${weapon === 'arc' ? 'beam' : 'arc'}`);
          const both = [j.v.meets, other?.v.meets ?? null];
          meets = both.includes(true) ? true : both.every((x) => x === false) ? false : null;
          note = `${note}; the column is shared with ${weapon === 'arc' ? 'Beam' : 'Arc'} (${other?.v.grade ?? 'no grade'}): ${MARK(meets)}`;
        }
        const distance = j.v.grade && j.target ? gradeDistance(j.v.grade, j.target.grade) : null;
        const rc = relativeCell(j.rel, figs[p.i]);
        cells[enemy] = {
          value: rc.value, n: rc.n, low: rc.low, high: rc.high, sd: rc.sd, ...(j.v.grade ? { band: j.v.grade } : {}),
          target: j.target?.grade ?? null, meets,
          note: `${p.form ? `best form: ${buildLabel(p.form)}; ` : ''}${note}${j.rel.ratio.ok ? '' : ''}`,
          ...(reproIndex[p.i] >= 0 ? { repro: [reproIndex[p.i]] } : {}),
        };
        if (j.target) counted.push({ level, block, meets, distance: meets === false ? distance : meets === true ? 0 : null });
      }
      ownerRows.push({ key: `${block}@${level}|${weapon}`, label: `${buildLabel(`${weapon}/base`).replace(' plain', '')} ${block} L${level}`, group: `level ${level} ${block}`, cells });
    }
  }
  const countRows: BenchRow[] = [];
  for (const level of ownerLevels) for (const block of ['plain', 'best form']) {
    const xs = counted.filter((x) => x.level === level && x.block === block);
    if (!xs.length) continue;
    const meet = xs.filter((x) => x.meets === true).length, miss = xs.filter((x) => x.meets === false);
    countRows.push({ key: `${level}|${block}`, label: `level ${level} ${block}`, cells: {
      cells: xs.length, meets: meet, misses: miss.length, missByOne: miss.filter((x) => x.distance === 1).length,
      missByTwo: miss.filter((x) => (x.distance ?? 0) >= 2).length, noVerdict: xs.length - meet - miss.length,
    } });
  }

  /* ---- saturation of the share of threat eliminated (why it is not the graded figure) ---- */
  const satRows: BenchRow[] = [];
  for (const level of levels) for (const kind of ['plain', 'form'] as const) {
    const xs = plan.cells.map((c, i) => ({ c, i })).filter((x) => x.c.level === level && x.c.kind === kind);
    if (!xs.length) continue;
    let ceiling = 0, floor = 0;
    for (const { c, i } of xs) {
      const med = median((groups.get(groupKey(c)) ?? []).map((j) => figs[j].share.mean).filter((x): x is number => x !== null));
      const v = figs[i].share.mean;
      if (v === null || med === null) continue;
      if (v >= 0.999 && med >= 0.999) ceiling++;
      if (v <= 0.001 && med <= 0.001) floor++;
    }
    satRows.push({ key: `${level}|${kind}`, label: `level ${level} ${kind}`, cells: { cells: xs.length, ceiling, floor } });
  }

  // the grade table of every build: rows builds, columns enemies
  const gradeColumns: BenchColumn[] = enemies.map((e) => ({ key: e, label: e, unit: 'x', provenance: 'derived', higherIsBetter: true,
    description: `Relative effectiveness against ${e}: the build's removal rate (threat eliminated per second it had a target) over the median of the comparable builds' (STATS relativeEffectiveness); band and grade from the brief's bands (hypothesis); target: the owner's table (TARGET), shown for reference only.` }));
  const gradeRows: BenchRow[] = rows.map((row) => {
    const xs = shown.filter((x) => x.c.row === row);
    const c0 = xs[0].c;
    const cells: Record<string, BenchCell> = {};
    for (const { c, i } of xs) {
      const v = verdicts[i], rc = relativeCell(rels[i], figs[i]);
      cells[c.enemy] = {
        value: rc.value, n: rc.n, low: rc.low, high: rc.high, sd: rc.sd,
        ...(v.grade ? { band: v.grade } : {}), target: v.target?.grade ?? null, meets: null,
        note: `${rels[i].ratio.ok ? v.note : rels[i].ratio.message}; the target is shown for reference (judged in the owner-table)`,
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
    { key: 'rate', label: 'removal rate', unit: 'threat/s', provenance: 'derived', higherIsBetter: true, description: 'Threat the tower eliminated (its kills and the offspring they left unborn) per second it had a target (firing or charging), per seed over its runs: the graded figure; it does not reach a ceiling when the build clears the stream.' },
    { key: 'effective', label: 'effective damage', unit: 'damage', provenance: 'measured', higherIsBetter: true, description: 'Health and shield removed, no overkill (telemetry damage.effective), mean per run.' },
    { key: 'overkill', label: 'overkill', unit: 'damage', provenance: 'measured', description: 'Damage beyond the health left on killing hits (telemetry), mean per run.' },
    { key: 'efficiency', label: 'damage efficiency', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'STATS damageEfficiency over the summed runs: (health + shield removed) / raw damage attempted (section 10.3; above 1 with crits and shield multipliers).' },
    { key: 'share', label: 'threat eliminated', unit: '%', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated / threat introduced (bodies for offspring), mean over variations per seed, then over seeds; ungraded (it reaches 1 when a build clears the stream).' },
    { key: 'escaped', label: 'escaped', unit: 'bodies', provenance: 'measured', higherIsBetter: false, description: 'Bodies that reached the gate, mean per run.' },
    { key: 'escapedThreat', label: 'threat escaped', unit: 'threat', provenance: 'measured', higherIsBetter: false, description: 'Threat that reached the gate (offspring with it), mean per run.' },
    { key: 'clear', label: 'time to clear', unit: 's', provenance: 'measured', higherIsBetter: false, description: 'Seconds until the last body was gone, over the runs in which every body was eliminated; null when none was.' },
    { key: 'sheetDps', label: 'sheet DPS', unit: 'dps', provenance: 'game', description: 'The tower sheet\'s direct DPS (theoretical, the game\'s own model: section 10.1), read from the fight.' },
    { key: 'effectiveDps', label: 'effective DPS', unit: 'dps', provenance: 'measured', higherIsBetter: true, description: 'Effective damage over the seconds the tower stood, mean per run.' },
    { key: 'lastingShare', label: 'lasting share', unit: '%', provenance: 'derived', description: 'Damage over time (causes dot and link, elements\' dot) plus zone damage (cause zone, elements\' zone) over the tower\'s effective damage, per seed over its runs (telemetry damage by cause).' },
    { key: 'relative', label: 'relative', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'Removal rate over the median removal rate of the comparable builds in this column (STATS relativeEffectiveness), or no ratio with the reason.' },
    { key: 'grade', label: 'grade', provenance: 'derived', description: 'The band of the relative effectiveness (BRIEF_BANDS, a hypothesis).' },
    { key: 'target', label: 'owner target', provenance: 'target', description: 'The owner\'s table of guns against enemies (gunTable()), for reference: it is judged in the owner-table only.' },
    { key: 'brief', label: 'brief grade', provenance: 'hypothesis', description: 'The balancing brief\'s section 13 table, for Swarm, Runner, Juggernaut (tank), Bulwark (armour), Sentinel (shield); for reference.' },
  ];
  const longRows: BenchRow[] = shown.map(({ c, i }) => {
    const f = figs[i], v = verdicts[i], rel = rels[i];
    const repro = reproIndex[i] >= 0 ? { repro: [reproIndex[i]] } : {};
    return {
      key: `${c.row}|${c.enemy}`, label: `${c.label} against ${c.enemy}`, group: `level ${c.level} ${c.kind}`,
      cells: {
        level: c.level, kind: c.kind, enemy: c.enemy, wave: c.wave, bodies: f.stat.bodies,
        rate: { ...f.stat.rate, ...repro },
        effective: { ...f.stat.effective, ...repro }, overkill: f.stat.overkill, efficiency: f.stat.efficiency,
        share: { ...f.stat.share, ...repro },
        escaped: f.stat.escaped, escapedThreat: f.stat.escapedThreat, clear: f.stat.clear,
        sheetDps: f.stat.sheetDps, effectiveDps: f.stat.effectiveDps, lastingShare: f.stat.lastingShare,
        relative: relativeCell(rel, f),
        grade: v.grade, target: v.target?.grade ?? null, brief: briefTarget(c.weapon, c.enemy),
      },
    };
  });

  const sum = (k: string) => countRows.reduce((a, r) => a + Number(r.cells[k] ?? 0), 0);
  const satSum = (k: string) => satRows.reduce((a, r) => a + Number(r.cells[k] ?? 0), 0);
  const summary = [
    `Measured: ${plan.runs.length} runs of one tower against a stream of one archetype (${rows.length} builds shown at levels ${levels.join(', ')}, ${enemies.length} enemies, ${plan.seeds.length} seed(s)).`,
    `Graded figure: the removal rate (threat eliminated per second the tower had a target), relative to the median of the comparable builds in the column; the share of threat eliminated is kept beside it, ungraded: ${satSum('ceiling')} of ${satSum('cells')} cells sit at its ceiling (the build and the column's median both eliminate everything) and ${satSum('floor')} at its floor.`,
    `Owner-table (the seven guns, plain and at their best form for each enemy, at level ${ownerLevels.join(' and ')}): ${sum('meets')} of ${sum('cells')} cells meet the owner's grade, ${sum('missByOne')} miss by one grade, ${sum('missByTwo')} by two or more, ${sum('noVerdict')} have no verdict.`,
    'Every figure comes from runs of the game\'s fight and its telemetry; grades and verdicts are derived; the bands are the brief\'s hypothesis; targets are never applied.',
  ].join(' ');

  return seal({
    schema: BENCH_SCHEMA, kind: plan.kind, id: plan.id, title: plan.title, summary, command: plan.command,
    engine: o.engine ?? '', config: { id: plan.configId, hash: o.configHash ?? '', ...(o.configVersion !== undefined ? { version: o.configVersion } : {}) }, seeds: plan.seeds, runs: plan.runs.length,
    tables: [
      { id: 'owner-table', title: 'The seven guns against the owner\'s table', rowLabel: 'gun', view: 'heatmap', rows: ownerRows,
        columns: enemies.map((e) => ({ key: e, label: e, unit: 'x', provenance: 'derived' as const, higherIsBetter: true,
          description: `Against ${e}: the gun's removal rate over the median of the seven guns' in the same block (plain: the seven plain guns; best form: each gun's best form for ${e}); band = grade (brief's bands, hypothesis); target = the owner's grade (TARGET); meets derived (Arc and Beam together; Plasma its own column).` })),
        description: `One block per level (${ownerLevels.join(', ')}) and kind: the plain guns, and each gun at its best form for that enemy (the form with the highest removal rate). The stream: the archetype at the wave the game's pace expects for the level, sized by equal threat (the game's threat costs; Juggernaut and Guardian spaced ${SINGLE_GAP} tiles apart at the least) at densities ${plan.panel.densities.join(', ')} times one tower's share of that wave's budget over its duration, on the ${plan.panel.lanes.join(', ')} lanes, ${plan.seeds.length} seed(s). Forms with lanes by their purpose (crowd forms Speed and Spread first, armour and boss forms Power and Speed first). Graded: threat eliminated per second the tower had a target, against the median of the seven guns.` },
      { id: 'verdicts', title: 'Verdicts against the owner\'s table', rowLabel: 'level and kind', view: 'table', rows: countRows,
        columns: [
          { key: 'cells', label: 'cells', provenance: 'derived', description: 'Cells of the owner-table with a target.' },
          { key: 'meets', label: 'meet', provenance: 'derived' }, { key: 'misses', label: 'miss', provenance: 'derived' },
          { key: 'missByOne', label: 'miss by one grade', provenance: 'derived' }, { key: 'missByTwo', label: 'miss by two or more', provenance: 'derived' },
          { key: 'noVerdict', label: 'no verdict', provenance: 'derived', description: 'No ratio, or an interval across bands that meet and miss.' },
        ],
        description: 'How many owner-table cells meet, miss (by one grade, by two or more) or have no verdict, by level and block. The grades >++ and <- count as ++ and - for the distance.' },
      { id: 'grades', title: 'How each build shifts its gun\'s profile', rowLabel: 'build', view: 'heatmap', columns: gradeColumns, rows: gradeRows,
        description: 'Every build (plain and each form, every level): its removal rate relative to the median of the comparable builds in the column (same level and kind), its band; the owner\'s grade of its gun is shown for reference, never judged here (forms may alter it: brief section 13).' },
      { id: 'cells', title: 'Every figure of every cell', rowLabel: 'build against enemy', view: 'table', columns: cols, rows: longRows,
        description: 'The owner\'s brief section 10 figures per build and enemy, with their spread over seeds: measured damage, overkill and escapes, derived rate, efficiency, share and relative effectiveness, the grade beside the targets (reference).' },
      { id: 'saturation', title: 'Where the share of threat eliminated saturates', rowLabel: 'level and kind', view: 'table', rows: satRows,
        columns: [
          { key: 'cells', label: 'cells', provenance: 'derived' },
          { key: 'ceiling', label: 'at the ceiling', provenance: 'derived', description: 'Cells whose build and whose column median both eliminated all the threat (share at least 0.999).' },
          { key: 'floor', label: 'at the floor', provenance: 'derived', description: 'Cells whose build and whose column median both eliminated none of it (share at most 0.001).' },
        ],
        description: 'Why the share is not graded: where most comparable builds clear the stream, its ratios are all about 1.' },
    ],
    notes: plan.notes, scenarios, repro,
  });
}

/** The representative levels of the owner-table (the seven guns): those of them the plan has. */
export const OWNER_LEVELS = [20, 40];
const shownGuns = (plan: MatrixPlan<TowerEnemyCell>): WeaponId[] => [...new Set(plan.cells.filter((c) => c.shown).map((c) => c.weapon))];
/** Grades apart on the scale - ~ + ++ (>++ counts as ++, <- as -). */
export function gradeDistance(a: string, b: string): number {
  const idx = (g: string) => ({ '<-': 0, '-': 0, '~': 1, '+': 2, '++': 3, '>++': 3 } as Record<string, number>)[g] ?? 0;
  return Math.abs(idx(a) - idx(b));
}

/** The whole matrix in this process (runScenario one run after the other). */
export function towerEnemyMatrix(o: TowerEnemyOptions = {}, run: (plan: MatrixPlan<TowerEnemyCell>) => RunSample[] = (p) => runPlan(p)): BenchmarkResult {
  const plan = planTowerEnemy(o);
  return assembleTowerEnemy(plan, run(plan), { scenarioFile: o.scenarioFile });
}

/** The bodies a stream will have (for help texts and checks). */
export const towerEnemyCount = (enemy: string, level: number, density: number) => streamCount(enemy, waveForLevel(level), density).count;

export { MATRIX_BANDS, scenarioHash };
