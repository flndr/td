// Combination nodes, part "support": ranks 2 and 3 of the nine pairs of Salvage or Command with a weapon.
// Owner: the support-synergy agent. The form is src/abilities/synergies.ts's (read its head first): one spec per
// node id, every number read from the node's data when a hook runs, nothing here knows the tree. This file only
// exports its specs (SPECS_SUPPORT); synergies.ts enters them in its catalogue, so synergyCoverage() counts them.
//
// What these nodes lean on
//  - Rank 1 of the same pair (synergies.ts). A few of them continue what rank 1 keeps on the module: its numbers
//    are read from the data by id, and the slots it keeps (the tally, the drip, the trap's gap, the follow-up's
//    gate) are named below as "rank 1's". tests/synergies_support.test.ts fails if either moves.
//  - A machine runs two masteries, so a module only ever carries the nodes of ONE pair: slots are reused between
//    pairs. Every node resets its slots in `picked`, and in `sold` whatever must not outlive it.
//  - Payout nodes: the rig's payout hook only counts on the weapon module (SYN_PAYOUT_WATCH); the weapon's own
//    step, shot or preHit hook acts. What cannot be used waits there, up to the node's `kept`.
//  - Command nodes that act on OTHER machines' weapons go through rally.ts: the aura marks the weapons that
//    carry its boost (BORROW_PAIR, BORROW_FAR), rallyPair.preHit / hit / far run for a marked weapon, and the
//    Command module's hook table says which of the nodes it owns (the SYN_SUPPORT bits below).
//  - Framework entry points added for them (all additive; a tower without such a node pays a null or bit test):
//      rally.ts    rallyPair (preHit, hit, far, farMul), BORROW_FAR, borrowFar()
//      storm.ts    stormChainOn() (one more chain of the running shot), stormDeaths (the death listener)
//      marksman.ts lanceCopy() (the shot fired from another place), lanceShotHeld(); a beam reaches a far target
//                  (Reel-In's flight to the edge is lanceExtend(), the weapon pairs' entry point)
//      game.ts     fire() -> fireFar() and the fallback in pickTargets (Indirect Fire), spotTargets() and
//                  SimTower.spot (Spotting Net), a pool made by ability code (SimZone.extra) is not kept
//      api.ts      SYN_SUPPORT (bits 20..27), SimTower.spot
//  - Effects for the renderer: every node calls ctx.fx.ability(<its node id>, x0, y0, x1, y1, r, module); what
//    the numbers mean is said at each call.
import { COLS, ROWS, SHELL_FLIGHT, SPLASH_SOFTCAP } from '../config';
import type { PathPoint, TargetMode, TowerId } from '../types';
import type { SoundName } from '../audio';
import { procSound } from '../audio-map';
import { TIERS } from '../data/abilities';
import { EF_IN_SHATTER } from '../data/marks';
import type { SynergyDef } from '../mastery/contract';
import { SYNERGIES } from '../mastery/data/synergies';
import {
  BEAM_CROSSING, F_AREA, F_CRIT, F_DOT, F_NOHOOK, F_PIERCE, F_QUIET, PCT_HIT_MUL, SYN_PAYOUT_WATCH, ownHit, sibling,
  type AbilityCtx, type HitMod, type SimEnemy, type SimTower, type SimZone, type SynergyImpl,
} from './api';
import { num } from './define';
import { lanceBeamLength, lanceCopy, lanceExtend, lanceShotHeld } from './marksman';
import { BORROW_FAR, BORROW_PAIR, queueFreeShot, rallyPair } from './rally';
import { POISON_LINGER, crack, expose, freeze, gild, isPoisoned, poison, shove, slow } from './statuses';
import { stormChainOn, stormDeaths, stormFreeChain } from './storm';

// ---------------------------------------------------------------------------------------------------- node flags
// TowerHooks.flags bits of this file (api.ts SYN_SUPPORT, bits 20..27): which of its nodes a module carries, for
// the code that runs for another module or another machine (the shared hit handler, a sibling node's hook).
const F_INDUCT = 1 << 20; // Command: Induction counts the hits of the weapons it boosts
const F_ZERO = 1 << 21;   // Command: Zero Hour's double damage to Frozen enemies
const F_MOP = 1 << 22;    // Command: Mop-Up
const F_GAS = 1 << 23;    // Command: Gas Mains' coated rounds
const F_GROUND = 1 << 24; // Arc: Ground Fault listens for Gilded deaths
const F_AQUA = 1 << 25;   // Chem: every Nth tailings pool is Aqua Regia
const F_REEL = 1 << 26;   // Lance: every Nth scrap slug is a harpoon
const F_GRID = 1 << 27;   // Arc: Grid Strike counts its strikes
const F_PAIR_HIT = F_INDUCT | F_MOP | F_GAS;

// ---------------------------------------------------------------------------------------------------- slots
// t.ab slots of the module named (0 at build; every node resets its own in `picked`).
const G_TA_N = 13;       // Gun: rank 1's (Running Tally): the tally
const G_BELT = 16;       // Scrap Belt: seconds of scrap rounds loaded
const G_FT_NEXT = 17;    // Full Tally: earliest time of the next cash-in
const G_FT_UNTIL = 18;   // Full Tally: game time its fire rate bonus ends (0 = none)
const G_FT_DUE = 19;     // Full Tally: 1 = a cash-in waits for the gun's next step
const G_BELT_FX = 20;    // Scrap Belt: next time its effect may show
const A_GF_TOK = 13;     // Arc: Ground Fault: spark tokens
const A_GF_AT = 14;      //   time of the last refill
const A_LS_N = 15;       // Lodestrike: payouts counted
const A_LS_DUE = 16;     // Lodestrike: bolts kept
const A_LS_AT = 17;      // Lodestrike: earliest time of the next look for gold (-1 = after its Arc's next strike)
const A_IN_N = 13;       // Arc: Induction: hits counted (0..every_hits)
const A_IN_NEXT = 14;    // Induction: earliest time of the next free strike
const A_GS_N = 15;       // Grid Strike: strikes counted
const P_DRIP = 21;       // Chem: rank 1's (Leaching): gold dripped and not yet paid
const P_TL_KEPT = 16;    // Tailings: pours kept
const P_TL_FRESH = 17;   // Tailings: 1 = a payout came while enemies were out (its pool replaces the old at once)
const P_TL_N = 18;       // Aqua Regia: tailings pools counted
const L_SLUGS = 11;      // Lance: Scrap Slug: slugs waiting
const L_SL_MARK = 12;    // Scrap Slug: shot mark of the last shot it looked at
const L_SL_ON = 13;      // Scrap Slug: 1 while the shot in progress (or held) fires a slug
const L_SL_USED = 14;    // Reel-In: slugs fired since the last harpoon
const L_HARP = 15;       // Reel-In: 1 = the slug of the shot in progress is a harpoon, 2 = it has flown on
const L_RI_AT = 16;      // Reel-In: game time the harpoon comes back (0 = none)
const L_RI_X = 17;       // Reel-In: the far end of its line, x
const L_RI_Y = 18;       //   y
const L_FB_N = 11;       // Lance: Full Battery: shots counted
const L_FB_MARK = 12;    // Full Battery: shot mark of the last shot it looked at
const C_ZH_NEXT = 16;    // Cryo: Zero Hour: earliest time of the next one
const C_TRAP_NEXT = 23;  // Cryo: rank 1's (Sprung Trap): earliest time of the next trap
const R_FU_NEXT = 13;    // Command: rank 1's (Follow-Up): earliest time of the next follow-up shell
const R_FU_LAND = 14;    // Command: rank 1's (Follow-Up): game time its last follow-up shell lands
const R_ZH_UNTIL = 15;   // Command: Zero Hour: its cluster hits Frozen enemies harder until this game time
const R_MOP_FX = 16;     // Command: Mop-Up: next time its effect may show
const M_TOT_N = 20;      // Mortar: Time on Target: shots counted
const M_TOT_LAND = 21;   // Time on Target: game time its extra shells land (0 = none in flight)

// ---------------------------------------------------------------------------------------------------- engine constants
// (not balance: the numbers of every node are in its data)
const TICK = 0.25;            // zones tick 4 times a second (the core's zoneStep)
const ZONE_HOLD = TICK + 0.1; // a status set by a zone tick lasts until just after the next one
const STEP = 1 / 60;          // one simulation step
const GILD_HOLD = 0.5;        // a claimed kill is Gilded for this long: only the gold of that kill reads it
const RATE_CAP = 2;           // the usual cap on a boost's fire-rate part: +200% (rally.ts)
const RETRY = 0.25;           // something that found nothing to act on looks again this much later
const FX_GAP = 0.25;          // effects that could show many times a step: at most this often per module
const EPS = 1e-9;
const BUCKET = 0.2;           // Ground Fault: its token bucket holds this many seconds of sparks
const LODE_WAIT = 1;          // Lodestrike: a kept bolt is thrown this long after its Arc next strikes (rule text)
const LINKS = 8;              // most machines of a Command's reach looked at
const SPOTS = 48;             // Indirect Fire: enemies a lance keeps spotted (the hits of one shot at most)
const CATCH = 512;            // Zero Hour: most enemies of one pulse round remembered
const SPARKED = -3;           // Ground Fault: e.mark of a death it has looked at, or that one of its sparks made
const GAS_D = -7;             // Gas Mains: z.d of its clouds (tells them from the Chem's own Miasma)
const FAR_K = 64;             // Indirect Fire: most targets one pick hands out
const MAX_FLIGHT = 1;         // Time on Target: a shell that flies longer (Skyfall) does not set the landing time
const PT: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };
const PROC: SoundName = procSound(false), PROC_BIG: SoundName = procSound(true);
const CLAP = TIERS['storm.thunder.1'];
const MIASMA = TIERS['plague.corrosion.4'];
const BRITTLE = TIERS['snare.brittle.1'], ANCHOR = TIERS['snare.brittle.4'], UNDERTOW = TIERS['snare.tide.1'], LONG_THROW = TIERS['snare.tide.2'];
const BR_EXPOSED = num('snare.brittle.1', 'exposed'), AN_BOSS = num('snare.brittle.4', 'boss_slow_share'), UT_PUSH = num('snare.tide.1', 'push');
const LT_FIELD = num('snare.tide.2', 'field_mul') / num('snare.tide.2', 'reach_mul'); // the thrown field's share of the reach
const SH_MUL = num('snare.frost.3', 'damage_mul'); // Shatter's own double on Frozen enemies in its field (the core applies it)

// rank 1 of the pairs this file continues (their numbers, by id)
const TALLY_ID = 'syn:treasury+shooter:1', LEACH_ID = 'syn:treasury+plague:1', CLEAN_ID = 'syn:treasury+marksman:1';
const TRAP_ID = 'syn:rally+snare:1', FOLLOW_ID = 'syn:rally+bombard:1';
type Nums = Readonly<Record<string, number>>;
/** The numbers of another node of the data if it has all of `keys`, else null (the node that asks stays off). */
function nums(id: string, keys: readonly string[]): Nums | null {
  const d = SYNERGIES.find((x) => x.id === id);
  if (!d) return null;
  for (const k of keys) if (!Number.isFinite(d.numbers[k])) return null;
  return d.numbers;
}

// ---------------------------------------------------------------------------------------------------- scratch
const QB: SimEnemy[] = [];                                  // queries of step and shot hooks
const QA: SimEnemy[] = [];                                  // queries made while QB may be in use
const BOLT: number[] = [0, 0, 0, 0];                        // one arc for fx.bolt
const LINK = { n: 0, x: new Float64Array(LINKS), y: new Float64Array(LINKS), d: new Float64Array(LINKS) }; // machines in reach
const BX = new Float64Array(LINKS), BY = new Float64Array(LINKS); // Full Battery: the machines of the volley in progress
const FK = new Float64Array(FAR_K);                         // Indirect Fire: sort keys of the pick in progress
const SEEN = new Uint8Array(COLS * ROWS);                   // Spotting Net: tiles listed (cleared after use)
const TILES = new Int32Array(COLS * ROWS);                  // Spotting Net: the list being built
const CAUGHT = { t: null as SimTower | null, mark: -1, n: 0, w: 0, e: new Array<SimEnemy>(CATCH) }; // Zero Hour: the pulse round in progress
let lode: SimTower | null = null;      // the Arc whose Lodestrike is striking right now
let reeling: SimTower | null = null;   // the Lance whose harpoon is coming back right now
let inducing = false;                  // a free strike (Induction, a lone Grid Strike) is striking: its hits are not counted
let inBattery = false;                 // Full Battery's lances are firing
let fbT: SimTower | null = null, fbAim: SimEnemy | null = null; // Full Battery: the lance whose aim is hidden, and the aim
// numbers of nodes that code outside their own hooks reads (set when the node is built; null = not built)
let IND: Nums | null = null, MOP: Nums | null = null, GAS: Nums | null = null, ZERO: Nums | null = null;
let AQUA: Nums | null = null, REEL: Nums | null = null;
let MOP_ID = '', AQUA_ID = '';
/** Grid Strike's count of one strike of the Arc that started on `main` (set while Grid Strike is built). */
let gridCount: ((arc: SimTower, main: SimEnemy | null, ctx: AbilityCtx) => void) | null = null;

// ---------------------------------------------------------------------------------------------------- per-game state
interface Tail { z: SimZone | null; born: number; gold: boolean }
interface Spots { e: (SimEnemy | null)[]; until: Float64Array }
interface SupState {
  tails: Map<number, Tail>;      // Tailings: the one pool of a Chem module (by tower id)
  gas: Map<number, SimZone[]>;   // Gas Mains: the clouds of a Chem module
  spots: Map<number, Spots>;     // Indirect Fire: what a Lance module has spotted
}
const SUP_KEY = 'synergy.support' as unknown as TowerId; // one more key beside the families' own states
const st = (ctx: AbilityCtx): SupState => ctx.famState(SUP_KEY, (): SupState => ({ tails: new Map(), gas: new Map(), spots: new Map() }));

// ---------------------------------------------------------------------------------------------------- helpers
const dot = (ctx: AbilityCtx): boolean => (ctx.hitFlags & F_DOT) !== 0;
const weapon = (X: SimTower): boolean => X.type !== 'rally' && X.type !== 'treasury';
const enemiesOut = (ctx: AbilityCtx): boolean => ctx.waveActive || ctx.enemies.length > 0;
/** The alive enemy nearest (x, y) within r that is not `not` and that the running shot has not marked (QA is the
 *  buffer; mark -1 = any), or null. */
function nearest(x: number, y: number, r: number, not: SimEnemy | null, mark: number, ctx: AbilityCtx): SimEnemy | null {
  const n = ctx.query(x, y, r, false, QA);
  let best: SimEnemy | null = null, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const o = QA[i];
    if (o === not || o.mark === mark) continue;
    const dx = o.x - x, dy = o.y - y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = o; }
  }
  return best;
}
function bolt(x0: number, y0: number, x1: number, y1: number, color: string, ctx: AbilityCtx): void {
  BOLT[0] = x0; BOLT[1] = y0; BOLT[2] = x1; BOLT[3] = y1;
  ctx.fx.bolt(BOLT, color);
}
/** The Arc's normal damage: its strike without Thunderclap's damage multiplier (as a free chain deals it). */
function normalArc(arc: SimTower): number {
  const c = (CLAP.numbers as unknown as Record<string, number>).damage_mul;
  return arc.paths[CLAP.path] >= CLAP.tier && c > 0 ? arc.s.dmg / c : arc.s.dmg;
}
/** Distance from (x, y) along the unit vector (ux, uy) to the board edge. */
function edgeDist(x: number, y: number, ux: number, uy: number): number {
  const tx = ux > 1e-9 ? (COLS - x) / ux : ux < -1e-9 ? -x / ux : Infinity;
  const ty = uy > 1e-9 ? (ROWS - y) / uy : uy < -1e-9 ? -y / uy : Infinity;
  const d = tx < ty ? tx : ty;
  return d > 0 ? d : 0;
}
/** n free shots from every weapon that carries cmd's boost, through the Command family's free-shot queue (the
 *  Sync Fire rule: 20 a step over the board). */
function volley(cmd: SimTower, n: number, ctx: AbilityCtx): void {
  const towers = ctx.towers, id = cmd.id;
  for (let i = 0; i < towers.length; i++) {
    const X = towers[i];
    if (X.boostSrc !== id || !weapon(X)) continue;
    for (let k = 0; k < n; k++) queueFreeShot(X, ctx);
  }
}
/** The other machines inside cmd's reach into LINK (one entry per machine, the nearest `max` of them, nearest first). */
function machinesInReach(cmd: SimTower, max: number, ctx: AbilityCtx): number {
  const towers = ctx.towers, r2 = cmd.s.range * cmd.s.range + 1e-6, own = cmd.host;
  if (max > LINKS) max = LINKS;
  let n = 0;
  if (max > 0) for (let i = 0; i < towers.length; i++) {
    const X = towers[i], h = X.host;
    if (!h || h === own || h.main !== X) continue; // one entry per machine: its main module
    const dx = X.x - cmd.x, dy = X.y - cmd.y, d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    let j: number;
    if (n < max) j = n++; else if (d2 >= LINK.d[max - 1]) continue; else j = max - 1;
    while (j > 0 && LINK.d[j - 1] > d2) { LINK.x[j] = LINK.x[j - 1]; LINK.y[j] = LINK.y[j - 1]; LINK.d[j] = LINK.d[j - 1]; j--; }
    LINK.x[j] = X.x; LINK.y[j] = X.y; LINK.d[j] = d2;
  }
  LINK.n = n;
  return n;
}
/** recompute (an aura hook of a Command node): the weapons that carry its boost carry the pair mark, so their
 *  hits reach rallyPair.preHit / hit. */
function markBoosted(R: SimTower, ctx: AbilityCtx): void {
  const towers = ctx.towers, id = R.id;
  for (let i = 0; i < towers.length; i++) { const X = towers[i]; if (X.boostSrc === id && weapon(X)) X.borrow |= BORROW_PAIR; }
}

// ====================================================================================================
// The hits of the weapons a Command boosts (rally.ts borrowPreHit / borrowHit, for a weapon with BORROW_PAIR)
// ====================================================================================================

/** After a hit of X: what the nodes of the Command whose boost X carries do with it. Gas Mains first (its poison
 *  is there for Mop-Up, and for Accelerant, which rally.ts runs after this), then Induction's count, then Mop-Up. */
function pairHit(X: SimTower, e: SimEnemy, _taken: number, ctx: AbilityCtx): void {
  const cmd = ctx.towerById(X.boostSrc);
  if (!cmd) return;
  const f = cmd.hk.flags;
  if (!(f & F_PAIR_HIT)) return;
  if (f & F_GAS && GAS && e.hp > 0) {
    // coated rounds: the Chem's own poison (it takes the credit, and what rides on its poison rides on this)
    const chem = sibling(cmd, 'plague');
    if (chem && chem !== X) poison(e, chem.s.dmg * GAS.hit_share, GAS.hit_time, chem, ctx);
  }
  if (f & F_INDUCT && IND && !inducing && X.type !== 'plague') { // (a Chem's hits are its pools' ticks: damage over time)
    const arc = sibling(cmd, 'storm');
    if (arc && arc.ab[A_IN_N] < IND.every_hits) arc.ab[A_IN_N]++; // (the count waits at every_hits)
  }
  if (f & F_MOP && MOP && mop(X, e, MOP, false, ctx) && ctx.time >= cmd.ab[R_MOP_FX]) {
    cmd.ab[R_MOP_FX] = ctx.time + FX_GAP;
    ctx.fx.ability(MOP_ID, e.x, e.y, X.x, X.y, e.r, X);
  }
}
/** Before a hit of X (Zero Hour): while it runs, the weapons its Command boosts hit Frozen enemies harder. */
function pairPreHit(X: SimTower, e: SimEnemy, h: HitMod, ctx: AbilityCtx): void {
  const N = ZERO;
  if (!N) return;
  const cmd = ctx.towerById(X.boostSrc);
  if (!cmd || !(cmd.hk.flags & F_ZERO)) return;
  const time = ctx.time;
  if (!(time < cmd.ab[R_ZH_UNTIL]) || !(time < e.frozenUntil)) return;
  // Shatter's own double (the core applies it to a Frozen enemy in a Shatter field) does not multiply with this
  // one: the stronger of the two counts
  let m = N.frozen_mul;
  if (e.eflags & EF_IN_SHATTER && SH_MUL > 1) m = m > SH_MUL ? m / SH_MUL : 1;
  h.dmg *= m;
}
/** Mop-Up: a Poisoned enemy with less than health_below of its health left dies of this hit of X; the kill is
 *  X's. Never a boss, and (as the Culling perk's execute, a percent-of-health effect) never an enemy with more
 *  health left than PCT_HIT_MUL of X's own hits. `tick`: the hit is a poison tick. Returns true if it died. */
function mop(X: SimTower, e: SimEnemy, N: Nums, tick: boolean, ctx: AbilityCtx): boolean {
  if (!(e.hp > 0) || !e.alive || e.boss || !(e.hp < e.maxHp * N.health_below) || !isPoisoned(e, ctx.time)) return false;
  if (e.hp > PCT_HIT_MUL * ownHit(X)) return false;
  if (tick) ctx.hurt(e, (e.hp + e.shield) * 4 + 1, X, F_PIERCE | F_NOHOOK | F_QUIET | F_DOT);
  else if (ctx.canHit()) ctx.hurt(e, (e.hp + e.shield) * 4 + 1, X, F_PIERCE | F_NOHOOK | F_QUIET);
  return !e.alive;
}

// ====================================================================================================
// Salvage + Gun (treasury + shooter)
// ====================================================================================================

/** The tally wheel on the gun's ring, unless a tier's own counter is shown there (as Running Tally shows it). */
function showTally(t: SimTower, n: number, max: number): void {
  if (t.paths[0] < 5 && t.paths[2] < 5) { t.pips = n; t.pipsMax = max; }
}

/** Scrap Belt: every payout loads seconds of scrap rounds; while the belt holds any, the gun's damage is the
 *  scrap rounds' (its stats: the sheet shows it) and its kills raise the tally faster. The belt runs down only
 *  while the gun fires. */
function scrapBelt(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, T = nums(TALLY_ID, ['max_steps']);
  if (!T) return [];
  return [{
    id: d.id, on: 'treasury', flags: SYN_PAYOUT_WATCH, hooks: {
      payout: (t, amount, ctx) => {
        const gun = sibling(t, 'shooter');
        if (gun) {
          const had = gun.ab[G_BELT], v = had + N.seconds;
          gun.ab[G_BELT] = v < N.max_loaded ? v : N.max_loaded;
          if (!(had > 0)) ctx.markDirty(); // the belt runs: the gun's damage is recomputed at the end of this step
          ctx.fx.ability(d.id, t.x, t.y, gun.x, gun.y, gun.ab[G_BELT], gun);
        }
        return amount;
      },
    },
  }, {
    id: d.id, on: 'shooter', hooks: {
      stats: (t, s) => { if (t.ab[G_BELT] > 0) s.dmg *= 1 + N.damage_bonus; },
      // a kill while the belt runs (Running Tally has just counted it as one step): tally_steps in all
      claim: (t, _e, killer) => {
        if (killer !== t || !(t.ab[G_BELT] > 0)) return;
        let n = t.ab[G_TA_N] + N.tally_steps - 1;
        if (n > T.max_steps) n = T.max_steps;
        t.ab[G_TA_N] = n;
        showTally(t, n, T.max_steps);
      },
      // every shot (free ones too) uses up its time of the belt; run dry, the gun fires plain rounds again
      shot: (t, _free, ctx) => {
        const ab = t.ab, b = ab[G_BELT];
        if (!(b > 0)) return;
        const rate = t.s.rate * t.dynRate * (t.dynRateIn ?? 1);
        const v = rate > 0 ? b - 1 / rate : 0;
        if (v > EPS) ab[G_BELT] = v; else { ab[G_BELT] = 0; ctx.markDirty(); }
        if (ctx.time >= ab[G_BELT_FX]) {
          ab[G_BELT_FX] = ctx.time + FX_GAP;
          const e = t.aim;
          ctx.fx.ability(d.id, t.x, t.y, e ? e.x : t.x, e ? e.y : t.y, ab[G_BELT], t);
        }
      },
      // (the purchase's recompute ran before this: a slot another pair's node left behind is cleared for the next)
      picked: (t, ctx) => { if (t.ab[G_BELT] !== 0) { t.ab[G_BELT] = 0; ctx.markDirty(); } t.ab[G_BELT_FX] = 0; },
      sold: (t) => { t.ab[G_BELT] = 0; },
    },
  }];
}

/** Full Tally: a full tally cashes in: one payout of the rig at once, a while of faster fire, and the tally
 *  starts again from `restart`. */
function fullTally(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, T = nums(TALLY_ID, ['max_steps']);
  if (!T) return [];
  return [{
    id: d.id, on: 'shooter', hooks: {
      // while it runs the gun's own fire rate is rate_mul, inside the +200% cap on boosted fire rate: with the
      // boost it carries (as the last recompute left it) it is never more than x3 in all
      stats: (t, s, ctx) => {
        if (!(ctx.time < t.ab[G_FT_UNTIL])) return;
        const room = (1 + RATE_CAP) / (1 + t.br);
        const m = N.rate_mul < room ? N.rate_mul : room;
        if (m > 1) s.rate *= m;
      },
      // the kill that fills the tally (Running Tally and Scrap Belt have counted it): the cash-in is due, the
      // tally restarts. A kill hook may not pay: the payout is the gun's next step
      claim: (t, _e, killer, ctx) => {
        const ab = t.ab;
        if (killer !== t || ab[G_TA_N] < N.at || ctx.time < ab[G_FT_NEXT]) return;
        ab[G_FT_NEXT] = ctx.time + N.min_gap;
        ab[G_FT_DUE] = 1;
        ab[G_TA_N] = N.restart;
        showTally(t, N.restart, T.max_steps);
      },
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        // over: the fire rate goes back to what it was (the stats are recomputed at the end of this step)
        if (ab[G_FT_UNTIL] > 0 && ctx.time >= ab[G_FT_UNTIL]) { ab[G_FT_UNTIL] = 0; ctx.markDirty(); }
        if (ab[G_FT_DUE] !== 1) return;
        ab[G_FT_DUE] = 0;
        const rig = sibling(t, 'treasury');
        if (!rig) return;
        ab[G_FT_UNTIL] = ctx.time + N.duration;
        ctx.markDirty();
        ctx.payout(rig, rig.s.income); // with everything its payouts do (the Scrap Belt is loaded again)
        ctx.fx.ability(d.id, t.x, t.y, rig.x, rig.y, N.duration, t);
        ctx.towerSound(t, PROC_BIG);
      },
      picked: (t, ctx) => { if (t.ab[G_FT_UNTIL] !== 0) { t.ab[G_FT_UNTIL] = 0; ctx.markDirty(); } t.ab[G_FT_NEXT] = 0; t.ab[G_FT_DUE] = 0; },
      sold: (t) => { t.ab[G_FT_UNTIL] = 0; t.ab[G_FT_DUE] = 0; },
    },
  }];
}

// ====================================================================================================
// Salvage + Arc (treasury + storm)
// ====================================================================================================

/** Ground Fault: a Gilded enemy that dies in the Arc's range throws a spark into the nearest enemy and gilds it. */
function groundFault(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  // the death listener of the Arc family (storm.ts): every queued death while an Arc listens
  stormDeaths.each = (e, _killer, ctx) => {
    if (e.alive || e.mark === SPARKED || !(ctx.time < e.gildedUntil)) return;
    const towers = ctx.towers, time = ctx.time;
    for (let i = 0; i < towers.length; i++) {
      const arc = towers[i];
      if (arc.type !== 'storm' || !(arc.hk.flags & F_GROUND)) continue;
      const dx = e.x - arc.x, dy = e.y - arc.y;
      if (dx * dx + dy * dy > arc.s.range * arc.s.range) continue;
      e.mark = SPARKED; // one look per death (a death can be queued twice)
      // at most max_per_s sparks a second (a token bucket)
      const ab = arc.ab, cap = Math.max(1, N.max_per_s * BUCKET);
      let tok = ab[A_GF_TOK] + (time - ab[A_GF_AT]) * N.max_per_s;
      if (!(tok < cap)) tok = cap;
      ab[A_GF_AT] = time;
      const o = tok >= 1 ? nearest(e.x, e.y, N.reach, e, -1, ctx) : null;
      if (!o) { ab[A_GF_TOK] = tok; continue; }
      ab[A_GF_TOK] = tok - 1;
      ctx.beginShot(arc);
      const x = o.x, y = o.y;
      ctx.hurt(o, normalArc(arc) * N.damage, arc, F_NOHOOK | F_QUIET);
      if (o.alive) gild(o, N.gilded, N.duration, ctx); else o.mark = SPARKED; // a kill made by a spark throws no spark
      bolt(e.x, e.y, x, y, arc.def.color, ctx);
      ctx.fx.ability(d.id, e.x, e.y, x, y, 0, arc);
    }
  };
  return [{
    id: d.id, on: 'storm', flags: F_GROUND, listensDeaths: true, hooks: {
      picked: (t, ctx) => { t.ab[A_GF_TOK] = Math.max(1, N.max_per_s * BUCKET); t.ab[A_GF_AT] = ctx.time; }, // (a full bucket)
    },
  }];
}

/** Lodestrike: on every Nth payout one bolt of the Arc strikes every Gilded enemy on the board; its kills pay more. */
function lodestrike(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'treasury', flags: SYN_PAYOUT_WATCH, hooks: {
      payout: (t, amount) => {
        const arc = sibling(t, 'storm');
        if (!arc) return amount;
        const ab = arc.ab, c = ab[A_LS_N] + 1;
        if (c < N.every_payouts) { ab[A_LS_N] = c; return amount; }
        ab[A_LS_N] = 0;
        if (ab[A_LS_DUE] < N.kept) ab[A_LS_DUE]++;
        if (ab[A_LS_AT] < 0) ab[A_LS_AT] = 0; // a new bolt looks for gold at once
        return amount;
      },
    },
  }, {
    id: d.id, on: 'storm', hooks: {
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        if (!(ab[A_LS_DUE] > 0)) return;
        const at = ab[A_LS_AT], time = ctx.time;
        if (at < 0 || time < at) return;
        // one pass over the board: every Gilded enemy, max_hits at most, at the Arc's normal damage, no jumps
        const list = ctx.enemies, dmg = normalArc(t) * N.damage, color = t.def.color;
        let hits = 0;
        lode = t;
        for (let i = 0; i < list.length && hits < N.max_hits; i++) {
          const e = list[i];
          if (!e.alive || !(time < e.gildedUntil)) continue;
          if (hits === 0) ctx.beginShot(t);
          if (!ctx.canHit()) break;
          const x = e.x, y = e.y;
          ctx.hurt(e, dmg, t, F_CRIT | (hits < 4 ? 0 : F_QUIET));
          bolt(t.x, t.y, x, y, color, ctx);
          hits++;
        }
        lode = null;
        if (hits === 0) { ab[A_LS_AT] = -1; return; } // no gold on the board: kept until its Arc has struck again
        ab[A_LS_DUE]--;
        ab[A_LS_AT] = time + LODE_WAIT;
        ctx.fx.ability(d.id, t.x, t.y, t.x, t.y, hits, t);
        ctx.towerSound(t, PROC_BIG);
      },
      shot: (t, _free, ctx) => { if (t.ab[A_LS_DUE] > 0 && t.ab[A_LS_AT] < 0) t.ab[A_LS_AT] = ctx.time + LODE_WAIT; },
      // what the bolt kills pays more (before the kill's gold is counted)
      claim: (t, e, killer, ctx) => { if (lode === t && killer === t) gild(e, e.boss ? N.boss_gilded : N.gilded, GILD_HOLD, ctx); },
      picked: (t) => { t.ab[A_LS_N] = 0; t.ab[A_LS_DUE] = 0; t.ab[A_LS_AT] = 0; },
      sold: (t) => { t.ab[A_LS_DUE] = 0; },
    },
  }];
}

// ====================================================================================================
// Salvage + Chem (treasury + plague)
// ====================================================================================================

function tailOf(S: SupState, t: SimTower): Tail {
  let T = S.tails.get(t.id);
  if (!T) { T = { z: null, born: -1, gold: false }; S.tails.set(t.id, T); }
  return T;
}
/** T's pool is still t's tailings pool on the board (the core has not dried it, and nobody took it over). */
const tailLive = (T: Tail, t: SimTower, time: number): boolean => {
  const z = T.z;
  return z !== null && z.src === t && z.born === T.born && z.kind === 'pool' && time < z.until;
};

/** Tailings: every payout tips a wide pool of the Chem's poison onto the lane point nearest the machine; one
 *  per machine, outside the pool cap. With Aqua Regia every Nth of them is the golden pool. */
function tailings(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const pour = (t: SimTower, ctx: AbilityCtx): void => {
    const T = tailOf(st(ctx), t), ab = t.ab, time = ctx.time;
    const A = t.hk.flags & F_AQUA ? AQUA : null;
    let gold = false;
    if (A) { const n = ab[P_TL_N] + 1; gold = n >= A.every_payouts; ab[P_TL_N] = gold ? 0 : n; }
    const p = ctx.path.at(ctx.nearestLane(t.x, t.y), 0, PT);
    const r = t.s.radius * (A && gold ? A.radius_mul : N.radius_mul);
    // the machine's one tailings pool: the old one is poured over, a dried one is made anew. It is a pool of the
    // Chem in every way (kind 'pool', its poison at full strength), outside the pool cap (extra)
    let z = T.z;
    if (z === null || !tailLive(T, t, time)) { z = ctx.zone(t, 'cloud'); z.kind = 'pool'; z.extra = true; T.z = z; }
    z.x = p.x; z.y = p.y; z.x1 = p.x; z.y1 = p.y; z.r = r; z.r0 = r;
    z.born = time; z.until = time + (A && gold ? A.duration : N.duration);
    z.src = t; z.dps = t.s.dmg; z.base = t.s.dmg; z.tick = 0; z.d = -1; z.follow = null; z.inside = 0; z.fam = 'plague';
    T.born = time; T.gold = gold;
    ctx.fx.ability(gold ? AQUA_ID : d.id, t.x, t.y, p.x, p.y, r, t);
    ctx.towerSound(t, gold ? PROC_BIG : PROC);
  };
  return [{
    id: d.id, on: 'treasury', flags: SYN_PAYOUT_WATCH, hooks: {
      payout: (t, amount, ctx) => {
        const chem = sibling(t, 'plague');
        if (chem) {
          if (chem.ab[P_TL_KEPT] < N.kept) chem.ab[P_TL_KEPT]++;
          if (enemiesOut(ctx)) chem.ab[P_TL_FRESH] = 1;
        }
        return amount;
      },
    },
  }, {
    id: d.id, on: 'plague', hooks: {
      // a payout while enemies are out is poured at once (over the old pool); kept ones are poured one after
      // another: the next when the pool is about to dry
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        if (!(ab[P_TL_KEPT] > 0) || !enemiesOut(ctx)) return;
        if (ab[P_TL_FRESH] !== 1) {
          const T = st(ctx).tails.get(t.id);
          if (T && tailLive(T, t, ctx.time) && (T.z as SimZone).until - ctx.time > 1.5 * STEP) return;
        }
        ab[P_TL_FRESH] = 0;
        ab[P_TL_KEPT]--;
        pour(t, ctx);
      },
      picked: (t) => { t.ab[P_TL_KEPT] = 0; t.ab[P_TL_FRESH] = 0; t.ab[P_TL_N] = 0; },
      sold: (t, ctx) => {
        const S = st(ctx), T = S.tails.get(t.id);
        if (T && tailLive(T, t, ctx.time)) ctx.removeZone(T.z as SimZone);
        S.tails.delete(t.id);
        t.ab[P_TL_KEPT] = 0; t.ab[P_TL_FRESH] = 0;
      },
    },
  }];
}

/** Aqua Regia: every Nth tailings pool is golden (tailings() pours it): enemies in it drip faster, lose their
 *  armour and are Gilded. */
function aquaRegia(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, L = nums(LEACH_ID, ['per_second', 'max_share', 'boss_max_share']);
  if (!L) return [];
  AQUA = N; AQUA_ID = d.id;
  return [{
    id: d.id, on: 'plague', flags: F_AQUA, hooks: {
      zoneTick: (t, z, hits, n, ctx) => {
        if (n === 0 || !z.extra || z.kind !== 'pool') return;
        const T = st(ctx).tails.get(t.id);
        if (!T || T.z !== z || !T.gold || T.born !== z.born) return;
        // Leaching's drip (one share of per_second a step from its poison ticks) drip_mul times as fast: the rest
        // is added here, a tick's worth at a time, inside the enemy's lifetime limit and its x4
        const more = L.per_second * (N.drip_mul - 1) * TICK, gm = ctx.mods.gold;
        for (let k = 0; k < n; k++) {
          const e = hits[k];
          if (!e.alive) continue;
          crack(e, N.cracked, ZONE_HOLD, ctx);
          gild(e, e.boss ? N.boss_gilded : N.gilded, TICK + N.linger, ctx);
          const had = e.leached ?? 0;
          let add = (e.boss ? L.boss_max_share : L.max_share) - had;
          if (!(add > 0)) continue;
          if (add > more) add = more;
          e.leached = had + add;
          e.shakePaid += add;
          t.ab[P_DRIP] += add * e.gold * gm; // (paid with Leaching's drip, once a second)
        }
      },
      picked: (t) => { t.ab[P_TL_N] = 0; },
    },
  }];
}

// ====================================================================================================
// Salvage + Lance (treasury + marksman)
// ====================================================================================================

/** Scrap Slug: every payout casts a slug; the lance's next shot fires it: its beams hit harder and every kill
 *  of that shot is a Clean Kill. With Reel-In every Nth slug is a harpoon (reelIn() below). */
function scrapSlug(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, CK = nums(CLEAN_ID, ['gold_bonus']);
  if (!CK) return [];
  const show = (t: SimTower): void => { t.pips = t.ab[L_SLUGS]; t.pipsMax = N.kept; };
  return [{
    id: d.id, on: 'treasury', flags: SYN_PAYOUT_WATCH, hooks: {
      payout: (t, amount) => {
        const lance = sibling(t, 'marksman');
        if (lance && lance.ab[L_SLUGS] < N.kept) { lance.ab[L_SLUGS]++; show(lance); }
        return amount;
      },
    },
  }, {
    id: d.id, on: 'marksman', hooks: {
      preHit: (t, e, h, ctx) => {
        if (!(h.flags & F_AREA) || h.flags & F_DOT) return; // the beams of a shot (not a Kill Shot, not the way back)
        const ab = t.ab;
        if (ab[L_SL_MARK] !== ctx.shotMark && !lanceShotHeld(t)) {
          // the first beam hit of a new shot (the later beams of a held Sweep are still the shot that began it):
          // it fires a slug if one waits. One slug per shot
          ab[L_SL_MARK] = ctx.shotMark;
          ab[L_HARP] = 0;
          if (ab[L_SLUGS] > 0) {
            ab[L_SLUGS]--;
            ab[L_SL_ON] = 1;
            show(t);
            const R = t.hk.flags & F_REEL ? REEL : null;
            if (R) { const used = ab[L_SL_USED] + 1; if (used >= R.every_slugs) { ab[L_SL_USED] = 0; ab[L_HARP] = 1; } else ab[L_SL_USED] = used; }
            ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, ab[L_HARP], t);
          } else ab[L_SL_ON] = 0;
        }
        if (ab[L_SL_ON] === 1) h.dmg *= N.damage_mul;
      },
      // every kill a slug shot's beams make is clean, whatever health the enemy had (a boss never is)
      hit: (t, e, _taken, _crit, ctx) => {
        if (t.ab[L_SL_ON] !== 1 || e.hp > 0 || e.boss || !(ctx.hitFlags & F_AREA) || dot(ctx)) return;
        gild(e, CK.gold_bonus, GILD_HOLD, ctx);
      },
      built: (t) => { t.ab[L_SL_MARK] = -1; }, // shot marks start again in a restored game
      picked: (t) => { t.ab[L_SLUGS] = 0; t.ab[L_SL_MARK] = -1; t.ab[L_SL_ON] = 0; t.ab[L_SL_USED] = 0; t.ab[L_HARP] = 0; show(t); },
      sold: (t) => { t.ab[L_SLUGS] = 0; t.ab[L_SL_ON] = 0; t.ab[L_HARP] = 0; t.pips = 0; t.pipsMax = 0; },
    },
  }];
}

/** Reel-In: every Nth slug is a harpoon: its shot flies on to the edge of the board, and a moment later it is
 *  winched back along the same line and hits everything on it once more. Its kills pay more. */
function reelIn(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, SL = nums('syn:treasury+marksman:2', ['damage_mul']);
  if (!SL) return [];
  REEL = N;
  return [{
    id: d.id, on: 'marksman', flags: F_REEL, hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        const f = ctx.hitFlags;
        if (f & F_DOT) return;
        // what its beams hit is marked for the shot (a lance without tiers does not mark its hits itself): the
        // flight on to the edge passes them over
        if (f & F_AREA) e.mark = ctx.shotMark;
        // a harpoon's kills, out and back, are clean and pay gold_bonus
        if (e.hp <= 0 && !e.boss && (reeling === t || (f & F_AREA && t.ab[L_HARP] === 1 && t.ab[L_SL_ON] === 1))) gild(e, N.gold_bonus, GILD_HOLD, ctx);
      },
      shot: (t, _free, ctx) => {
        const ab = t.ab, e = t.aim;
        if (ab[L_HARP] !== 1 || ab[L_SL_MARK] !== ctx.shotMark || !e) return;
        let ux = e.x - t.x, uy = e.y - t.y;
        const dist = Math.hypot(ux, uy);
        if (!(dist > 1e-6)) { ab[L_HARP] = 2; return; }
        ux /= dist; uy /= dist;
        // the shot flies on: one more segment of it from where its beam ended to the edge (the lance's own hits
        // at the slug's damage; enemies the shot has hit are passed over)
        const edge = edgeDist(t.x, t.y, ux, uy);
        let L0 = t.hk.fire ? lanceBeamLength(t, ux, uy, dist) : t.s.range;
        if (L0 < dist) L0 = dist;
        if (edge - L0 > 0.01) lanceExtend(t, t.x + ux * L0, t.y + uy * L0, ux, uy, edge - L0, 1, ctx);
        ab[L_HARP] = 2; // flown: it comes back once
        ab[L_RI_AT] = ctx.time + N.return_delay;
        ab[L_RI_X] = t.x + ux * edge; ab[L_RI_Y] = t.y + uy * edge;
        ctx.fx.ability(d.id, t.x, t.y, ab[L_RI_X], ab[L_RI_Y], 0, t);
      },
      // the way back: everything on the main line once more at full slug damage. Its own shot of 48 hits, the
      // lance's own hits (its on-hit abilities), no counter, crowd falloff per lane crossing as a beam's
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        if (!(ab[L_RI_AT] > 0) || ctx.time < ab[L_RI_AT]) return;
        ab[L_RI_AT] = 0;
        const x1 = ab[L_RI_X], y1 = ab[L_RI_Y];
        ctx.beginShot(t);
        const n = ctx.line(t.x, t.y, x1, y1, t.s.width / 2, QB);
        const soft = t.s.falloff ?? SPLASH_SOFTCAP, dmg = t.s.dmg * SL.damage_mul * N.return_damage;
        reeling = t;
        let j = n, quiet = 0;
        while (j > 0) { // from the far end back to the lance
          let i = j - 1;
          while (i > 0 && Math.abs(QB[i].d - QB[i - 1].d) <= BEAM_CROSSING) i--;
          const f = j - i <= soft ? 1 : Math.sqrt(soft / (j - i));
          for (let k = j - 1; k >= i && ctx.canHit(); k--) if (QB[k].alive) ctx.hurt(QB[k], dmg * f, t, F_CRIT | (quiet++ < 4 ? 0 : F_QUIET));
          j = i;
        }
        reeling = null;
        ctx.tracer(t, 8, x1, y1);
        ctx.fx.ability(d.id, x1, y1, t.x, t.y, 1, t);
        ctx.towerSound(t, PROC);
      },
      picked: (t) => { t.ab[L_SL_USED] = 0; t.ab[L_HARP] = 0; t.ab[L_RI_AT] = 0; },
      sold: (t) => { t.ab[L_HARP] = 0; t.ab[L_RI_AT] = 0; },
    },
  }];
}

// ====================================================================================================
// Command + Arc (rally + storm)
// ====================================================================================================

/** Induction: every Nth hit landed by the weapons the Command boosts (pairHit counts them) gives the Arc a free
 *  strike at its own target, at its normal damage, off its cooldown. */
function induction(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  IND = N;
  rallyPair.hit = pairHit;
  return [{
    id: d.id, on: 'rally', flags: F_INDUCT, hooks: { aura: markBoosted },
  }, {
    id: d.id, on: 'storm', hooks: {
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        if (ab[A_IN_N] < N.every_hits || ctx.time < ab[A_IN_NEXT]) return;
        if (ctx.targets(t, 1, QB) === 0) { ab[A_IN_NEXT] = ctx.time + RETRY; return; } // nothing in range: the count waits
        const e = QB[0];
        ab[A_IN_N] = 0;
        ab[A_IN_NEXT] = ctx.time + 1 / N.max_per_s;
        inducing = true; // a free strike's own hits are not counted
        const hits = stormFreeChain(t, e, t.x, t.y, ctx);
        if (gridCount && t.hk.flags & F_GRID) gridCount(t, e, ctx); // free strikes count for Grid Strike
        inducing = false;
        ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, hits, t);
      },
      picked: (t) => { t.ab[A_IN_N] = 0; t.ab[A_IN_NEXT] = 0; },
      sold: (t) => { t.ab[A_IN_N] = 0; },
    },
  }];
}

/** Grid Strike: on every Nth strike a chain of the Arc also starts from each other machine in the Command's
 *  reach, on the enemy nearest that machine; alone, its own chain is thrown once more. */
function gridStrike(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const grid = (t: SimTower, main: SimEnemy | null, ctx: AbilityCtx): void => {
    const ab = t.ab, c = ab[A_GS_N] + 1;
    if (c < N.every) { ab[A_GS_N] = c; return; }
    ab[A_GS_N] = 0;
    const cmd = sibling(t, 'rally');
    if (!cmd) return;
    const n = machinesInReach(cmd, N.machines, ctx);
    if (n === 0) {
      // alone: its own chain once more, a strike of its own on the same enemy (or its target now), at normal damage
      let e = main && main.alive ? main : null;
      if (!e) { if (ctx.targets(t, 1, QB) === 0) return; e = QB[0]; }
      const was = inducing;
      inducing = true;
      const hits = stormFreeChain(t, e, t.x, t.y, ctx);
      inducing = was;
      ctx.fx.ability(d.id, t.x, t.y, t.x, t.y, hits, t);
      return;
    }
    // one chain from each machine onto the enemy nearest it within the Arc's range of it that the strike has not
    // hit: they are chains of this shot (its mark: no enemy twice; its 48 hits)
    const range = t.s.range, mark = ctx.shotMark;
    for (let i = 0; i < n; i++) {
      const mx = LINK.x[i], my = LINK.y[i];
      const e = nearest(mx, my, range, null, mark, ctx);
      if (!e) continue;
      const hits = stormChainOn(t, e, N.damage, mx, my, ctx);
      ctx.fx.ability(d.id, t.x, t.y, mx, my, hits, t);
    }
  };
  gridCount = grid;
  return [{
    id: d.id, on: 'storm', flags: F_GRID, hooks: {
      shot: (t, _free, ctx) => grid(t, t.aim, ctx), // (free shots count)
      picked: (t) => { t.ab[A_GS_N] = 0; },
    },
  }];
}

// ====================================================================================================
// Command + Cryo (rally + snare)
// ====================================================================================================

/** Cold Chain: every pulse of the Cryo is repeated around each other machine in the Command's reach: a share of
 *  the field's radius, the full slow, a share of the pulse damage, the Cryo's on-pulse statuses, never a freeze. */
function coldChain(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'snare', hooks: {
      // what the pulse itself hits is marked for this round: an enemy is hit by one pulse of a round only
      hit: (_t, e, _taken, _crit, ctx) => { if (ctx.hitFlags & F_AREA && !dot(ctx)) e.mark = ctx.shotMark; },
      shot: (t, _free, ctx) => {
        const cmd = sibling(t, 'rally');
        if (!cmd) return;
        const n = machinesInReach(cmd, N.machines, ctx);
        if (n === 0) return;
        const s = t.s, p = t.paths, mark = ctx.shotMark;
        const field = p[LONG_THROW.path] >= LONG_THROW.tier ? s.range * LT_FIELD : s.range;
        const r = field * N.radius, soft = s.falloff ?? SPLASH_SOFTCAP;
        const brittle = p[BRITTLE.path] >= BRITTLE.tier, push = p[UNDERTOW.path] >= UNDERTOW.tier ? UT_PUSH : 0;
        const bossF = p[ANCHOR.path] >= ANCHOR.tier ? AN_BOSS : 0.5;
        for (let i = 0; i < n; i++) {
          const mx = LINK.x[i], my = LINK.y[i];
          const m = ctx.query(mx, my, r, true, QB);
          let fresh = 0;
          for (let k = 0; k < m; k++) if (QB[k].mark !== mark) fresh++;
          if (fresh === 0) continue;
          const f = fresh <= soft ? 1 : Math.sqrt(soft / fresh);
          for (let k = 0; k < m; k++) {
            const e = QB[k];
            if (e.mark === mark || !e.alive) continue;
            e.mark = mark;
            slow(e, s.slow * N.slow, s.dur, t, ctx, bossF);
            if (brittle) expose(e, BR_EXPOSED, s.dur, ctx);
            if (push > 0 && !e.boss) shove(e, push, ctx);
            // the Cryo's own area hit (its hit hooks run: the enemies it catches count for the Sprung Trap)
            ctx.hurt(e, s.dmg * N.damage * f, t, F_CRIT | F_AREA | F_QUIET);
          }
          ctx.fx.ability(d.id, mx, my, mx, my, r, t);
        }
      },
    },
  }];
}

/** Zero Hour: a trap sprung with enough enemies caught (relay pulses count) freezes them all, calls more free
 *  shots, and for a while the weapons the Command boosts hit Frozen enemies harder (pairPreHit). */
function zeroHour(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, T = nums(TRAP_ID, ['boss_counts', 'free_shots', 'min_gap']);
  if (!T) return [];
  ZERO = N;
  rallyPair.preHit = pairPreHit;
  return [{
    id: d.id, on: 'rally', flags: F_ZERO, hooks: {
      aura: markBoosted,
      picked: (R) => { R.ab[R_ZH_UNTIL] = 0; },
      sold: (R) => { R.ab[R_ZH_UNTIL] = 0; },
    },
  }, {
    id: d.id, on: 'snare', hooks: {
      // the enemies this pulse round catches (the pulse and its relay pulses share one shot mark)
      hit: (t, e, _taken, _crit, ctx) => {
        if (!(ctx.hitFlags & F_AREA) || dot(ctx)) return;
        const C = CAUGHT;
        if (C.t !== t || C.mark !== ctx.shotMark) { C.t = t; C.mark = ctx.shotMark; C.n = 0; C.w = 0; }
        if (C.n < CATCH) C.e[C.n++] = e;
        C.w += e.boss ? T.boss_counts : 1;
      },
      // after the pulse and its relays (Cold Chain's shot hook runs before this one)
      shot: (t, _free, ctx) => {
        const C = CAUGHT, time = ctx.time;
        if (C.t !== t || C.mark !== ctx.shotMark) return;
        C.t = null;
        if (C.w < N.enemies || time < t.ab[C_ZH_NEXT]) return;
        // only a trap that this very pulse sprang (Sprung Trap has just set its gap)
        if (Math.abs(t.ab[C_TRAP_NEXT] - (time + T.min_gap)) > 1e-6) return;
        const cmd = sibling(t, 'rally');
        if (!cmd) return;
        t.ab[C_ZH_NEXT] = time + N.min_gap;
        for (let k = 0; k < C.n; k++) {
          const e = C.e[k];
          if (!e.alive) continue;
          if (e.boss) slow(e, t.s.slow, N.freeze_time, t, ctx, 1); else freeze(e, ctx); // a boss: the full slow instead
        }
        // free_shots in all from every weapon it boosts (the trap has called its own already)
        const more = N.free_shots - T.free_shots;
        if (more > 0) volley(cmd, more, ctx);
        cmd.ab[R_ZH_UNTIL] = time + N.duration;
        ctx.fx.ability(d.id, t.x, t.y, cmd.x, cmd.y, cmd.s.range, cmd);
        ctx.towerSound(cmd, PROC_BIG);
      },
      picked: (t) => { t.ab[C_ZH_NEXT] = 0; },
    },
  }];
}

// ====================================================================================================
// Command + Chem (rally + plague)
// ====================================================================================================

/** Mop-Up: a Poisoned enemy with little health left dies when a weapon the Command boosts hits it (pairHit), or
 *  at a poison tick of its own Chem. */
function mopUp(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  MOP = N; MOP_ID = d.id;
  rallyPair.hit = pairHit;
  return [{
    id: d.id, on: 'rally', flags: F_MOP, hooks: { aura: markBoosted, picked: (R) => { R.ab[R_MOP_FX] = 0; } },
  }, {
    id: d.id, on: 'plague', hooks: {
      // its own poison ticks count as hits (the hits of its pools come through pairHit: it is a boosted weapon)
      hit: (t, e, _taken, _crit, ctx) => {
        if (!dot(ctx) || !mop(t, e, N, true, ctx)) return;
        const cmd = sibling(t, 'rally');
        if (!cmd || ctx.time < cmd.ab[R_MOP_FX]) return;
        cmd.ab[R_MOP_FX] = ctx.time + FX_GAP;
        ctx.fx.ability(d.id, e.x, e.y, t.x, t.y, e.r, t);
      },
    },
  }];
}

/** Gas Mains: every machine in the Command's reach, its own included, stands in a permanent cloud of the Chem's
 *  poison, and every hit of a weapon the Command boosts poisons its target (pairHit). */
function gasMains(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  GAS = N;
  rallyPair.hit = pairHit;
  const drop = (t: SimTower, ctx: AbilityCtx): void => {
    const S = st(ctx), list = S.gas.get(t.id);
    if (!list) return;
    for (let i = 0; i < list.length; i++) if (list[i].src === t && list[i].d === GAS_D) ctx.removeZone(list[i]);
    S.gas.delete(t.id);
  };
  return [{
    id: d.id, on: 'rally', flags: F_GAS, hooks: { aura: markBoosted },
  }, {
    id: d.id, on: 'plague', hooks: {
      // recompute: one cloud per machine in reach, `machines` at most with its own (which keeps its Miasma
      // instead, the stronger cloud). Clouds are kept from one recompute to the next; a machine that left loses its
      aura: (t, ctx) => {
        const cmd = sibling(t, 'rally'), S = st(ctx), time = ctx.time;
        let list = S.gas.get(t.id);
        if (!list) { list = []; S.gas.set(t.id, list); }
        let n = 0;
        if (cmd) {
          const others = machinesInReach(cmd, N.machines - 1, ctx);
          const own = t.paths[MIASMA.path] >= MIASMA.tier ? 0 : 1;
          n = own + others;
          for (let i = 0; i < n; i++) {
            const x = i < own ? t.x : LINK.x[i - own], y = i < own ? t.y : LINK.y[i - own];
            let z = list[i];
            if (!z || z.src !== t || z.d !== GAS_D || !(time < z.until)) {
              z = ctx.zone(t, 'miasma');
              z.born = time; z.until = Infinity; z.dps = 0; z.base = 0; z.tick = 0; z.d = GAS_D; z.follow = null; z.inside = 0; z.fam = 'plague';
              list[i] = z;
              ctx.fx.ability(d.id, t.x, t.y, x, y, N.cloud_radius, t);
            }
            z.x = x; z.y = y; z.x1 = x; z.y1 = y; z.r = N.cloud_radius; z.r0 = N.cloud_radius;
          }
        }
        for (let i = n; i < list.length; i++) if (list[i].src === t && list[i].d === GAS_D) ctx.removeZone(list[i]);
        list.length = n;
      },
      // its clouds poison at a share of the Chem's poison (as its Miasma does: poison only, no tick damage)
      zoneTick: (t, z, hits, n, ctx) => {
        if (n === 0 || z.d !== GAS_D || z.kind !== 'miasma') return;
        const dps = t.s.dmg * N.cloud_share, lg = t.s.linger ?? POISON_LINGER;
        for (let k = 0; k < n; k++) { const e = hits[k]; if (e.alive) poison(e, dps, lg, t, ctx); }
      },
      sold: drop,
    },
  }];
}

// ====================================================================================================
// Command + Mortar (rally + bombard)
// ====================================================================================================

/** Spotting Net: the Mortar may aim at any enemy near a machine in the Command's reach (the core's targeting
 *  reads SimTower.spot), and a kill a spotter saw calls a follow-up shell too. */
function spottingNet(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, F = nums(FOLLOW_ID, ['damage', 'max_per_s']);
  if (!F) return [];
  return [{
    id: d.id, on: 'bombard', hooks: {
      // recompute: the lane tiles within spot_radius of a machine in reach (the core passes over enemies inside
      // the Mortar's own range and inside Artillery's minimum range)
      aura: (t, ctx) => {
        const cmd = sibling(t, 'rally');
        const n = cmd ? machinesInReach(cmd, LINKS, ctx) : 0;
        const R = N.spot_radius, blocked = ctx.path.blocked;
        let k = 0;
        for (let i = 0; i < n; i++) {
          const mx = LINK.x[i], my = LINK.y[i];
          const c0 = Math.max(0, Math.floor(mx - R)), c1 = Math.min(COLS - 1, Math.floor(mx + R));
          const r0 = Math.max(0, Math.floor(my - R)), r1 = Math.min(ROWS - 1, Math.floor(my + R));
          for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
            const ti = r * COLS + c;
            if (blocked[ti] !== 1 || SEEN[ti] === 1) continue;
            const nx = Math.max(c, Math.min(mx, c + 1)) - mx, ny = Math.max(r, Math.min(my, r + 1)) - my;
            if (nx * nx + ny * ny > R * R) continue;
            SEEN[ti] = 1; TILES[k++] = ti;
          }
        }
        for (let i = 0; i < k; i++) SEEN[TILES[i]] = 0;
        if (k === 0) { t.spot = null; return; }
        const cur = t.spot;
        let same = cur !== null && cur !== undefined && cur.length === k;
        for (let i = 0; same && i < k; i++) if ((cur as Int32Array)[i] !== TILES[i]) same = false;
        if (same) return;
        // the net changed: a new list (the old one may be read by nobody else), and every spotter shows
        const out = new Int32Array(k);
        for (let i = 0; i < k; i++) out[i] = TILES[i];
        t.spot = out;
        for (let i = 0; i < n; i++) ctx.fx.ability(d.id, t.x, t.y, LINK.x[i], LINK.y[i], R, t);
      },
      sold: (t) => { t.spot = null; },
    },
  }, {
    id: d.id, on: 'rally', hooks: {
      // Follow-Up (rank 1) calls its shell for a kill inside the Mortar's own range; this one for a kill beyond it
      // that a spotter saw. The same shell, the same one-a-second gate (rank 1's slots)
      claim: (R, e, killer, ctx) => {
        const ab = R.ab, time = ctx.time;
        if (killer === R || time < ab[R_FU_NEXT]) return;
        const mortar = sibling(R, 'bombard');
        const spot = mortar ? mortar.spot : null;
        if (!mortar || !spot) return;
        if (killer === mortar && Math.abs(time - ab[R_FU_LAND]) < 1e-6) return; // a kill of a follow-up shell itself
        const dx = e.x - mortar.x, dy = e.y - mortar.y, d2 = dx * dx + dy * dy, mr = mortar.s.minRange ?? 0;
        if (d2 <= mortar.s.range * mortar.s.range || d2 < mr * mr) return;
        if (!(e.x >= 0 && e.y >= 0 && e.x < COLS && e.y < ROWS)) return;
        const ti = (e.y | 0) * COLS + (e.x | 0);
        let seen = false;
        for (let i = 0; i < spot.length; i++) if (spot[i] === ti) { seen = true; break; }
        if (!seen) return;
        const sh = ctx.lob(mortar, e.x, e.y, mortar.s.dmg * F.damage, mortar.s.radius, SHELL_FLIGHT);
        if (!sh) return;
        ab[R_FU_NEXT] = time + 1 / F.max_per_s;
        ab[R_FU_LAND] = sh.t0 + sh.dur;
        mortar.recoil = 1;
        ctx.fx.ability(FOLLOW_ID, mortar.x, mortar.y, e.x, e.y, mortar.s.radius, mortar);
        ctx.fx.ability(d.id, killer.x, killer.y, e.x, e.y, 0, mortar); // (the spotter's call)
      },
    },
  }];
}

/** Time on Target: with every Nth shot of the Mortar one more full shell lands, at the same moment, on the
 *  target of each other weapon the Command boosts; alone, on its own target. */
function timeOnTarget(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  /** One more shell of the Mortar with all it does on landing, homing on e. No shot: no counter moves. */
  const extra = (t: SimTower, e: SimEnemy, flight: number, ctx: AbilityCtx): boolean => {
    const sh = ctx.lob(t, e.x, e.y, t.s.dmg * N.damage, t.s.radius, flight);
    if (!sh) return false;
    sh.gen = 0; sh.tag = 0; sh.aim = e;
    ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, t.s.radius, t);
    return true;
  };
  return [{
    id: d.id, on: 'bombard', hooks: {
      shot: (t, _free, ctx) => { // (free shots count; follow-up shells are no shots)
        const ab = t.ab, c = ab[M_TOT_N] + 1;
        if (c < N.every) { ab[M_TOT_N] = c; return; }
        ab[M_TOT_N] = 0;
        const cmd = sibling(t, 'rally');
        if (!cmd) return;
        // the others land with the shell this shot has just launched
        let flight = SHELL_FLIGHT;
        const shells = ctx.shells, time = ctx.time;
        if (shells) for (let i = shells.length - 1; i >= 0 && shells[i].t0 === time; i--) {
          const sh = shells[i];
          if (sh.src === t && sh.gen === 0 && sh.dur <= MAX_FLIGHT) { flight = sh.dur; break; }
        }
        const towers = ctx.towers, id = cmd.id;
        let n = 0, others = false;
        for (let i = 0; i < towers.length && n < N.shells; i++) {
          const X = towers[i];
          if (X === t || X.boostSrc !== id || !weapon(X)) continue;
          others = true;
          const e = X.aim;
          if (!e || !e.alive) continue;
          if (!extra(t, e, flight, ctx)) break;
          n++;
        }
        if (!others) { const e = t.aim; if (e && e.alive && extra(t, e, flight, ctx)) n = 1; } // alone: its shell lands twice
        if (n > 0) ab[M_TOT_LAND] = time + flight;
      },
      // the step its extra shells land in (before the shells do): their kills call no follow-up. Follow-Up tells
      // a follow-up shell's own kills by its landing time (rank 1's slot): this landing is given the same mark,
      // unless a follow-up shell is still in the air (then its gate is shut anyway)
      step: (t, _dt, ctx) => {
        const at = t.ab[M_TOT_LAND];
        if (!(at > 0) || ctx.time < at) return;
        t.ab[M_TOT_LAND] = 0;
        const cmd = sibling(t, 'rally');
        if (cmd && cmd.ab[R_FU_LAND] <= ctx.time) cmd.ab[R_FU_LAND] = ctx.time;
      },
      picked: (t) => { t.ab[M_TOT_N] = 0; t.ab[M_TOT_LAND] = 0; },
      sold: (t) => { t.ab[M_TOT_LAND] = 0; },
    },
  }];
}

// ====================================================================================================
// Command + Lance (rally + marksman)
// ====================================================================================================

/** Indirect Fire: what the lance hits is spotted for a while; a weapon the Command boosts that has nothing in
 *  its own range fires at a spotted enemy instead, at a share of its damage (the core's fireFar). */
function indirectFire(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  // the pick of a weapon that carries BORROW_FAR and found nothing in its range (rally.ts borrowFar)
  rallyPair.far = (X: SimTower, k: number, out: SimEnemy[], mode: TargetMode, ctx: AbilityCtx): number => {
    const cmd = ctx.towerById(X.boostSrc);
    const lance = cmd ? sibling(cmd, 'marksman') : null;
    const P = lance ? st(ctx).spots.get(lance.id) : undefined;
    if (!P) return 0;
    if (k > FAR_K) k = FAR_K;
    const time = ctx.time, mr = X.s.minRange ?? 0, mr2 = mr * mr;
    let n = 0;
    for (let i = 0; i < SPOTS; i++) {
      const e = P.e[i];
      if (e === null) continue;
      if (!e.alive || time >= P.until[i]) { P.e[i] = null; continue; }
      const dx = e.x - X.x, dy = e.y - X.y;
      if (dx * dx + dy * dy < mr2) continue; // Artillery's minimum range holds
      const key = mode === 'last' ? -e.d : mode === 'strong' ? e.hp + e.shield : e.d;
      let j: number;
      if (n < k) j = n++; else if (key > FK[n - 1]) j = n - 1; else continue;
      while (j > 0 && FK[j - 1] < key) { FK[j] = FK[j - 1]; out[j] = out[j - 1]; j--; }
      FK[j] = key; out[j] = e;
    }
    if (n > 0) {
      rallyPair.farMul = N.damage;
      ctx.fx.ability(d.id, X.x, X.y, out[0].x, out[0].y, 0, X);
    }
    return n;
  };
  return [{
    id: d.id, on: 'rally', hooks: {
      // recompute: the weapons that carry its boost may fire indirectly: not a Cryo, and not its own lance
      aura: (R, ctx) => {
        const towers = ctx.towers, id = R.id, own = R.host;
        for (let i = 0; i < towers.length; i++) {
          const X = towers[i];
          if (X.boostSrc === id && weapon(X) && X.type !== 'snare' && X.host !== own) X.borrow |= BORROW_FAR;
        }
      },
    },
  }, {
    id: d.id, on: 'marksman', hooks: {
      // every enemy its lance hits is spotted: on its list already (longer), or in a free or the oldest place
      hit: (t, e, _taken, _crit, ctx) => {
        if (dot(ctx) || !e.alive) return;
        const S = st(ctx), time = ctx.time;
        let P = S.spots.get(t.id);
        if (!P) { P = { e: new Array<SimEnemy | null>(SPOTS).fill(null), until: new Float64Array(SPOTS) }; S.spots.set(t.id, P); }
        const until = time + N.spotted;
        let free = -1, old = 0;
        for (let i = 0; i < SPOTS; i++) {
          const o = P.e[i];
          if (o === e) { P.until[i] = until; return; }
          if (free < 0 && (o === null || !o.alive || time >= P.until[i])) free = i;
          if (P.until[i] < P.until[old]) old = i;
        }
        const i = free >= 0 ? free : old;
        P.e[i] = e; P.until[i] = until;
      },
      sold: (t, ctx) => { st(ctx).spots.delete(t.id); },
    },
  }];
}

/** Full Battery: on every Nth shot the beams of Converge are full lances: the nearest machines in the Command's
 *  reach each fire the lance's own shot at its target (marksman.ts lanceCopy), instead of the thin beams. */
function fullBattery(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const unhide = (t: SimTower): void => { if (fbT === t) { t.aim = fbAim; fbT = null; fbAim = null; } };
  return [{
    id: d.id, on: 'marksman', hooks: {
      // the first beam hit of a shot that will be the Nth: this time there are no thin beams. Converge (rank 1)
      // fires them from its shot hook at the lance's aim, and that hook runs before this node's: the aim is
      // taken away until this node's own shot hook hands it back. (Alone, Converge's own late beam stays.)
      hit: (t, _e, _taken, _crit, ctx) => {
        if (!(ctx.hitFlags & F_AREA) || dot(ctx) || inBattery) return;
        if (t.ab[L_FB_MARK] === ctx.shotMark || lanceShotHeld(t)) return;
        t.ab[L_FB_MARK] = ctx.shotMark;
        if (t.ab[L_FB_N] + 1 < N.every || !t.aim) return;
        const cmd = sibling(t, 'rally');
        if (!cmd || machinesInReach(cmd, 1, ctx) === 0) return;
        fbT = t; fbAim = t.aim; t.aim = null;
      },
      shot: (t, _free, ctx) => { // (free shots count)
        const ab = t.ab, c = ab[L_FB_N] + 1;
        if (c < N.every) { ab[L_FB_N] = c; return; }
        ab[L_FB_N] = 0;
        if (fbT !== t) return; // alone (or the shot hit nothing): nothing to add
        const e = fbAim as SimEnemy;
        unhide(t);
        const cmd = sibling(t, 'rally');
        if (!cmd) return;
        const n = machinesInReach(cmd, N.machines, ctx);
        for (let i = 0; i < n; i++) { BX[i] = LINK.x[i]; BY[i] = LINK.y[i]; }
        // a full lance from each: the lance's own shot from there at the same enemy (or where it fell), its own
        // 48 hits each; no shot of the lance (no counter, no further beams), never a Kill Shot
        const tx = e.x, ty = e.y;
        inBattery = true;
        for (let i = 0; i < n; i++) {
          lanceCopy(t, BX[i], BY[i], tx, ty, N.damage, ctx);
          ctx.fx.ability(d.id, BX[i], BY[i], tx, ty, t.s.width, t);
        }
        inBattery = false;
        ctx.towerSound(t, PROC_BIG);
      },
      built: (t) => { t.ab[L_FB_MARK] = -1; }, // shot marks start again in a restored game
      picked: (t) => { t.ab[L_FB_N] = 0; t.ab[L_FB_MARK] = -1; },
      sold: unhide,
    },
  }];
}

// ====================================================================================================
// The catalogue of this file's effects, by node id (synergies.ts enters them in its own)
// ====================================================================================================

/** As synergies.ts's Spec: the numbers the effect reads, the fingerprint (ruleMark) of the rule text it was
 *  written against, and the function that builds it. */
export interface SupportSpec {
  keys: readonly string[];
  rule: string;
  make: (d: SynergyDef) => SynergyImpl[];
}

export const SPECS_SUPPORT: Readonly<Record<string, SupportSpec>> = {
  'syn:treasury+shooter:2': { keys: ['seconds', 'max_loaded', 'damage_bonus', 'tally_steps'], rule: '87999c60', make: scrapBelt },
  'syn:treasury+shooter:3': { keys: ['at', 'restart', 'rate_mul', 'duration', 'min_gap'], rule: '86404e33', make: fullTally },
  'syn:treasury+storm:2': { keys: ['damage', 'reach', 'max_per_s', 'gilded', 'duration'], rule: '845a64df', make: groundFault },
  'syn:treasury+storm:3': { keys: ['every_payouts', 'damage', 'max_hits', 'gilded', 'boss_gilded', 'kept'], rule: '0bf51387', make: lodestrike },
  'syn:treasury+plague:2': { keys: ['radius_mul', 'duration', 'kept'], rule: '893f1781', make: tailings },
  'syn:treasury+plague:3': { keys: ['every_payouts', 'radius_mul', 'duration', 'drip_mul', 'cracked', 'gilded', 'boss_gilded', 'linger'], rule: 'd9f55eaf', make: aquaRegia },
  'syn:treasury+marksman:2': { keys: ['damage_mul', 'kept'], rule: '2cc84c62', make: scrapSlug },
  'syn:treasury+marksman:3': { keys: ['every_slugs', 'return_delay', 'return_damage', 'gold_bonus'], rule: '96c1f0cd', make: reelIn },
  'syn:rally+storm:2': { keys: ['every_hits', 'max_per_s'], rule: '6ee3726d', make: induction },
  'syn:rally+storm:3': { keys: ['every', 'machines', 'damage'], rule: 'b38f0cb1', make: gridStrike },
  'syn:rally+snare:2': { keys: ['radius', 'slow', 'damage', 'machines'], rule: 'a743f333', make: coldChain },
  'syn:rally+snare:3': { keys: ['enemies', 'free_shots', 'frozen_mul', 'duration', 'min_gap', 'freeze_time'], rule: 'a6c90422', make: zeroHour },
  'syn:rally+plague:2': { keys: ['health_below'], rule: 'd9c3d50a', make: mopUp },
  'syn:rally+plague:3': { keys: ['machines', 'cloud_radius', 'cloud_share', 'hit_share', 'hit_time'], rule: 'db9bbfc9', make: gasMains },
  'syn:rally+bombard:2': { keys: ['spot_radius'], rule: 'c8a6ca9f', make: spottingNet },
  'syn:rally+bombard:3': { keys: ['every', 'shells', 'damage'], rule: '15930f0d', make: timeOnTarget },
  'syn:rally+marksman:2': { keys: ['spotted', 'damage'], rule: 'af5cdc6e', make: indirectFire },
  'syn:rally+marksman:3': { keys: ['every', 'machines', 'damage'], rule: '161f34b7', make: fullBattery },
};
