// Bots for the tower RPG's fight (src/rpg/sim): policies that place towers, spend points along a wish list,
// train, and report per run. What balance uses. Owner: the combat architect.
//
//   bun scripts/rpg-bots.ts                       every policy, 2 seeds, each weapon in turn
//   bun scripts/rpg-bots.ts --policy=specialist --weapon=gunner --seeds=3 --max=200
//   bun scripts/rpg-bots.ts --pace                the pace (levels 10, 20, 30, 40) on a board at half health
//
// Policies:
// - none:        places towers and trains; never spends a point.
// - specialist:  primary tree only: its path first (row by row), the path's keystone, then the rest.
// - hybrid:      the path to 4 points, the secondary at level 8, the secondary tree, the pairing's hybrid nodes,
//                the primary keystone, the pairing's keystone, then the rest.
import { PATHS, WEAPON_IDS, type NodeDef, type NodeId, type WeaponId } from '../src/rpg/contract';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { createTestFight, type FightTest, type MechanicImpl, type TowerView } from '../src/rpg/sim';

export type PointsPolicy = 'none' | 'specialist' | 'hybrid';

export interface BotPolicy {
  name: string;
  points: PointsPolicy;
  /** Weapons placed in turn. */
  weapons: readonly WeaponId[];
  /** Path index (0..2) of PATHS[weapon] the specialist follows; the hybrid follows it to 4 points. */
  path?: number;
  /** Secondary for each primary (hybrid); default the first other weapon whose pairing exists. */
  secondary?: Partial<Record<WeaponId, WeaponId>>;
  /** Which hybrid keystone (index among the pairing's keystones). */
  keystone?: number;
  /** Share of spare gold that goes to training instead of new towers (0..1). */
  train: number;
  /** Call the next wave as soon as the lane is empty. */
  callEarly: boolean;
}

export interface BotResult {
  policy: string;
  weapons: string;
  seed: number;
  wave: number;
  seconds: number;
  towers: number;
  levels: number[];
  /** Wave at which the busiest tower reached level 10, 20, 30, 40 (0 = never). */
  pace: [number, number, number, number];
  /** Damage by source over all towers: 'direct' or a mechanic name. */
  bySource: Record<string, number>;
  dropped: number;
  /** What the loop guards refused, by reason. */
  droppedBy: Record<string, number>;
  msPerTick: number;
}

/** The registry, loaded defensively: while implementers are mid-change a mechanic file may not load; the bots
 *  then say so and run with none rather than not at all. */
let REGISTRY: readonly MechanicImpl<any>[] = [];
try {
  REGISTRY = (await import('../src/rpg/sim/mechanics')).ALL_MECHANICS;
} catch (err) {
  console.warn(`rpg-bots: the mechanic registry does not load (${(err as Error).message}); running with no mechanics`);
}
export const registry = (): readonly MechanicImpl<any>[] => REGISTRY;

/* ---------------------------------------------------------------- wish lists */

const byRow = (a: NodeDef, b: NodeDef) => a.row - b.row || a.col - b.col;

function wishList(weapon: WeaponId, policy: BotPolicy): { list: NodeId[]; secondary: WeaponId | null } {
  const w = WEAPONS[weapon];
  const path = PATHS[weapon][policy.path ?? 0];
  const prim = w.primary.filter((n) => n.row > 0);
  const onPath = prim.filter((n) => n.path === path.id && n.kind !== 'keystone').sort(byRow);
  const keystone = `p:${weapon}/${path.keystone}`;
  const rest = prim.filter((n) => n.path !== path.id && n.kind !== 'keystone').sort(byRow);
  if (policy.points === 'specialist') return { list: [...onPath.map((n) => n.id), keystone, ...rest.map((n) => n.id)], secondary: null };
  if (policy.points === 'none') return { list: [], secondary: null };
  const sec = policy.secondary?.[weapon] ?? WEAPON_IDS.find((o) => o !== weapon && PAIRS[`${weapon}+${o}`])!;
  const pair = PAIRS[`${weapon}+${sec}`]!;
  const secNodes = WEAPONS[sec].secondary.nodes.filter((n) => n.kind !== 'gateway').sort(byRow);
  const secPlain = secNodes.filter((n) => n.kind !== 'keystone');
  const hybrids = pair.nodes.filter((n) => n.kind === 'hybrid').sort(byRow);
  const hks = pair.nodes.filter((n) => n.kind === 'hybridKeystone');
  const hk = hks[Math.min(hks.length - 1, policy.keystone ?? 0)];
  const early = onPath.slice(0, 3);
  return {
    list: [...early.map((n) => n.id), ...secPlain.map((n) => n.id), ...hybrids.map((n) => n.id), keystone, hk.id,
      ...onPath.slice(3).map((n) => n.id), ...rest.map((n) => n.id)],
    secondary: sec,
  };
}

function spendPoints(f: FightTest, t: TowerView, policy: BotPolicy): void {
  if (policy.points === 'none' || t.pointsFree <= 0) return;
  const { list, secondary } = wishList(t.weapon, policy);
  if (secondary && !t.build.secondary && t.level >= 8 && t.pointsFree >= 2) f.pickSecondary(t.id, secondary);
  for (let guard = 0; guard < 60 && t.pointsFree > 0; guard++) {
    let bought = false;
    for (const id of list) {
      if (f.buy(t.id, id).ok) { bought = true; break; }
    }
    if (!bought) break;
  }
}

/* ---------------------------------------------------------------- placement */

/** Lane samples within reach of each tile, for a range in tiles: where a tower does the most work. */
function coverage(f: FightTest, rangeTiles: number): Float64Array {
  const out = new Float64Array(f.cols * f.rows);
  const n = f.lane.px.length;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r)) continue;
    let k = 0;
    for (let i = 0; i < n; i += 10) {
      const dx = f.lane.px[i] - (c + 0.5), dy = f.lane.py[i] - (r + 0.5);
      if (dx * dx + dy * dy <= rangeTiles * rangeTiles) k++;
    }
    out[r * f.cols + c] = k;
  }
  return out;
}

function bestTile(f: FightTest, weapon: WeaponId, cache: Map<WeaponId, Float64Array>): [number, number] | null {
  let cov = cache.get(weapon);
  if (!cov) { cov = coverage(f, WEAPONS[weapon].base.range / 4); cache.set(weapon, cov); }
  let best: [number, number] | null = null, score = -1;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
    const s = cov[r * f.cols + c];
    if (s > score) { score = s; best = [c, r]; }
  }
  return best;
}

/* ---------------------------------------------------------------- one run */

export function runBot(policy: BotPolicy, seed: number, opts: { maxWave?: number; mechanics?: readonly MechanicImpl<any>[]; difficulty?: number } = {}): BotResult {
  const f = createTestFight({ seed, mechanics: opts.mechanics ?? REGISTRY, difficulty: opts.difficulty });
  const maxWave = opts.maxWave ?? 200;
  const cache = new Map<WeaponId, Float64Array>();
  const pace: [number, number, number, number] = [0, 0, 0, 0];
  let next = 0;
  let spentTowers = 0, spentTrain = 0;
  f.callWave();
  const t0 = performance.now();
  let ticks = 0;
  while (!f.over && f.wave <= maxWave) {
    for (let k = 0; k < 30 && !f.over; k++) { f.step(); ticks++; }
    f.drainEvents();
    // gold: training takes at most its share of everything spent; the rest saves for the next tower
    const q = f.placeQuote();
    const lowest = f.towers.reduce<TowerView | null>((m, t) => (!m || t.level < m.level ? t : m), null);
    const trainQ = lowest && lowest.level < 40 ? f.trainQuote(lowest.id, 1) : null;
    if (q.afford) {
      const w = policy.weapons[next % policy.weapons.length];
      const tile = bestTile(f, w, cache);
      if (tile && f.place(w, tile[0], tile[1]).ok) { next++; spentTowers += q.cost; }
    } else if (lowest && trainQ && trainQ.afford && spentTrain + trainQ.cost <= policy.train * (spentTowers + spentTrain + trainQ.cost)) {
      if (f.train(lowest.id, 1).ok) spentTrain += trainQ.cost;
    }
    for (const t of f.towers) spendPoints(f, t, policy);
    // the pace: the busiest tower (the one that fights all the time), by its level
    let top = 0;
    for (const t of f.towers) top = Math.max(top, t.level);
    for (let i = 0; i < 4; i++) if (!pace[i] && top >= (i + 1) * 10) pace[i] = f.wave;
    if (policy.callEarly && f.enemies.length === 0 && f.canCall) f.callWave();
  }
  const bySource: Record<string, number> = {};
  for (const t of f.towers) for (const [k, v] of Object.entries(t.dealtBy ?? {})) bySource[k] = (bySource[k] ?? 0) + v;
  return {
    policy: policy.name, weapons: policy.weapons.join('/'), seed, wave: f.wave, seconds: Math.round(f.time),
    towers: f.towers.length, levels: f.towers.map((t) => t.level), pace, bySource, dropped: f.stats.dropped,
    droppedBy: { ...(f.stats.droppedBy ?? {}) },
    msPerTick: (performance.now() - t0) / Math.max(1, ticks),
  };
}

/* ---------------------------------------------------------------- the table */

function dropText(r: BotResult): string {
  const top = Object.entries(r.droppedBy).filter(([k]) => k !== 'events').sort((a, b) => b[1] - a[1]).slice(0, 2);
  return top.length ? `${r.dropped} (${top.map(([k, v]) => `${k} ${v}`).join(', ')})` : String(r.dropped);
}

export function table(rows: BotResult[]): string {
  const head = ['policy', 'weapons', 'seed', 'wave', 'time', 'towers', 'levels min/avg/max', 'L10/20/30/40 at wave', 'top sources', 'dropped', 'ms/tick'];
  const lines = rows.map((r) => {
    const lv = r.levels.length ? `${Math.min(...r.levels)}/${(r.levels.reduce((a, b) => a + b, 0) / r.levels.length).toFixed(1)}/${Math.max(...r.levels)}` : '-';
    const total = Object.values(r.bySource).reduce((a, b) => a + b, 0) || 1;
    const top = Object.entries(r.bySource).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round((100 * v) / total)}%`).join(', ');
    return [r.policy, r.weapons, String(r.seed), String(r.wave), `${Math.floor(r.seconds / 60)}m`, String(r.towers), lv, r.pace.map((p) => p || '-').join('/'), top, dropText(r), r.msPerTick.toFixed(2)];
  });
  const widths = head.map((h, i) => Math.max(h.length, ...lines.map((l) => l[i].length)));
  const fmt = (cells: string[]) => '| ' + cells.map((c, i) => c.padEnd(widths[i])).join(' | ') + ' |';
  return [fmt(head), '|' + widths.map((w) => '-'.repeat(w + 2)).join('|') + '|', ...lines.map(fmt)].join('\n');
}

export const POLICIES: Record<string, Omit<BotPolicy, 'weapons'>> = {
  none: { name: 'none', points: 'none', train: 0.3, callEarly: false },
  specialist: { name: 'specialist', points: 'specialist', train: 0.3, callEarly: false },
  hybrid: { name: 'hybrid', points: 'hybrid', train: 0.3, callEarly: false },
};

/* ---------------------------------------------------------------- command line */

if (import.meta.main) {
  const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  const seeds = Number(arg('seeds', '2'));
  const maxWave = Number(arg('max', '200'));
  const pol = arg('policy', 'all');
  const weapons = arg('weapon', 'mix');
  const mix: WeaponId[] = weapons === 'mix' ? ['gunner', 'cannon', 'railgun', 'missile', 'arc', 'beam'] : [weapons as WeaponId];
  const rows: BotResult[] = [];
  if (process.argv.includes('--pace')) {
    // the pace does not depend on enemy health (experience is a share of each wave's): an easier board lets the
    // run last to level 40
    for (let s = 1; s <= seeds; s++) rows.push(runBot({ ...POLICIES.specialist, weapons: mix }, s, { maxWave: Math.min(maxWave, 80), difficulty: 0.5 }));
  } else {
    for (const name of pol === 'all' ? Object.keys(POLICIES) : [pol]) {
      for (let s = 1; s <= seeds; s++) rows.push(runBot({ ...POLICIES[name], weapons: mix }, s, { maxWave }));
    }
  }
  console.log(table(rows));
}
