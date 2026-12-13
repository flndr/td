// progress.waves (owner: PROGRESS): each campaign wave against several plausible defences of the investment a
// player has at that wave, and how the result moves with placement, targeting and element choice (the owner's brief
// 6.2 wave benchmark, 10.4, 10.6, 15.2, 15.3).
//
// A defence is the board a policy had built when the wave was sent in its own game on the same seed (saved by the
// observer, written back as build keys: ./board.ts), placed again on a fresh fight at its own levels and run
// against that one wave alone, from a full gate that is held (stop.defeat false) so that the gate lost is counted
// whole. Everything runs through the injected JobRunner (runBatch or runScenario).
//
// Browser-safe.
import type { BenchRow, BenchTable, BenchValue, BenchmarkResult } from '../bench/types';
import type { BatchJob } from '../run/batch';
import type { RunResult } from '../run/types';
import type { BalanceScenario } from '../scenario/types';
import { LANE_TILES } from '../../sim/waves/generate';
import { col, finish, laneWalked, pairedCell, r2, r6, ReproList, sampleCell, shareEliminated } from './bench';
import { boardTowers, VARIANT_TEXT, VARIANTS, type Variant } from './board';
import { BRIEF_KINDS, waveFacts, type WaveFacts } from './kinds';
import { policySlug } from './record';
import type { GamePlayer, GameRecord, JobRunner, ProgressCommon } from './types';

export interface WavesOptions extends ProgressCommon {
  /** Campaign waves to measure (each against every policy's board at that wave). */
  waves: number[];
  policies: string[];
  /** Variants to run (base always); on the waves of `sensitivityWaves` only (default: every measured wave). */
  variants: Variant[];
  sensitivityWaves?: number[];
  /** The games' last wave (default: the highest measured wave). */
  toWave?: number;
}

/** The wave scenario of one board (a policy's, on one seed) for one variant, or null when the variant changes
 *  nothing on that board. */
export function waveScenario(record: GameRecord, wave: number, variant: Variant): BalanceScenario | null {
  const m = record.moments[wave - 1];
  if (!m?.board) return null;
  const towers = boardTowers(m.board, variant);
  if (!towers) return null;
  return {
    id: waveScenarioId(record.policy, record.seed, wave, variant),
    description: `Wave ${wave} alone against the board the ${record.policy} policy had built when it sent wave ${wave} (game seed ${record.seed}; ${m.towers} towers, ${m.invested} gold put in); ${VARIANT_TEXT[variant]}.`,
    mode: 'wave',
    tags: ['progress', 'progress-waves'],
    towers,
    waves: { from: wave, to: wave },
    stop: { defeat: false },
  };
}
export const waveScenarioId = (policy: string, seed: number, wave: number, variant: Variant) => `pw-${policySlug(policy)}-s${seed}-w${wave}-${variant}`;

interface Run { wave: number; policy: string; seed: number; variant: Variant; result: RunResult; record: GameRecord }

/** Plays the games, runs every wave against every board and variant, and builds the benchmark. */
export async function progressWaves(o: WavesOptions, games: GamePlayer, run: JobRunner): Promise<BenchmarkResult> {
  const waves = [...new Set(o.waves)].sort((a, b) => a - b);
  const sens = new Set(o.sensitivityWaves ?? waves);
  const maxWave = Math.max(...waves);
  const records: GameRecord[] = [];
  for (const policy of o.policies) for (const seed of o.seeds) records.push(await games(policy, seed, o.toWave ?? Math.min(100, maxWave)));

  const jobs: BatchJob[] = [];
  const meta: { wave: number; policy: string; seed: number; variant: Variant; record: GameRecord }[] = [];
  const missing: string[] = [];
  for (const wave of waves) {
    for (const rec of records) {
      if (!rec.moments[wave - 1]?.board) { missing.push(`${rec.policy} seed ${rec.seed} never sent wave ${wave}`); continue; }
      for (const variant of ['base', ...o.variants.filter((v) => v !== 'base')] as Variant[]) {
        if (variant !== 'base' && !sens.has(wave)) continue;
        const s = waveScenario(rec, wave, variant);
        if (!s) continue;
        jobs.push({ scenario: s, seed: rec.seed, config: o.config });
        meta.push({ wave, policy: rec.policy, seed: rec.seed, variant, record: rec });
      }
    }
  }
  const results = await run(jobs);
  const runs: Run[] = results.map((result, i) => ({ ...meta[i], result }));
  return assembleWaves(o, waves, records, runs, missing);
}

const key = (r: { wave: number; policy: string; seed: number; variant: string }) => `${r.wave}|${r.policy}|${r.seed}|${r.variant}`;

function assembleWaves(o: WavesOptions, waves: number[], records: GameRecord[], runs: Run[], missing: string[]): BenchmarkResult {
  const facts = new Map<number, WaveFacts>(waveFacts(Math.min(...waves), Math.max(...waves)).map((f) => [f.wave, f]));
  const repro = new ReproList(o.configRef.id, (k, seed) => {
    const [, slug, , w, v] = k.match(/^pw-(.+)-s(\d+)-w(\d+)-(.+)$/) ?? [];
    const pol = o.policies.find((p) => policySlug(p) === slug) ?? slug;
    return `bun scripts/balance.ts progress-waves --waves=${w} --policies=${pol} --seeds=${seed} --variants=${v === 'base' ? 'none' : v} --runs${o.configRef.id !== 'production' ? ` --config=${o.configRef.id}` : ''}`;
  });
  const byKey = new Map(runs.map((r) => [key(r), r]));
  const base = (w: number) => runs.filter((r) => r.wave === w && r.variant === 'base');
  const walked = (r: Run) => laneWalked(r.result, LANE_TILES) ?? 0;
  const ids = (list: Run[]) => list.map((r) => repro.add(waveScenarioIdOf(r), r.result));

  // the curve
  const curveCols = [
    col('kind', 'kind', 'derived', '', "The owner's brief's kind (15.2) mapped from the game's own kind by PROGRESS's rule (PROGRESS.md)."),
    col('gameKind', 'game kind', 'game', '', "The kind the game's wave generator gave the wave."),
    col('formation', 'formation', 'game', '', "The wave's formation (and boss) in the game's data."),
    col('threat', 'threat', 'game', 'threat', 'Threat the generator spent on the wave (campaignWave(n).threat).'),
    col('defences', 'defences', 'measured', '', 'Boards measured: policies x seeds whose game reached the wave.'),
    col('share', 'threat eliminated', 'measured', '%', 'Share of the threat introduced that was eliminated (mean over the defences; 10.4).', true),
    col('shareMin', 'lowest', 'measured', '%', 'The lowest share of any defence.', true),
    col('escaped', 'escaped', 'measured', 'bodies', 'Enemies that reached the gate (mean).', false),
    col('gateLost', 'gate lost', 'measured', 'gate', 'Gate strength lost from a full gate held at full (mean).', false),
    col('gateLostMax', 'gate lost max', 'measured', 'gate', 'The most gate any defence lost.', false),
    col('walked', 'lane walked', 'measured', '%', 'How far along the lane an enemy got before it died or escaped (mean share of the lane, bodies weighted).', false),
    col('reward', 'reward', 'measured', 'gold', 'Gold the wave paid (kills) against the board (mean).'),
    col('invested', 'investment', 'measured', 'gold', 'Gold the policy had put into the board when it sent the wave (placing and training; mean).'),
    col('towers', 'towers', 'measured', '', 'Towers on the board (mean).'),
    col('step', 'step', 'derived', '%', 'Lane walked minus the previous measured wave\'s (a jump between neighbouring waves).'),
    col('gateStep', 'gate step', 'derived', 'gate', 'Gate lost minus the previous measured wave\'s.'),
  ];
  const curveRows: BenchRow[] = [];
  let prev: { walked: number; gate: number } | null = null;
  const perWave = new Map<number, { share: number; gate: number; walked: number }>();
  for (const w of waves) {
    const f = facts.get(w)!;
    const b = base(w);
    const share = b.map((r) => shareEliminated(r.result));
    const gate = b.map((r) => r.result.outcome.gate.lost);
    const wk = b.map(walked);
    const rp = ids(b);
    const ms = share.length ? share.reduce((a, x) => a + x, 0) / share.length : 0;
    const mg = gate.length ? gate.reduce((a, x) => a + x, 0) / gate.length : 0;
    const mw = wk.length ? wk.reduce((a, x) => a + x, 0) / wk.length : 0;
    perWave.set(w, { share: ms, gate: mg, walked: mw });
    curveRows.push({
      key: `w${w}`, label: `wave ${w}`, group: f.phase,
      cells: {
        kind: f.kind, gameKind: f.gameKind, formation: f.boss ? `${f.formation} + ${f.boss}` : f.formation, threat: r6(f.threat), defences: b.length,
        share: sampleCell(share.map((x) => 100 * x), { repro: rp }), shareMin: sampleCell(share.map((x) => 100 * x), { stat: 'min' }),
        escaped: sampleCell(b.map((r) => r.result.outcome.enemies.escaped)), gateLost: sampleCell(gate, { repro: rp }), gateLostMax: sampleCell(gate, { stat: 'max' }),
        walked: sampleCell(wk.map((x) => 100 * x)), reward: sampleCell(b.map((r) => r.result.outcome.gold.earned)),
        invested: sampleCell(b.map((r) => r.record.moments[w - 1].invested)), towers: sampleCell(b.map((r) => r.record.moments[w - 1].towers)),
        step: prev ? r6(100 * (mw - prev.walked)) : null, gateStep: prev ? r6(mg - prev.gate) : null,
      },
    });
    prev = { walked: mw, gate: mg };
  }

  // per policy
  const polCols = o.policies.flatMap((p) => [
    col(`${p}.gate`, `${p} gate lost`, 'measured', 'gate', `Gate lost by the ${p} policy's board (mean over seeds).`, false),
    col(`${p}.walked`, `${p} walked`, 'measured', '%', `Lane walked against the ${p} policy's board (mean over seeds).`, false),
  ]);
  const polRows: BenchRow[] = waves.map((w) => {
    const cells: Record<string, BenchValue> = {};
    for (const p of o.policies) {
      const b = base(w).filter((r) => r.policy === p);
      cells[`${p}.gate`] = sampleCell(b.map((r) => r.result.outcome.gate.lost), { repro: ids(b) });
      cells[`${p}.walked`] = sampleCell(b.map((r) => 100 * walked(r)));
    }
    return { key: `w${w}`, label: `wave ${w}`, cells };
  });

  // sensitivities (15.3): variant minus base, paired over the same boards and seeds
  const variants = o.variants.filter((v) => v !== 'base');
  const sensCols = variants.flatMap((v) => [
    col(`${v}.share`, `${v}: threat eliminated`, 'derived', '%', `Paired difference (variant minus base) of the share eliminated: ${VARIANT_TEXT[v]}.`),
    col(`${v}.gate`, `${v}: gate lost`, 'derived', 'gate', `Paired difference of the gate lost: ${VARIANT_TEXT[v]}.`),
    col(`${v}.walked`, `${v}: walked`, 'derived', '%', `Paired difference of the lane walked: ${VARIANT_TEXT[v]}.`),
  ]);
  const pair = (list: Run[], v: Variant) => {
    const a: Run[] = [], b: Run[] = [];
    for (const r of list) { const x = byKey.get(key({ ...r, variant: v })); if (x) { a.push(x); b.push(r); } }
    return { a, b };
  };
  const sensRow = (label: string, keyName: string, list: Run[]): BenchRow => {
    const cells: Record<string, BenchValue> = {};
    for (const v of variants) {
      const { a, b } = pair(list, v);
      const rp = ids(a);
      cells[`${v}.share`] = pairedCell(a.map((r) => 100 * shareEliminated(r.result)), b.map((r) => 100 * shareEliminated(r.result)), { repro: rp });
      cells[`${v}.gate`] = pairedCell(a.map((r) => r.result.outcome.gate.lost), b.map((r) => r.result.outcome.gate.lost));
      cells[`${v}.walked`] = pairedCell(a.map((r) => 100 * walked(r)), b.map((r) => 100 * walked(r)));
    }
    return { key: keyName, label, cells };
  };
  const sensWaves = waves.filter((w) => (o.sensitivityWaves ?? waves).includes(w));
  const sensRows: BenchRow[] = variants.length ? [
    sensRow('all measured waves', 'all', runs.filter((r) => r.variant === 'base' && sensWaves.includes(r.wave))),
    ...sensWaves.map((w) => sensRow(`wave ${w}`, `w${w}`, base(w))),
  ] : [];

  // by kind
  const kindCols = [
    col('waves', 'waves', 'derived', '', 'Measured waves of this kind.'),
    col('share', 'threat eliminated', 'derived', '%', 'Mean over its waves of the mean share eliminated.', true),
    col('gateLost', 'gate lost', 'derived', 'gate', 'Mean over its waves of the mean gate lost.', false),
    col('walked', 'lane walked', 'derived', '%', 'Mean over its waves of the mean lane walked.', false),
    col('worst', 'worst wave', 'derived', '', 'Its wave with the most gate lost (mean over defences).'),
  ];
  const kindRows: BenchRow[] = BRIEF_KINDS.map((k) => {
    const ws = waves.filter((w) => facts.get(w)!.kind === k);
    const vals = ws.map((w) => perWave.get(w)!);
    const worst = ws.slice().sort((a, b) => perWave.get(b)!.gate - perWave.get(a)!.gate || a - b)[0];
    return {
      key: k, label: k,
      cells: {
        waves: ws.length,
        share: sampleCell(vals.map((v) => 100 * v.share)), gateLost: sampleCell(vals.map((v) => v.gate)), walked: sampleCell(vals.map((v) => 100 * v.walked)),
        worst: worst ? `wave ${worst}` : null,
      },
    };
  });

  const tables: BenchTable[] = [
    { id: 'curve', title: 'The difficulty curve: each wave against the policies\' own boards', rowLabel: 'wave', view: 'curve', columns: curveCols, rows: curveRows,
      description: 'Each campaign wave alone against the board each policy had built when it sent that wave in its own game on the same seed, from a full gate held at full. A cell is the mean over the defences (policies x seeds) with its 95% interval; "lane walked" shows how close enemies came even when every one was killed. Steps compare a wave with the previous measured wave.' },
    { id: 'by-policy', title: 'Gate lost and lane walked by policy', rowLabel: 'wave', view: 'heatmap', columns: polCols, rows: polRows,
      description: 'The same runs, one pair of columns per policy (mean over seeds).' },
    { id: 'by-kind', title: "Difficulty by the brief's wave kind", rowLabel: 'kind', view: 'bars', columns: kindCols, rows: kindRows,
      description: "Measured waves grouped by the brief's seven kinds (15.2), mapped from the game's own kinds (PROGRESS.md). Each figure is the mean of the waves' means." },
  ];
  if (sensRows.length) tables.push({ id: 'sensitivity', title: 'Sensitivity to placement, targeting and element choice (15.3)', rowLabel: 'wave', view: 'table', columns: sensCols, rows: sensRows,
    description: 'Each variant of a board against the board as built, on the same wave and seed: the paired mean difference (variant minus base) over the boards, its 95% interval and STATS\' verdict. A board without elements has no element variants; a board of one tower no placement variant.' });

  const seedsTxt = o.seeds.join(', ');
  const fullyHeld = waves.filter((w) => base(w).length && base(w).every((r) => r.result.outcome.enemies.escaped === 0)).length;
  const hardest = waves.slice().sort((a, b) => perWave.get(b)!.gate - perWave.get(a)!.gate || a - b).slice(0, 5).filter((w) => perWave.get(w)!.gate > 0);
  const furthest = waves.slice().sort((a, b) => perWave.get(b)!.walked - perWave.get(a)!.walked || a - b)[0];
  const summary = [
    `Measured ${waves.length} campaign wave(s) (${waves[0]} to ${waves[waves.length - 1]}) against the boards of ${o.policies.length} policies on seed(s) ${seedsTxt}: ${runs.filter((r) => r.variant === 'base').length} wave runs and ${runs.filter((r) => r.variant !== 'base').length} variant runs.`,
    `${fullyHeld} of the ${waves.length} waves were held by every board with no enemy escaping.`,
    hardest.length ? `The most gate lost (mean over the boards): ${hardest.map((w) => `wave ${w} (${facts.get(w)!.kind}${facts.get(w)!.boss ? `, ${facts.get(w)!.boss}` : ''}) ${r2(perWave.get(w)!.gate)}`).join('; ')}.` : 'No board lost gate on any measured wave.',
    furthest ? `Enemies got furthest along the lane on wave ${furthest} (mean ${r2(100 * perWave.get(furthest)!.walked)}% of the lane).` : '',
  ].filter(Boolean).join(' ');

  const notes = [
    'Each wave is run alone, from a full gate held at full; in the policy\'s own game the gate may be lower and the previous wave\'s enemies may still be on the lane.',
    'A board is the policy\'s own at the moment it sent the wave (read inside its game on the same seed), at the levels it had then; its towers keep earning experience during the wave as in the game.',
    'Policies are scripted players, not people: a board shows what that rule of play builds, not what a person would.',
    'Lane walked is an average per body from ENGINE\'s telemetry (tiles walked, pushes and pulls not counted) over the game\'s lane of 39 tiles.',
    ...(missing.length ? [`Not measured: ${missing.slice(0, 10).join('; ')}${missing.length > 10 ? ` and ${missing.length - 10} more` : ''}.`] : []),
  ];
  return finish({
    kind: 'progress.waves', id: `${o.quick ? 'quick' : 'full'}-${o.configRef.id}-w${waves[0]}-${waves[waves.length - 1]}-n${waves.length}-p${o.policies.length}-s${o.seeds.length}`,
    title: 'Wave difficulty against the policies\' own boards', summary, command: o.command, engine: o.engine, config: o.configRef, seeds: o.seeds,
    runs: runs.length, tables, notes, repro: repro.list,
  });
}

const waveScenarioIdOf = (r: Run) => waveScenarioId(r.policy, r.seed, r.wave, r.variant);
export { VARIANTS };
