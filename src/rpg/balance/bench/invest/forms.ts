// invest.forms (owner: INVEST): the 18 forms and the plain gun of each weapon at the same level and points, each in
// the situations its chip names and in unrelated ones; the same for second weapons and synergies on a sample.
// Owner's brief 3.4 (specialised towers ahead in their intended scenarios, behind outside them), 6.2 (equal
// investment: different weapon specialisations), 8.5 (sampling), 10.5.
//
// Browser-safe: a pure function of its options and the runner's results.
import { PATHS, WEAPON_IDS, type WeaponId } from '../../../contract';
import { WEAPONS } from '../../../data';
import { pairwiseCoverage, latinSample, perInvestment, ratio } from '../../stats';
import type { BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../types';
import { benchId, finish, measureArms, ReproBook, round, type CommonOptions, type Measured, type Runner } from './common';
import { comparisonCell, Grid, gridArms, relativeCell, relativeColumns, situationColumns, splitSituations, type GridRow } from './grid';
import { allForms, allSynergies, formKey, plainKey } from './keys';
import { investmentOf, type DefenceInvestment } from './measure';
import { intendedOfBest, paceWave, SITUATION_IDS } from './palette';

export interface FormsOptions extends CommonOptions {
  /** Guns to include (default all six). */
  guns?: WeaponId[];
  /** The level every tower stands at (default 20: forms from 12, synergies from 20). */
  level?: number;
  /** Situations (default all; quick: crowd, column, armour, shield, boss). */
  situations?: string[];
  /** Synergy rows sampled (default: a pairwise-covering sample; quick: 4 by a seeded Latin sample; 0: none). */
  synergies?: number;
  /** Seed of the synergy sample (default 1). */
  sampleSeed?: number;
}

export const FORMS_KIND = 'invest.forms';
const QUICK_SITUATIONS = ['crowd', 'column', 'armour', 'shield', 'boss'];

/** The synergy sample: rows of [weapon, second weapon (index among the other five), synergy (0 or 1), form]. With
 *  `count` null: STATS pairwiseCoverage over the four choices (every pair of options of two choices appears at least
 *  once); with a number: STATS latinSample of that many (each option used as evenly as possible). */
export function synergySample(guns: readonly WeaponId[], count: number | null, seed: number): { weapon: WeaponId; second: WeaponId; slug: string; best: string; form: string }[] {
  const sizes = [guns.length, 5, 2, 3];
  const rows = count === null ? pairwiseCoverage(sizes, { seed }) : latinSample(sizes, count, seed);
  const syn = allSynergies();
  const out = rows.map(([wi, si, k, fi]) => {
    const w = guns[wi];
    const s = WEAPON_IDS.filter((x) => x !== w)[si];
    const of = syn.filter((x) => x.weapon === w && x.second === s);
    const pick = of[Math.min(k, of.length - 1)];
    return { ...pick, form: PATHS[w][fi].id };
  });
  return out.filter((x, i) => out.findIndex((y) => y.weapon === x.weapon && y.second === x.second && y.slug === x.slug && y.form === x.form) === i);
}

export async function investForms(o: FormsOptions, runner: Runner): Promise<BenchmarkResult> {
  const guns = o.guns?.length ? o.guns : [...WEAPON_IDS];
  const level = o.level ?? 20;
  const wave = paceWave(level);
  const sits = o.situations?.length ? o.situations : o.quick ? QUICK_SITUATIONS : [...SITUATION_IDS];
  const seeds = o.seeds ?? [1, 2, 3];
  const configId = o.config?.id ?? 'production';
  const id = benchId([o.quick && 'quick', `l${level}`, guns.length < WEAPON_IDS.length && guns.join('-'), o.situations?.length && sits.join('-'), configId !== 'production' && configId]);
  const book = new ReproBook(FORMS_KIND, id, configId);

  // the rows: the plain gun of each weapon (every point in the lanes, no form) and its three forms
  const formRows: GridRow[] = [];
  for (const w of guns) {
    formRows.push({ row: `${w}-plain`, label: `${WEAPONS[w].name}, no form`, group: w, key: plainKey(w, level), level, intended: [], extra: { best: '', intended: '' } });
    for (const f of allForms([w])) {
      const intended = intendedOfBest(f.best);
      formRows.push({ row: `${w}-${f.form}`, label: f.name, group: w, key: formKey(w, f.form), level, intended, extra: { best: f.best, intended: intended.join(', ') } });
    }
  }
  // the synergy sample (second weapon and its synergy, at the same level; compared with the same form alone)
  const nSyn = o.synergies ?? (o.quick ? 4 : null);
  const sample = level >= 20 && nSyn !== 0 ? synergySample(guns, nSyn, o.sampleSeed ?? 1) : [];
  const synRows: GridRow[] = sample.map((x) => {
    const intended = intendedOfBest(x.best);
    return {
      row: `${x.weapon}-${x.second}-${x.slug}-${x.form}`, label: `${WEAPONS[x.weapon].name} ${PATHS[x.weapon].find((p) => p.id === x.form)!.keystoneName} with ${WEAPONS[x.second].name}: ${x.slug}`,
      group: x.weapon, key: `${x.weapon}/hyb/${x.second}/${x.slug}/${x.form}`, level, intended,
      extra: { best: x.best, intended: intended.join(', '), against: `${x.weapon}-${x.form}` },
    };
  });

  const arms = gridArms(`if-l${level}`, [...formRows, ...synRows], sits, wave);
  const measured = await measureArms(arms, { ...o, seeds }, runner, 'totals', book);
  const grid = new Grid(measured);
  const firstOf = (row: string): Measured => measured.find((m) => m.arm.row === row)!;
  const inv = (row: string): DefenceInvestment => { const m = firstOf(row); return investmentOf(m.results[0], m.arm.scenario, 0); };

  // the forms table
  const cols: BenchColumn[] = [
    { key: 'key', label: 'build key', provenance: 'measured', description: 'The build key the tower was placed with (RUNNER\'s keys); its points spent by the game\'s own rules.' },
    { key: 'best', label: 'chip', provenance: 'game', description: 'What the game says the form is best against (the node\'s `best` chip).' },
    { key: 'intended', label: 'intended', provenance: 'hypothesis', description: 'The situations INVEST reads the chip as (palette.ts intendedOfBest).' },
    ...situationColumns(sits, 'threatShare', 'share', 'derived', 'Threat eliminated over threat introduced, mean over seeds'),
    { key: 'intendedShare', label: 'intended', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat share, mean over the intended situations (per seed, then over seeds).' },
    { key: 'unrelatedShare', label: 'unrelated', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat share, mean over the other situations.' },
    { key: 'specialisation', label: 'intended / unrelated', unit: 'ratio', provenance: 'derived', description: 'Intended share over unrelated share (STATS ratio; no ratio when the unrelated share is 0).' },
    { key: 'vsPlainIntended', label: 'vs no form, intended', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Paired difference in threat share against the same gun with the same points in its lanes and no form, over the intended situations (STATS comparePaired; verdict word).' },
    { key: 'vsPlainUnrelated', label: 'vs no form, unrelated', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'The same over the unrelated situations.' },
    { key: 'relIntended', label: 'rel intended', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'INTENDED: threat share in the row\'s intended situations over the median share of the forms of this table in the same situations (STATS relativeEffectiveness, seed by seed).' },
    { key: 'relUnrelated', label: 'rel unrelated', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'UNRELATED (neutral): threat share in the situations the row\'s chip does not name over the median share of the forms in the same situations (STATS relativeEffectiveness, seed by seed).' },
    ...relativeColumns(sits, 'the forms of this table'),
    { key: 'effIntended', label: 'damage intended', unit: 'damage', provenance: 'measured', higherIsBetter: true, description: 'Effective damage (shield and health removed, no overkill), mean over the intended situations.' },
    { key: 'effUnrelated', label: 'damage unrelated', unit: 'damage', provenance: 'measured', higherIsBetter: true, description: 'Effective damage, mean over the other situations.' },
    { key: 'escapedAll', label: 'escaped', unit: 'enemies', provenance: 'measured', higherIsBetter: false, description: 'Enemies that reached the gate, mean over every situation.' },
  ];
  const formsOnly = formRows.filter((r) => !r.row.endsWith('-plain'));
  const rowsOut: BenchRow[] = formRows.map((r) => {
    const { intended, unrelated } = splitSituations(r, sits);
    const cells: BenchRow['cells'] = { key: r.key, ...(r.extra ?? {}) };
    for (const s of sits) cells[`threatShare:${s}`] = grid.cell(r.row, [s], 'threatShare');
    const plain = `${r.group}-plain`;
    const isPlain = r.row === plain;
    cells.intendedShare = intended.length ? grid.cell(r.row, intended, 'threatShare') : { value: null, note: isPlain ? 'no intended situation (no form)' : 'its intended situations were not run in this setting' };
    cells.unrelatedShare = grid.cell(r.row, isPlain ? sits : unrelated, 'threatShare');
    const iv = intended.length ? grid.perSeed(r.row, intended, 'threatShare') : [];
    const uv = grid.perSeed(r.row, isPlain ? sits : unrelated, 'threatShare');
    const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
    const ra = iv.length && uv.length ? ratio(mean(iv)!, mean(uv)!) : null;
    cells.specialisation = ra === null ? { value: null, note: 'no intended situation in this setting' } : ra.ok ? round(ra.value) : { value: null, note: ra.message };
    cells.vsPlainIntended = isPlain || !intended.length ? { value: null, note: isPlain ? 'the reference itself' : 'no intended situation in this setting' } : comparisonCell(grid.compare(r.row, plain, intended, 'threatShare'), grid.repro(r.row, intended));
    cells.vsPlainUnrelated = isPlain ? { value: null, note: 'the reference itself' } : comparisonCell(grid.compare(r.row, plain, unrelated, 'threatShare'), grid.repro(r.row, unrelated));
    const comps = formsOnly.map((x) => x.row);
    cells.relIntended = !isPlain && intended.length ? relativeCell(grid, r.row, comps, intended) : { value: null, note: isPlain ? 'no form' : 'no intended situation in this setting' };
    cells.relUnrelated = relativeCell(grid, r.row, comps, isPlain ? sits : unrelated);
    for (const s of sits) cells[`rel:${s}`] = relativeCell(grid, r.row, comps, [s]);
    cells.effIntended = intended.length ? grid.cell(r.row, intended, 'effective', 5) : { value: null, note: 'no intended situation' };
    cells.effUnrelated = grid.cell(r.row, isPlain ? sits : unrelated, 'effective', 5);
    cells.escapedAll = grid.cell(r.row, sits, 'escaped');
    return { key: r.row, label: r.label, group: r.group, cells };
  });

  // investment and figures per dimension (every tower stands at the same level: the same gold, points and pad)
  const invCols: BenchColumn[] = [
    { key: 'gold', label: 'gold', unit: 'gold', provenance: 'measured', description: 'Price and the game\'s training quote for the levels at the enemies\' wave (RUNNER\'s report).' },
    { key: 'experience', label: 'experience', unit: 'xp', provenance: 'derived', description: 'Experience from level 1 to the level (the game\'s xpBetween).' },
    { key: 'weaponPoints', label: 'weapon points', unit: 'points', provenance: 'derived', description: 'Points the level gives (one a level).' },
    { key: 'pads', label: 'pads', unit: 'pads', provenance: 'measured', description: 'Tiles the defence stands on.' },
    { key: 'threatPerGold', label: 'threat per 1000 gold', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated (mean over every situation) per 1000 gold (STATS perInvestment).' },
    { key: 'threatPerPoint', label: 'threat per point', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated per weapon point.' },
    { key: 'threatPerPad', label: 'threat per pad', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated per pad.' },
    { key: 'damagePerGold', label: 'damage per gold', unit: 'damage', provenance: 'derived', higherIsBetter: true, description: 'Effective damage per gold.' },
  ];
  const invRows: BenchRow[] = [...formRows, ...synRows].map((r) => {
    const v = inv(r.row);
    const threat = meanOf(grid.perSeed(r.row, sits, 'threatKilled'));
    const dmg = meanOf(grid.perSeed(r.row, sits, 'effective'));
    const per = perInvestment(threat, { gold: v.gold / 1000, weaponPoints: v.weaponPoints, pads: v.pads });
    const perD = perInvestment(dmg, { gold: v.gold });
    const val = (x: ReturnType<typeof ratio>) => (x.ok ? round(x.value) : { value: null, note: x.message });
    return {
      key: r.row, label: r.label, group: r.group,
      cells: { gold: v.gold, experience: v.experience, weaponPoints: v.weaponPoints, pads: v.pads, threatPerGold: val(per.perDimension.gold), threatPerPoint: val(per.perDimension.weaponPoints), threatPerPad: val(per.perDimension.pads), damagePerGold: val(perD.perDimension.gold) },
    };
  });

  const tables: BenchTable[] = [
    {
      id: 'forms', title: `The forms and the plain gun at level ${level}, against enemies of wave ${wave}`, rowLabel: 'form', view: 'heatmap', columns: cols, rows: rowsOut,
      description: `One tower at level ${level} (every point spent: a form with its upgrades by the game's own spending, or for the plain gun every point in its lanes) against each situation, enemies of wave ${wave} (the game's pace for the level). A situation cell is the share of the threat introduced that the tower eliminated in the run's time, mean over ${seeds.length} seeds. "Intended" is our reading of the game's chip (a hypothesis); a verdict compares the form with its own gun with no form on the same seeds. It does not say what a form should do.`,
    },
    {
      id: 'investment', title: 'Investment and figures per dimension', rowLabel: 'build', columns: invCols, rows: invRows,
      description: 'Every tower of the benchmark stands at the same level, so gold, experience, points and pads are equal by design; the per-dimension figures put the threat eliminated (mean over every situation) over each amount separately. Nothing is merged.',
    },
  ];

  if (synRows.length) {
    const synCols: BenchColumn[] = [
      { key: 'key', label: 'build key', provenance: 'measured', description: 'The hybrid build key (second weapon and synergy at the same level).' },
      { key: 'best', label: 'chip', provenance: 'game', description: 'What the game says the synergy is best against.' },
      { key: 'intended', label: 'intended', provenance: 'hypothesis', description: 'The situations INVEST reads the chip as.' },
      ...situationColumns(sits, 'threatShare', 'share', 'derived', 'Threat share, mean over seeds'),
      { key: 'vsFormIntended', label: 'vs form alone, intended', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Paired difference in threat share against the same form at the same level with no second weapon (its points in lanes and upgrades instead), over the intended situations.' },
      { key: 'vsFormUnrelated', label: 'vs form alone, unrelated', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'The same over the unrelated situations.' },
    ];
    const synOut: BenchRow[] = synRows.map((r) => {
      const { intended, unrelated } = splitSituations(r, sits);
      const base = String(r.extra!.against);
      const cells: BenchRow['cells'] = { key: r.key, best: r.extra!.best, intended: r.extra!.intended };
      for (const s of sits) cells[`threatShare:${s}`] = grid.cell(r.row, [s], 'threatShare');
      const hasBase = formRows.some((x) => x.row === base);
      cells.vsFormIntended = hasBase && intended.length ? comparisonCell(grid.compare(r.row, base, intended, 'threatShare'), grid.repro(r.row, intended)) : { value: null, note: 'no intended situation in this setting' };
      cells.vsFormUnrelated = hasBase ? comparisonCell(grid.compare(r.row, base, unrelated, 'threatShare'), grid.repro(r.row, unrelated)) : { value: null, note: 'form not run' };
      return { key: r.row, label: r.label, group: r.group, cells };
    });
    tables.push({
      id: 'synergies', title: `Second weapons and synergies at level ${level} (a sample)`, rowLabel: 'synergy', view: 'heatmap', columns: synCols, rows: synOut,
      description: `A sample of the 60 synergies (${nSyn === null ? 'STATS pairwiseCoverage over gun, second weapon, synergy and form, seed ' + (o.sampleSeed ?? 1) + ': every pair of options of two of these choices appears at least once' : `STATS latinSample of ${nSyn}, seed ${o.sampleSeed ?? 1}: each option used as evenly as possible`}). Each is compared with the same form at the same level without a second weapon, on the same seeds.`,
    });
  }

  // summary: facts only
  const fr = rowsOut.filter((r) => !r.key.endsWith('-plain'));
  const verdict = (r: BenchRow, k: string) => (r.cells[k] && typeof r.cells[k] === 'object' ? (r.cells[k] as { verdict?: string }).verdict : undefined);
  const upI = fr.filter((r) => verdict(r, 'vsPlainIntended') === 'clearly-higher').length;
  const withI = fr.filter((r) => verdict(r, 'vsPlainIntended') !== undefined).length;
  const upU = fr.filter((r) => verdict(r, 'vsPlainUnrelated') === 'clearly-higher').length;
  const downU = fr.filter((r) => verdict(r, 'vsPlainUnrelated') === 'clearly-lower').length;
  const summary = [
    `${fr.length} forms and ${guns.length} plain guns at level ${level}, one tower against ${sits.length} situations of wave ${wave} (${sits.join(', ')}), ${seeds.length} seeds each; ${synRows.length} sampled synergies beside them.`,
    `Against the same gun with the same points in its lanes, ${upI} of ${withI} forms eliminated clearly more threat in the situations their chip names (measured, paired by seed).`,
    `In unrelated situations ${upU} forms were clearly ahead of their plain gun and ${downU} clearly behind.`,
    'The intended situations are INVEST\'s reading of the game\'s chips (a hypothesis); the shares are measured in the game\'s fight.',
  ].join(' ');

  return finish({
    kind: FORMS_KIND, id, title: `Forms at equal level and points (level ${level})`, summary,
    command: o.command ?? `bun scripts/balance.ts invest forms --level=${level}${o.quick ? ' --quick' : ''}`,
    measured, seeds, tables, book, configId,
    notes: [
      'One tower per run on the game\'s own lane (the boss situation on the straight lane); the tile is the one that covers the most lane for the gun\'s base range.',
      'Situation densities are INVEST\'s design (palette.ts), chosen once so that the median form at level 20 eliminates about half to three quarters of each mix.',
      'The gate is held at full so every alternative is measured over the same stretch; escapes still count.',
      'Hand-made enemies pay 1 gold and 1 experience each; the levels a tower may gain during a run are not counted as investment.',
      'The plain gun spends its points on its lanes (power, speed, spread, reach in that order), so it has the same points as a form.',
    ],
  });
}

const meanOf = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
