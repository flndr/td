// Bots for the tower RPG's fight (src/rpg/sim): policies that place towers, spend points along a wish list,
// train, and report per run. What balance uses. Owner: the combat architect.
//
//   bun scripts/rpg-bots.ts                       every policy, 2 seeds, the six weapons in turn
//   bun scripts/rpg-bots.ts --policy=specialist --weapon=gunner --seeds=3 --max=200
//   bun scripts/rpg-bots.ts --pace                the pace (levels 10, 20, 30, 40) on a board at half health
//   bun scripts/rpg-bots.ts --report              + per run: tower levels by wave, gate by wave, the gold curve
//   bun scripts/rpg-bots.ts --late=40             + one extra tower placed at wave 40 (catch-up measurement)
//
// Builds follow the lanes shape (concept/docs/TOWER_RPG_LANES.md): four lanes of 10 steps, a form at level 12 (3
// points) and its three upgrades, a second weapon at level 8 (2 points) with its lane of 5, a synergy at level 20
// (3 points) and its bar of 5. A build is a BuildSpec (form, lanes in the order to push them, second weapon and
// synergy or none); buildWish turns it into a wish list for spendWish. Policies:
// - none:        places towers and trains; never spends a point.
// - casual:      a first-time player: towers on the first free tile, every point into ONE lane (towers take Speed,
//                Power, Reach and Spread in turn), never a form or a second weapon; never trains.
// - human:       a typical player (the playtester's pace: few towers, points every 2nd wave): pushes one or two
//                lanes, the form at 12 (the towers take the three forms in turn) and its upgrades; every other tower
//                takes a second weapon at 8, its lane, a synergy at 20 and its bar.
// - specialist:  the form of `path` (default the first) at 12 with 9 points of its first lane before it, then its
//                upgrades and lanes; no second weapon.
// - hybrid:      the form at 12, a second weapon at 8 (`secondary`, default the first pairing), its lane, the
//                synergy (`keystone`: index) at 20 and its bar, then the upgrades and lanes.
// - tall:        3 towers, every coin into training them, the specialist's build.
// Elements (concept/docs/next/ELEMENTS_BUILD.md): a build may name an element and the order of its branches
// (BuildSpec.element, .branches); from level 14, once the form is owned, the tower takes the element and spends its
// element points (a pool of their own) branch by branch, each node to its last rank. The `human` policy gives every
// other tower an element (the elements that are not stubs, in turn; `--elements=none` turns that off,
// `--elements=<id>[,<id>]` gives only those, in turn: one element alone on the board).
import { ELEMENT_IDS, LANES, PATHS, type ElementId, type LaneId, type WeaponId } from '../src/rpg/contract';
import { ELEMENTS, PAIRS, WEAPONS } from '../src/rpg/data';
import { RULES } from '../src/rpg/data/rules';
import { createTestFight, FIGHT_RULES, type FightTest, type MechanicImpl, type TowerView } from '../src/rpg/sim';
import { WAVE_GAP as WAVE_GAP_S } from '../src/rpg/sim/rules';

export type PointsPolicy = 'none' | 'casual' | 'human' | 'specialist' | 'hybrid';
export type PlacePolicy = 'best' | 'first';

export interface BotPolicy {
  name: string;
  points: PointsPolicy;
  /** Where towers go: the tile that covers the most lane ('best', default) or the first free tile along the lane. */
  place?: PlacePolicy;
  /** Weapons placed in turn. */
  weapons: readonly WeaponId[];
  /** The form: index (0..2) into PATHS[weapon] (specialist, hybrid). */
  path?: number;
  /** Lanes in the order to push them (default: by the form's `best`, see defaultLanes). */
  lanes?: readonly LaneId[];
  /** Second weapon for each primary (hybrid); default the first other weapon whose pairing exists. */
  secondary?: Partial<Record<WeaponId, WeaponId>>;
  /** Which synergy (index among the pairing's hybrid keystones). */
  keystone?: number;
  /** Share of spare gold that goes to training instead of new towers (0..1). */
  train: number;
  /** Call the next wave as soon as the lane is empty. */
  callEarly: boolean;
  /** Call the next wave whenever the call button pays gold and the wave before has finished spawning (its countdown
   *  is in the last WAVE_GAP seconds), even with enemies still on the lane: about one wave per wave's spawning
   *  time, the playtester's pace (22 waves in 4 minutes). */
  callGreedy?: boolean;
  /** A fixed build for every tower (scripts/rpg-balance.ts): `strict` is bought in order, each item to its rank
   *  (`<node>@<rank>`, default all ranks; `secondary:<weapon>` picks the second weapon), waiting for points rather
   *  than skipping; then `greedy` (the first item it can buy). */
  wish?: Wish;
  /** Most towers on the board at a wave (default: as many as gold allows). */
  towerCap?: (wave: number) => number;
  /** Points are spent only at the start of every n-th wave (a player who looks at the tree now and then). */
  spendEvery?: number;
  /** Besides `train`: one level for the lowest tower at the start of every n-th wave, if the gold is there. */
  trainEvery?: number;
  /** human: give every other tower an element (default true: the ready elements in turn; a list: only those, in
   *  turn; false: none). */
  elements?: boolean | readonly ElementId[];
}
// The builds as wish lists (Wish, BuildSpec, buildWish, spendWish ...) live in the balancing framework since its
// first wave (src/rpg/balance/scenario/wish.ts, moved unchanged); re-exported here for the old scripts.
export { READY_ELEMENTS, buildWish, defaultLanes, elementOrder, spendElement, spendWish, type BuildSpec, type Wish } from '../src/rpg/balance/scenario/wish';
import { READY_ELEMENTS, buildWish, elementOrder, spendElement, spendWish, type Wish } from '../src/rpg/balance/scenario/wish';

/** The six weapons the old bots play with (see secondOf). */
const BOT_WEAPONS: readonly WeaponId[] = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam'];

/** The board when wave `wave` was sent. */
export interface WaveSample {
  wave: number;
  gate: number;
  /** Gold in hand, and gold earned since the previous sample (kills and bonuses). */
  gold: number;
  income: number;
  /** Price of the next tower, and of one trained level for a tower at the board's average level. */
  towerPrice: number;
  trainLevel: number;
  towers: number;
  /** Tower id -> level. */
  levels: Record<number, number>;
  /** Tower ids that had an enemy in range during the wave before. */
  engaged: number[];
  /** How far down the lane the front came during the wave before (0..1; 1 = it reached the gate). */
  front: number;
  /** Direct DPS of the whole board (sheet) and of its best tower. */
  dpsSum: number;
  dpsMax: number;
}

export interface TowerLife { id: number; weapon: WeaponId; bornWave: number; extra: boolean }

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
  /** One sample per wave sent. */
  samples: WaveSample[];
  lives: TowerLife[];
  /** Longest run of waves in which a tower that had enemies in range stood more than 8 levels below the board's
   *  average (the target: at most 10), and that tower. */
  starve: { waves: number; tower: number; from: number };
  /** The extra tower (--late): waves from its placing to level 20 (0 = never), its level 10 waves after. */
  late: { wave: number; to20: number; after10: number } | null;
  /** First wave the gate lost strength. */
  firstLeak: number;
  /** Damage by weapon (all towers of that weapon), and by weapon and source. */
  byWeapon: Record<string, number>;
  byWeaponSource: Record<string, Record<string, number>>;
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

/* ---------------------------------------------------------------- builds of the lanes shape */

/** The second weapon a policy gives a primary: its own choice, or the first other weapon with a pairing. */
const secondOf = (w: WeaponId, policy: BotPolicy, k = 0): WeaponId => {
  // the old bots' own six weapons, by name: their runs are the lead's reference outputs and must not move when the
  // game gains a gun (the balancing framework's policies are where a new gun is played)
  const others = BOT_WEAPONS.filter((o) => o !== w && PAIRS[`${w}+${o}`]);
  return policy.secondary?.[w] ?? others[k % others.length];
};

/** The build a policy gives one tower (`id`: the tower's id, for the policies that vary from tower to tower). */
export function policyBuild(policy: BotPolicy, w: WeaponId, id: number): { wish: Wish | null; split: boolean } {
  const form = (k: number) => PATHS[w][k % 3].id;
  switch (policy.points) {
    case 'none': return { wish: null, split: false };
    case 'casual': return { wish: { secondary: null, strict: [], greedy: [`p:${w}/${LANES[id % LANES.length]}`] }, split: false };
    case 'specialist': return { wish: buildWish({ weapon: w, form: form(policy.path ?? 0), lanes: policy.lanes }), split: false };
    case 'hybrid': return { wish: buildWish({ weapon: w, form: form(policy.path ?? 0), lanes: policy.lanes, secondary: secondOf(w, policy), synergy: policy.keystone ?? 0 }), split: false };
    case 'human': {
      const second = id % 2 === 1;
      // every other tower (by id) takes an element, the ready ones in turn, its branches in a turn of their own
      const pool: readonly ElementId[] = Array.isArray(policy.elements) ? policy.elements as readonly ElementId[] : policy.elements === false ? [] : READY_ELEMENTS;
      const el = pool.length && id % 2 === 0 ? pool[(id >> 1) % pool.length] : null;
      const branches = el ? [ELEMENTS[el].branches[(id >> 1) % 3].id] : undefined;
      return {
        wish: buildWish({ weapon: w, form: form(id), lanes: policy.lanes, secondary: second ? secondOf(w, policy, id >> 1) : null, synergy: (id >> 1) % 2, element: el, branches }, true),
        split: true,
      };
    }
  }
}

const WISHES = new Map<string, Wish | null>();
const elementsKey = (e: BotPolicy['elements']) => (Array.isArray(e) ? (e as readonly string[]).join('+') : String(e !== false));
/** `--elements=` of the command lines: none | all (default, the ready elements in turn) | <id>[,<id>..] (only those). */
export function elementsArg(v: string): BotPolicy['elements'] {
  if (v === 'none') return false;
  if (v === 'on' || v === 'all' || !v) return true;
  const ids = v.split(',');
  for (const x of ids) if (!(ELEMENT_IDS as readonly string[]).includes(x)) throw new Error(`no element '${x}'`);
  return ids as ElementId[];
}
function spendPoints(f: FightTest, t: TowerView, policy: BotPolicy): void {
  if (policy.points === 'none') return;
  let wish = policy.wish ?? null;
  if (!wish) {
    const key = `${policy.name}/${policy.points}/${t.weapon}/${t.id}/${policy.path ?? 0}/${policy.keystone ?? 0}/${elementsKey(policy.elements)}`;
    if (!WISHES.has(key)) WISHES.set(key, policyBuild(policy, t.weapon, t.id).wish);
    wish = WISHES.get(key)!;
  }
  if (!wish) return;
  // as before the elements: nothing to do without build points, unless the wish's element has points to spend
  const elementDue = !!wish.element && t.level >= 14 && (t.build.element !== wish.element.id || (t.sheet.element?.pointsFree ?? 0) > 0);
  if (t.pointsFree <= 0 && !elementDue) return;
  if (t.pointsFree <= 0) { spendElement(t, wish.element!, (id) => f.buy(t.id, id).ok, (e) => f.pickElement!(t.id, e).ok); return; }
  spendWish(t, wish, (id) => f.buy(t.id, id).ok, (w) => f.pickSecondary(t.id, w).ok, () => f.respec(t.id).ok, (e) => f.pickElement!(t.id, e).ok);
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

/** The first free tile along the lane from its start (what a player who builds without thought does). */
function firstTile(f: FightTest): [number, number] | null {
  const n = f.lane.px.length;
  for (let i = 0; i < n; i += 10) {
    const x = f.lane.px[i], y = f.lane.py[i];
    let best: [number, number] | null = null, bd = 1.6;
    for (let r = Math.max(0, Math.floor(y - 2)); r <= Math.min(f.rows - 1, Math.floor(y + 2)); r++) {
      for (let c = Math.max(0, Math.floor(x - 2)); c <= Math.min(f.cols - 1, Math.floor(x + 2)); c++) {
        if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
        const d = Math.hypot(c + 0.5 - x, r + 0.5 - y);
        if (d < bd) { bd = d; best = [c, r]; }
      }
    }
    if (best) return best;
  }
  return null;
}

/* ---------------------------------------------------------------- one run */

export interface RunOpts {
  maxWave?: number;
  mechanics?: readonly MechanicImpl<any>[];
  difficulty?: number;
  /** Place one extra tower (paid by the harness) when this wave is sent. */
  lateAt?: number;
  /** Called after every tick with the fight and the milliseconds that tick took, wall clock and CPU time of this
   *  process (fingerprints, profiling; CPU time is the fair one on a shared machine). The observer must not change
   *  the fight. */
  onStep?: (f: FightTest, ms: number, cpuMs: number) => void;
}

export function runBot(policy: BotPolicy, seed: number, opts: RunOpts = {}): BotResult {
  // targeting policy (stated, no tuning): every tower keeps its weapon's default mode (DEFAULT_TARGETING: Cannon and
  // Missile Crowd, Railgun and Beam Strongest, the others First)
  const f = createTestFight({ seed, mechanics: opts.mechanics ?? REGISTRY, difficulty: opts.difficulty, defaultTargeting: true });
  const maxWave = opts.maxWave ?? 200;
  const cache = new Map<WeaponId, Float64Array>();
  const pace: [number, number, number, number] = [0, 0, 0, 0];
  const samples: WaveSample[] = [];
  const lives: TowerLife[] = [];
  const engaged = new Set<number>();
  let front = 0;
  let next = 0;
  let spentTowers = 0, spentTrain = 0;
  let lastWave = 0, lastEarned = 0, firstLeak = 0;
  let lateId = -1;
  let loopWave = -1;
  WISHES.clear();
  const place = (w: WeaponId, extra: boolean): boolean => {
    const tile = (policy.place ?? 'best') === 'first' ? firstTile(f) : bestTile(f, w, cache);
    if (!tile) return false;
    const p = f.place(w, tile[0], tile[1]);
    if (!p.ok) return false;
    lives.push({ id: p.tower.id, weapon: w, bornWave: f.wave, extra });
    if (extra) lateId = p.tower.id;
    return true;
  };
  const sample = () => {
    const levels: Record<number, number> = {};
    let sum = 0;
    for (const t of f.towers) { levels[t.id] = t.level; sum += t.level; }
    const avg = f.towers.length ? Math.round(sum / f.towers.length) : 1;
    const rate = f.towers.length ? f.trainQuote(f.towers[0].id, 1).rate : 0;
    samples.push({
      wave: f.wave, gate: f.gate, gold: Math.floor(f.gold), income: Math.round(f.stats.goldEarned - lastEarned),
      towerPrice: f.placeQuote().cost, trainLevel: Math.ceil(RULES.xpToNext(Math.min(39, avg)) * rate), towers: f.towers.length,
      levels, engaged: [...engaged], front: Math.round(front * 100) / 100,
      dpsSum: Math.round(f.towers.reduce((a, t) => a + (t.sheet.stats.dps ?? 0), 0)),
      dpsMax: Math.round(f.towers.reduce((a, t) => Math.max(a, t.sheet.stats.dps ?? 0), 0)),
    });
    lastEarned = f.stats.goldEarned;
    engaged.clear();
    front = 0;
  };
  f.callWave();
  const t0 = performance.now();
  let ticks = 0;
  while (!f.over && f.wave <= maxWave) {
    for (let k = 0; k < 30 && !f.over; k++) {
      if (opts.onStep) {
        const c0 = process.cpuUsage(), s0 = performance.now();
        f.step();
        const ms = performance.now() - s0, c1 = process.cpuUsage(c0);
        opts.onStep(f, ms, (c1.user + c1.system) / 1000);
      } else f.step();
      ticks++;
      if (f.wave !== lastWave) { lastWave = f.wave; sample(); }
    }
    f.drainEvents();
    // the campaign: after wave 100 is won the bot goes on into endless play
    if (f.campaign?.won && !f.campaign.endless) f.continueEndless?.();
    for (const t of f.towers) if (t.target >= 0) engaged.add(t.id);
    for (const e of f.enemies) if (e.alive && e.d / f.lane.len > front) front = Math.min(1, e.d / f.lane.len);
    if (!firstLeak && f.gate < f.gateMax) firstLeak = f.wave;
    if (opts.lateAt && lateId < 0 && f.wave >= opts.lateAt) {
      const q = f.placeQuote();
      if (q.ok) { f.addGold(q.cost); place(policy.weapons[next % policy.weapons.length], true); next++; }
    }
    // gold: training takes at most its share of everything spent; the rest saves for the next tower
    const q = f.placeQuote();
    const lowest = f.towers.reduce<TowerView | null>((m, t) => (!m || t.level < m.level ? t : m), null);
    const trainQ = policy.train > 0 && lowest && lowest.level < 40 ? f.trainQuote(lowest.id, 1) : null;
    const capped = policy.towerCap ? f.towers.length >= policy.towerCap(f.wave) : false;
    const newWave = f.wave !== loopWave;
    loopWave = f.wave;
    if (newWave && policy.trainEvery && f.wave % policy.trainEvery === 0 && lowest && lowest.level < 40) {
      const tq = f.trainQuote(lowest.id, 1);
      if (tq.afford && f.train(lowest.id, 1).ok) spentTrain += tq.cost;
    }
    if (q.afford && !capped) {
      if (place(policy.weapons[next % policy.weapons.length], false)) { next++; spentTowers += q.cost; }
    } else if (capped && policy.train >= 1 && lowest && trainQ && trainQ.afford) {
      if (f.train(lowest.id, 1).ok) spentTrain += trainQ.cost;
    } else if (!(policy.towerCap && policy.train >= 1) && lowest && trainQ && trainQ.afford && spentTrain + trainQ.cost <= policy.train * (spentTowers + spentTrain + trainQ.cost)) {
      if (f.train(lowest.id, 1).ok) spentTrain += trainQ.cost;
    }
    if (!policy.spendEvery || (newWave && f.wave % policy.spendEvery === 0)) for (const t of f.towers) spendPoints(f, t, policy);
    // the pace: the busiest tower (the one that fights all the time), by its level
    let top = 0;
    for (const t of f.towers) top = Math.max(top, t.level);
    for (let i = 0; i < 4; i++) if (!pace[i] && top >= (i + 1) * 10) pace[i] = f.wave;
    if (policy.callEarly && f.enemies.length === 0 && f.canCall) f.callWave();
    else if (policy.callGreedy && f.callBonus.ok && f.callBonus.gold >= 1 && f.nextWaveIn <= WAVE_GAP_S) f.callWave();
  }
  sample();
  const bySource: Record<string, number> = {};
  const byWeapon: Record<string, number> = {};
  const byWeaponSource: Record<string, Record<string, number>> = {};
  for (const t of f.towers) for (const [k, v] of Object.entries(t.dealtBy ?? {})) {
    bySource[k] = (bySource[k] ?? 0) + v;
    byWeapon[t.weapon] = (byWeapon[t.weapon] ?? 0) + v;
    const ws = (byWeaponSource[t.weapon] ??= {});
    ws[k] = (ws[k] ?? 0) + v;
  }
  return {
    policy: policy.name, weapons: policy.weapons.join('/'), seed, wave: f.wave, seconds: Math.round(f.time),
    towers: f.towers.length, levels: f.towers.map((t) => t.level), pace, bySource, dropped: f.stats.dropped,
    droppedBy: { ...(f.stats.droppedBy ?? {}) },
    msPerTick: (performance.now() - t0) / Math.max(1, ticks),
    samples, lives, starve: starvation(samples), late: lateOf(samples, lives), firstLeak, byWeapon, byWeaponSource,
  };
}

/** The longest stretch in which an engaged tower stood more than 8 levels below the board's average. A wave in
 *  which the tower had no enemy in range neither counts nor breaks the stretch. */
export function starvation(samples: readonly WaveSample[], gap = 8): { waves: number; tower: number; from: number } {
  const run = new Map<number, { n: number; from: number }>();
  let best = { waves: 0, tower: -1, from: 0 };
  for (let k = 1; k < samples.length; k++) {
    const s = samples[k];
    const ids = Object.keys(s.levels).map(Number);
    if (ids.length < 2) continue;
    const avg = ids.reduce((a, id) => a + s.levels[id], 0) / ids.length;
    const eng = new Set(s.engaged);
    for (const id of ids) {
      if (!eng.has(id)) continue;
      const cur = run.get(id) ?? { n: 0, from: s.wave };
      if (avg - s.levels[id] > gap) { if (cur.n === 0) cur.from = s.wave; cur.n++; } else cur.n = 0;
      run.set(id, cur);
      if (cur.n > best.waves) best = { waves: cur.n, tower: id, from: cur.from };
    }
  }
  return best;
}

function lateOf(samples: readonly WaveSample[], lives: readonly TowerLife[]): BotResult['late'] {
  const L = lives.find((l) => l.extra);
  if (!L) return null;
  let to20 = 0, after10 = 0;
  for (const s of samples) {
    const lv = s.levels[L.id];
    if (lv === undefined) continue;
    if (!to20 && lv >= 20) to20 = s.wave - L.bornWave;
    if (s.wave - L.bornWave <= 10) after10 = lv;
  }
  return { wave: L.bornWave, to20, after10 };
}

/* ---------------------------------------------------------------- full load */

/** The performance budget: 30 towers at level 40 with full builds (specialists and hybrids in turn, every
 *  weapon), 450 enemies on the lane, every mechanic; milliseconds per tick (the budget: 2). */
export function benchFullLoad(ticks = 600, element: ElementId | null = null, deaths = false): { msPerTick: number; enemies: number; towers: number; p99: number; deaths: number } {
  const f = createTestFight({ seed: 7, mechanics: REGISTRY });
  const cache = new Map<WeaponId, Float64Array>();
  f.addGold(1e12);
  const mix: WeaponId[] = ['gunner', 'cannon', 'railgun', 'missile', 'arc', 'beam'];
  for (let i = 0; i < 30; i++) {
    const w = mix[i % 6];
    const tile = bestTile(f, w, cache);
    if (!tile) break;
    const p = f.place(w, tile[0], tile[1]);
    if (!p.ok) break;
    f.setLevel(p.tower.id, 40);
    spendPoints(f, p.tower, { ...(i % 2 ? POLICIES.hybrid : POLICIES.specialist), weapons: mix, path: i % 3, keystone: i % 2 });
    // with an element: every tower takes it, and the branches in turn
    if (element) spendElement(p.tower, { id: element, nodes: elementOrder(element, [ELEMENTS[element].branches[i % 3].id]) }, (id) => f.buy(p.tower.id, id).ok, (e) => f.pickElement!(p.tower.id, e).ok);
  }
  const len = f.lane.len;
  for (let k = 0; k < 450; k++) f.spawn((['mite', 'brute', 'shield', 'runner', 'splitter', 'healer'] as const)[k % 6], { d: 1 + (k / 450) * (len * 0.8), off: ((k % 7) - 3) * 0.08, hp: 1e13, speed: 0.15, wave: 60 });
  // `deaths`: enemies with real health, topped up to 450 every tick (death effects, spreads and zones exercised)
  const hp = deaths ? 3 * FIGHT_RULES.refTowerDps(60) : 0;
  if (deaths) for (const e of f.enemies) { const x = e as { hp: number; maxHp: number }; x.hp = x.maxHp = hp; }   // (healers heal by max health)
  const topUp = () => { let k = 0; while (deaths && f.enemies.length < 450) f.spawn((['mite', 'brute', 'shield', 'runner', 'splitter', 'healer'] as const)[k++ % 6], { d: 0.5 + (k % 40) * 0.2, off: ((k % 7) - 3) * 0.08, hp, speed: 0.3, wave: 60 }); };
  for (let k = 0; k < 60; k++) { f.step(); topUp(); }
  const kills0 = f.stats.kills;
  const times: number[] = [];
  for (let k = 0; k < ticks; k++) { const t0 = performance.now(); f.step(); times.push(performance.now() - t0); f.drainEvents(); topUp(); }
  times.sort((a, b) => a - b);
  return { msPerTick: times.reduce((a, b) => a + b, 0) / times.length, enemies: f.enemies.length, towers: f.towers.length, p99: times[Math.floor(times.length * 0.99)], deaths: f.stats.kills - kills0 };
}

/* ---------------------------------------------------------------- the tables */

function dropText(r: BotResult): string {
  const top = Object.entries(r.droppedBy).filter(([k]) => k !== 'events').sort((a, b) => b[1] - a[1]).slice(0, 2);
  return top.length ? `${r.dropped} (${top.map(([k, v]) => `${k} ${v}`).join(', ')})` : String(r.dropped);
}

function grid(head: string[], lines: string[][]): string {
  const widths = head.map((h, i) => Math.max(h.length, ...lines.map((l) => (l[i] ?? '').length)));
  const fmt = (cells: string[]) => '| ' + cells.map((c, i) => (c ?? '').padEnd(widths[i])).join(' | ') + ' |';
  return [fmt(head), '|' + widths.map((w) => '-'.repeat(w + 2)).join('|') + '|', ...lines.map(fmt)].join('\n');
}

export function table(rows: BotResult[]): string {
  const head = ['policy', 'weapons', 'seed', 'wave', 'time', 'towers', 'levels min/avg/max', 'L10/20/30/40 at wave', 'first leak', 'starved (waves >8 below avg)', 'late tower', 'top sources', 'dropped', 'ms/tick'];
  const lines = rows.map((r) => {
    const lv = r.levels.length ? `${Math.min(...r.levels)}/${(r.levels.reduce((a, b) => a + b, 0) / r.levels.length).toFixed(1)}/${Math.max(...r.levels)}` : '-';
    const total = Object.values(r.bySource).reduce((a, b) => a + b, 0) || 1;
    const top = Object.entries(r.bySource).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round((100 * v) / total)}%`).join(', ');
    const st = r.starve.waves ? `${r.starve.waves} (tower ${r.starve.tower} from w${r.starve.from})` : '0';
    const late = r.late ? `w${r.late.wave}: L20 in ${r.late.to20 || '-'} waves, L${r.late.after10} after 10` : '-';
    return [r.policy, r.weapons, String(r.seed), String(r.wave), `${Math.floor(r.seconds / 60)}m`, String(r.towers), lv, r.pace.map((p) => p || '-').join('/'),
      r.firstLeak ? String(r.firstLeak) : '-', st, late, top, dropText(r), r.msPerTick.toFixed(2)];
  });
  return grid(head, lines);
}

const EVERY = (r: BotResult, step: number) => r.samples.filter((s) => s.wave % step === 0 || s === r.samples[r.samples.length - 1]);

/** Tower levels by wave (one row per tower, a column every `step` waves), with the board's average and top. */
export function levelTable(r: BotResult, step = 5): string {
  const cols = EVERY(r, step);
  const head = ['tower', 'weapon', 'placed', ...cols.map((s) => `w${s.wave}`)];
  const lines = r.lives.map((l) => [String(l.id) + (l.extra ? '*' : ''), l.weapon, `w${l.bornWave}`, ...cols.map((s) => s.levels[l.id] !== undefined ? String(s.levels[l.id]) : '')]);
  const stat = (fn: (v: number[]) => number) => cols.map((s) => { const v = Object.values(s.levels); return v.length ? String(Math.round(fn(v) * 10) / 10) : ''; });
  lines.push(['avg', '', '', ...stat((v) => v.reduce((a, b) => a + b, 0) / v.length)]);
  lines.push(['min', '', '', ...stat((v) => Math.min(...v))]);
  lines.push(['max', '', '', ...stat((v) => Math.max(...v))]);
  return grid(head, lines);
}

/** Gate strength at the start of each wave, one column per run. */
export function gateTable(rows: BotResult[], waves: readonly number[]): string {
  const head = ['wave', ...rows.map((r) => `${r.policy} s${r.seed}`)];
  const lines = waves.map((w) => [String(w), ...rows.map((r) => {
    const s = r.samples.find((x) => x.wave === w);
    return s ? (Math.round(s.gate * 10) / 10).toString() : r.wave < w ? '' : '';
  })]);
  lines.push(['end', ...rows.map((r) => `w${r.wave}`)]);
  return grid(head, lines);
}

/** The gold curve of one run: income per wave, gold in hand, the next tower's price, one trained level. */
export function goldTable(r: BotResult, step = 10): string {
  const cols = EVERY(r, step);
  const head = ['wave', 'income/wave', 'gold in hand', 'towers', 'next tower', 'train 1 level (avg level)'];
  const lines = cols.map((s) => {
    // income per wave: averaged over the waves since the previous row
    const i0 = r.samples.indexOf(s);
    const span = r.samples.slice(Math.max(1, i0 - step + 1), i0 + 1);
    const inc = span.length ? Math.round(span.reduce((a, x) => a + x.income, 0) / span.length) : s.income;
    return [String(s.wave), String(inc), String(s.gold), String(s.towers), String(s.towerPrice), String(s.trainLevel)];
  });
  return grid(head, lines);
}

export const POLICIES: Record<string, Omit<BotPolicy, 'weapons'>> = {
  none: { name: 'none', points: 'none', train: 0.3, callEarly: false },
  casual: { name: 'casual', points: 'casual', place: 'first', train: 0, callEarly: false },
  specialist: { name: 'specialist', points: 'specialist', train: 0.3, callEarly: false },
  hybrid: { name: 'hybrid', points: 'hybrid', train: 0.3, callEarly: false },
  // the playtester (PLAYTEST_RPG_1.md, finding 1): 3 to 6 towers over the first 15 waves (then one more every 8
  // waves), mixed weapons, points every 2nd wave (policyBuild 'human'), one trained level every 5th wave, gold
  // otherwise left lying, the next wave called whenever the call button pays gold
  human: { name: 'human', points: 'human', place: 'first', train: 0, callEarly: false, callGreedy: true, spendEvery: 2, trainEvery: 5,
    towerCap: (w) => (w <= 15 ? Math.min(6, 3 + Math.floor(w / 5)) : 6 + Math.floor((w - 15) / 8)) },
  // few tall towers: 3 towers, every coin into training them, the specialist's build (a form at 12)
  tall: { name: 'tall', points: 'specialist', train: 1, callEarly: false, towerCap: () => 3 },
};

/* ---------------------------------------------------------------- command line */

if (import.meta.main) {
  const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  const seeds = Number(arg('seeds', '2'));
  const seed0 = Number(arg('seed', '1'));
  const maxWave = Number(arg('max', '200'));
  const pol = arg('policy', 'all');
  const weapons = arg('weapon', 'mix');
  const lateAt = Number(arg('late', '0')) || undefined;
  const difficulty = Number(arg('difficulty', '1'));
  const report = process.argv.includes('--report');
  const json = arg('json', '');
  const mix: WeaponId[] = weapons === 'mix' ? ['gunner', 'cannon', 'railgun', 'missile', 'arc', 'beam'] : [weapons as WeaponId];
  const rows: BotResult[] = [];
  if (process.argv.includes('--bench')) {
    // --element=<id>|all: that element on every tower; --deaths: enemies die and are replaced (death effects run)
    // ('none' or nothing: no element; an unknown id is refused instead of crashing in the board)
    const which = arg('element', '');
    const deaths = process.argv.includes('--deaths');
    const els = which === 'all' ? [...ELEMENT_IDS] : which === '' || which === 'none' ? [''] : which.split(',');
    const bad = els.filter((x) => x && !(ELEMENT_IDS as readonly string[]).includes(x));
    if (bad.length) { console.error(`--element: unknown ${bad.join(', ')} (none, all or ${ELEMENT_IDS.join(', ')})`); process.exit(1); }
    for (const el of els as (ElementId | '')[]) {
      const b = benchFullLoad(600, el || null, deaths);
      console.log(`full load${el ? ` with ${el} on every tower` : ''}${deaths ? `, enemies dying (${b.deaths} deaths)` : ''}: ${b.towers} towers at level 40, ${b.enemies} enemies: ${b.msPerTick.toFixed(3)} ms per tick (p99 ${b.p99.toFixed(3)})`);
    }
    process.exit(0);
  }
  if (process.argv.includes('--pace')) {
    // the pace does not depend on enemy health (experience is a share of each wave's): an easier board lets the
    // run last to level 40
    for (let s = seed0; s < seed0 + seeds; s++) rows.push(runBot({ ...POLICIES.specialist, weapons: mix }, s, { maxWave: Math.min(maxWave, 80), difficulty: 0.5, lateAt }));
  } else {
    for (const name of pol === 'all' ? Object.keys(POLICIES) : pol.split(',')) {
      for (let s = seed0; s < seed0 + seeds; s++) rows.push(runBot({ ...POLICIES[name], weapons: mix, elements: elementsArg(arg('elements', 'on')) }, s, { maxWave, lateAt, difficulty }));
    }
  }
  console.log(table(rows));
  if (report) {
    for (const r of rows) {
      console.log(`\n${r.policy} seed ${r.seed}: tower levels by wave (* = the extra late tower)\n${levelTable(r)}`);
      console.log(`\n${r.policy} seed ${r.seed}: gold\n${goldTable(r)}`);
    }
    const last = Math.max(...rows.map((r) => r.wave));
    const waves: number[] = [];
    for (let w = 5; w <= last; w += 5) waves.push(w);
    console.log(`\ngate strength when each wave is sent\n${gateTable(rows, waves)}`);
  }
  if (json) await Bun.write(json, JSON.stringify(rows));
}
