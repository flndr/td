// Storm abilities: three paths, 3 tiers each. Owner: the storm ability agent.
// FINAL.md "Storm (tesla)", shared rules (Skystrike, timers) and limits (48 hits per shot, 64 bolt segments per
// shot, Static Charge arcs 10/s per Storm that never trigger another arc, death-queue sparks).
//
// How a shot works (family `fire`, a copy of game.ts fireTesla extended):
//   1. the main target by mode; Rebound stack (Arc Focus) updated;
//   2. strike(): ONE breadth-first pass collects the whole tree (linear chain = split 1): one ctx.query per struck
//      enemy, at most `cap` nodes (1 + chain; Fork 1 + split x chain; Storm Tree max_hits; never more than 48), jumps reach
//      jumpTo() (Charged x1.5, cap 3.5);
//   3. damage per node with falloff per generation (Thunderclap / Storm Tree: their data `falloff`, 0 = none), each hit behind ctx.canHit();
//      Fork + Thunderclap: Thunderclap's damage_mul on the first strike; later strikes / (damage_mul x rate_mul);
//      Static Charge: a node this Storm has Charged jumps once more (one extra child, the cap grows by one, <= 48);
//   4. Rebound: spare jumps strike the main target again;
//   5. one batched bolt set (<= 64 segments).
// Secondary damage (Leaping Arc sparks from the death queue, Static Charge arcs) uses F_NOHOOK and the module-level
// `secondary` guard, so it never feeds the kill hook or another arc.
//
// The Static Charge arc for OTHER towers' hits needs one call from the core's hurt(): see stormChargeArc() below.
import { COLS } from '../config';
import { fireSound, procSound } from '../audio-map';
import { AGE_IDS } from '../data/ages';
import { TM_CHARGING, EF_FAMILY } from '../data/marks';
import { TIERS, type TierId } from '../data/abilities';
import {
  F_CRIT, F_HALFARMOR, F_NOHOOK, F_QUIET, SYN_ARC_FREE_JUMP, SYN_ARC_GOLD,
  type AbilityCtx, type HitMod, type SimEnemy, type SimTower,
} from './api';
import { SYN_ARC_FAR } from './api';
import { defineFamily, num, tier } from './define';
import { CHARGE_JUMP_CAP, CHARGE_JUMP_MUL, charge, isFrozen, isSlowed, jumpTo } from './statuses';

// ---------------------------------------------------------------------------------------------------- numbers
const FORK_SPLIT = num('storm.fork.1', 'split');
const LEAP_JUMP = num('storm.fork.2', 'jump');
const LEAP_RANGE = num('storm.fork.2', 'range_mul');
const SPARK_JUMPS = num('storm.fork.2', 'spark_jumps');
const SPARK_DMG = num('storm.fork.2', 'spark_damage');
const MAX_SPARKS = num('storm.fork.2', 'max_sparks');
const TREE_FIRST = num('storm.fork.3', 'first_split');
const TREE_MAX = num('storm.fork.3', 'max_hits');
// Storm Tree: hits a shot may deal per jump of the chain (1 + hits_per_jump x chain, at most max_hits, never under
// Split Bolt's 1 + split x chain). Missing or 0: max_hits flat, the old rule; a flat limit under Split Bolt's own
// made the showpiece a loss for a long chain.
const TREE_PER = ((): number => { const v = (TIERS['storm.fork.3'].numbers as Record<string, unknown>).hits_per_jump; return typeof v === 'number' ? v : 0; })();
const TREE_FALLOFF = num('storm.fork.3', 'falloff');     // damage lost per generation (0 = none)
const CLAP_RATE = num('storm.thunder.1', 'rate_mul');
const CLAP_DMG = num('storm.thunder.1', 'damage_mul');
const CLAP_CHAIN = num('storm.thunder.1', 'chain_add');
const CLAP_FALLOFF = num('storm.thunder.1', 'falloff');
const CLAP_TREE_DIV = CLAP_DMG * CLAP_RATE; // Fork + Thunderclap: later strikes of the tree at normal damage per second // damage lost per generation (0 = none)
const REB_DMG = num('storm.thunder.2', 'rebound_damage');
const REB_PER = num('storm.thunder.2', 'per_shot');
const REB_MAX = num('storm.thunder.2', 'max');
const REB_STACKS = Math.ceil(REB_MAX / REB_PER - 1e-9); // shots until the stack reaches its cap (the bonus is clamped)
const HEAD_EVERY = num('storm.thunder.3', 'every');
const HEAD_DMG = num('storm.thunder.3', 'damage_mul');
const WELD_RANGE = num('storm.static.1', 'range_mul');
const WELD_RATE = num('storm.static.1', 'rate_mul');
const WELD_DMG = num('storm.static.1', 'damage_mul');
const WELD_CHAIN = num('storm.static.1', 'chain_add');
const CHARGE_DUR = num('storm.static.2', 'duration');
const ARC_SHARE = num('storm.static.2', 'arc_share');
const ARCS_PER_S = num('storm.static.2', 'arcs_per_s');
const SLOWED_MUL = num('storm.static.2', 'slowed_mul');
const FROZEN_MUL = num('storm.static.2', 'frozen_mul');
// Static Charge: the most extra jumps one shot gets from enemies this Arc has Charged (missing = no limit but
// the 48 hits of a shot: with Overload Charging everything in range, every strike then walked the whole crowd)
const CHARGED_JUMPS = ((): number => { const v = (TIERS['storm.static.2'].numbers as Record<string, unknown>).charged_jumps; return typeof v === 'number' ? v : 48; })();
const OV_TICK = num('storm.static.3', 'tick');
const OV_MAX = num('storm.static.3', 'max_targets');
const OV_DMG = num('storm.static.3', 'damage');
const OV_JUMPS = num('storm.static.3', 'extra_jump');

// ---------------------------------------------------------------------------------------------------- shared rules
// (not tier numbers: copies of the core's chain rules and FINAL.md section 3 limits)
const MAX_HITS = 48;            // FINAL.md limits: hits per shot (ctx.canHit() enforces it too)
const FALLOFF_STEP = 0.85;      // game.ts fireTesla: each generation x0.85 ...
const FALLOFF_MIN = 0.3;        // ... never below 30%
const WELD_MIN_CHAIN = 2;       // Arc Welder: "chain -1 (at least 2)"
const MAX_SEGMENTS = 64;        // FINAL.md limits: one batched bolt set of at most 64 segments per shot
const BOLT_PTS = 16;            // points per polyline the renderers keep (fx.ts / view/dayfx.ts BOLT_PTS)
const SKY_WARN = 0.6;           // Skystrike: the target marker shows 0.6 s before the strike lands
const SKY_TOP = -0.5;           // the sky bolt starts at the top edge of the board (half-tile margin)
const SKY_FIND = 1.0;           // a sky bolt lands on the enemy nearest its tile centre within this many tiles
const ARC_BUCKET = 0.2;         // token bucket depth in seconds of arcs (10/s -> 2 stored arcs)
const EPS = 1e-9;               // timers summed from 1/60 steps

const FIRE_SOUND = AGE_IDS.map((a) => fireSound('storm', a)); // by age index
const PROC_BIG = procSound(true); // Thunderclap strike, Thunderhead landing

// ---------------------------------------------------------------------------------------------------- t.ab slots
const AB_STACK_ID = 0;   // Rebound: id of the last main target
const AB_STACK_N = 1;    // Rebound: consecutive shots on it (0..REB_STACKS)
const AB_SPARK_MARK = 2; // Leaping Arc: shot mark the spark count belongs to
const AB_SPARK_N = 3;    // Leaping Arc: sparks thrown by that shot
const AB_HEAD_T = 4;     // Thunderhead: timer (s)
const AB_HEAD_TURN = 5;  // Thunderhead: 0 = densest tile next, 1 = boss next
const AB_HEAD_LAND = 6;  // Thunderhead: game time the pending strike lands (0 = none pending)
const AB_HEAD_X = 7;     // Thunderhead: pending strike point
const AB_HEAD_Y = 8;
const AB_HEAD_BOSS = 9;  // Thunderhead: id of the boss the pending strike follows (0 = a tile)
const AB_TOKENS = 10;    // Static Charge: arc tokens
const AB_TOKEN_AT = 11;  // Static Charge: time of the last refill
const AB_OV_T = 12;      // Overload: tick timer

// ---------------------------------------------------------------------------------------------------- enemy flags
const EF_SPARK = EF_FAMILY.storm;  // killed by a Leaping Arc shot that still had a spark left: spark on death

// ---------------------------------------------------------------------------------------------------- scratch
const BUF = 512;
const qbuf: SimEnemy[] = new Array<SimEnemy>(BUF);   // query results
const tgt: SimEnemy[] = new Array<SimEnemy>(OV_MAX + 1); // targets()
const nodes: SimEnemy[] = new Array<SimEnemy>(MAX_HITS);
const gen = new Int32Array(MAX_HITS);
const parent = new Int32Array(MAX_HITS);
const firstChild = new Int32Array(MAX_HITS);
const drawn = new Uint8Array(MAX_HITS);
const chosen = new Int32Array(Math.max(1, FORK_SPLIT, TREE_FIRST) + 1); // children per node (split + Static Charge's extra jump)
const sparkPts: number[] = new Array<number>(BOLT_PTS * 2).fill(0);
/** Exact-length point arrays, one per polyline length (renderers read points.length): no allocation per shot. */
const BOLT_BUF: number[][] = [];
for (let n = 0; n <= BOLT_PTS; n++) BOLT_BUF.push(new Array<number>(n * 2).fill(0));
/** > 0 while this module deals secondary damage (sparks, arcs): the kill hook and stormChargeArc ignore it. */
let secondary = 0;
/** The tower whose own shot (fire) is striking right now, else null (sky strikes, Overload, free chains). */
let firing: SimTower | null = null;
/** True while t deals the hits of its own shot (fire, free shots and Echo included): a synergy node that
 *  changes "the next shot" tells it from Thunderhead, Overload and free chains with this. */
export function stormFiring(t: SimTower): boolean { return firing === t; }
/** What synergy nodes hand to the chain loop (src/abilities/synergies.ts sets it; read once per strike and only
 *  for a module whose hook table carries the flag). freeJumpHits: Superconductor (SYN_ARC_FREE_JUMP), the most
 *  enemies one shot may hit while its jumps onto Slowed or Frozen enemies are free. */
export const stormSynergy = { freeJumpHits: (): number => 0 };
/** Ground Fault (src/abilities/synergies.support.ts sets it): called from the family's death listener with every
 *  queued death, while some Arc listens for deaths (a module that owns the node does: its impl's listensDeaths). */
export const stormDeaths = { each: null as ((e: SimEnemy, killer: SimTower | null, ctx: AbilityCtx) => void) | null };
/** Far Strike (src/abilities/synergies.weapons.ts sets it; asked once per shot and only of a module that carries
 *  SYN_ARC_FAR): the enemy the shot starts on, given the pick of t's targeting among the enemies in its range
 *  (null: none in range). It may name an enemy out of range; null = nothing to shoot at. */
export const stormFar = { target: null as ((t: SimTower, pick: SimEnemy | null, ctx: AbilityCtx) => SimEnemy | null) | null };
/** Hits a shot of t may reach through free jumps (Superconductor), 0 = t does not own it. */
function freeHits(t: SimTower): number {
  if (!(t.hk.flags & SYN_ARC_FREE_JUMP)) return 0;
  const v = stormSynergy.freeJumpHits();
  return v > MAX_HITS ? MAX_HITS : v > 0 ? Math.floor(v) : 0;
}

// ---------------------------------------------------------------------------------------------------- helpers
/** Whether t owns tier id (same as registry.hasTier; registry.ts imports this module, so no import back). */
function hasTier(t: SimTower, id: TierId): boolean {
  const d = TIERS[id];
  return t.paths[d.path] >= d.tier;
}

/** The form's fire sound for a normal shot, the big combat proc (procSound(true)) for Thunderclap and Thunderhead
 *  ('ability' / 'ability_big' are for taking a pick, never combat); ctx.towerSound keeps
 *  it to one per tower per 60 ms. */
function sound(t: SimTower, ctx: AbilityCtx, big: boolean): void {
  ctx.towerSound(t, big ? PROC_BIG : FIRE_SOUND[t.age]);
}

/** A strike's jump reach to o: jumpTo(), and for a module with SYN_ARC_GOLD (Electroplate) a Gilded enemy is
 *  reached as far as a Charged one (the two do not add). */
function reachTo(o: SimEnemy, jump: number, time: number, gold: boolean): number {
  return gold && time < o.gildedUntil ? maxReach(jump) : jumpTo(o, jump, time);
}

/** Farthest any jump of t can reach (a Charged enemy: x1.5, cap 3.5). */
function maxReach(jump: number): number { return Math.min(CHARGE_JUMP_CAP, Math.max(jump, jump * CHARGE_JUMP_MUL)); }

/** Hits one shot of t may deal at most (FINAL.md: chain 1 + chain, Fork 1 + split x chain, Storm Tree max_hits; all <= 48). */
function paidCap(t: SimTower): number {
  const c = Math.max(0, t.s.chain);
  const cap = hasTier(t, 'storm.fork.3') ? (TREE_PER > 0 ? Math.max(1 + FORK_SPLIT * c, Math.min(TREE_MAX, 1 + TREE_PER * c)) : TREE_MAX)
    : hasTier(t, 'storm.fork.1') ? 1 + FORK_SPLIT * c : 1 + c;
  return Math.min(MAX_HITS, cap);
}
/** The same for the panel: with Superconductor a shot through a cold field reaches its free-jump limit. */
export function shotCap(t: SimTower): number {
  const cap = paidCap(t);
  return t.hk.flags & SYN_ARC_FREE_JUMP ? Math.max(cap, freeHits(t)) : cap;
}

/** "Another lane row": its lane distance from `cur` is far more than the straight distance (across a bend). */
function otherRow(cur: SimEnemy, o: SimEnemy, dist: number): boolean {
  const dd = Math.abs(o.d - cur.d);
  return dd > 1 && dd > 2 * dist;
}

/** Emits the tree nodes[0..len) as polylines (heavy path: each node's first child continues its parent's line),
 *  at most MAX_SEGMENTS segments in all. (ox, oy) = where the first strike comes from. */
function drawTree(t: SimTower, len: number, ox: number, oy: number, ctx: AbilityCtx): void {
  for (let i = 0; i < len; i++) { firstChild[i] = -1; drawn[i] = 0; }
  for (let i = 1; i < len; i++) if (firstChild[parent[i]] < 0) firstChild[parent[i]] = i;
  let segs = 0;
  const color = t.def.color;
  for (let s = 0; s < len && segs < MAX_SEGMENTS; s++) {
    if (drawn[s]) continue; // already part of its parent's line (a line cut at BOLT_PTS restarts below)
    // count the line: start point + s + first children
    let n = 2;
    for (let k = firstChild[s]; k >= 0 && n < BOLT_PTS; k = firstChild[k]) n++;
    if (segs + n - 1 > MAX_SEGMENTS) n = MAX_SEGMENTS - segs + 1;
    if (n < 2) break;
    const pts = BOLT_BUF[n];
    if (s === 0) { pts[0] = ox; pts[1] = oy; } else { const p = nodes[parent[s]]; pts[0] = p.x; pts[1] = p.y; }
    let k = s;
    for (let j = 1; j < n; j++) { pts[j * 2] = nodes[k].x; pts[j * 2 + 1] = nodes[k].y; drawn[k] = 1; k = firstChild[k]; }
    ctx.fx.bolt(pts, color);
    segs += n - 1;
  }
}

/**
 * One full strike of t starting on `first`: the tree (or chain), falloff, Rebound, bolts. `dmg` = damage of the
 * first hit (stack and Thunderhead multipliers included). Starts its own shot (hit cap and marks). Returns hits.
 */
function strike(t: SimTower, first: SimEnemy, dmg: number, ox: number, oy: number, ctx: AbilityCtx, freeChain = false, sameShot = false): number {
  // (sameShot: one more chain of the shot in progress, stormChainOn: it keeps that shot's mark and its 48 hits)
  const mark = sameShot ? ctx.shotMark : ctx.beginShot(t);
  const fork = hasTier(t, 'storm.fork.1');
  const tree = hasTier(t, 'storm.fork.3');
  const leap = hasTier(t, 'storm.fork.2');
  // falloff per generation: the core's x0.85 (a 0.15 loss), or a tier's own loss; the smallest owned loss wins
  let loss = 1 - FALLOFF_STEP;
  if (tree && TREE_FALLOFF < loss) loss = TREE_FALLOFF;
  if (CLAP_FALLOFF < loss && hasTier(t, 'storm.thunder.1')) loss = CLAP_FALLOFF;
  const step = 1 - loss;
  // a free chain (stormFreeChain) is at normal damage from its first strike on: nothing left to divide
  const forkClap = !freeChain && fork && hasTier(t, 'storm.thunder.1') && CLAP_TREE_DIV > 0;
  let cap = paidCap(t);
  // Superconductor (synergy node): a jump onto a Slowed or Frozen enemy uses up none of the shot's jumps and
  // loses no damage (it stays in its parent's generation), until the shot has hit freeMax enemies
  const gold = (t.hk.flags & SYN_ARC_GOLD) !== 0;
  const freeMax = freeHits(t);
  let freeN = 0; // free nodes so far: len - freeN nodes count against cap
  let limit = freeMax > cap ? freeMax : cap; // with free jumps: the most enemies the shot hits in all
  const statik = hasTier(t, 'storm.static.2'); // Static Charge: a node this Storm Charged jumps once more
  let chargedN = 0; // ... CHARGED_JUMPS times a shot at most
  const jump = t.s.jump ?? 1.6;
  const reach = maxReach(jump);
  let leapLeft = leap;

  // ---- 1. collect (queries only; damage after, so kills do not disturb the walk)
  first.mark = mark;
  nodes[0] = first; gen[0] = 0; parent[0] = -1;
  let len = 1;
  for (let head = 0; head < len && (freeMax > 0 ? len < limit && (len - freeN < cap || len < freeMax) : len < cap); head++) {
    const cur = nodes[head];
    let k = fork ? (tree && gen[head] === 0 ? TREE_FIRST : FORK_SPLIT) : 1;
    if (statik && chargedN < CHARGED_JUMPS && cur.chargeSrc === t.id && ctx.time < cur.chargedUntil) { chargedN++; k++; if (cap < MAX_HITS) { cap++; if (cap > limit) limit = cap; } }
    const m = ctx.query(cur.x, cur.y, reach, false, qbuf);
    let nc = 0;
    if (freeMax > 0) {
      // children one at a time, counted as they are chosen: nearest first; one that would use up a jump only
      // while the shot has jumps left, a Slowed or Frozen one for free while it is under freeMax hits
      const time = ctx.time;
      while (nc < k && len < limit) {
        const canPay = len - freeN < cap, canFree = len < freeMax;
        if (!canPay && !canFree) break;
        let best = -1, bd = Infinity, bestFree = false, row = false;
        for (let i = 0; i < m; i++) {
          const o = qbuf[i];
          if (o.mark === mark) continue;
          const dx = o.x - cur.x, dy = o.y - cur.y, d2 = dx * dx + dy * dy;
          const r = reachTo(o, jump, time, gold);
          if (d2 > r * r) continue;
          const fr = canFree && isSlowed(o, time);
          if (!fr && !canPay) continue;
          // Leaping Arc: once per shot the first jump of a node prefers an enemy on another lane row
          const orow = leapLeft && nc === 0 && otherRow(cur, o, Math.sqrt(d2));
          if (orow !== row ? !orow : d2 >= bd) continue;
          bd = d2; best = i; bestFree = fr; row = orow;
        }
        if (best < 0) break;
        if (row) leapLeft = false;
        const o = qbuf[best];
        o.mark = mark;
        nodes[len] = o; gen[len] = gen[head] + (bestFree ? 0 : 1); parent[len] = head; len++;
        if (bestFree) freeN++;
        nc++;
      }
      continue;
    }
    // Leaping Arc: once per shot the first jump of a node prefers an enemy on another lane row
    if (leapLeft) {
      let best = -1, bd = Infinity;
      for (let i = 0; i < m; i++) {
        const o = qbuf[i];
        if (o.mark === mark) continue;
        const dx = o.x - cur.x, dy = o.y - cur.y, d2 = dx * dx + dy * dy;
        const r = reachTo(o, jump, ctx.time, gold);
        if (d2 > r * r || d2 >= bd) continue;
        if (!otherRow(cur, o, Math.sqrt(d2))) continue;
        bd = d2; best = i;
      }
      if (best >= 0) { chosen[nc++] = best; qbuf[best].mark = mark; leapLeft = false; }
    }
    while (nc < k) {
      let best = -1, bd = Infinity;
      for (let i = 0; i < m; i++) {
        const o = qbuf[i];
        if (o.mark === mark) continue;
        const dx = o.x - cur.x, dy = o.y - cur.y, d2 = dx * dx + dy * dy;
        const r = reachTo(o, jump, ctx.time, gold);
        if (d2 > r * r || d2 >= bd) continue;
        bd = d2; best = i;
      }
      if (best < 0) break;
      qbuf[best].mark = mark;
      chosen[nc++] = best;
    }
    for (let j = 0; j < nc && len < cap; j++) {
      nodes[len] = qbuf[chosen[j]]; gen[len] = gen[head] + 1; parent[len] = head; len++;
    }
  }

  // ---- 2. damage, falloff per generation
  let hits = 0;
  for (let i = 0; i < len; i++) {
    if (!ctx.canHit()) break;
    let f = 1;
    if (step < 1) { f = Math.pow(step, gen[i]); if (f < FALLOFF_MIN) f = FALLOFF_MIN; }
    // Fork + Thunderclap: the first strike (gen 0) carries Thunderclap's damage_mul; every later strike of the tree is
    // divided by damage_mul x rate_mul, so it deals the tower's normal damage per second at Thunderclap's slow beat
    if (forkClap && gen[i] > 0) f /= CLAP_TREE_DIV;
    ctx.hurt(nodes[i], dmg * f, t, F_CRIT);
    hits++;
  }

  // ---- 3. Rebound: jumps that found no unhit enemy strike the first target again
  if (hasTier(t, 'storm.thunder.2')) {
    let spare = Math.max(0, t.s.chain) - (len - 1 - freeN);
    let n = 0;
    while (spare-- > 0 && first.alive && ctx.canHit()) { ctx.hurt(first, dmg * REB_DMG, t, F_CRIT); hits++; n++; }
    if (n > 0) ctx.fx.ability('storm.thunder.2', first.x, first.y, first.x, first.y - 1, n, t);
  }

  drawTree(t, len, ox, oy, ctx);
  return hits;
}

/** Aims t at e (copy of game.ts fired()). */
function aimAt(t: SimTower, e: SimEnemy, ctx: AbilityCtx): void {
  t.aim = e;
  t.angle = Math.atan2(e.y - t.y, e.x - t.x);
  t.recoil = 1;
  ctx.fx.towerEvent(t, 'fire');
}

// ---------------------------------------------------------------------------------------------------- family fire
function fire(t: SimTower, ctx: AbilityCtx): boolean {
  const clap = hasTier(t, 'storm.thunder.1');
  if (!clap) t.marks &= ~TM_CHARGING;
  if (!clap && !hasTier(t, 'storm.thunder.3')) t.meter = -1;
  const n = ctx.targets(t, 1, tgt);
  const e = t.hk.flags & SYN_ARC_FAR && stormFar.target ? stormFar.target(t, n > 0 ? tgt[0] : null, ctx) : n > 0 ? tgt[0] : null;
  if (!e) return false;
  aimAt(t, e, ctx);
  let mul = 1;
  if (hasTier(t, 'storm.thunder.2')) {
    // Arc Focus inside Rebound: consecutive shots on the same main target +per_shot each, up to +max
    if (t.ab[AB_STACK_ID] === e.id) { if (t.ab[AB_STACK_N] < REB_STACKS) t.ab[AB_STACK_N]++; }
    else { t.ab[AB_STACK_ID] = e.id; t.ab[AB_STACK_N] = 0; }
    mul = 1 + Math.min(REB_MAX, REB_PER * t.ab[AB_STACK_N]);
    t.pips = t.ab[AB_STACK_N]; t.pipsMax = REB_STACKS;
  }
  firing = t;
  strike(t, e, t.s.dmg * mul, t.x, t.y, ctx);
  firing = null;
  if (clap) {
    ctx.fx.shake(0.25);
    ctx.fx.ability('storm.thunder.1', t.x, t.y, e.x, e.y, 0, t);
  }
  sound(t, ctx, clap);
  return true;
}

/**
 * A free chain of t that starts on `first` (synergy nodes: Dynamo Barrel): one strike with t's jumps and
 * abilities, drawn from (ox, oy), at t's NORMAL damage: Thunderclap's damage_mul is taken out of every strike of
 * it (as for the later strikes of a Fork tree), there is no Rebound stack bonus, t's cooldown and counters are
 * not touched and no shot hook runs. Returns the hits it dealt.
 */
export function stormFreeChain(t: SimTower, first: SimEnemy, ox: number, oy: number, ctx: AbilityCtx): number {
  if (!first.alive) return 0;
  const dmg = hasTier(t, 'storm.thunder.1') && CLAP_DMG > 0 ? t.s.dmg / CLAP_DMG : t.s.dmg;
  const hits = strike(t, first, dmg, ox, oy, ctx, true);
  sound(t, ctx, false);
  return hits;
}

/**
 * One more chain of the shot t is striking with or has just struck with (synergy nodes: Grid Strike): a chain
 * with t's jumps and abilities that starts on `first`, drawn from (ox, oy), at `mul` x t's NORMAL damage (as
 * stormFreeChain: no Thunderclap multiplier, no Rebound stack bonus, no counter, no shot hook). It does not begin
 * a shot: it keeps the mark of the running one, so no enemy that shot has hit is hit again, and it shares that
 * shot's 48 hits. Returns the hits it dealt (0 when `first` is dead or was hit by the shot already).
 */
export function stormChainOn(t: SimTower, first: SimEnemy, mul: number, ox: number, oy: number, ctx: AbilityCtx): number {
  if (!first.alive || first.mark === ctx.shotMark || !ctx.canHit()) return 0;
  const dmg = (hasTier(t, 'storm.thunder.1') && CLAP_DMG > 0 ? t.s.dmg / CLAP_DMG : t.s.dmg) * mul;
  return strike(t, first, dmg, ox, oy, ctx, true, true);
}

// ---------------------------------------------------------------------------------------------------- Leaping Arc sparks
function sparkKill(t: SimTower, e: SimEnemy, ctx: AbilityCtx): void {
  if (secondary > 0) return; // sparks and arcs never throw sparks
  if (t.ab[AB_SPARK_MARK] !== ctx.shotMark) { t.ab[AB_SPARK_MARK] = ctx.shotMark; t.ab[AB_SPARK_N] = 0; }
  if (t.ab[AB_SPARK_N] >= MAX_SPARKS) return;
  t.ab[AB_SPARK_N]++;
  e.eflags |= EF_SPARK; // the death queue (listensDeaths) runs onDeath for it
}

/** Death queue: a spark_jumps mini chain at spark_damage from where a spark-flagged enemy died. */
function onDeath(e: SimEnemy, killer: SimTower | null, ctx: AbilityCtx): void {
  if (stormDeaths.each) stormDeaths.each(e, killer, ctx);
  if (!(e.eflags & EF_SPARK)) return;
  e.eflags &= ~EF_SPARK;
  if (!killer || killer.type !== 'storm' || !hasTier(killer, 'storm.fork.2')) return;
  const mark = ctx.beginShot(killer);
  const jump = killer.s.jump ?? 1.6;
  const reach = maxReach(jump);
  const dmg = killer.s.dmg * SPARK_DMG;
  const flags = F_NOHOOK | F_QUIET | (hasTier(killer, 'storm.static.1') ? F_HALFARMOR : 0);
  let cx = e.x, cy = e.y;
  sparkPts[0] = cx; sparkPts[1] = cy;
  let n = 0;
  secondary++;
  for (let j = 0; j < SPARK_JUMPS && n + 1 < BOLT_PTS && ctx.canHit(); j++) {
    const m = ctx.query(cx, cy, reach, false, qbuf);
    let best: SimEnemy | null = null, bd = Infinity;
    for (let i = 0; i < m; i++) {
      const o = qbuf[i];
      if (o.mark === mark) continue;
      const dx = o.x - cx, dy = o.y - cy, d2 = dx * dx + dy * dy;
      const r = jumpTo(o, jump, ctx.time);
      if (d2 > r * r || d2 >= bd) continue;
      bd = d2; best = o;
    }
    if (!best) break;
    best.mark = mark;
    cx = best.x; cy = best.y;
    n++;
    sparkPts[n * 2] = cx; sparkPts[n * 2 + 1] = cy;
    ctx.hurt(best, dmg, killer, flags);
  }
  secondary--;
  ctx.fx.ability('storm.fork.2', e.x, e.y, e.x, e.y, 0.5, killer);
  if (n > 0) {
    const pts = BOLT_BUF[n + 1];
    for (let i = 0; i < (n + 1) * 2; i++) pts[i] = sparkPts[i];
    ctx.fx.bolt(pts, killer.def.color);
  }
}

// ---------------------------------------------------------------------------------------------------- Static Charge arcs
/**
 * CORE CALL SITE NEEDED (storm.static.2). Call from hurt() after the hit hooks, for every hit that landed:
 *
 *   if (e.chargeSrc !== 0 && this.time < e.chargedUntil && src && src.id !== e.chargeSrc && !(flags & F_NOHOOK))
 *     stormChargeArc(e, src, taken, ctx);
 *
 * When another tower hits a Charged enemy, an arc jumps to the enemy's nearest neighbour within the charging
 * Storm's jump range (1.6 tiles; Charged neighbours 1.5x) for arc_share of that hit, credited to that Storm, at most
 * arcs_per_s arcs per second per Storm (token bucket). The arc uses F_NOHOOK and the `secondary` guard: it never triggers
 * another arc, a spark or a hit hook. It counts against the current shot's 48-hit cap and does not begin a shot.
 */
export function stormChargeArc(e: SimEnemy, src: SimTower | null, taken: number, ctx: AbilityCtx): void {
  if (secondary > 0 || !(taken > 0) || e.chargeSrc === 0 || ctx.time >= e.chargedUntil) return;
  if (src && src.id === e.chargeSrc) return;
  const s = ctx.towerById(e.chargeSrc);
  if (!s || s.type !== 'storm' || !hasTier(s, 'storm.static.2')) return;
  if (!ctx.canHit()) return;
  // token bucket
  const cap = Math.max(1, ARCS_PER_S * ARC_BUCKET); // at least one whole arc, or a low rate would never arc
  let tok = s.ab[AB_TOKENS] + (ctx.time - s.ab[AB_TOKEN_AT]) * ARCS_PER_S;
  if (tok > cap) tok = cap;
  s.ab[AB_TOKEN_AT] = ctx.time;
  if (tok < 1) { s.ab[AB_TOKENS] = tok; return; }
  const jump = s.s.jump ?? 1.6;
  const m = ctx.query(e.x, e.y, maxReach(jump), false, qbuf);
  let best: SimEnemy | null = null, bd = Infinity;
  for (let i = 0; i < m; i++) {
    const o = qbuf[i];
    if (o === e) continue;
    const dx = o.x - e.x, dy = o.y - e.y, d2 = dx * dx + dy * dy;
    const r = jumpTo(o, jump, ctx.time);
    if (d2 > r * r || d2 >= bd) continue;
    bd = d2; best = o;
  }
  if (!best) { s.ab[AB_TOKENS] = tok; return; }
  s.ab[AB_TOKENS] = tok - 1;
  secondary++;
  ctx.hurt(best, taken * ARC_SHARE, s, F_NOHOOK | F_QUIET | (hasTier(s, 'storm.static.1') ? F_HALFARMOR : 0));
  secondary--;
  const pts = BOLT_BUF[2];
  pts[0] = e.x; pts[1] = e.y; pts[2] = best.x; pts[3] = best.y;
  ctx.fx.bolt(pts, s.def.color);
}

// ---------------------------------------------------------------------------------------------------- Thunderhead
function findBoss(ctx: AbilityCtx): SimEnemy | null {
  let best: SimEnemy | null = null;
  const list = ctx.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.alive && e.boss && (!best || e.hp + e.shield > best.hp + best.shield)) best = e;
  }
  return best;
}

function headStep(t: SimTower, dt: number, ctx: AbilityCtx): void {
  // a pending strike lands SKY_WARN after its marker
  if (t.ab[AB_HEAD_LAND] > 0) {
    if (ctx.time >= t.ab[AB_HEAD_LAND]) { t.ab[AB_HEAD_LAND] = 0; headLand(t, ctx); }
    return;
  }
  if (!ctx.waveActive) { t.meter = Math.min(1, t.ab[AB_HEAD_T] / HEAD_EVERY); return; }
  t.ab[AB_HEAD_T] += dt;
  t.meter = Math.min(1, t.ab[AB_HEAD_T] / HEAD_EVERY);
  if (t.ab[AB_HEAD_T] < HEAD_EVERY - EPS) return;
  // due: boss and densest tile alternate; either falls back to the other
  const boss = findBoss(ctx);
  let x = 0, y = 0, bossId = 0;
  if (boss && t.ab[AB_HEAD_TURN] === 1) { x = boss.x; y = boss.y; bossId = boss.id; }
  else {
    const ti = ctx.claimStrike();
    if (ti >= 0) { x = (ti % COLS) + 0.5; y = Math.floor(ti / COLS) + 0.5; }
    else if (boss) { x = boss.x; y = boss.y; bossId = boss.id; }
    else return; // strike budget spent or nothing on the lane: try again next step
  }
  t.ab[AB_HEAD_T] -= HEAD_EVERY;
  if (t.ab[AB_HEAD_T] < 0 || t.ab[AB_HEAD_T] > HEAD_EVERY) t.ab[AB_HEAD_T] = 0;
  t.ab[AB_HEAD_TURN] = bossId ? 0 : 1;
  t.ab[AB_HEAD_X] = x; t.ab[AB_HEAD_Y] = y; t.ab[AB_HEAD_BOSS] = bossId;
  t.ab[AB_HEAD_LAND] = ctx.time + SKY_WARN;
  ctx.fx.ability('storm.thunder.3', x, y, x, y, SKY_FIND, t); // the cloud shadow / target marker
}

function headLand(t: SimTower, ctx: AbilityCtx): void {
  let x = t.ab[AB_HEAD_X], y = t.ab[AB_HEAD_Y];
  let e: SimEnemy | null = null;
  const bossId = t.ab[AB_HEAD_BOSS];
  if (bossId) {
    const list = ctx.enemies;
    for (let i = 0; i < list.length; i++) if (list[i].id === bossId && list[i].alive) { e = list[i]; break; }
    if (e) { x = e.x; y = e.y; }
  }
  if (!e) {
    const m = ctx.query(x, y, SKY_FIND, true, qbuf);
    let bd = Infinity;
    for (let i = 0; i < m; i++) {
      const o = qbuf[i], dx = o.x - x, dy = o.y - y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; e = o; }
    }
  }
  ctx.fx.ability('storm.thunder.3', x, SKY_TOP, x, y, 1.5 * SKY_FIND, t); // the vertical bolt
  if (!e) return;
  let mul = HEAD_DMG;
  if (hasTier(t, 'storm.thunder.2')) mul *= 1 + Math.min(REB_MAX, REB_PER * t.ab[AB_STACK_N]);
  strike(t, e, t.s.dmg * mul, e.x, SKY_TOP, ctx);
  sound(t, ctx, true);
}

// ---------------------------------------------------------------------------------------------------- Overload
function overloadStep(t: SimTower, dt: number, ctx: AbilityCtx): void {
  t.ab[AB_OV_T] += dt;
  if (t.ab[AB_OV_T] < OV_TICK - EPS) return;
  t.ab[AB_OV_T] -= OV_TICK;
  if (t.ab[AB_OV_T] < 0 || t.ab[AB_OV_T] > OV_TICK) t.ab[AB_OV_T] = 0;
  overload(t, ctx);
}

/** Every enemy in range (at most max_targets) takes an arc for `damage` x dmg, each arc jumping extra_jump more. Returns hits. */
export function overload(t: SimTower, ctx: AbilityCtx): number {
  const n = ctx.targets(t, OV_MAX, tgt);
  if (n === 0) return 0;
  const mark = ctx.beginShot(t);
  const dmg = t.s.dmg * OV_DMG;
  const jump = t.s.jump ?? 1.6;
  const reach = maxReach(jump);
  for (let i = 0; i < n; i++) tgt[i].mark = mark;
  // collect the jumps first (one query per target), then damage
  let len = 0;
  for (let i = 0; i < n; i++) {
    let cur = tgt[i];
    for (let j = 0; j < OV_JUMPS && len < MAX_HITS - n; j++) {
      const m = ctx.query(cur.x, cur.y, reach, false, qbuf);
      let best: SimEnemy | null = null, bd = Infinity;
      for (let k = 0; k < m; k++) {
        const o = qbuf[k];
        if (o.mark === mark) continue;
        const dx = o.x - cur.x, dy = o.y - cur.y, d2 = dx * dx + dy * dy;
        const r = jumpTo(o, jump, ctx.time);
        if (d2 > r * r || d2 >= bd) continue;
        bd = d2; best = o;
      }
      if (!best) break;
      best.mark = mark;
      nodes[len++] = best;
      cur = best;
    }
  }
  let hits = 0;
  for (let i = 0; i < n && ctx.canHit(); i++) { ctx.hurt(tgt[i], dmg, t, F_CRIT | F_QUIET); hits++; }
  for (let i = 0; i < len && ctx.canHit(); i++) { ctx.hurt(nodes[i], dmg, t, F_CRIT | F_QUIET); hits++; }
  ctx.fx.ability('storm.static.3', t.x, t.y, t.x, t.y, t.s.range, t); // the ring of arcs
  return hits;
}

// ---------------------------------------------------------------------------------------------------- tiers
// Arc Welder's armour_ignore can only be 0.5: the core's F_HALFARMOR halves armour and a hook has no finer control
// (HitMod has no armour field). The test checks the data still says 0.5.
const halfArmour = (_t: SimTower, _e: SimEnemy, h: HitMod): void => { h.flags |= F_HALFARMOR; };
const coldBonus = (_t: SimTower, e: SimEnemy, h: HitMod, ctx: AbilityCtx): void => {
  if (isFrozen(e, ctx.time)) h.dmg *= FROZEN_MUL;
  else if (isSlowed(e, ctx.time)) h.dmg *= SLOWED_MUL;
};
const chargeHit = (t: SimTower, e: SimEnemy, _taken: number, _crit: boolean, ctx: AbilityCtx): void => {
  if (e.alive) charge(e, CHARGE_DUR, t, ctx);
};

export const storm = defineFamily('storm', {
  // A. Fork: The tree: lightning splits and leaps across the board.
  A: [
    // Fork: the chain is a tree (strike(): split 2, cap 1 + 2 x chain, falloff per generation)
    tier('storm.fork.1', {}),
    // Leaping Arc: jump 3.0, range x1.2, one cross-row jump per shot (strike()), kills throw sparks
    tier('storm.fork.2', {
      stats: (_t, s) => { s.jump = LEAP_JUMP; s.range *= LEAP_RANGE; },
      kill: sparkKill,
    }, { listensDeaths: true }),
    // Storm Tree: first generation splits in 3, no falloff, up to 48 hits (strike())
    tier('storm.fork.3', {}),
  ],
  // B. Thunder: The beat: giant slow strikes, bosses hammered, bolts from the sky.
  B: [
    tier('storm.thunder.1', {
      stats: (_t, s) => { s.rate *= CLAP_RATE; s.dmg *= CLAP_DMG; s.chain += CLAP_CHAIN; },
      step: (t) => { t.marks |= TM_CHARGING; if (!hasTier(t, 'storm.thunder.3')) t.meter = t.charge; },
    }),
    // Rebound: spare jumps strike the main target (strike()); the stack lives in fire()
    tier('storm.thunder.2', {}),
    tier('storm.thunder.3', { step: headStep }),
  ],
  // C. Static: The hum: a constant arc that charges enemies for the whole team.
  C: [
    tier('storm.static.1', {
      stats: (_t, s) => {
        s.range *= WELD_RANGE; s.rate *= WELD_RATE; s.dmg *= WELD_DMG;
        s.chain = Math.max(WELD_MIN_CHAIN, s.chain + WELD_CHAIN);
      },
      preHit: halfArmour,
    }),
    tier('storm.static.2', { preHit: coldBonus, hit: chargeHit }),
    tier('storm.static.3', { step: overloadStep }),
  ],
}, { fire, onDeath });

