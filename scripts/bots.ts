// Bots that play only through GameApi. Used by scripts/sim.ts (balance) and tests (long-run sanity).
import { COLS, ROWS, PERKS, TOWERS, TRACK_STEP, mulberry32 } from '../src/config';
import { FAMILIES } from '../src/data/ages';
import type { GameApi, PathIx, PerkDef, Tower, TowerId, Track } from '../src/types';

export interface Bot {
  name: string;
  /** Called every decision tick (and whenever perks are pending). */
  act(g: GameApi): void;
}

/** Free tiles sorted by how much lane a tower of this range would cover there. */
/** Free tiles (or, with `occupied`, every tile off the lane and scenery) by lane coverage within `range`;
 *  `early` > 0 weights lane near the entrance more (x(1 + early) at the entrance, x1 at the exit). */
export function spots(g: GameApi, range: number, early = 0, occupied = false): { c: number; r: number; score: number }[] {
  const out: { c: number; r: number; score: number }[] = [];
  const p = g.path;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!g.canBuild(c, r) && !(occupied && g.towerAt(c, r))) continue;
      let score = 0;
      for (let i = 0; i < p.n; i += 4) {
        const dx = p.px[i] - (c + 0.5), dy = p.py[i] - (r + 0.5);
        if (dx * dx + dy * dy <= range * range) score += 1 + early * (1 - i / p.n);
      }
      out.push({ c, r, score });
    }
  }
  out.sort((a, b) => b.score - a.score || a.r - b.r || a.c - b.c);
  return out;
}

// Fixed ability plans per family (path per pick number): a sensible player's first plan.
export const PLANS: Record<TowerId, PathIx[]> = {
  shooter: [0, 0, 2, 0, 0],   // Volley (Double, Triple), Eagle Eye, Ricochet, Shrapnel
  bombard: [1, 0, 0, 1, 0],   // Heavy Payload, Cluster Bomb, Skip Shot, Shockwave, Aftershock
  snare: [0, 1, 0, 1, 0],     // Flash Freeze, Brittle, ...
  treasury: [1, 1, 1, 0, 1],  // Mercenaries, Bounty Hunters, Siege Crew, Toll Booth, Paymaster
  marksman: [2, 2, 2, 2, 2],  // Painter: Paint, Long Watch, Afterglow, Catalyst, Sweep (fewest leaks in the third pass)
  rally: [0, 1, 0, 1, 0],
  plague: [0, 2, 0, 2],
  storm: [0, 1, 0],
};

/** The plan's path for t's next pick (falls back to any path with room). */
export function planPath(t: Tower, plans: Record<TowerId, PathIx[]> = PLANS): PathIx {
  const n = t.paths[0] + t.paths[1] + t.paths[2];
  const want = plans[t.type][n] ?? 0;
  const full = plans[t.type].length;
  if (t.paths[want] < full) return want;
  for (const p of [0, 1, 2] as PathIx[]) if (t.paths[p] < full) return p;
  return want;
}

/** Takes every banked pick by the plan and every epic perk by preference. */
export function takePicks(g: GameApi, plans: Record<TowerId, PathIx[]> = PLANS): void {
  for (const t of g.towers) while (t.pendingPicks > 0) if (!g.pick(t, planPath(t, plans))) break;
  while (g.pendingEpic > 0) {
    const ch = g.epicChoices();
    if (!ch.length) break;
    const p = [...ch].sort((a, b) => PERK_PREF.indexOf(a.id) - PERK_PREF.indexOf(b.id))[0];
    g.pickEpic(p.id);
  }
}

/** Buys the next thing for one tower: its best track, or the age step at 5/5. 'save' = wants gold for it. */
function improve(g: GameApi, t: Tower, advance: boolean, plans: Record<TowerId, PathIx[]> = PLANS): 'bought' | 'save' | 'none' {
  let bk: Track = 0, bs = -1, bc = 0, need = false;
  for (const k of [0, 1, 2] as Track[]) {
    const q = g.upgradeQuote(t, k, 1);
    if (q.needAdvance) { need = true; continue; }
    if (q.maxed) continue;
    const sc = upgradeValue(g, t, k) / q.cost;
    if (sc > bs) { bs = sc; bk = k; bc = q.cost; }
  }
  if (need) {
    if (!advance) return 'none';
    const a = g.advanceQuote(t);
    if (!a.ready) return 'none';
    if (!a.afford) return 'save';
    return g.advance(t, planPath(t, plans)) ? 'bought' : 'none';
  }
  if (bs < 0) return 'none';
  if (bc > g.gold) return 'save';
  return g.upgrade(t, bk, 1) > 0 ? 'bought' : 'none';
}

/** Placement weight of lane near the entrance (spots `early`): slows, pools and chains belong ahead of the
 *  damage dealers, where the swarm still is; a Storm placed behind the front has nothing left to hit. */
export const EARLY: Record<TowerId, number> = { shooter: 0, bombard: 0, snare: 2, storm: 3, marksman: 0, plague: 2, rally: 0, treasury: 0 };

/** What a tile is worth to a tower of `type` worth `gold`: its gold times the tile's lane coverage (with the
 *  family's own range and entrance weight) relative to the best tile of the board for that family. */
function tileWorth(g: GameApi, type: TowerId, range: number, gold: number, c: number, r: number, best: number): number {
  let score = 0;
  const p = g.path, early = EARLY[type];
  for (let i = 0; i < p.n; i += 4) {
    const dx = p.px[i] - (c + 0.5), dy = p.py[i] - (r + 0.5);
    if (dx * dx + dy * dy <= range * range) score += 1 + early * (1 - i / p.n);
  }
  return best > 0 ? (gold * score) / best : 0;
}

/** Sell-and-rebuild, like a player: a new tower takes an occupied tile when what the tile is worth to it, over
 *  the best free tile, is more than what the occupant loses there (its worth on that tile less what its 70%
 *  refund rebuys on the best free tile). Never sells a Rally, a Treasury, a tower of the same family or one of
 *  a late family. Returns true when it built. */
function sellForTile(g: GameApi, type: TowerId, free: { c: number; r: number } | undefined): boolean {
  const range = TOWERS[type].base.range;
  const all = spots(g, range, EARLY[type], true);
  if (!all.length) return false;
  const price = g.cost(type);
  const best = all[0].score;
  const atFree = free ? tileWorth(g, type, range, price, free.c, free.r, best) : 0;
  let pick: { o: Tower; gain: number } | null = null;
  for (const o of all.slice(0, 10)) {
    const occ = g.towerAt(o.c, o.r);
    if (!occ || occ.type === type || occ.type === 'rally' || occ.type === 'treasury' || FAMILIES[occ.type].firstAge > 0) continue;
    const orng = occ.s.range > 0 ? occ.s.range : TOWERS[occ.type].base.range;
    const obest = spots(g, orng, EARLY[occ.type], true)[0]?.score ?? 0;
    const lose = tileWorth(g, occ.type, orng, occ.spent, occ.c, occ.r, obest)
      - (free ? tileWorth(g, occ.type, orng, g.sellValue(occ), free.c, free.r, obest) : 0);
    const gain = (o.score / best) * price - atFree - lose;
    if (gain > 0.1 * price && (!pick || gain > pick.gain)) pick = { o: occ, gain };
  }
  if (!pick) return false;
  const { c, r } = pick.o;
  if (g.gold + g.sellValue(pick.o) < price) return false;
  g.sell(pick.o);
  return place(g, type, c, r);
}

/** A second line, like a player (third pass): for a few waves after the gate lost strength, damage towers are
 *  built where lane near the exit is covered, so the next leaks are caught. Per game. */
const LEAK = new WeakMap<GameApi, { lives: number; until: number }>();
function leaking(g: GameApi): boolean {
  let s = LEAK.get(g);
  if (!s) { s = { lives: g.lives, until: 0 }; LEAK.set(g, s); }
  if (g.lives < s.lives) s.until = g.wave + 3;
  s.lives = g.lives;
  return g.wave <= s.until;
}

/** Switches for experiments (scripts/refund.ts): rebuild = the sell-and-rebuild rule. Off by default: measured
 *  in the second balance pass, selling a front tower for a new Storm, Plague or Snare costs the mixed bot about 16
 *  waves (8 seeds, decent meta: mean 117.6 never selling against 101.3), at a 70% or a 90% refund alike. */
/** tryLate: build one tower of each late family as soon as it unlocks (fourth pass: measured 5.6 waves worse for
 *  the mixed bot, 8 seeds, so off by default; late families are still a loss when bought at unlock). */
export const BOT_OPTS = { rebuild: false, move: true, rallyGain: 2, overtime: true, tryLate: false };

function buildBest(g: GameApi, type: TowerId, rebuild = BOT_OPTS.rebuild): boolean {
  if (!g.isUnlocked(type) || g.gold < g.cost(type)) return false;
  let list;
  if (type === 'treasury') list = spots(g, 2.5).reverse();
  else if (type === 'rally') {
    // where it touches the most firing towers
    list = spots(g, 0).map((s) => {
      let n = 0;
      for (const t of g.towers) {
        if (t.type === 'rally' || t.type === 'treasury') continue;
        if (Math.hypot(t.x - s.c - 0.5, t.y - s.r - 0.5) <= 1.8) n++;
      }
      return { ...s, score: n };
    }).sort((a, b) => b.score - a.score);
  } else if (type === 'marksman') {
    // a long beam reaches the lane from almost anywhere: a player keeps the tiles inside the bends for the short
    // range towers and puts it where its own reach is good and theirs is poor
    const far = spots(g, TOWERS.marksman.base.range), near = spots(g, 2.5);
    const nb = near.length ? near[0].score : 1, fb = far.length ? far[0].score : 1;
    const nearOf = new Map(near.map((n) => [n.r * COLS + n.c, n.score]));
    list = far.map((f) => ({ ...f, score: f.score / fb - 1.0 * (nearOf.get(f.r * COLS + f.c) ?? 0) / nb })).sort((a, b) => b.score - a.score);
  } else if (type === 'snare' && !leaking(g)) {
    // inside a bend, next to damage towers (fourth pass): coverage x (1 + 0.4 per damage tower within 2.5, up to 3)
    list = spots(g, TOWERS.snare.base.range, EARLY.snare).map((s) => {
      let n = 0;
      for (const t of g.towers) if (DAMAGE[t.type] && Math.hypot(t.x - s.c - 0.5, t.y - s.r - 0.5) <= 2.5) n++;
      return { ...s, score: s.score * (1 + 0.4 * Math.min(3, n)) };
    }).sort((a, b) => b.score - a.score);
  } else list = spots(g, TOWERS[type].base.range, leaking(g) ? -0.8 : EARLY[type]);
  const s = list[0];
  if (rebuild && EARLY[type] > 0 && sellForTile(g, type, s)) return true;
  if (!s) return false;
  if (!place(g, type, s.c, s.r)) return false;
  if (BOT_OPTS.move && MOVE_TO_FRONT[type] && !leaking(g)) moveToFront(g, g.towerAt(s.c, s.r)!);
  return true;
}

const LATE: TowerId[] = ['marksman', 'rally', 'plague', 'storm'];
const DAMAGE: Partial<Record<TowerId, boolean>> = { shooter: true, bombard: true, marksman: true, plague: true, storm: true };
/** Families a player moves to the entrance with the Move action once built (fourth pass): pools and chains belong
 *  where every enemy is still fresh. */
const MOVE_TO_FRONT: Partial<Record<TowerId, boolean>> = { plague: true, storm: true };
/** Swaps a newly built late-family tower onto the best entrance tile when an early-family damage tower holds it. */
function moveToFront(g: GameApi, t: Tower): void {
  if (!g.swapTowers || !g.swapQuote) return;
  const all = spots(g, TOWERS[t.type].base.range, EARLY[t.type] + 1, true);
  const here = all.find((o) => o.c === t.c && o.r === t.r)?.score ?? 0;
  for (const o of all.slice(0, 6)) {
    if (o.score <= here * 1.15) return;
    const occ = g.towerAt(o.c, o.r);
    if (!occ || occ === t || (occ.type !== 'shooter' && occ.type !== 'bombard' && occ.type !== 'marksman')) continue;
    const q = g.swapQuote(t, occ);
    if (q.ok && q.afford) { g.swapTowers(t, occ); return; }
  }
}

/** Firing towers within a Rally's base reach of a tile that no Rally reaches yet (a new Rally adds little else,
 *  since a tower takes only its strongest boost). */
function rallyGain(g: GameApi): number {
  let best = 0;
  for (const s of spots(g, 0)) {
    let n = 0;
    for (const t of g.towers) {
      if (!DAMAGE[t.type] || Math.hypot(t.x - s.c - 0.5, t.y - s.r - 0.5) > TOWERS.rally.base.range) continue;
      let covered = false;
      for (const o of g.towers) if (o.type === 'rally' && Math.hypot(t.x - o.x, t.y - o.y) <= o.s.range) { covered = true; break; }
      if (!covered) n++;
    }
    if (n > best) best = n;
  }
  return best;
}

/** Area towers aim where the swarm is thickest, as a player would set them (pools, blasts and chains). */
const THICK: Partial<Record<TowerId, boolean>> = { plague: true, bombard: true, storm: true };
function place(g: GameApi, type: TowerId, c: number, r: number): boolean {
  const t = g.build(type, c, r);
  if (t && THICK[type] && g.modes(t).includes('thickest')) g.setMode(t, 'thickest');
  return t !== null;
}

/** Rough number of enemies a shot of this tower affects, for comparing upgrade value. */
const SPLASH: Record<TowerId, number> = { shooter: 1, bombard: 3, snare: 4, storm: 1, marksman: 4, plague: 3, rally: 0, treasury: 0 };
/** dps(t) is a single-target figure (fourth pass); a bot values a tower by about what it does to a crowd: the
 *  family's SPLASH, Twin-Link's extra targets for a Shooter, and for a Storm the hits its chain makes (at most 4,
 *  with falloff). */
function crowdDps(g: GameApi, t: Tower): number {
  const d = g.dps(t);
  if (t.type === 'shooter') return d * (1 + t.s.multi);
  if (t.type === 'storm') { const h = g.hitsPerShot ? g.hitsPerShot(t) : 1 + t.s.chain; return d * Math.min(4, 0.3 + 0.7 * h); }
  return d * SPLASH[t.type];
}

/** Estimated value per gold of one level of a track (dps-like units). */
function upgradeValue(g: GameApi, t: GameApi['towers'][number], k: Track): number {
  const step = TRACK_STEP[t.type][k].step;
  const dps = crowdDps(g, t);
  if (t.type === 'treasury') {
    if (k === 0) return t.s.income * t.s.rate * step * 25;
    if (k === 1) return t.s.income * t.s.rate * step * 25;
    return 0;
  }
  if (t.type === 'rally') {
    let sum = 0;
    for (const o of g.towers) {
      if (o.type === 'rally' || o.type === 'treasury') continue;
      if (Math.hypot(o.x - t.x, o.y - t.y) <= t.s.range) sum += crowdDps(g, o);
    }
    return k === 0 ? sum * step * 0.5 : k === 1 ? sum * step * 0.5 : 0;
  }
  if (k === 0 || k === 1) return dps * step;
  switch (t.type) {
    case 'shooter': return dps * step * (g.mods.critMul - 1);
    case 'bombard': case 'plague': return dps * step * 1.5;
    case 'snare': return dps * 0.8 + 1;
    case 'storm': return (dps / (t.s.chain + 1)) * 0.6;
    case 'marksman': return dps * step;
  }
  return 0;
}

/** Cheapest upgrade among the allowed tracks; buys it if affordable. */
function upgradeCheapest(g: GameApi, tracks: (t: TowerId) => Track[]): boolean {
  let best: { t: GameApi['towers'][number]; k: Track; cost: number } | null = null;
  for (const t of g.towers) {
    for (const k of tracks(t.type)) {
      const q = g.upgradeQuote(t, k, 1);
      if (q.maxed) continue;
      if (q.needAdvance) {
        const a = g.advanceQuote(t);
        if (a.ready && a.afford && (!best || a.cost < best.cost)) best = { t, k: -1 as unknown as Track, cost: a.cost };
        continue;
      }
      if (!best || q.cost < best.cost) best = { t, k, cost: q.cost };
    }
  }
  if (!best) return false;
  if ((best.k as number) < 0) return g.advance(best.t, planPath(best.t));
  return g.upgrade(best.t, best.k, 1) > 0;
}

const PERK_PREF = ['echo', 'boom', 'dmg', 'rate', 'shooter', 'storm', 'bombard', 'execute', 'critmul', 'crit', 'marksman', 'plague', 'rally', 'xp', 'range', 'gold', 'snare', 'interest', 'cost', 'treasury', 'lives'];

function pickSensible(g: GameApi): void {
  while (g.pendingPerks > 0) {
    const ch = g.perkChoices();
    if (!ch.length) return;
    const lowLives = g.lives < g.maxLives * 0.5;
    const rank = (p: PerkDef) => (lowLives && p.id === 'lives' ? -1 : PERK_PREF.indexOf(p.id));
    const p = [...ch].sort((a, b) => rank(a) - rank(b))[0];
    g.pickPerk(p.id);
  }
}

function pickRandom(g: GameApi, rnd: () => number): void {
  while (g.pendingPerks > 0) {
    const ch = g.perkChoices();
    if (!ch.length) return;
    g.pickPerk(ch[Math.floor(rnd() * ch.length)].id);
  }
}

/** Build order of the mixed bot (locked families are skipped until they unlock). Third pass: a player builds a
 *  few of each late family rather than seven Storms and seven Marksmen, and more Rallies (6 Shooter, 5 Bombard,
 *  3 Snare, 4 Storm, 5 Plague, 2 Treasury, 3 Marksman, 7 Rally in 35). */
const MIXED_ORDER: TowerId[] = [
  'shooter', 'shooter', 'bombard', 'snare', 'storm', 'shooter', 'plague', 'treasury', 'marksman', 'bombard', 'rally',
  'shooter', 'plague', 'rally', 'storm', 'treasury', 'snare', 'shooter', 'bombard', 'marksman',
  'rally', 'plague', 'storm', 'shooter', 'rally', 'bombard', 'plague', 'rally', 'snare', 'marksman', 'rally', 'storm', 'bombard', 'plague', 'rally',
];

// How a sensible player splits gold between tower types (relative weights).
const SPEND_WEIGHT: Record<TowerId, number> = { shooter: 1, bombard: 1, storm: 1, marksman: 1, plague: 0.8, snare: 0.6, rally: 0.8, treasury: 0.5 };

/** A sensible player: a varied build in a fixed order (locked families skipped), gold spread over the tower
 *  types, best track per gold, the age step when a tower has its five upgrades, picks by a fixed plan.
 *  advance = false: never takes an age step (the "never advances" reference bot). */
export function mixedBot(callEarly = true, advance = true, name?: string, exclude: TowerId[] = []): Bot {
  let built = 0;
  const order = MIXED_ORDER.filter((t) => !exclude.includes(t));
  return {
    name: name ?? (!advance ? 'noAdvance' : callEarly ? 'mixed' : 'mixedSafe'),
    act(g) {
      pickSensible(g);
      takePicks(g);
      if (!g.started) {
        const open: TowerId = exclude.includes('shooter') ? 'bombard' : 'shooter';
        buildBest(g, open); buildBest(g, open); if (open === 'shooter') buildBest(g, open);
        built = 2;
        g.start();
      }
      for (let guard = 0; guard < 80; guard++) {
        let next = order[built % order.length];
        let skip = 0;
        while (!g.isUnlocked(next) && skip++ < order.length) next = order[++built % order.length];
        // a late family is tried as soon as it unlocks, as a player would (fourth pass: Storms unlocked so late in
        // the order that the bot never built one before its run ended)
        const fresh = BOT_OPTS.tryLate ? LATE.find((f) => order.includes(f) && g.isUnlocked(f) && !g.towers.some((t) => t.type === f)) : undefined;
        if (fresh && g.towers.length >= 4) {
          if (g.gold < g.cost(fresh)) break;
          buildBest(g, fresh); takePicks(g);
          continue;
        }
        // a Rally that would boost fewer than BOT_OPTS.rallyGain towers nothing else boosts is skipped (fourth pass)
        if (next === 'rally' && g.isUnlocked('rally') && rallyGain(g) < BOT_OPTS.rallyGain) { built++; continue; }
        const want = Math.min(4 + g.wave / 4, 40);
        if (g.towers.length < want && g.isUnlocked(next)) {
          if (g.gold < g.cost(next)) break; // save for the next tower
          buildBest(g, next); built++;
          takePicks(g);
          continue;
        }
        // upgrade: the type with the least gold in it (by weight), its cheapest tower
        const spent = {} as Record<TowerId, number>;
        for (const t of g.towers) spent[t.type] = (spent[t.type] ?? 0) + t.spent;
        let type: TowerId | null = null;
        for (const k of Object.keys(spent) as TowerId[]) {
          if (!type || spent[k] / SPEND_WEIGHT[k] < spent[type] / SPEND_WEIGHT[type]) type = k;
        }
        let tw: Tower | null = null;
        for (const t of g.towers) {
          if (t.type !== type) continue;
          // a tower stuck at 5/5 that may not advance is skipped
          if (!advance && t.ageUps >= 5 && t.age < 5) continue;
          if (!tw || t.spent < tw.spent) tw = t;
        }
        if (!tw) break;
        const r = improve(g, tw, advance);
        if (r !== 'bought') break;
      }
      spendDown(g, advance);
      if (callEarly && g.canCall && g.enemies.length < 25 && g.lives >= g.maxLives * 0.97) g.callWave();
    },
  };
}

/** A player saves for a big purchase only while it is safe: past SAVE_WAVES waves of kill gold (or at once when
 *  lives were lost this run), the gold goes into the best affordable upgrade or age step anywhere. */
const SAVE_WAVES = 3;
function spendDown(g: GameApi, advance: boolean): void {
  const hurt = g.lives < g.maxLives;
  const cap = hurt ? 0 : SAVE_WAVES * g.nextWave().gold * g.mods.gold;
  for (let guard = 0; guard < 60 && g.gold > cap; guard++) {
    let best: { t: Tower; k: Track | -1; v: number } | null = null;
    for (const t of g.towers) {
      if (t.type === 'treasury' && hurt) continue;
      for (const k of [0, 1, 2] as Track[]) {
        const q = g.upgradeQuote(t, k, 1);
        if (q.needAdvance) {
          // overtime (fourth pass): a single level at a surcharge, when the gold is piling up anyway
          if (BOT_OPTS.overtime && q.overtime && q.levels > 0 && !q.maxed) {
            const v = upgradeValue(g, t, k) / q.cost;
            if (!best || v > best.v) best = { t, k, v };
          }
          if (!advance || k !== 0) continue;
          const a = g.advanceQuote(t);
          if (!a.ready || !a.afford) continue;
          const v = (crowdDps(g, t) + 1) / a.cost; // an age step doubles the tower
          if (!best || v > best.v) best = { t, k: -1, v };
          continue;
        }
        if (q.maxed || q.levels === 0 || q.cost > g.gold) continue;
        const v = upgradeValue(g, t, k) / q.cost;
        if (!best || v > best.v) best = { t, k, v };
      }
    }
    if (!best) return;
    if (best.k === -1) { if (!g.advance(best.t, planPath(best.t))) return; takePicks(g); }
    else if (g.upgrade(best.t, best.k, 1) <= 0) return;
  }
}

/** Spends the starting gold on four basic towers (three Shooters, one Bombard) and never touches anything again,
 *  not even perks: "standing still must lose" (third pass, T1). */
export function idleBuildBot(): Bot {
  return {
    name: 'idle4',
    act(g) {
      if (g.started) return;
      buildBest(g, 'shooter'); buildBest(g, 'shooter'); buildBest(g, 'shooter'); buildBest(g, 'bombard');
      g.start();
    },
  };
}

/** Plays like the first real player (third pass): a few towers on good tiles, every coin into upgrades and the
 *  age step as early as possible (the most advanced tower first), a new tower only now and then. */
export function tallBot(): Bot {
  const order: TowerId[] = ['shooter', 'shooter', 'bombard', 'shooter', 'bombard', 'storm', 'rally', 'plague', 'marksman', 'bombard', 'shooter', 'rally'];
  let built = 0;
  return {
    name: 'tall',
    act(g) {
      pickSensible(g);
      takePicks(g);
      if (!g.started) { buildBest(g, 'shooter'); buildBest(g, 'shooter'); built = 2; g.start(); }
      const want = Math.min(4 + Math.floor(g.wave / 7), 16);
      for (let guard = 0; guard < 80; guard++) {
        if (g.towers.length < want) {
          let next = order[built % order.length], skip = 0;
          while (!g.isUnlocked(next) && skip++ < order.length) next = order[++built % order.length];
          if (g.gold >= g.cost(next)) { buildBest(g, next); built++; takePicks(g); continue; }
        }
        // the most advanced tower first (age, then upgrades taken in its age)
        // (a tower already two ages ahead of the world waits while the others catch up: the third pass prices
        // running further ahead steeply, and a player then spreads the gold over the few towers it has)
        const ts = [...g.towers].filter((t) => t.type !== 'treasury')
          .sort((a, b) => Number(a.age >= g.worldAge + 2) - Number(b.age >= g.worldAge + 2) || b.age - a.age || b.ageUps - a.ageUps);
        let bought = false;
        for (const t of ts) {
          const r = improve(g, t, true);
          if (r === 'bought') { bought = true; takePicks(g); break; }
          // saving for this tower's next step only while the save is near; otherwise the next tower gets the gold
          if (r === 'save' && g.gold * 2 >= g.advanceQuote(t).cost) break;
        }
        if (!bought) break;
      }
      spendDown(g, true);
      if (g.canCall && g.enemies.length < 25 && g.lives >= g.maxLives * 0.97) g.callWave();
    },
  };
}

/** Many cheap towers, late age steps (third pass): builds whenever it can, upgrades the cheapest track, and takes
 *  an age step only with one and a half times its price in hand. */
export function wideBot(): Bot {
  const order: TowerId[] = ['shooter', 'bombard', 'shooter', 'snare', 'shooter', 'bombard', 'plague', 'rally', 'marksman', 'storm'];
  let built = 0;
  return {
    name: 'wide',
    act(g) {
      pickSensible(g);
      takePicks(g);
      if (!g.started) { buildBest(g, 'shooter'); buildBest(g, 'shooter'); buildBest(g, 'shooter'); built = 3; g.start(); }
      const want = Math.min(6 + Math.floor(g.wave / 2), 40);
      for (let guard = 0; guard < 80; guard++) {
        if (g.towers.length < want) {
          let next = order[built % order.length], skip = 0;
          while (!g.isUnlocked(next) && skip++ < order.length) next = order[++built % order.length];
          if (g.gold >= g.cost(next) && buildBest(g, next)) { built++; takePicks(g); continue; }
        }
        let best: { t: Tower; k: Track; c: number } | null = null;
        let adv: { t: Tower; c: number } | null = null;
        for (const t of g.towers) {
          for (const k of [0, 1, 2] as Track[]) {
            const q = g.upgradeQuote(t, k, 1);
            if (q.needAdvance) { const a = g.advanceQuote(t); if (a.ready && (!adv || a.cost < adv.c)) adv = { t, c: a.cost }; continue; }
            if (q.maxed) continue;
            if (!best || q.cost < best.c) best = { t, k, c: q.cost };
          }
        }
        if (adv && g.gold >= 1.5 * adv.c) { g.advance(adv.t, planPath(adv.t)); takePicks(g); continue; }
        if (best && g.gold >= best.c && g.upgrade(best.t, best.k, 1) > 0) continue;
        break;
      }
      if (g.canCall && g.enemies.length < 25 && g.lives >= g.maxLives * 0.97) g.callWave();
    },
  };
}

/** Pours everything into one tower of `type` (after a small opening), then builds only when it is maxed out. */
export function focusBot(type: TowerId = 'bombard'): Bot {
  let main: Tower | null = null;
  return {
    name: 'focus_' + type,
    act(g) {
      pickSensible(g);
      takePicks(g);
      if (!g.started) {
        buildBest(g, 'shooter'); buildBest(g, 'shooter');
        g.start();
      }
      if (!main || g.towers.indexOf(main) < 0) {
        if (!buildBest(g, type)) return;
        main = g.towers[g.towers.length - 1];
      }
      for (let guard = 0; guard < 40; guard++) {
        const r = improve(g, main, true);
        if (r === 'bought') { takePicks(g); continue; }
        break;
      }
      if (g.canCall && g.enemies.length < 25 && g.lives >= g.maxLives * 0.97) g.callWave();
    },
  };
}

/** Builds only `type` after the shooter opening (when locked: shooters until it unlocks), advances by plan. */
export function familyBot(type: TowerId): Bot {
  return {
    name: 'fam_' + type,
    act(g) {
      pickSensible(g);
      takePicks(g);
      if (!g.started) { buildBest(g, 'shooter'); buildBest(g, 'shooter'); buildBest(g, 'shooter'); g.start(); }
      const want = Math.min(4 + g.wave / 4, 40);
      for (let guard = 0; guard < 60; guard++) {
        const kind = g.isUnlocked(type) ? type : 'shooter';
        if (g.towers.length < want) {
          if (g.gold < g.cost(kind)) break;
          buildBest(g, kind); takePicks(g); continue;
        }
        let tw: Tower | null = null;
        for (const t of g.towers) if (!tw || t.spent < tw.spent) tw = t;
        if (!tw || improve(g, tw, true) !== 'bought') break;
      }
      if (g.canCall && g.enemies.length < 25 && g.lives >= g.maxLives * 0.97) g.callWave();
    },
  };
}

/** Spams one tower type and upgrades the cheapest track. Random perks unless `sensible`. */
export function monoBot(type: TowerId, seed = 1, sensible = false): Bot {
  const rnd = mulberry32(seed * 31 + 7);
  return {
    name: type + 'Only',
    act(g) {
      if (sensible) pickSensible(g); else pickRandom(g, rnd);
      takePicks(g);
      if (!g.started) {
        // the opening is always Shooter (the cheapest tower), then only `type`
        buildBest(g, 'shooter'); buildBest(g, 'shooter');
        if (type === 'shooter') buildBest(g, 'shooter');
        g.start();
      }
      for (let guard = 0; guard < 50; guard++) {
        const levels = g.towers.reduce((a, t) => a + t.lv[0] + t.lv[1] + t.lv[2], 0);
        const mine = g.towers.filter((t) => t.type === type).length;
        const wantNew = (mine === 0 || levels >= g.towers.length * 2) && spots(g, 0).length > 0;
        if (wantNew) {
          if (g.gold >= g.cost(type) && buildBest(g, type)) continue;
          if (g.cost(type) < 4 * g.towers.reduce((m, t) => Math.max(m, g.upgradeQuote(t, 0, 1).cost), 0) || mine === 0) break; // save for it
        }
        if (!upgradeCheapest(g, () => [0, 1, 2])) break;
      }
    },
  };
}

export function shooterOnlyBot(seed = 1): Bot { return monoBot('shooter', seed); }

export function rusherBot(): Bot {
  const inner = mixedBot(false);
  return {
    name: 'rusher',
    act(g) {
      inner.act(g);
      if (g.canCall) g.callWave();
    },
  };
}

export function idleBot(seed = 1): Bot {
  const rnd = mulberry32(seed);
  return {
    name: 'idle',
    act(g) { pickRandom(g, rnd); takePicks(g); if (!g.started) g.start(); },
  };
}

export const ALL_PERK_IDS = PERKS.map((p) => p.id);
