// Rally abilities: three paths, 5 tiers each. Owner: the rally ability agent.
//
// How this module is organised
// ----------------------------
// A Rally's tiers interact heavily (Champion and Mentor scale the boost that Relay spreads and Crescendo ramps;
// the network leader's beat drives every member's Shock Ring and Grand Volley), so the behaviour lives in a
// handful of "master" functions that read which tiers the tower owns (has()). Only the first tier of each path
// declares hooks; a tower owning tier k of a path always owns tier 1 of it, and the wrapper of the FIRST owned
// path (A before B before C) is the one that runs, so every master runs exactly once per call site, whatever
// the build. Tiers 2-5 therefore carry no hooks of their own; their behaviour is in the masters, marked with
// the tier id.
//
// Per-game state (ctx.famState('rally')) holds, per recompute "epoch", the list of Rallies, each Rally's
// directly boosted towers (own), its Relay network (net) and the towers its network reaches (reach), and the
// network's beat leader. It is rebuilt lazily (allocation allowed: it runs at recompute frequency) the first
// time a boost / aura / step hook runs after a recompute (detected by the stats hook, which runs first in every
// recompute). Everything that runs per step uses module-level scratch and never allocates.
//
// Number boosts follow the core's "strongest wins": the boost hook writes what THIS Rally gives the receiver
// (Champion x3, Mentor, Relay's network best, Call to Arms 0.5x, Lookout range) and the core keeps the best of
// every Rally per field. The dynamic multipliers (Crescendo, Hold the Line) never mark stats dirty: at 4 Hz
// stepFamily writes the RECEIVED dynamic fields receiver.dynDmgIn / dynRateIn = (1 + best dynamic boost) /
// (1 + static boost), never below 1, so they too are "strongest wins" with the static boosts (the tower's own
// dynDmg / dynRate stay its family's). Effects of different kinds from different Rallies
// all apply (beats, rings, marks, borrowed tricks).
//
// Free shots (Volley Call, Grand Volley) go through one family queue drained in stepFamily, at most 20 per
// step over the board, via ctx.freeShot() (the receiver fires with F_FREE semantics: no cooldown, no Echo).
// Receivers are never Rallies, so a free shot can never start another beat: no recursion.
//
// Combined Arms (rally.signal.4) needs the simulation core: see borrowPreHit / borrowHit at the bottom.
import { SPLASH_SOFTCAP } from '../config';
import type { SoundName } from '../audio';
import { procSound } from '../audio-map';
import type { TargetMode, TowerId } from '../types';
import { FAMILY_IDS } from '../data/ages';
import { EF_MARKED, TM_ASCENDED, TM_CHAMPION, TM_LOOKOUT } from '../data/marks';
import { defineFamily, num, tier } from './define';
import { TIERS, type TierId } from '../data/abilities';
import {
  BOOST_CAP, BOOST_CAP_CHAMPION, F_CRIT, F_DOT, F_NOHOOK, F_PIERCE, F_QUIET,
  type AbilityCtx, type BoostOut, type HitMod, type SimEnemy, type SimTower, type TierHooks,
} from './api';
import { charge, crack, expose, gild, poison, POISON_LINGER, shove, slow } from './statuses';

// ------------------------------------------------------------------------------------------------ numbers
/** A tier number that may not exist yet in the data (falls back to `def`). */
function numOr(id: TierId, key: string, def: number): number {
  const v = TIERS[id].numbers[key];
  return typeof v === 'number' ? v : def;
}
const N = {
  beat: num('rally.drums.1', 'beat'),
  ringShare: num('rally.drums.2', 'share_of_avg_hit'),
  ringReach: num('rally.drums.2', 'extra_reach'),
  rampTime: num('rally.drums.3', 'ramp_time'),
  rampFall: num('rally.drums.3', 'fall_per_s'),
  rampMax: numOr('rally.drums.3', 'max', 1),  // boost and beat x(1 + max x ramp)
  routPush: num('rally.drums.4', 'push'),
  routSlow: num('rally.drums.4', 'slow'),
  routSlowTime: num('rally.drums.4', 'slow_time'),
  gvEvery: num('rally.drums.5', 'every_beats'),
  gvShots: num('rally.drums.5', 'shots'),
  gvSpread: num('rally.drums.5', 'spread'),
  champMul: num('rally.banner.1', 'boost_mul'),
  mentor: num('rally.banner.2', 'per_age_gap'),
  spotEvery: num('rally.banner.3', 'every'),
  spotReach: num('rally.banner.3', 'reach'),
  spotExposed: num('rally.banner.3', 'exposed'),
  spotDur: num('rally.banner.3', 'duration'),
  htlMul: num('rally.banner.4', 'boost_mul'),
  htlReach: num('rally.banner.4', 'extra_reach'),
  ascend: num('rally.banner.5', 'power_mul'),
  bcRange: num('rally.signal.1', 'range_mul'),
  bcBoost: num('rally.signal.1', 'boost_mul'),
  lookout: num('rally.signal.2', 'range_add'),
  link: num('rally.signal.3', 'link'),
  caSlow: num('rally.signal.4', 'slow'),
  caPoison: num('rally.signal.4', 'poison_share'),
  caPierce: num('rally.signal.4', 'armour_ignore_chance'),
  caCrack: num('rally.signal.4', 'cracked'),
  caCharge: num('rally.signal.4', 'charged'),
  caGild: num('rally.signal.4', 'gilded'),
  ctaShare: num('rally.signal.5', 'board_share'),
};
// Values stated in the rule texts but not present as data numbers (and engine limits from FINAL.md section 3).
const RATE_CAP = 2;           // "rate part capped at +200%" (Champion, Mentor, Crescendo, Hold the Line)
const ACTIVE_WINDOW = 1;      // Crescendo: "any boosted tower fired in the last second"
const DYN_TICK = 0.25;        // dynamic boosts and Hold the Line checks: 4 times a second
const CA_SLOW_TIME = 0.8;     // Combined Arms, Snare trick: "Slow 15% for 0.8 s"
const CA_SHOOTER_EVERY = 4;   // Combined Arms, Shooter trick: "every 4th shot +1 target"
const CA_CRACK_TIME = 2;      // Combined Arms, Bombard trick: duration not given in the rule (assumed 2 s)
const CA_GILD_TIME = 0.5;     // Combined Arms, Treasury trick: set on the killing hit only
const FREE_PER_STEP = 20;     // FINAL.md limits: at most 20 free shots per frame over the board
const QMAX = 1024;            // free-shot queue capacity (Grand Volley of a big network: ~25 towers x 6)

// ------------------------------------------------------------------------------------------------ tower slots
// t.ab slots of a Rally (0 at build; may be stale after a pick change: every reader checks has() first).
const AB_BEAT = 0;        // beat phase 0..1 (leader only)
const AB_BEATS = 1;       // beats so far (leader; Grand Volley counts them)
const AB_SPOT = 2;        // Spotter timer, s
const AB_TICK = 3;        // 4 Hz timer for Crescendo / Hold the Line
const AB_HTL = 4;         // Hold the Line active (1) or not (0)
const AB_RAMP = 5;        // Crescendo ramp 0..1 (the panel's live "x(1 + max x ramp)" badge)
const AB_DEALT = 6;       // Crescendo: damage dealt by its towers at the last check
const AB_ACTIVE = 7;      // Crescendo: last time its towers dealt damage (0 = never)
const AB_CHAMP = 8;       // Champion: id of the champion MACHINE (a lone tower's machine has the tower's id; 0 = none)
const AB_CHAMP_LOCK = 9;  // 1 = chosen by the player ("Make champion"): not re-picked between waves
const AB_CHAMP_REPICK = 10; // 1 = re-pick the default champion at the next recompute (set at wave clear)
const AB_CHAMP_BOOST = 12; // Champion: the damage boost fraction it gives its champion (Mentor included), for the panel

const A = 0, B = 1, C = 2;
const has = (t: SimTower, p: number, k: number): boolean => t.paths[p] >= k;

const FAM_BIT = {} as Record<TowerId, number>;
FAMILY_IDS.forEach((f, i) => { FAM_BIT[f] = 1 << i; });

const BEAT_SFX: readonly SoundName[] = ['rally_bronze', 'rally_bronze', 'rally_medieval', 'rally_industrial', 'rally_modern', 'rally_future'];

// ------------------------------------------------------------------------------------------------ state
interface RS {
  own: SimTower[];             // towers this Rally boosts directly (in its range, non-zero boost)
  net: SimTower[];             // its Relay network, itself included (shared array between members)
  reach: SimTower[];           // towers its network boosts (= own when not linked); shared between members
  reachSet: Set<SimTower>;
  leader: SimTower | null;     // the network member that runs the shared beat (owns Volley Call), or null
  beat: SimTower[];            // leader only: the towers that fire on its beat (each tower follows one beat)
  mark: SimEnemy | null;       // Spotter's current mark
  markUntil: number;
  boss: SimEnemy | null;       // Hold the Line: the boss in reach at the last check
}
interface FS {
  epoch: number; inStats: boolean; built: number; auraEpoch: number;
  rallies: SimTower[];
  per: WeakMap<SimTower, RS>;
  qT: (SimTower | null)[]; qDue: Float64Array; qN: number;
  dynT: number; dynOn: boolean;
  caMark: Map<number, number>; caCount: Map<number, number>;
}
function initFS(): FS {
  return {
    epoch: 0, inStats: false, built: -1, auraEpoch: -1, rallies: [], per: new WeakMap(),
    qT: new Array<SimTower | null>(QMAX).fill(null), qDue: new Float64Array(QMAX), qN: 0,
    dynT: 0, dynOn: false, caMark: new Map(), caCount: new Map(),
  };
}
const state = (ctx: AbilityCtx): FS => ctx.famState('rally', initFS);
const EMPTY: SimTower[] = [];
function rsOf(fs: FS, R: SimTower): RS {
  let rs = fs.per.get(R);
  if (!rs) {
    rs = { own: [], net: [R], reach: [], reachSet: new Set(), leader: null, beat: [], mark: null, markUntil: 0, boss: null };
    fs.per.set(R, rs);
  }
  return rs;
}

// module scratch (never allocated per call)
const gv = { d: 0, r: 0, a: 0 };
const gv2 = { d: 0, r: 0, a: 0 };
const sv = { d: 0, r: 0, a: 0 };
const qbuf: SimEnemy[] = [];
const sbuf: SimEnemy[] = [];
const cbuf: SimEnemy[] = [];
const visit = new Set<SimTower>();

const eligible = (X: SimTower): boolean => X.type !== 'rally' && X.type !== 'treasury';
/** What a Champion names: the machine a tower is a module of, so every weapon on it is the champion (a lone
 *  tower, and a fixture without a machine, is its own). */
const champId = (X: SimTower): number => (X.host ? X.host.id : X.id);
/** Power rank for Mentor: a machine module's core grade, a tower's age. */
const rank = (X: SimTower): number => X.grade ?? X.age;
function inRangeOf(R: SimTower, X: SimTower): boolean {
  const dx = R.x - X.x, dy = R.y - X.y;
  return dx * dx + dy * dy <= R.s.range * R.s.range + 1e-6;
}
function dist2(a: SimTower, b: SimTower): number { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }

/** One sound per tower per 60 ms (the core's limiter). */
const sfx = (R: SimTower, name: SoundName, ctx: AbilityCtx): void => ctx.towerSound(R, name);

// ------------------------------------------------------------------------------------------------ the boost
/**
 * What Rally M gives receiver X if X is within its reach, times `extra` (Crescendo / Hold the Line /
 * Call to Arms share). Champion (banner.1), Mentor (banner.2), the +200% rate cap on multiplied boosts, Lookout
 * (signal.2). Broadcast (signal.1) is already in M.s (stats hook). Returns false (all zero) for no boost.
 */
function give(M: SimTower, X: SimTower, extra: number, o: { d: number; r: number; a: number }): boolean {
  o.d = 0; o.r = 0; o.a = 0;
  if (X === M || !eligible(X)) return false;
  let mul = extra;
  if (has(M, B, 1)) { // rally.banner.1 Champion: everything to one machine (all its weapons), x3
    if (champId(X) !== M.ab[AB_CHAMP]) return false;
    mul *= N.champMul;
  }
  if (has(M, B, 2) && rank(X) < rank(M)) mul *= 1 + N.mentor * (rank(M) - rank(X)); // rally.banner.2 Mentor
  const d = M.s.buffDmg, r = M.s.buffRate;
  o.d = d * mul;
  o.r = mul > 1 ? Math.min(r * mul, Math.max(r, RATE_CAP)) : r * mul;
  if (!(o.d > 0 || o.r > 0)) { o.d = 0; o.r = 0; return false; }
  o.a = has(M, C, 2) ? N.lookout : 0; // rally.signal.2 Lookout: towers it boosts see farther
  return true;
}

/** The static boost Rally R gives X (before the core's strongest-wins over all Rallies). */
function staticBoost(fs: FS, R: SimTower, X: SimTower, inR: boolean, o: { d: number; r: number; a: number }): void {
  if (inR) give(R, X, 1, o); else { o.d = 0; o.r = 0; o.a = 0; }
  if (!eligible(X) || X === R) return;
  const rs = rsOf(fs, R);
  // rally.signal.3 Relay: every tower boosted by any member gets the network's strongest boost
  if (has(R, C, 3) && rs.net.length > 1 && rs.reachSet.has(X)) {
    for (const M of rs.net) {
      if (M === R || !give(M, X, 1, gv2)) continue;
      if (gv2.d > o.d) o.d = gv2.d;
      if (gv2.r > o.r) o.r = gv2.r;
      if (gv2.a > o.a) o.a = gv2.a;
    }
    return;
  }
  // rally.signal.5 Call to Arms: towers outside its range and network get half its boost
  if (has(R, C, 5) && !inR && !rs.reachSet.has(X) && give(R, X, N.ctaShare, o)) o.a *= N.ctaShare;
}

// ------------------------------------------------------------------------------------------------ rebuild
function ensure(ctx: AbilityCtx): FS {
  const fs = state(ctx);
  fs.inStats = false;
  if (fs.built !== fs.epoch) { fs.built = fs.epoch; rebuild(fs, ctx); }
  return fs;
}

/** The first weapon in R's range of the machine `id` names (the champion as one tower: tether, panel), or null. */
function champTower(R: SimTower, id: number, ctx: AbilityCtx): SimTower | null {
  if (!(id > 0)) return null;
  if (R.host && id === R.host.id) return null; // never its own machine (the design's ruling on Prime Unit)
  const X = ctx.towerById(id); // a lone tower is its own machine
  if (X && champId(X) === id) return eligible(X) && inRangeOf(R, X) ? X : null;
  for (const Y of ctx.towers) if (champId(Y) === id && eligible(Y) && inRangeOf(R, Y)) return Y;
  return null;
}

function pickChampion(R: SimTower, ctx: AbilityCtx): void {
  const curId = R.ab[AB_CHAMP];
  const cur = champTower(R, curId, ctx);
  const valid = !!cur;
  if (valid && !R.ab[AB_CHAMP_REPICK]) return;
  if (!valid) R.ab[AB_CHAMP_LOCK] = 0;
  if (valid && R.ab[AB_CHAMP_LOCK]) { R.ab[AB_CHAMP_REPICK] = 0; return; }
  R.ab[AB_CHAMP_REPICK] = 0;
  let best: SimTower | null = null;
  for (const X of ctx.towers) {
    if (!eligible(X) || !inRangeOf(R, X)) continue;
    if (X.host && X.host === R.host) continue; // the weapons of its own machine keep the plain boost, never the crown
    if (!best || X.dealt > best.dealt || (X.dealt === best.dealt && X.id < best.id)) best = X;
  }
  const id = best ? champId(best) : 0;
  if (id === curId) return;
  R.ab[AB_CHAMP] = id;
  if (best) { // crowned: tether + fanfare
    ctx.fx.ability('rally.banner.1', R.x, R.y, best.x, best.y, 0, R);
    sfx(R, procSound(false), ctx);
  }
}

function rebuild(fs: FS, ctx: AbilityCtx): void {
  const rl = fs.rallies;
  rl.length = 0;
  for (const t of ctx.towers) if (t.type === 'rally') rl.push(t);
  for (const R of rl) {
    const rs = rsOf(fs, R);
    rs.own = []; rs.net = EMPTY; rs.leader = null; rs.beat = [];
    if (has(R, B, 1)) pickChampion(R, ctx);
  }
  // direct boosts of every Rally (tierless ones too: they can be network members)
  for (const R of rl) {
    const own = rsOf(fs, R).own;
    for (const X of ctx.towers) if (inRangeOf(R, X) && give(R, X, 1, gv)) own.push(X);
  }
  // rally.signal.3 Relay networks: an edge joins two Rallies within `link` tiles when either owns Relay
  // (so non-Relay members join but do not extend the chain).
  const L2 = N.link * N.link + 1e-6;
  visit.clear();
  for (const R of rl) {
    if (visit.has(R)) continue;
    const comp: SimTower[] = [R];
    visit.add(R);
    for (let i = 0; i < comp.length; i++) {
      const P = comp[i];
      const pr = has(P, C, 3);
      for (const Q of rl) {
        if (visit.has(Q) || !(pr || has(Q, C, 3)) || dist2(P, Q) > L2) continue;
        visit.add(Q); comp.push(Q);
      }
    }
    let reach: SimTower[], reachSet: Set<SimTower>;
    if (comp.length === 1) {
      reach = rsOf(fs, R).own; reachSet = new Set(reach);
    } else {
      reachSet = new Set();
      for (const M of comp) for (const X of rsOf(fs, M).own) reachSet.add(X);
      reach = [...reachSet];
    }
    // beat leader: the Volley Call member with the strongest rate boost (fastest beat), then lowest id
    let leader: SimTower | null = null;
    for (const M of comp) {
      if (!has(M, A, 1)) continue;
      if (!leader || M.s.buffRate > leader.s.buffRate || (M.s.buffRate === leader.s.buffRate && M.id < leader.id)) leader = M;
    }
    for (const M of comp) {
      const rs = rsOf(fs, M);
      rs.net = comp; rs.reach = reach; rs.reachSet = reachSet; rs.leader = leader;
    }
  }
  // Volley Call from several Rallies applies once: a tower covered by several beats follows the fastest one
  // (strongest rate boost, then lowest id), so its free shots never stack.
  const follow = new Map<SimTower, SimTower>();
  for (const R of rl) {
    const L = rsOf(fs, R).leader;
    if (L !== R) continue;
    for (const X of rsOf(fs, R).reach) {
      const cur = follow.get(X);
      if (!cur || L.s.buffRate > cur.s.buffRate || (L.s.buffRate === cur.s.buffRate && L.id < cur.id)) follow.set(X, L);
    }
  }
  for (const [X, L] of follow) rsOf(fs, L).beat.push(X);
  // rally.signal.5 Call to Arms: a thread flickers from every tower to the Rally on each change
  for (const R of rl) if (has(R, C, 5)) ctx.fx.ability('rally.signal.5', R.x, R.y, R.x, R.y, 0, R);
}

// ------------------------------------------------------------------------------------------------ masters
function onStats(t: SimTower, s: SimTower['s'], ctx: AbilityCtx): void {
  const fs = state(ctx);
  if (!fs.inStats) { fs.inStats = true; fs.epoch++; }
  if (has(t, C, 1)) { // rally.signal.1 Broadcast: range x2, boost x0.6
    s.range *= N.bcRange;
    s.buffDmg *= N.bcBoost;
    s.buffRate *= N.bcBoost;
  }
}

function onBoost(R: SimTower, X: SimTower, out: BoostOut, inR: boolean, ctx: AbilityCtx): void {
  const fs = ensure(ctx);
  staticBoost(fs, R, X, inR, sv);
  out.dmg = sv.d; out.rate = sv.r; out.rangeAdd = sv.a;
}

/** c is (a weapon of) R's champion: tether to the first one, pennant, the boost for the panel, Ascend. */
function crown(R: SimTower, c: SimTower): void {
  if (R.link < 0) {
    R.link = c.id;
    if (give(R, c, 1, gv)) R.ab[AB_CHAMP_BOOST] = gv.d;
  }
  c.marks |= TM_CHAMPION;
  if (has(R, B, 5)) { // rally.banner.5 Ascend: one extra power step for the champion
    if (c.ascend < N.ascend) c.ascend = N.ascend;
    c.marks |= TM_ASCENDED;
  }
}

function onAura(R: SimTower, ctx: AbilityCtx): void {
  const fs = ensure(ctx);
  if (fs.auraEpoch !== fs.epoch) { // first Rally aura of this recompute: clear the marks Rallies own
    fs.auraEpoch = fs.epoch;
    for (const X of ctx.towers) X.marks &= ~(TM_CHAMPION | TM_ASCENDED | TM_LOOKOUT);
  }
  const rs = rsOf(fs, R);
  R.link = -1;
  if (has(R, B, 1)) { // rally.banner.1 Champion: tether + pennant
    const id = R.ab[AB_CHAMP];
    const lone = id > 0 ? ctx.towerById(id) : null;
    R.ab[AB_CHAMP_BOOST] = 0;
    if (lone && champId(lone) === id) { // a lone tower (its own machine): as before machines
      if (eligible(lone)) crown(R, lone);
    } else if (id > 0) { // a machine: every weapon on it is the champion; the tether goes to the first
      for (const c of ctx.towers) if (champId(c) === id && eligible(c)) crown(R, c);
    }
  }
  if (has(R, C, 2)) { // rally.signal.2 Lookout: white outer band on the towers it extends
    for (const X of ctx.towers) {
      staticBoost(fs, R, X, inRangeOf(R, X), gv);
      if (gv.a > 0) X.marks |= TM_LOOKOUT;
    }
  }
  if (has(R, C, 4)) { // rally.signal.4 Combined Arms: tricks of every family among the towers it boosts
    let bits = 0;
    for (const X of rs.reach) bits |= FAM_BIT[X.type];
    for (const T of ctx.towers) if (T.type === 'treasury' && inRangeOf(R, T)) bits |= FAM_BIT.treasury;
    for (const X of rs.reach) X.borrow |= bits & ~FAM_BIT[X.type];
  }
}

function onStep(R: SimTower, dt: number, ctx: AbilityCtx): void {
  const fs = ensure(ctx);
  const rs = rsOf(fs, R);
  if (has(R, A, 3) || has(R, B, 4)) {
    R.ab[AB_TICK] += dt;
    if (R.ab[AB_TICK] >= DYN_TICK) {
      const step = R.ab[AB_TICK];
      R.ab[AB_TICK] = 0;
      if (has(R, A, 3)) crescendo(R, rs, step, ctx);
      if (has(R, B, 4)) holdTheLine(R, rs, ctx);
    }
  }
  if (has(R, A, 1)) beat(fs, R, rs, dt, ctx);
  if (has(R, B, 3)) spotter(fs, R, rs, dt, ctx);
}

// rally.drums.3 Crescendo: ramp 0..1, up 1/8 per s while its towers dealt damage in the last second.
function crescendo(R: SimTower, rs: RS, step: number, ctx: AbilityCtx): void {
  let sum = 0;
  for (const X of rs.reach) sum += X.dealt;
  if (sum > R.ab[AB_DEALT] + 1e-9) R.ab[AB_ACTIVE] = ctx.time || 1e-9;
  R.ab[AB_DEALT] = sum;
  const last = R.ab[AB_ACTIVE];
  const active = last > 0 && ctx.time - last <= ACTIVE_WINDOW;
  let ramp = R.ab[AB_RAMP] + (active ? step / N.rampTime : -step * N.rampFall);
  if (ramp < 0) ramp = 0; else if (ramp > 1) ramp = 1;
  R.ab[AB_RAMP] = ramp;
}

// rally.banner.4 Hold the Line: a boss within range + 2.5 tiles doubles the boost and draws Spotter's mark.
function holdTheLine(R: SimTower, rs: RS, ctx: AbilityCtx): void {
  const n = ctx.query(R.x, R.y, R.s.range + N.htlReach, true, sbuf);
  let boss: SimEnemy | null = null;
  for (let i = 0; i < n; i++) {
    const e = sbuf[i];
    if (e.boss && (!boss || e.hp + e.shield > boss.hp + boss.shield)) boss = e;
  }
  rs.boss = boss;
  const was = R.ab[AB_HTL];
  R.ab[AB_HTL] = boss ? 1 : 0;
  if (boss && !was) {
    ctx.fx.ability('rally.banner.4', R.x, R.y, boss.x, boss.y, R.s.range + N.htlReach, R);
    sfx(R, procSound(true), ctx);
    R.ab[AB_SPOT] = N.spotEvery; // mark the boss now
  }
}

function dynMul(R: SimTower): number {
  let m = 1;
  if (has(R, A, 3)) m *= 1 + N.rampMax * R.ab[AB_RAMP];
  if (has(R, B, 4) && R.ab[AB_HTL]) m *= N.htlMul;
  return m;
}

// rally.drums.1 Volley Call (+ drums.2/4/5 on the beat). Only the network leader runs the timer.
function beat(fs: FS, R: SimTower, rs: RS, dt: number, ctx: AbilityCtx): void {
  const L = rs.leader;
  if (L !== R) {
    if (L) { R.meter = L.ab[AB_BEAT]; if (has(R, A, 5)) { R.pipsMax = N.gvEvery; R.pips = L.ab[AB_BEATS] % N.gvEvery; } }
    return;
  }
  if (ctx.waveActive) {
    let ramp = 0;
    for (const M of rs.net) if (has(M, A, 3) && M.ab[AB_RAMP] > ramp) ramp = M.ab[AB_RAMP];
    R.ab[AB_BEAT] += dt * (1 + R.s.buffRate) * (1 + N.rampMax * ramp) / N.beat;
    if (R.ab[AB_BEAT] >= 1) {
      R.ab[AB_BEAT] -= 1;
      if (R.ab[AB_BEAT] >= 1) R.ab[AB_BEAT] = 0;
      onBeat(fs, R, rs, ctx);
    }
  }
  R.meter = R.ab[AB_BEAT];
}

function enqueue(fs: FS, X: SimTower, due: number): void {
  if (fs.qN >= QMAX) return;
  fs.qT[fs.qN] = X; fs.qDue[fs.qN] = due; fs.qN++;
}

function onBeat(fs: FS, L: SimTower, rs: RS, ctx: AbilityCtx): void {
  const beats = ++L.ab[AB_BEATS];
  const list = rs.beat;
  const now = ctx.time;
  for (const X of list) enqueue(fs, X, now); // Volley Call: every boosted tower fires once
  let grand = false;
  for (const M of rs.net) {
    if (has(M, A, 1)) ctx.fx.ability('rally.drums.1', M.x, M.y, M.x, M.y, M.s.range, M);
    if (has(M, A, 2)) shockRing(fs, M, ctx);
    if (has(M, A, 5)) { grand = true; M.pipsMax = N.gvEvery; M.pips = beats % N.gvEvery; }
  }
  // rally.drums.5 Grand Volley: every 4th beat, 5 free shots each over 1 s, staggered per tower
  if (grand && beats % N.gvEvery === 0) {
    const n = list.length, per = N.gvSpread / N.gvShots;
    for (let k = 0; k < n; k++) for (let j = 0; j < N.gvShots; j++) enqueue(fs, list[k], now + (j + k / n) * per);
    for (const M of rs.net) if (has(M, A, 5)) ctx.fx.ability('rally.drums.5', M.x, M.y, M.x, M.y, M.s.range, M);
    sfx(L, procSound(true), ctx);
  } else {
    sfx(L, BEAT_SFX[L.age] ?? 'rally_bronze', ctx);
  }
  // rally.signal.3 Relay: a pulse runs along the network's links on each beat
  if (rs.net.length > 1) {
    const L2 = N.link * N.link + 1e-6;
    const net = rs.net;
    for (let i = 0; i < net.length; i++) for (let j = i + 1; j < net.length; j++) {
      const P = net[i], Q = net[j];
      if ((has(P, C, 3) || has(Q, C, 3)) && dist2(P, Q) <= L2) ctx.fx.ability('rally.signal.3', P.x, P.y, Q.x, Q.y, 0, P);
    }
  }
}

// rally.drums.2 Shock Ring (+ rally.drums.4 Rout): half the average hit of its towers to everything nearby.
function shockRing(fs: FS, M: SimTower, ctx: AbilityCtx): void {
  const own = rsOf(fs, M).own;
  if (!own.length) return;
  let sum = 0;
  for (const X of own) sum += X.s.dmg * X.dynDmg * (X.dynDmgIn ?? 1);
  const dmg = N.ringShare * sum / own.length;
  if (!(dmg > 0)) return;
  const r = M.s.range + N.ringReach;
  const rout = has(M, A, 4);
  ctx.fx.ability('rally.drums.2', M.x, M.y, M.x, M.y, r, M);
  if (rout) ctx.fx.ability('rally.drums.4', M.x, M.y, M.x, M.y, r, M);
  const n = ctx.query(M.x, M.y, r, true, qbuf);
  if (!n) return;
  const soft = M.s.falloff ?? SPLASH_SOFTCAP;
  const f = n <= soft ? 1 : Math.sqrt(soft / n);
  ctx.beginShot(M);
  for (let k = 0; k < n; k++) {
    if (!ctx.canHit()) break;
    const e = qbuf[k];
    ctx.hurt(e, dmg * f, M, F_NOHOOK | (k < 4 ? 0 : F_QUIET));
    if (rout && e.alive) {
      slow(e, N.routSlow, N.routSlowTime, M, ctx);
      if (!e.boss) shove(e, N.routPush, ctx);
    }
  }
}

// rally.banner.3 Spotter: every 2 s the toughest enemy within 3 tiles is Exposed +30% for 4 s.
function spotter(fs: FS, R: SimTower, rs: RS, dt: number, ctx: AbilityCtx): void {
  const time = ctx.time;
  if (rs.mark && (!rs.mark.alive || time >= rs.markUntil)) unmark(fs, rs, time);
  if (!ctx.waveActive) return;
  R.ab[AB_SPOT] += dt;
  if (!has(R, A, 1)) R.meter = Math.min(1, R.ab[AB_SPOT] / N.spotEvery);
  if (R.ab[AB_SPOT] < N.spotEvery) return;
  R.ab[AB_SPOT] = 0;
  let pick: SimEnemy | null = null;
  if (has(R, B, 4) && rs.boss && rs.boss.alive) pick = rs.boss; // Hold the Line: the boss first
  else {
    const n = ctx.query(R.x, R.y, N.spotReach, true, sbuf);
    let free: SimEnemy | null = null, any: SimEnemy | null = null;
    for (let i = 0; i < n; i++) {
      const e = sbuf[i];
      const v = e.hp + e.shield;
      if (!any || v > any.hp + any.shield) any = e;
      // prefer an enemy no other Spotter holds, so two Spotters mark two enemies
      if ((!(e.eflags & EF_MARKED) || e === rs.mark) && (!free || v > free.hp + free.shield)) free = e;
    }
    pick = free ?? any;
  }
  if (!pick) return;
  if (rs.mark && rs.mark !== pick) unmark(fs, rs, time);
  expose(pick, N.spotExposed, N.spotDur, ctx);
  pick.eflags |= EF_MARKED;
  rs.mark = pick;
  rs.markUntil = time + N.spotDur;
  ctx.fx.ability('rally.banner.3', R.x, R.y, pick.x, pick.y, 0, R);
  sfx(R, procSound(false), ctx);
}

function unmark(fs: FS, rs: RS, time: number): void {
  const e = rs.mark;
  rs.mark = null;
  if (!e) return;
  for (const R of fs.rallies) {
    const o = fs.per.get(R);
    if (o && o !== rs && o.mark === e && time < o.markUntil) return; // another Spotter still holds it
  }
  e.eflags &= ~EF_MARKED;
}

function onSold(R: SimTower, ctx: AbilityCtx): void {
  const fs = state(ctx);
  const rs = fs.per.get(R);
  if (rs) { unmark(fs, rs, ctx.time); rs.mark = null; }
  if (fs.dynOn) { // drop its dynamic boosts now; the next 4 Hz tick restores the other Rallies'
    for (const X of ctx.towers) { X.dynDmgIn = 1; X.dynRateIn = 1; }
  }
  R.link = -1;
}

function onWaveClear(R: SimTower, _wave: number, ctx: AbilityCtx): void {
  // Champion default (most damage dealt) is re-checked between waves unless the player chose it.
  if (has(R, B, 1) && !R.ab[AB_CHAMP_LOCK]) { R.ab[AB_CHAMP_REPICK] = 1; ctx.markDirty(); }
}

function onCardVars(t: SimTower, vars: Record<string, number>, ctx: AbilityCtx | null): void {
  if (!ctx) return;
  let nIn = 0, sum = 0, fams = 0, nT = 0, linked = 1;
  for (const X of ctx.towers) {
    if (eligible(X)) nT++;
    if (X.type === 'rally' && X !== t && dist2(X, t) <= N.link * N.link + 1e-6) linked++;
    if (!inRangeOf(t, X)) continue;
    if (X.type === 'treasury') { fams |= FAM_BIT.treasury; continue; }
    if (!give(t, X, 1, gv)) continue;
    nIn++; sum += X.s.dmg; fams |= FAM_BIT[X.type];
  }
  const rs = state(ctx).per.get(t);
  let nf = 0;
  for (let b = fams; b; b &= b - 1) nf++;
  vars.n_in_range = nIn;
  vars.avg_hit = nIn ? sum / nIn : 0;
  vars.families_in_range = nf;
  vars.n_towers = nT;
  vars.n_linked = rs && rs.net.length > 1 ? rs.net.length : linked;
  // what the core's boost cap lets through (all received boosts together at most BOOST_CAP x damage; a Rally's
  // champion at most BOOST_CAP_CHAMPION x), for cards that would otherwise promise more. A Rally with Champion
  // boosts only its champion, so its cards use the champion cap.
  const cap = has(t, B, 1) ? BOOST_CAP_CHAMPION : BOOST_CAP;
  const champ = Math.min(N.champMul * t.s.buffDmg, BOOST_CAP_CHAMPION - 1);
  vars.boost_cap = cap;
  vars.boost_cap_champion = BOOST_CAP_CHAMPION;
  vars.champ_boost = champ;
  vars.crescendo_boost = Math.min((1 + N.rampMax) * t.s.buffDmg, cap - 1);
  vars.ascend_mul = Math.max(1, Math.min(N.ascend, BOOST_CAP_CHAMPION / (1 + champ)));
}

// The family step: the 4 Hz dynamic boosts and the free-shot queue.
function stepFamily(dt: number, ctx: AbilityCtx): void {
  const fs = ensure(ctx);
  // free shots due now, at most FREE_PER_STEP per step over the board; the rest wait for the next step
  if (fs.qN > 0) {
    let fired = 0, i = 0;
    const now = ctx.time + 1e-9;
    while (i < fs.qN && fired < FREE_PER_STEP) {
      if (fs.qDue[i] > now) { i++; continue; }
      const X = fs.qT[i];
      const last = --fs.qN;
      fs.qT[i] = fs.qT[last]; fs.qDue[i] = fs.qDue[last]; fs.qT[last] = null;
      if (X && ctx.towerById(X.id) === X) { ctx.freeShot(X); fired++; }
    }
  }
  // dynamic boosts (Crescendo, Hold the Line), strongest wins with the static boosts
  fs.dynT += dt;
  if (fs.dynT < DYN_TICK) return;
  fs.dynT = 0;
  let any = false;
  for (const R of fs.rallies) if (dynMul(R) > 1) { any = true; break; }
  if (!any && !fs.dynOn) return;
  for (const X of ctx.towers) { X.dynDmgIn = 1; X.dynRateIn = 1; }
  fs.dynOn = any;
  if (!any) return;
  for (const R of fs.rallies) {
    const m = dynMul(R);
    if (m <= 1) continue;
    for (const X of rsOf(fs, R).reach) {
      if (!give(R, X, m, gv)) continue;
      const cd = (1 + gv.d) / (1 + X.bd);
      if (cd > (X.dynDmgIn ?? 1)) X.dynDmgIn = cd;
      const cr = (1 + gv.r) / (1 + X.br);
      if (cr > (X.dynRateIn ?? 1)) X.dynRateIn = cr;
    }
  }
}

// ------------------------------------------------------------------------------------------------ hooks
/** Hooks of the first tier of path p: they run the masters only when p is the tower's first owned path. */
function lead(p: 0 | 1 | 2): TierHooks {
  const first = (t: SimTower): boolean => p === 0 || (t.paths[0] === 0 && (p === 1 || t.paths[1] === 0));
  return {
    stats: (t, s, ctx) => { if (first(t)) onStats(t, s, ctx); },
    boost: (r, x, o, inR, ctx) => { if (first(r)) onBoost(r, x, o, inR, ctx); },
    aura: (t, ctx) => { if (first(t)) onAura(t, ctx); },
    step: (t, dt, ctx) => { if (first(t)) onStep(t, dt, ctx); },
    sold: (t, ctx) => { if (first(t)) onSold(t, ctx); },
    waveClear: (t, w, ctx) => { if (first(t)) onWaveClear(t, w, ctx); },
    cardVars: (t, v, ctx) => { if (first(t)) onCardVars(t, v, ctx); },
  };
}

export const rally = defineFamily('rally', {
  // A. Drums: The beat: free volleys and shock rings on a rhythm.
  A: [
    tier('rally.drums.1', lead(0)), // Volley Call: beat() / onBeat(), free-shot queue in stepFamily
    tier('rally.drums.2', {}),      // Shock Ring: shockRing(), on the network beat
    tier('rally.drums.3', {}),      // Crescendo: crescendo() ramp, beat speed in beat(), dynamic boost in stepFamily
    tier('rally.drums.4', {}),      // Rout: shove + slow in shockRing()
    tier('rally.drums.5', {}),      // Grand Volley (showpiece): every 4th beat in onBeat()
  ],
  // B. Banner: One hero: pours everything into a single tower and hunts bosses.
  B: [
    tier('rally.banner.1', lead(1)), // Champion: give(), pickChampion(), tether/pennant in onAura()
    tier('rally.banner.2', {}),      // Mentor: give()
    tier('rally.banner.3', {}),      // Spotter: spotter()
    tier('rally.banner.4', {}),      // Hold the Line: holdTheLine(), dynamic boost in stepFamily
    tier('rally.banner.5', {}),      // Ascend (showpiece): champion.ascend in onAura()
  ],
  // C. Signal: Reach and network: wider boosts, longer range, linked Rallies.
  C: [
    tier('rally.signal.1', lead(2)), // Broadcast: onStats()
    tier('rally.signal.2', {}),      // Lookout: give() rangeAdd, TM_LOOKOUT in onAura()
    tier('rally.signal.3', {}),      // Relay: networks in rebuild(), network best in staticBoost(), shared beat
    tier('rally.signal.4', {}),      // Combined Arms: borrow bits in onAura(); hit effects need the core (below)
    tier('rally.signal.5', {}),      // Call to Arms (showpiece): staticBoost()
  ],
}, { stepFamily });

// ------------------------------------------------------------------------------------------------ for the core / UI
/** For synergy nodes (Fire Order): one free shot of X through the family's free-shot queue, as on a Sync Fire
 *  beat (fired in stepFamily, at most 20 a step over the board, the rest wait for the next step). */
export function queueFreeShot(X: SimTower, ctx: AbilityCtx): void { enqueue(state(ctx), X, ctx.time); }

/** For synergy nodes (Claim Tag): the enemy R's Spotter marks right now, or null. */
export function spotterMark(R: SimTower, ctx: AbilityCtx): SimEnemy | null {
  const rs = state(ctx).per.get(R);
  return rs && rs.mark && rs.mark.alive && ctx.time < rs.markUntil ? rs.mark : null;
}

/** "Make champion" (tower panel): rally R's champion becomes the machine of tower `towerId` (or the machine with
 *  that id) if a weapon of it is in R's range and can be boosted. Kept until it is sold or leaves the range.
 *  Returns false if not possible. */
export function makeChampion(R: SimTower, towerId: number, ctx: AbilityCtx): boolean {
  if (R.type !== 'rally' || !has(R, B, 1)) return false;
  const named = ctx.towerById(towerId);
  // a tower's id names its machine; any other id is a machine's own
  const X = champTower(R, named ? champId(named) : towerId, ctx);
  if (!X) return false;
  if (R.ab[AB_CHAMP] !== champId(X)) {
    R.ab[AB_CHAMP] = champId(X);
    ctx.fx.ability('rally.banner.1', R.x, R.y, X.x, X.y, 0, R);
    sfx(R, procSound(false), ctx);
  }
  R.ab[AB_CHAMP_LOCK] = 1;
  R.ab[AB_CHAMP_REPICK] = 0;
  ctx.markDirty();
  return true;
}

/** Crescendo's live multiplier on this Rally's boost (panel badge "x1.6"); 1 without Crescendo. */
/** The live multiplier on this Rally's boost (Crescendo, Hold the Line) as it is delivered: limited so that
 *  its strongest receiver (the champion with Champion and Ascend, else a plain receiver) stays within the core's
 *  boost cap (BOOST_CAP_CHAMPION for a champion, with its Mentor lift, else BOOST_CAP for a plain receiver,
 *  whose Mentor lift varies and is not counted). 1 = none. */
export function rallyLiveMul(R: SimTower): number {
  if (R.type !== 'rally') return 1;
  const m = dynMul(R);
  if (m <= 1) return 1;
  const champ = has(R, B, 1);
  const b = champ ? (R.ab[AB_CHAMP_BOOST] > 0 ? R.ab[AB_CHAMP_BOOST] : R.s.buffDmg * N.champMul) : R.s.buffDmg;
  const asc = has(R, B, 5) ? N.ascend : 1;
  if (!(b > 0)) return m;
  const lim = ((champ ? BOOST_CAP_CHAMPION : BOOST_CAP) / asc - 1) / b;
  return Math.max(1, Math.min(m, lim));
}

// rally.signal.4 Combined Arms: the effects on hits. The aura sets receiver.borrow (bit 1 << FAMILY_IDS index
// per borrowed family; a tower never borrows its own family). Hits of OTHER towers cannot be reached from a
// Rally's hooks, so the simulation core must call these two from hurt() for `src.borrow !== 0` and hits
// without F_NOHOOK: borrowPreHit next to the preHit hooks (before crit / Exposed / armour), borrowHit next to
// the hit hooks (after the damage landed, BEFORE kill(), so the Treasury trick can gild the killing hit), the
// same way it calls stormChargeArc / sharedChillHit. Neither does anything for F_NOHOOK or F_DOT hits.

/** Marksman trick: 25% of hits ignore armour. */
export function borrowPreHit(t: SimTower, e: SimEnemy, h: HitMod, ctx: AbilityCtx): void {
  if (!t.borrow || h.flags & (F_NOHOOK | F_DOT)) return;
  if (t.borrow & BORROW_PAIR && rallyPair.preHit) rallyPair.preHit(t, e, h, ctx);
  if (t.borrow & FAM_BIT.marksman && ctx.rnd() < N.caPierce) h.flags |= F_PIERCE;
}

/** A bit of SimTower.borrow beside the families' (FAMILY_IDS has eight): the weapon carries a pair effect of the
 *  Command that boosts it. A synergy node's aura hook sets it; borrowHit then calls rallySynergy.hit. */
export const BORROW_PAIR = 1 << 8;
/** Set by src/abilities/synergies.ts: what a hit of a weapon that carries BORROW_PAIR does (Accelerant). */
export const rallySynergy = { hit: null as ((t: SimTower, e: SimEnemy, taken: number, ctx: AbilityCtx) => void) | null };
/** One more bit of SimTower.borrow (Indirect Fire, a synergy node's aura sets it): with nothing in its own range
 *  the weapon may fire at what its Command's lance has spotted. The core's fire() asks borrowFar() for such a weapon. */
export const BORROW_FAR = 1 << 9;
/** The tricks of Combined Arms: the family bits of SimTower.borrow (the bits above them are the pair marks). */
const BORROW_FAMS = (1 << FAMILY_IDS.length) - 1;
/** Set by src/abilities/synergies.support.ts, for the Command nodes that act on the hits and the targeting of
 *  OTHER machines' weapons (a module's own hooks never see those). preHit and hit run for a weapon that carries
 *  BORROW_PAIR, next to the preHit and the hit hooks (hit before rallySynergy.hit, so that what it sets on the
 *  enemy is there for it); far for one that carries BORROW_FAR (see borrowFar), and farMul is what such a shot
 *  deals. Each is one null check for a weapon that carries the bit while no such node is built. */
export const rallyPair = {
  preHit: null as ((t: SimTower, e: SimEnemy, h: HitMod, ctx: AbilityCtx) => void) | null,
  hit: null as ((t: SimTower, e: SimEnemy, taken: number, ctx: AbilityCtx) => void) | null,
  far: null as ((t: SimTower, k: number, out: SimEnemy[], mode: TargetMode, ctx: AbilityCtx) => number) | null,
  farMul: 1,
};
/** For the core's targeting (Indirect Fire): t carries BORROW_FAR, its own shot is being fired and nothing stands
 *  in its range. Fills `out` with up to k enemies it may fire at instead, best first by `mode`, however far away
 *  they are (never inside its minimum range); returns the count. Such a shot deals rallyPair.farMul. */
export function borrowFar(t: SimTower, k: number, out: SimEnemy[], mode: TargetMode, ctx: AbilityCtx): number {
  return rallyPair.far ? rallyPair.far(t, k, out, mode, ctx) : 0;
}

/** Snare slow, Plague poison, Bombard crack, Storm charge, Treasury gild on the kill, Shooter +1 target. */
export function borrowHit(t: SimTower, e: SimEnemy, taken: number, flags: number, ctx: AbilityCtx): void {
  const b = t.borrow;
  if (!b || flags & (F_NOHOOK | F_DOT)) return;
  if (b & BORROW_PAIR) { if (rallyPair.hit) rallyPair.hit(t, e, taken, ctx); if (rallySynergy.hit) rallySynergy.hit(t, e, taken, ctx); }
  if (!(b & BORROW_FAMS)) return;
  if (e.hp <= 0) { // the killing hit
    if (b & FAM_BIT.treasury) gild(e, N.caGild, CA_GILD_TIME, ctx);
  } else if (e.alive) {
    if (b & FAM_BIT.snare) slow(e, N.caSlow, CA_SLOW_TIME, t, ctx);
    if (b & FAM_BIT.plague && taken > 0) poison(e, N.caPoison * taken, POISON_LINGER, t, ctx);
    if (b & FAM_BIT.bombard) crack(e, N.caCrack, CA_CRACK_TIME, ctx);
    if (b & FAM_BIT.storm) charge(e, N.caCharge, null, ctx);
  }
  if (b & FAM_BIT.shooter) { // every 4th shot: one extra target
    const fs = state(ctx);
    const mark = ctx.shotMark;
    if (fs.caMark.get(t.id) === mark) return; // counted this shot already
    fs.caMark.set(t.id, mark);
    const c = (fs.caCount.get(t.id) ?? 0) + 1;
    fs.caCount.set(t.id, c);
    if (c % CA_SHOOTER_EVERY !== 0 || !ctx.canHit()) return;
    const n = ctx.targets(t, 3, cbuf);
    for (let i = 0; i < n; i++) {
      const o = cbuf[i];
      if (o === e || !o.alive) continue;
      ctx.hurt(o, t.s.dmg, t, F_CRIT | F_NOHOOK);
      break;
    }
  }
}
