// progress.economy (owner: PROGRESS): gold and experience over the waves for each policy (the owner's brief 16,
// 16.1, 16.3): the earliest wave at which a second weapon, a form, an element, an element keystone and a synergy
// were reached (measured) and the levels they need were affordable (derived from the measured income and the game's
// own prices), surplus and shortage, reward inflation, the spread of experience over the towers, and buying a
// further tower against training the towers that stand, on campaign waves.
//
// Games come from the injected GamePlayer (recorded runScenario games); the buy-or-train runs go through the
// injected JobRunner. Browser-safe.
import type { BenchRow, BenchTable, BenchValue, BenchmarkResult } from '../bench/types';
import type { BatchJob } from '../run/batch';
import type { RunResult } from '../run/types';
import type { BalanceScenario, TowerSpec } from '../scenario/types';
import { NODE_BY_ID } from '../scenario/wish';
import { buy } from '../../model';
import type { NodeId, TowerBuild } from '../../contract';
import { PRICE, START_GOLD, trainRate, xpBetween } from '../../sim/rules';
import { campaignWave } from '../../sim/waves/index';
import { LANE_TILES } from '../../sim/waves/generate';
import { col, finish, laneWalked, pairedCell, r6, ReproList, sampleCell, shareEliminated } from './bench';
import { towerSpec } from './board';
import { gini, topShare } from './game';
import { policySlug } from './record';
import type { BoardTower, GamePlayer, GameRecord, JobRunner, ProgressCommon } from './types';

export interface EconomyOptions extends ProgressCommon {
  policies: string[];
  toWave: number;
  /** Waves at which a board is tested with a further tower against training (16.1); each runs 5 waves from there. */
  buyWaves: number[];
  /** Waves run from each buy wave (default 5). */
  span?: number;
}

/** What the telemetry calls each unlock, and the level the game asks for it (null: no single level). */
export const UNLOCKS: readonly { what: string; label: string; level: number | null }[] = [
  { what: 'secondary', label: 'second weapon', level: 8 },
  { what: 'form', label: 'form', level: 12 },
  { what: 'element', label: 'element', level: 14 },
  { what: 'keystone', label: 'element keystone', level: null },
  { what: 'synergy', label: 'synergy', level: 20 },
  { what: 'level 30', label: 'level 30', level: 30 },
  { what: 'level 40', label: 'level 40', level: 40 },
];

/** Gold to train one tower from level `from` to `to` at wave `w`, one level at a time, at the game's price. */
export const trainGold = (from: number, to: number, w: number): number => {
  let g = 0;
  for (let l = from; l < to; l++) g += Math.ceil(xpBetween(l, 0, l + 1) * trainRate(w));
  return g;
};

/** The earliest wave at which gold earned so far (with the starting gold) pays for one tower trained to `level` at
 *  that wave's price, if every coin went into it (0 = never within the record). Derived from measured income. */
export function affordableWave(rec: GameRecord, level: number): number {
  for (const m of rec.moments) if (START_GOLD + m.earned >= PRICE.base + trainGold(1, level, m.wave)) return m.wave;
  return 0;
}

/** A tower of the board raised to `level`, its new points spent by PROGRESS's rule: the next ranks of what it owns
 *  (most ranks first), then any node of its weapon, pairing and element trees the model sells, in id order. */
export function trainedTower(t: BoardTower, level: number): BoardTower {
  let b: TowerBuild = { weapon: t.weapon, level, xp: 0, ranks: { ...t.ranks } as Record<NodeId, number>, secondary: t.secondary, ...(t.element ? { element: t.element } : {}) };
  const trees = [`p:${t.weapon}/`, ...(t.secondary ? [`x:${t.weapon}+${t.secondary}/`] : []), ...(t.element ? [`e:${t.element}/`] : [])];
  const others = [...NODE_BY_ID.keys()].filter((id) => trees.some((p) => id.startsWith(p))).sort();
  for (let guard = 0; guard < 400; guard++) {
    const owned = Object.entries(b.ranks).filter(([, r]) => r > 0).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([id]) => id);
    let nb: TowerBuild | null = null;
    for (const id of [...owned, ...others]) { nb = buy(b, id as NodeId); if (nb) break; }
    if (!nb) break;
    b = nb;
  }
  return { ...t, level, ranks: { ...b.ranks } };
}

export const OPTIONS = ['board', 'buy', 'train-lowest', 'train-top'] as const;
export type BuyOption = (typeof OPTIONS)[number];
const OPTION_TEXT: Readonly<Record<BuyOption, string>> = {
  board: 'the board as the policy had it',
  buy: "one further tower (a plain tower of the weapon the policy placed last, on the best free tile), at the game's price",
  'train-lowest': 'the same gold into training the lowest tower, one level at a time (the lowest again after each level)',
  'train-top': 'the same gold into training the highest tower',
};

/** The scenario of one option at one wave of one record, with the gold spent and the levels bought; null when the
 *  option cannot be bought (a full board, or not one level for the gold). */
export function buyScenario(rec: GameRecord, wave: number, option: BuyOption, span = 5): { scenario: BalanceScenario; gold: number; levels: number } | null {
  const m = rec.moments[wave - 1];
  if (!m?.board?.length) return null;
  const gold = m.nextPrice;
  let towers: TowerSpec[];
  let levels = 0;
  if (option === 'board') towers = m.board.map((t) => towerSpec(t));
  else if (option === 'buy') {
    if (!gold) return null;
    const last = m.board.slice().sort((a, b) => b.placedWave - a.placedWave || b.id - a.id)[0];
    towers = [...m.board.map((t) => towerSpec(t)), { build: `${last.weapon}/base`, level: 1 }];
  } else {
    const lv = m.board.map((t) => t.level);
    let g = gold;
    for (;;) {
      let i = 0;
      if (option === 'train-lowest') { for (let k = 1; k < lv.length; k++) if (lv[k] < lv[i]) i = k; }
      else { for (let k = 1; k < lv.length; k++) if (lv[k] > lv[i]) i = k; }
      if (lv[i] >= 40) break;
      const cost = trainGold(lv[i], lv[i] + 1, wave);
      if (cost > g) break;
      g -= cost; lv[i]++; levels++;
    }
    if (!levels) return null;
    towers = m.board.map((t, k) => towerSpec(lv[k] === t.level ? t : trainedTower(t, lv[k])));
  }
  const to = Math.min(100, wave + span - 1);
  return {
    gold, levels,
    scenario: {
      id: `pe-${policySlug(rec.policy)}-s${rec.seed}-w${wave}-${option}`,
      description: `Waves ${wave} to ${to} against the board the ${rec.policy} policy had when it sent wave ${wave} (seed ${rec.seed}); ${OPTION_TEXT[option]} (${gold} gold).`,
      mode: 'wave', tags: ['progress', 'progress-economy'], towers, waves: { from: wave, to }, stop: { defeat: false },
    },
  };
}

export async function progressEconomy(o: EconomyOptions, games: GamePlayer, run: JobRunner): Promise<BenchmarkResult> {
  const records: GameRecord[] = [];
  for (const policy of o.policies) for (const seed of o.seeds) records.push(await games(policy, seed, o.toWave));
  const jobs: BatchJob[] = [];
  const meta: { rec: GameRecord; wave: number; option: BuyOption; gold: number; levels: number }[] = [];
  for (const wave of o.buyWaves) for (const rec of records) for (const option of OPTIONS) {
    const x = buyScenario(rec, wave, option, o.span ?? 5);
    if (!x) continue;
    jobs.push({ scenario: x.scenario, seed: rec.seed, config: o.config });
    meta.push({ rec, wave, option, gold: x.gold, levels: x.levels });
  }
  const results = await run(jobs);
  return assembleEconomy(o, records, results.map((result, i) => ({ ...meta[i], result })));
}

interface BuyRun { rec: GameRecord; wave: number; option: BuyOption; gold: number; levels: number; result: RunResult }

function assembleEconomy(o: EconomyOptions, records: GameRecord[], runs: BuyRun[]): BenchmarkResult {
  const repro = new ReproList(o.configRef.id, (k, seed) => {
    const [, slug, , w, opt] = k.match(/^pe-(.+)-s(\d+)-w(\d+)-(.+)$/) ?? [];
    const pol = o.policies.find((p) => policySlug(p) === slug) ?? slug;
    return `bun scripts/balance.ts progress-economy --policies=${pol} --seeds=${seed} --buy-waves=${w} --to=${o.toWave} --runs${o.configRef.id !== 'production' ? ` --config=${o.configRef.id}` : ''} (option ${opt})`;
  });
  const gameRepro = (r: GameRecord) => repro.add(`progress-game-${policySlug(r.policy)}-${r.toWave}`, r.result);
  const of = (p: string) => records.filter((r) => r.policy === p);
  const tables: BenchTable[] = [];

  // gold over the waves
  const marks = Array.from({ length: o.toWave }, (_, i) => i + 1).filter((w) => w === 1 || w % 5 === 0 || w === o.toWave);
  const goldCols = [
    col('waveGold', 'wave gold', 'target', 'gold', "Kill gold of the wave in the game's data (campaignWave(n).gold)."),
    ...o.policies.flatMap((p) => [
      col(`${p}.earned`, `${p} earned`, 'measured', 'gold', `Gold the ${p} policy had earned when the wave was sent (mean over seeds).`),
      col(`${p}.hand`, `${p} in hand`, 'measured', 'gold', 'Gold in hand (unspent) when the wave was sent.'),
      col(`${p}.price`, `${p} next tower`, 'measured', 'gold', "The game's price of one more tower then."),
    ]),
  ];
  const goldRows: BenchRow[] = marks.map((w) => {
    const cells: Record<string, BenchValue> = { waveGold: r6(campaignWave(w).gold) };
    for (const p of o.policies) {
      const M = of(p).map((r) => r.moments[w - 1]).filter(Boolean);
      cells[`${p}.earned`] = sampleCell(M.map((m) => m.earned));
      cells[`${p}.hand`] = sampleCell(M.map((m) => m.gold));
      cells[`${p}.price`] = sampleCell(M.map((m) => m.nextPrice));
    }
    return { key: `w${w}`, label: `wave ${w}`, cells };
  });
  tables.push({ id: 'gold', title: 'Gold over the waves', rowLabel: 'wave', view: 'curve', columns: goldCols, rows: goldRows,
    description: 'Per policy, when the wave was sent: gold earned so far, gold in hand and the price of one more tower (mean over seeds), beside the wave\'s own kill gold.' });

  // unlocks
  const unlockCols = UNLOCKS.flatMap((u) => [
    col(`${u.what}.reached`, `${u.label} reached`, 'measured', 'wave', `First wave (sent) at which any tower of the policy had it (median over seeds; '-' never).`),
    ...(u.level !== null && u.level <= 20 ? [col(`${u.what}.gold`, `${u.label} affordable`, 'derived', 'wave', `Earliest wave at which the policy's measured income (with the starting gold) pays for one tower trained to level ${u.level} at that wave's training price.`)] : []),
  ]);
  const reachedIn = (r: GameRecord, what: string) => r.result.telemetry?.economy.unlocks.find((x) => x.what === what)?.wave ?? null;
  const unlockRow = (label: string, key: string, L: GameRecord[], stat: 'median' | 'min'): BenchRow => {
    const cells: Record<string, BenchValue> = {};
    for (const u of UNLOCKS) {
      const got = L.map((r) => reachedIn(r, u.what)).filter((x): x is number => x !== null);
      cells[`${u.what}.reached`] = got.length ? { ...sampleCell(got, { stat, repro: L.map(gameRepro) }), ...(got.length < L.length ? { note: `${L.length - got.length} of ${L.length} games never` } : {}) } : { value: null, n: L.length, note: 'never reached' };
      if (u.level !== null && u.level <= 20) {
        const af = L.map((r) => affordableWave(r, u.level!)).filter((x) => x > 0);
        cells[`${u.what}.gold`] = af.length ? sampleCell(af, { stat }) : { value: null, n: L.length, note: 'not within the waves played' };
      }
    }
    return { key, label, cells };
  };
  tables.push({ id: 'unlocks', title: 'When each unlock was reached, and when its level was affordable', rowLabel: 'policy', view: 'table', columns: unlockCols,
    rows: [...o.policies.map((p) => unlockRow(p, p, of(p), 'median')), unlockRow('earliest of all', 'all', records, 'min')],
    description: "Reached: the first wave at which any of the policy's towers had a second weapon, a form, an element, an element keystone, a synergy, level 30 or 40 (ENGINE's unlock times; median over seeds, the last row the earliest of every game). Affordable: the earliest wave at which the policy's income could have paid for one tower trained to the level the game asks (8, 12, 14, 20), at the game's prices." });

  // surplus and shortage
  const spCols = [
    col('short', 'short of a tower', 'derived', '%', 'Share of the waves sent with less gold in hand than the price of one more tower (board not full).'),
    col('hand', 'in hand', 'measured', 'gold', 'Gold in hand when a wave was sent (mean over waves and seeds).'),
    col('handMax', 'most in hand', 'measured', 'gold', 'The most gold in hand at any wave\'s sending.'),
    col('end', 'unspent at end', 'measured', 'gold', 'Gold never spent (mean over seeds).'),
    col('endShare', 'unspent share', 'derived', '%', 'Unspent at the end as a share of the starting gold and all gold earned.'),
  ];
  const spRows: BenchRow[] = o.policies.map((p) => {
    const L = of(p);
    const M = L.flatMap((r) => r.moments);
    const e = (r: GameRecord) => r.result.telemetry!.economy;
    return {
      key: p, label: p,
      cells: {
        short: M.length ? r6((100 * M.filter((m) => m.towers < 30 && m.gold < m.nextPrice).length) / M.length) : null,
        hand: sampleCell(M.map((m) => m.gold)), handMax: sampleCell(M.map((m) => m.gold), { stat: 'max' }),
        end: sampleCell(L.map((r) => e(r).remaining), { repro: L.map(gameRepro) }), endShare: sampleCell(L.map((r) => (100 * e(r).remaining) / Math.max(1, e(r).initial + e(r).earned.total))),
      },
    };
  });
  tables.push({ id: 'surplus', title: 'Surplus and shortage', rowLabel: 'policy', view: 'table', columns: spCols, rows: spRows,
    description: 'How often each policy could not afford one more tower when a wave was sent, how much gold it held, and how much it never spent.' });

  // reward inflation
  const decades = Array.from({ length: Math.ceil(o.toWave / 10) }, (_, i) => i);
  const infCols = [
    col('specGold', 'wave gold', 'target', 'gold', "Kill gold of a wave in the game's data (mean over the block)."),
    col('specThreat', 'wave threat', 'target', 'threat', "Threat a wave spent in the game's data (mean)."),
    col('specGpt', 'gold per threat', 'derived', 'gold', 'Wave gold over wave threat (game data).'),
    col('killGold', 'kill gold', 'measured', 'gold', 'Kill gold a wave paid in the games (mean over waves and games).'),
    col('gpt', 'per threat eliminated', 'derived', 'gold', 'Measured kill gold over measured threat eliminated (sums over the block).'),
    col('rate', 'training rate', 'target', 'gold', "Gold per point of experience at the block's first wave (the game's trainRate)."),
    col('level20', 'one level at 20', 'target', 'gold', "The game's price of training a level-20 tower one level at the block's first wave."),
    col('price', 'next tower', 'measured', 'gold', 'Price of one more tower when the waves were sent (mean over every game).'),
  ];
  const infRows: BenchRow[] = decades.map((d) => {
    const ws = Array.from({ length: 10 }, (_, i) => d * 10 + i + 1).filter((w) => w <= o.toWave);
    const specs = ws.map((w) => campaignWave(w));
    const tw = records.flatMap((r) => (r.result.telemetry?.waves ?? []).filter((x) => ws.includes(x.wave)));
    const kg = tw.reduce((a, x) => a + x.killGold, 0), te = tw.reduce((a, x) => a + x.threatEliminated, 0);
    const sg = specs.reduce((a, s) => a + s.gold, 0), st = specs.reduce((a, s) => a + s.threat, 0);
    return {
      key: `d${d}`, label: `waves ${ws[0]} to ${ws[ws.length - 1]}`,
      cells: {
        specGold: r6(sg / specs.length), specThreat: r6(st / specs.length), specGpt: st > 0 ? r6(sg / st) : null,
        killGold: sampleCell(tw.map((x) => x.killGold)), gpt: te > 0 ? r6(kg / te) : null,
        rate: r6(trainRate(ws[0])), level20: trainGold(20, 21, ws[0]),
        price: sampleCell(records.flatMap((r) => ws.map((w) => r.moments[w - 1]).filter(Boolean).map((m) => m.nextPrice))),
      },
    };
  });
  tables.push({ id: 'inflation', title: 'Reward inflation', rowLabel: 'block', view: 'curve', columns: infCols, rows: infRows,
    description: "Per block of ten waves: the game's wave gold and threat, the kill gold the games measured and its gold per threat eliminated, beside the game's training price and the measured price of one more tower." });

  // experience over the towers
  const xpCols = [
    col('towers', 'towers', 'measured', '', 'Towers at the end (mean).'),
    col('top', 'top tower', 'derived', '%', 'Share of all experience held by the most experienced tower (mean over seeds).'),
    col('quarter', 'top quarter', 'derived', '%', 'Share held by the most experienced quarter of the towers.'),
    col('gini', 'Gini', 'derived', '', 'Gini coefficient of the towers\' experience (0 all equal, towards 1 all in one tower).'),
    col('levelMin', 'lowest level', 'measured', '', 'The lowest tower level at the end (mean over seeds).'),
    col('levelMax', 'highest level', 'measured', '', 'The highest tower level at the end (mean over seeds).'),
  ];
  const xpRows: BenchRow[] = o.policies.map((p) => {
    const L = of(p);
    return {
      key: p, label: p,
      cells: {
        towers: sampleCell(L.map((r) => r.result.towers.length)),
        top: sampleCell(L.map((r) => 100 * (topShare(r) ?? 0))), quarter: sampleCell(L.map((r) => 100 * (topShare(r, 0.25) ?? 0))),
        gini: sampleCell(L.map((r) => gini(Object.values(r.result.telemetry?.economy.experience.byTower ?? {})) ?? 0)),
        levelMin: sampleCell(L.map((r) => Math.min(...r.result.towers.map((t) => t.level)))), levelMax: sampleCell(L.map((r) => Math.max(...r.result.towers.map((t) => t.level)))),
      },
    };
  });
  tables.push({ id: 'experience', title: 'Experience over the towers', rowLabel: 'policy', view: 'table', columns: xpCols, rows: xpRows,
    description: "How the experience (ENGINE's settled experience per tower, at the end of the game) is spread over each policy's towers." });

  // buying against training (16.1)
  if (runs.length) {
    const get = (rec: GameRecord, w: number, opt: BuyOption) => runs.find((x) => x.rec === rec && x.wave === w && x.option === opt);
    const metric = (r: RunResult, m: string) => (m === 'share' ? 100 * shareEliminated(r) : m === 'gate' ? r.outcome.gate.lost : 100 * (laneWalked(r, LANE_TILES) ?? 0));
    const pairs: { a: BuyOption; b: BuyOption }[] = [{ a: 'buy', b: 'board' }, { a: 'train-lowest', b: 'board' }, { a: 'train-top', b: 'board' }, { a: 'buy', b: 'train-lowest' }];
    const btCols = [
      col('gold', 'gold', 'measured', 'gold', 'The gold each option spends: the price of one more tower on that board (mean).'),
      col('levels', 'levels bought', 'derived', '', 'Levels that gold trains on the lowest tower (mean).'),
      col('base.gate', 'board: gate lost', 'measured', 'gate', 'Gate lost by the board as it was, over the waves run.', false),
      ...pairs.flatMap(({ a, b }) => ['gate', 'walked'].map((m) => col(`${a}-${b}.${m}`, `${a} - ${b}: ${m === 'gate' ? 'gate lost' : 'walked'}`, 'derived', m === 'gate' ? 'gate' : '%',
        `Paired difference (${a} minus ${b}) over the same boards and seeds of the ${m === 'gate' ? 'gate lost' : 'lane walked'}.`, false))),
      ...pairs.map(({ a, b }) => col(`${a}-${b}.share`, `${a} - ${b}: eliminated`, 'derived', '%', `Paired difference (${a} minus ${b}) of the threat share eliminated.`, true)),
    ];
    const btRow = (label: string, key: string, recs: GameRecord[], waves: number[]): BenchRow => {
      const cells: Record<string, BenchValue> = {};
      const boards = recs.flatMap((rec) => waves.map((w) => get(rec, w, 'board')).filter((x): x is BuyRun => !!x));
      cells.gold = sampleCell(boards.map((x) => x.gold));
      cells.levels = sampleCell(recs.flatMap((rec) => waves.map((w) => get(rec, w, 'train-lowest')?.levels).filter((x): x is number => x !== undefined)));
      cells['base.gate'] = sampleCell(boards.map((x) => x.result.outcome.gate.lost), { repro: boards.map((x) => repro.add(x.result.scenario.id, x.result)) });
      for (const { a, b } of pairs) {
        const A: RunResult[] = [], B: RunResult[] = [];
        for (const rec of recs) for (const w of waves) { const x = get(rec, w, a), y = get(rec, w, b); if (x && y) { A.push(x.result); B.push(y.result); } }
        const rp = A.map((r) => repro.add(r.scenario.id, r));
        for (const m of ['gate', 'walked', 'share']) cells[`${a}-${b}.${m}`] = pairedCell(A.map((r) => metric(r, m)), B.map((r) => metric(r, m)), { repro: m === 'gate' ? rp : undefined });
      }
      return { key, label, cells };
    };
    const btRows = [
      btRow('all', 'all', records, o.buyWaves),
      ...o.buyWaves.map((w) => btRow(`from wave ${w}`, `w${w}`, records, [w])),
      ...o.policies.map((p) => btRow(p, `p-${p}`, of(p), o.buyWaves)),
    ];
    tables.push({ id: 'buy-or-train', title: 'A further tower against training the towers that stand (16.1)', rowLabel: 'boards', view: 'table', columns: btCols, rows: btRows,
      description: `Each policy's board at the wave named, run on that wave and the ${(o.span ?? 5) - 1} after it from a full gate held at full: as it was, with one further plain tower at the game's price, and with the same gold put into training (the lowest tower, or the highest). New points of a trained tower follow PROGRESS's rule (its own nodes first). Paired differences over the same boards and seeds, with STATS' verdicts.` });
  }

  const e = (r: GameRecord) => r.result.telemetry!.economy;
  const richest = o.policies.map((p) => ({ p, v: of(p).reduce((a, r) => a + e(r).remaining, 0) / Math.max(1, of(p).length) })).sort((a, b) => b.v - a.v)[0];
  const formAll = records.map((r) => reachedIn(r, 'form')).filter((x): x is number => x !== null);
  const ksAll = records.map((r) => reachedIn(r, 'keystone')).filter((x): x is number => x !== null);
  const summary = [
    `${records.length} games (${o.policies.length} policies x ${o.seeds.length} seed(s), waves 1 to ${o.toWave}) and ${runs.length} buy-or-train runs.`,
    richest ? `Most gold never spent: the ${richest.p} policy, ${Math.round(richest.v)} on average at the end.` : '',
    formAll.length ? `The first form came at wave ${Math.min(...formAll)} at the earliest; ${ksAll.length ? `the first element keystone at wave ${Math.min(...ksAll)}` : 'no game reached an element keystone'}.` : '',
  ].filter(Boolean).join(' ');
  return finish({
    kind: 'progress.economy', id: `${o.quick ? 'quick' : 'full'}-${o.configRef.id}-to${o.toWave}-p${o.policies.length}-s${o.seeds.length}-b${o.buyWaves.join('.')}`,
    title: 'Gold and experience over the waves', summary, command: o.command, engine: o.engine, config: o.configRef, seeds: o.seeds,
    runs: records.length + runs.length, tables,
    notes: [
      'Hand-made enemies pay 1 gold each; every gold figure here comes from campaign waves.',
      'Affordable waves assume every coin earned goes into one tower; real towers also gain experience by fighting, so a level can come earlier than it is affordable.',
      'Buying against training holds the gold equal at the price of one more tower on that board; a plain tower bought then is level 1 and gains experience during the waves run.',
      'Policies are scripted players, not people: their gold curves show what that rule of play earns and spends.',
    ],
    repro: repro.list,
  });
}
