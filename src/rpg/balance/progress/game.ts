// progress.game (owner: PROGRESS): full games by every policy over several seeds (the owner's brief 6.2 full-game
// benchmark, 10.6, 17): how far, won or not, the first leak, the gate over the waves, towers and levels over the
// waves, gold earned, spent and unspent, experience over the towers, STATS summaries and paired comparisons between
// policies on the same seeds. Every game is runScenario in mode game (RUNNER), recorded read only (./record.ts).
//
// Browser-safe.
import type { BenchRow, BenchTable, BenchValue, BenchmarkResult } from '../bench/types';
import { col, finish, pairedCell, r2, r6, ReproList, sampleCell } from './bench';
import { waveFacts } from './kinds';
import { gameScenario } from './record';
import type { GamePlayer, GameRecord, ProgressCommon } from './types';

export interface GameOptions extends ProgressCommon {
  policies: string[];
  toWave: number;
  /** The policy the others are compared with (default 'reference' when measured, else the first). */
  baseline?: string;
}

/** Experience held by the most experienced tower, as a share of all (0..1); null without towers. */
export function topShare(rec: GameRecord, part = 1): number | null {
  const xs = Object.values(rec.result.telemetry?.economy.experience.byTower ?? {}).sort((a, b) => b - a);
  const tot = xs.reduce((a, b) => a + b, 0);
  if (!xs.length || tot <= 0) return null;
  const k = Math.max(1, Math.round(xs.length * part));
  return xs.slice(0, part === 1 ? 1 : k).reduce((a, b) => a + b, 0) / tot;
}

/** The Gini coefficient of the towers' experience (0 equal, towards 1 all in one tower); null without towers. */
export function gini(values: readonly number[]): number | null {
  const xs = values.filter((x) => x >= 0).slice().sort((a, b) => a - b);
  const n = xs.length, tot = xs.reduce((a, b) => a + b, 0);
  if (n < 2 || tot <= 0) return null;
  let cum = 0;
  xs.forEach((x, i) => { cum += (i + 1) * x; });
  return (2 * cum) / (n * tot) - (n + 1) / n;
}

/** The lowest gate of a game: at the sending of a wave (its number) or at the end (wave 0). */
export function low(r: GameRecord): { gate: number; wave: number } {
  let best = { gate: r.result.outcome.gate.end, wave: 0 };
  for (const m of r.moments) if (m.gate < best.gate) best = { gate: m.gate, wave: m.wave };
  return best;
}

export const gameCommand = (policy: string, seed: number, toWave: number, config: string) =>
  `bun scripts/balance.ts progress-game --policies=${policy} --seeds=${seed} --to=${toWave}${config !== 'production' ? ` --config=${config}` : ''}`;

/** Plays (or reads from the cache) every game and builds the benchmark. */
export async function progressGame(o: GameOptions, games: GamePlayer): Promise<BenchmarkResult> {
  const records: GameRecord[] = [];
  for (const policy of o.policies) for (const seed of o.seeds) records.push(await games(policy, seed, o.toWave));
  return assembleGame(o, records);
}

export function assembleGame(o: GameOptions, records: GameRecord[]): BenchmarkResult {
  const repro = new ReproList(o.configRef.id, (k, seed) => gameCommand(records.find((r) => gameScenario(r.policy, r.toWave).id === k)?.policy ?? k, seed, o.toWave, o.configRef.id));
  const of = (p: string) => records.filter((r) => r.policy === p);
  const ids = (list: GameRecord[]) => list.map((r) => repro.add(gameScenario(r.policy, r.toWave).id, r.result));
  const endLevels = (r: GameRecord) => r.result.towers.map((t) => t.level);
  const neverLeak = o.toWave + 1;

  // policies over seeds
  const cols = [
    col('games', 'games', 'measured', '', 'Games played (one per seed).'),
    col('won', 'won', 'measured', '', `Games that cleared wave ${o.toWave}${o.toWave === 100 ? ' (the campaign won)' : ''}.`),
    col('reached', 'wave reached', 'measured', 'waves', 'Last wave sent (mean).', true),
    col('firstLeak', 'first leak', 'measured', 'wave', `First wave whose enemies took gate strength (median; ${neverLeak} = none).`, true),
    col('firstLeakMin', 'earliest leak', 'measured', 'wave', 'The earliest first leak over the seeds.', true),
    col('lowestGate', 'lowest gate', 'measured', 'gate', 'The lowest gate at the sending of any wave or at the end, over every seed.', true),
    col('lowestAt', 'at wave', 'measured', 'wave', "The wave sent when that lowest gate was seen ('end': at the end of the game)."),
    col('endGate', 'end gate', 'measured', 'gate', 'Gate at the end (mean).', true),
    col('leaked', 'leaked', 'measured', 'bodies', 'Enemies that reached the gate over the game (mean).', false),
    col('towers', 'towers', 'measured', '', 'Towers at the end (mean).'),
    col('level', 'mean level', 'measured', '', 'Mean tower level at the end (mean over seeds).'),
    col('earned', 'gold earned', 'measured', 'gold', 'Gold earned over the game (kills and call bonus; mean).'),
    col('placing', 'on towers', 'measured', 'gold', 'Gold spent on placing towers (mean).'),
    col('training', 'on training', 'measured', 'gold', 'Gold spent on training (mean).'),
    col('unspent', 'unspent', 'measured', 'gold', 'Gold never spent, at the end (mean).'),
    col('topXp', 'top tower xp', 'derived', '%', 'Share of all experience held by the most experienced tower (mean).'),
  ];
  const rows: BenchRow[] = o.policies.map((p) => {
    const L = of(p);
    const rp = ids(L);
    const lowest = L.slice().sort((a, b) => low(a).gate - low(b).gate)[0];
    const e = (r: GameRecord) => r.result.telemetry!.economy;
    return {
      key: p, label: p,
      cells: {
        games: L.length, won: L.filter((r) => r.result.outcome.stoppedBy === 'won' || (r.result.outcome.wavesCleared >= o.toWave && !r.result.outcome.defeated)).length,
        reached: sampleCell(L.map((r) => r.result.outcome.wavesSent), { repro: rp }),
        firstLeak: sampleCell(L.map((r) => r.firstLeak || neverLeak), { stat: 'median' }), firstLeakMin: sampleCell(L.map((r) => r.firstLeak || neverLeak), { stat: 'min' }),
        lowestGate: lowest ? sampleCell(L.map((r) => low(r).gate), { stat: 'min', repro: [repro.add(gameScenario(lowest.policy, lowest.toWave).id, lowest.result)] }) : null,
        lowestAt: lowest ? (low(lowest).wave || 'end') : null,
        endGate: sampleCell(L.map((r) => r.result.outcome.gate.end)), leaked: sampleCell(L.map((r) => r.result.telemetry?.fight.leaked ?? r.result.outcome.enemies.escaped)),
        towers: sampleCell(L.map((r) => r.result.towers.length)), level: sampleCell(L.map((r) => { const l = endLevels(r); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; })),
        earned: sampleCell(L.map((r) => e(r).earned.total)), placing: sampleCell(L.map((r) => e(r).spent.towers)), training: sampleCell(L.map((r) => e(r).spent.training)),
        unspent: sampleCell(L.map((r) => e(r).remaining)), topXp: sampleCell(L.map((r) => 100 * (topShare(r) ?? 0))),
      },
    };
  });

  // gate over the waves
  const waves = Array.from({ length: o.toWave }, (_, i) => i + 1);
  const facts = new Map(waveFacts(1, o.toWave).map((f) => [f.wave, f]));
  const gateCols = [
    col('kind', 'kind', 'derived', '', "The brief's wave kind (PROGRESS.md)."),
    ...o.policies.flatMap((p) => [
      col(`${p}.gate`, `${p} gate`, 'measured', 'gate', `The ${p} policy's lowest gate over the seeds when the wave was sent.`, true),
      col(`${p}.lost`, `${p} lost`, 'measured', 'gate', `Gate its enemies took in the ${p} policy's games (mean over seeds).`, false),
    ]),
    col('lostAll', 'lost (all)', 'measured', 'gate', 'Gate the wave\'s enemies took, mean over every game.', false),
  ];
  const lostIn = (r: GameRecord, w: number) => r.result.telemetry?.waves.find((x) => x.wave === w)?.gateLost ?? 0;
  const gateRows: BenchRow[] = waves.map((w) => {
    const cells: Record<string, BenchValue> = { kind: facts.get(w)?.kind ?? null };
    for (const p of o.policies) {
      const L = of(p).filter((r) => r.moments[w - 1]);
      cells[`${p}.gate`] = L.length ? sampleCell(L.map((r) => r.moments[w - 1].gate), { stat: 'min' }) : null;
      cells[`${p}.lost`] = L.length ? sampleCell(L.map((r) => lostIn(r, w))) : null;
    }
    cells.lostAll = sampleCell(records.filter((r) => r.moments[w - 1]).map((r) => lostIn(r, w)));
    return { key: `w${w}`, label: `wave ${w}`, cells };
  });

  // towers and levels over the waves
  const marks = waves.filter((w) => w % 10 === 0 || w === 1 || w === o.toWave);
  const towerCols = o.policies.flatMap((p) => [
    col(`${p}.towers`, `${p} towers`, 'measured', '', `Towers of the ${p} policy when the wave was sent (mean over seeds).`),
    col(`${p}.level`, `${p} level`, 'measured', '', 'Their mean level.'),
    col(`${p}.invested`, `${p} invested`, 'measured', 'gold', 'Gold put into them so far (placing and training).'),
  ]);
  const towerRows: BenchRow[] = [...new Set(marks)].map((w) => {
    const cells: Record<string, BenchValue> = {};
    for (const p of o.policies) {
      const M = of(p).map((r) => r.moments[w - 1]).filter(Boolean);
      cells[`${p}.towers`] = sampleCell(M.map((m) => m.towers));
      cells[`${p}.level`] = sampleCell(M.filter((m) => m.towers).map((m) => m.levels / m.towers));
      cells[`${p}.invested`] = sampleCell(M.map((m) => m.invested));
    }
    return { key: `w${w}`, label: `wave ${w}`, cells };
  });

  // paired comparisons with the baseline policy
  const base = o.baseline ?? (o.policies.includes('reference') ? 'reference' : o.policies[0]);
  const metrics: { key: string; label: string; unit: string; f: (r: GameRecord) => number; better: boolean }[] = [
    { key: 'endGate', label: 'end gate', unit: 'gate', f: (r) => r.result.outcome.gate.end, better: true },
    { key: 'lowestGate', label: 'lowest gate', unit: 'gate', f: (r) => low(r).gate, better: true },
    { key: 'firstLeak', label: 'first leak', unit: 'wave', f: (r) => r.firstLeak || neverLeak, better: true },
    { key: 'earned', label: 'gold earned', unit: 'gold', f: (r) => r.result.telemetry!.economy.earned.total, better: true },
    { key: 'unspent', label: 'unspent', unit: 'gold', f: (r) => r.result.telemetry!.economy.remaining, better: false },
  ];
  const cmpCols = metrics.map((m) => col(`diff.${m.key}`, `${m.label} vs ${base}`, 'derived', m.unit, `Paired difference over the same seeds (policy minus ${base}), STATS comparePaired.`, m.better));
  const cmpRows: BenchRow[] = o.policies.filter((p) => p !== base).map((p) => {
    const cells: Record<string, BenchValue> = {};
    for (const m of metrics) {
      const a: number[] = [], b: number[] = [];
      for (const s of o.seeds) { const x = of(p).find((r) => r.seed === s), y = of(base).find((r) => r.seed === s); if (x && y) { a.push(m.f(x)); b.push(m.f(y)); } }
      cells[`diff.${m.key}`] = pairedCell(a, b);
    }
    return { key: p, label: p, cells };
  });

  // where the game is closest to being lost
  const close = waves.map((w) => {
    const L = records.filter((r) => r.moments[w - 1]);
    const lost = L.map((r) => lostIn(r, w));
    return { w, mean: lost.length ? lost.reduce((a, b) => a + b, 0) / lost.length : 0, games: lost.filter((x) => x > 0).length, n: L.length, lost, L };
  }).filter((x) => x.mean > 0).sort((a, b) => b.mean - a.mean || a.w - b.w).slice(0, 12);
  const closeCols = [
    col('kind', 'kind', 'derived', ''), col('formation', 'formation', 'game', ''),
    col('lost', 'gate lost', 'measured', 'gate', 'Gate the wave\'s enemies took, mean over every game.', false),
    col('games', 'games that lost gate', 'measured', '', 'Games in which the wave took gate strength, of all games that sent it.'),
    col('worst', 'worst policy', 'measured', '', 'The policy whose games lost the most there (mean).'),
  ];
  const closeRows: BenchRow[] = close.map((x) => {
    const f = facts.get(x.w)!;
    const worst = o.policies.map((p) => { const v = x.L.map((r, i) => (r.policy === p ? x.lost[i] : null)).filter((y): y is number => y !== null); return { p, v: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 }; }).sort((a, b) => b.v - a.v)[0];
    return { key: `w${x.w}`, label: `wave ${x.w}`, cells: { kind: f.kind, formation: f.boss ? `${f.formation} + ${f.boss}` : f.formation, lost: sampleCell(x.lost), games: `${x.games} of ${x.n}`, worst: worst ? `${worst.p} (${r6(worst.v)})` : null } };
  });

  const tables: BenchTable[] = [
    { id: 'policies', title: 'Full games by policy over seeds', rowLabel: 'policy', view: 'table', columns: cols, rows,
      description: `Each policy plays campaign waves 1 to ${o.toWave} from the starting gold on each seed under the game's rules (RUNNER's game mode). A cell is the mean (or the stated statistic) over the seeds with its 95% interval where there are two seeds or more.` },
    { id: 'closest', title: 'Where the game comes closest to being lost', rowLabel: 'wave', view: 'bars', columns: closeCols, rows: closeRows,
      description: 'The waves whose enemies took the most gate strength, mean over every game of every policy (at most twelve waves; waves that took nothing are left out).' },
    { id: 'gate', title: 'Gate over the waves', rowLabel: 'wave', view: 'curve', columns: gateCols, rows: gateRows,
      description: 'Per policy: the lowest gate over the seeds when the wave was sent, and the gate that wave\'s own enemies took (mean over the seeds).' },
    { id: 'towers', title: 'Towers and levels over the waves', rowLabel: 'wave', view: 'curve', columns: towerCols, rows: towerRows,
      description: 'Per policy, when the wave was sent: towers standing, their mean level and the gold put into them (mean over the seeds).' },
  ];
  if (cmpRows.length) tables.push({ id: 'compare', title: `Each policy against ${base}, paired by seed`, rowLabel: 'policy', view: 'table', columns: cmpCols, rows: cmpRows,
    description: `The difference (policy minus ${base}) over the same seeds, its 95% interval and STATS' verdict; with fewer than three seeds the verdict is "too few samples".` });

  const won = records.filter((r) => r.result.outcome.stoppedBy === 'won' || (r.result.outcome.wavesCleared >= o.toWave && !r.result.outcome.defeated)).length;
  const lowest = records.slice().sort((a, b) => low(a).gate - low(b).gate)[0];
  const rich = records.slice().sort((a, b) => b.result.telemetry!.economy.remaining - a.result.telemetry!.economy.remaining)[0];
  const summary = [
    `${records.length} games: ${o.policies.length} policies x ${o.seeds.length} seed(s) (${o.seeds.join(', ')}), waves 1 to ${o.toWave}. ${won} of ${records.length} cleared every wave${records.some((r) => r.result.outcome.defeated) ? `; ${records.filter((r) => r.result.outcome.defeated).length} lost the gate` : ''}.`,
    lowest ? `The lowest gate seen in any game: ${r2(low(lowest).gate)} (${lowest.policy}, seed ${lowest.seed}, ${low(lowest).wave ? `when wave ${low(lowest).wave} was sent` : 'at the end of the game'}).` : '',
    close.length ? `The waves that took the most gate (mean over all games): ${close.slice(0, 3).map((x) => `wave ${x.w} (${facts.get(x.w)!.kind}) ${r2(x.mean)}`).join(', ')}.` : 'No wave took gate strength in any game.',
    rich ? `Most gold never spent: ${Math.round(rich.result.telemetry!.economy.remaining)} (${rich.policy}, seed ${rich.seed}).` : '',
  ].filter(Boolean).join(' ');
  return finish({
    kind: 'progress.game', id: `${o.quick ? 'quick' : 'full'}-${o.configRef.id}-to${o.toWave}-p${o.policies.length}-s${o.seeds.length}`,
    title: 'Full games by every policy over seeds', summary, command: o.command, engine: o.engine, config: o.configRef, seeds: o.seeds,
    runs: records.length, tables,
    notes: [
      'Policies are scripted players that stand for kinds of play, not people; none is tuned and none searches for a better build.',
      'A policy calls the first wave and then follows the game\'s countdown (the economy policy calls early); the gate regains strength after a wave without a leak of its own, as in the game.',
      'Gate figures are read when each wave is sent (the observer reads the fight between ticks and changes nothing).',
    ],
    repro: repro.list,
  });
}
