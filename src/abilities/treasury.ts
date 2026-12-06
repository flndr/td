// Treasury abilities: three paths, 5 tiers each. Owner: the treasury ability agent.
//
// How a payout flows (FINAL.md Treasury "Checks" and treasury.md "Converters"):
//   amount (s.income) -> Jackpot roll (x0.45 or x8, applied to the whole payout, converted shares included)
//   -> split into EQUAL shares: one for gold, one per converter owned (Mercenaries, Tuition)
//   -> Private Army takes the gold share into Mercenaries too (ratio 3); Wonder takes the gold share into Wonder
//      progress 1:1
//   -> gold share is returned to the core (timer) or paid by us (Harvest); hired gold becomes a volley pegged to
//      ctx.hpPerGold, Tuition becomes XP pegged to ctx.xpPerGold.
// Nothing in here reads the Treasury's own age, level or gold earned, and the payout amount never depends on
// anything a payout produced, so no combination of tiers can feed back into itself (tests/abilities_treasury).
//
// Kill gold (Toll Booth, Bounty Hunters, Lucky Strike, Shakedown) goes through killToll(), which the core calls in
// kill(): `killGoldMul(e, killToll(e, ctx), time)`. It keeps every Treasury kill-gold bonus on one enemy, the gold
// Shakedown already paid for it included, at most x4 (GILD_CAP).
//
// Persistent state for the panel lives in t.ab (slots below) and is read through treasuryView()/payoutSplit().
import { fmtNum } from './cards';
import { defineFamily, num, tier } from './define';
import { BIG_R, GILD_CAP, gild, slow } from './statuses';
import { F_NOHOOK, type AbilityCtx, type SimEnemy, type SimTower, type SimZone } from './api';
import { SHOT_LOOK } from '../data/ages';
import { TM_PAID, TM_PATRON } from '../data/marks';
import { SPLASH_SOFTCAP } from '../config';
import type { PathPoint, Tower } from '../types';

// ---------------------------------------------------------------------------------------------------------
// Numbers (generated data). Constants marked RULE are written in the tier's rule text but not in its numbers.
// ---------------------------------------------------------------------------------------------------------
const TOLL_R = num('treasury.toll.1', 'radius');
const TOLL_MUL = num('treasury.toll.1', 'gold_mul');
const DUST_R = num('treasury.toll.2', 'radius');
const DUST_DUR = num('treasury.toll.2', 'duration');
const DUST_SLOW = num('treasury.toll.2', 'slow');
const DUST_GILD = num('treasury.toll.2', 'gilded');
const SHAKE_R = num('treasury.toll.3', 'radius');
const SHAKE_MAX = num('treasury.toll.3', 'max_extra');
const LUCKY_CHANCE = num('treasury.toll.4', 'chance');
const LUCKY_MUL = num('treasury.toll.4', 'gold_mul');
const LUCKY_R = num('treasury.toll.4', 'gild_radius');
const ROAD_LEN = num('treasury.toll.5', 'length');
const ROAD_SLOW = num('treasury.toll.5', 'slow');
const ROAD_GILD = num('treasury.toll.5', 'gilded');
const MERC_RATIO = num('treasury.mercenaries.1', 'ratio');
const MERC_SHOTS = num('treasury.mercenaries.1', 'shots');
const HUNTED = num('treasury.mercenaries.2', 'hunted');
const HUNT_MUL = num('treasury.mercenaries.2', 'gold_mul');
const SIEGE_R = num('treasury.mercenaries.3', 'radius');
const PAY_REACH = num('treasury.mercenaries.4', 'reach');
const PAY_MUL = num('treasury.mercenaries.4', 'rate_mul');
const ARMY_RATIO = num('treasury.mercenaries.5', 'ratio');
const PATRON_REACH = num('treasury.patron.1', 'reach');
const PATRON_MUL = num('treasury.patron.1', 'price_mul');
const HARVEST_N = num('treasury.patron.2', 'per_clear');
const HARVEST_CALL = num('treasury.patron.2', 'per_early_call');
const TUITION_RATIO = num('treasury.patron.3', 'ratio');
const JP_LOW = num('treasury.patron.4', 'low');
const JP_HIGH = num('treasury.patron.4', 'high');
const JP_CHANCE = num('treasury.patron.4', 'chance');
const WONDER_COST = num('treasury.patron.5', 'cost_wave_gold');
const WONDER_GROWTH = num('treasury.patron.5', 'growth');

const DUST_REACH = 3;       // RULE toll.2: "on the lane point nearest to it (within 3 tiles)"; also the road's reach
const LINGER = 3;           // RULE toll.2: "Slowed ... and Gilded ... for 3 s" (the road uses the same linger)
const SHAKE_STEP = 0.1;     // RULE toll.3: "10% of their kill gold for each 10% of max health"
const ROAD_HALF = 0.5;      // drawing half-width of the road strip (the effect is by lane distance, not by radius)
const TICK = 0.25;          // 4 Hz work (BUILD_PLAN: "the 4 Hz work hooks do themselves")
const SFX_GAP = 0.06;       // one sound per tower per 60 ms
/** Hired gold waiting for enemies (Harvest on clear, payouts between waves) is kept up to one Harvest's worth. */
const BANK_PAYOUTS = HARVEST_N + HARVEST_CALL;
const SHAKE_CAP = 64;       // big enemies tracked by Shakedown at once (board-wide)
const LUCK_CAP = 16;        // Lucky Strike coin sprays waiting for the next step
const TEAL = '#3FD8C8';

// ---------------------------------------------------------------------------------------------------------
// Per-tower slots in t.ab (0 at build, survive advances; stale after a pick change: read only through ownership)
// ---------------------------------------------------------------------------------------------------------
export const AB_LAST_AMT = 0;    // last payout after the Jackpot roll (gold units)
export const AB_LAST_GOLD = 1;   // ... of which paid as gold
export const AB_LAST_HIRE = 2;   // ... of which hired Mercenaries (gold units)
export const AB_LAST_XP = 3;     // ... XP it became (XP units)
export const AB_LAST_WONDER = 4; // ... of which went into Wonder progress (gold units)
export const AB_LAST_MUL = 5;    // last Jackpot multiplier (1 without Jackpot)
export const AB_LAST_DMG = 6;    // damage of the last volley fired
export const AB_SUM_GOLD = 7;    // totals since built
export const AB_SUM_HIRE = 8;
export const AB_SUM_XP = 9;
export const AB_SUM_DMG = 10;
export const AB_BANK = 11;       // hired gold waiting for enemies to appear
export const AB_WONDER_PROG = 12;
export const AB_WONDER_COST = 13; // 0 = not priced yet (no wave gold known)
export const AB_WONDERS = 14;
export const AB_HARVEST_WAVE = 15; // last wave whose clear was harvested
export const AB_CALL_WAVE = 16;    // last wave whose early call paid
export const AB_SFX_AT = 17;
export const AB_PAYOUTS = 18;
export const AB_SUM_SHAKE = 19;  // gold paid by Shakedown
export const AB_LAST_KIND = 20;  // PK_* bits: what the last payout became
export const AB_SUM_WONDER = 21;
export const AB_LAST_TUITION = 22; // ... of which went to Tuition (gold units; AB_LAST_XP is the XP it became)

export const PK_GOLD = 1, PK_VOLLEY = 2, PK_BANKED = 4, PK_XP = 8, PK_WONDER = 16, PK_JACKPOT = 32, PK_DUST = 64;

// ---------------------------------------------------------------------------------------------------------
// Ownership helpers (cheap: one compare)
// ---------------------------------------------------------------------------------------------------------
const owns = (t: SimTower, p: 0 | 1 | 2, k: number): boolean => t.type === 'treasury' && t.paths[p] >= k;

/** Harvest stops the payout timer: the core should not run treasuryStep's timer for such a tower. */
export function payoutTimerStopped(t: Tower): boolean { return t.type === 'treasury' && t.paths[2] >= 2; }

/** How one payout is split (fractions of the payout after the Jackpot roll; they add to 1). UI: the panel line
 *  "Payout: 1/3 gold, 1/3 Mercenaries, 1/3 XP". */
export interface PayoutSplit { gold: number; mercenaries: number; xp: number; wonder: number; harvest: boolean; jackpot: boolean }
export function payoutSplit(t: Tower): PayoutSplit {
  const tt = t as SimTower;
  const merc = owns(tt, 1, 1), tuition = owns(tt, 2, 3);
  const share = 1 / (1 + (merc ? 1 : 0) + (tuition ? 1 : 0));
  let gold = share;
  let hire = merc ? share : 0;
  let wonder = 0;
  if (owns(tt, 1, 5)) { hire += gold; gold = 0; }
  if (owns(tt, 2, 5)) { wonder = gold; gold = 0; }
  return { gold, mercenaries: hire, xp: tuition ? share : 0, wonder, harvest: owns(tt, 2, 2), jackpot: owns(tt, 2, 4) };
}

/** Everything the panel needs to say what this Treasury's payouts became (allocates: UI only). */
export interface TreasuryView {
  split: PayoutSplit;
  last: { amount: number; gold: number; hired: number; tuition: number; xp: number; wonder: number; jackpot: number; volleyDmg: number; kind: number };
  total: { gold: number; hired: number; xp: number; volleyDmg: number; shakedown: number; wonder: number; payouts: number };
  banked: number;                       // hired gold waiting for enemies (fires as one volley when they appear)
  wonder: { progress: number; cost: number; built: number } | null;
}
export function treasuryView(t: Tower): TreasuryView {
  const a = (t as SimTower).ab;
  const tt = t as SimTower;
  return {
    split: payoutSplit(t),
    last: {
      amount: a[AB_LAST_AMT], gold: a[AB_LAST_GOLD], hired: a[AB_LAST_HIRE], tuition: a[AB_LAST_TUITION], xp: a[AB_LAST_XP], wonder: a[AB_LAST_WONDER],
      jackpot: a[AB_LAST_MUL] || 1, volleyDmg: a[AB_LAST_DMG], kind: a[AB_LAST_KIND],
    },
    total: {
      gold: a[AB_SUM_GOLD], hired: a[AB_SUM_HIRE], xp: a[AB_SUM_XP], volleyDmg: a[AB_SUM_DMG], shakedown: a[AB_SUM_SHAKE],
      wonder: a[AB_SUM_WONDER], payouts: a[AB_PAYOUTS],
    },
    banked: owns(tt, 1, 1) ? a[AB_BANK] : 0,
    wonder: owns(tt, 2, 5) ? { progress: a[AB_WONDER_PROG], cost: a[AB_WONDER_COST], built: a[AB_WONDERS] } : null,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Family state (one per game) and module scratch
// ---------------------------------------------------------------------------------------------------------
interface TState {
  next: number;                          // next 4 Hz tick
  dustT: SimTower[]; dustZ: SimZone[];   // one Gold Dust zone per Treasury
  roadT: SimTower[]; roadZ: SimZone[];   // one Golden Road per Treasury
  shE: (SimEnemy | null)[]; shHp: Float64Array; shAcc: Float64Array; shStamp: Float64Array; stamp: number;
  lkX: Float64Array; lkY: Float64Array; lkT: (SimTower | null)[]; nl: number;
}
function initState(): TState {
  return {
    next: 0, dustT: [], dustZ: [], roadT: [], roadZ: [],
    shE: new Array<SimEnemy | null>(SHAKE_CAP).fill(null), shHp: new Float64Array(SHAKE_CAP),
    shAcc: new Float64Array(SHAKE_CAP), shStamp: new Float64Array(SHAKE_CAP), stamp: 0,
    lkX: new Float64Array(LUCK_CAP), lkY: new Float64Array(LUCK_CAP), lkT: new Array<SimTower | null>(LUCK_CAP).fill(null), nl: 0,
  };
}
const st = (ctx: AbilityCtx): TState => ctx.famState('treasury', initState);

const qbuf: SimEnemy[] = [];             // own query buffer
const blastBuf: SimEnemy[] = [];         // Siege Crew blasts
const tgt: SimEnemy[] = [];              // volley targets, in shot order
const tgtV = new Float64Array(16);       // their sort keys
const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };
/** Set while a Bounty Hunters volley is dealing damage: kills then count as Gilded x2 (killToll). */
let volleyGild = 0;

function sfx(t: SimTower, name: 'ability' | 'ability_big' | 'bonus', ctx: AbilityCtx): void {
  if (t.ab[AB_SFX_AT] !== 0 && ctx.time - t.ab[AB_SFX_AT] < SFX_GAP) return;
  t.ab[AB_SFX_AT] = ctx.time || 1e-9;
  ctx.sfx(name);
}

// ---------------------------------------------------------------------------------------------------------
// Kill gold: called by the core in kill() for every death
// ---------------------------------------------------------------------------------------------------------
/**
 * The `toll` factor for `killGoldMul(e, toll, time)`: Toll Booth (x2 within 2 tiles, strongest wins), Bounty
 * Hunters (a volley kill counts as Gilded x2), Lucky Strike (1 in 8 kills in a Lucky Strike's toll zone pays the
 * x4 cap and sprays gilding coins). The result keeps (1 + gilded) x toll + Shakedown's paid share <= x4, so every
 * Treasury kill-gold bonus on one enemy together stays within GILD_CAP. Allocation-free; no hurt or query.
 */
export function killToll(e: SimEnemy, ctx: AbilityCtx): number {
  const time = ctx.time;
  const g = time < e.gildedUntil ? 1 + e.gilded : 1;
  let toll = 1;
  let lucky: SimTower | null = null;
  let booth: SimTower | null = null;
  const tw = ctx.towers;
  for (let i = 0; i < tw.length; i++) {
    const t = tw[i];
    if (t.type !== 'treasury' || t.paths[0] < 1) continue;
    const dx = e.x - t.x, dy = e.y - t.y;
    if (dx * dx + dy * dy > TOLL_R * TOLL_R) continue;
    if (TOLL_MUL > toll) { toll = TOLL_MUL; booth = t; }
    if (t.paths[0] >= 4 && !lucky) lucky = t;
  }
  let mul = (volleyGild > g ? volleyGild : g) * toll;
  if (lucky && ctx.rnd() < LUCKY_CHANCE) {
    mul = LUCKY_MUL;
    const s = st(ctx);
    if (s.nl < LUCK_CAP) { s.lkX[s.nl] = e.x; s.lkY[s.nl] = e.y; s.lkT[s.nl] = lucky; s.nl++; }
  } else if (booth) ctx.fx.ability('treasury.toll.1', e.x, e.y, booth.x, booth.y, 0, booth);
  const shook = e.shakePaid > 0 ? e.shakePaid : 0;
  const cap = GILD_CAP - shook;
  if (mul > cap) mul = cap;
  return mul / g;
}

// ---------------------------------------------------------------------------------------------------------
// Payouts
// ---------------------------------------------------------------------------------------------------------
/** Processes one payout of `amount`; returns the gold share (not paid here). */
function payout(t: SimTower, amount: number, ctx: AbilityCtx): number {
  const a = t.ab;
  let kind = 0;
  // Jackpot: one roll for the whole payout, converted shares included.
  let mul = 1;
  if (owns(t, 2, 4)) {
    mul = ctx.rnd() < JP_CHANCE ? JP_HIGH : JP_LOW;
    ctx.fx.ability('treasury.patron.4', t.x, t.y, t.x, t.y, mul, t); // r = the multiplier rolled (token result)
    if (mul > 1) { kind |= PK_JACKPOT; ctx.fx.shake(0.15); sfx(t, 'bonus', ctx); }
  }
  amount *= mul;
  // Equal shares: gold + one per converter.
  const merc = owns(t, 1, 1), tuition = owns(t, 2, 3);
  const share = amount / (1 + (merc ? 1 : 0) + (tuition ? 1 : 0));
  let gold = share;
  let hire = merc ? share : 0;
  let wonder = 0;
  if (owns(t, 1, 5)) { hire += gold; gold = 0; }
  if (owns(t, 2, 5)) { wonder = gold; gold = 0; }
  const xp = tuition ? TUITION_RATIO * share * ctx.xpPerGold : 0;

  if (xp > 0) {
    ctx.addXp(xp);
    kind |= PK_XP;
    ctx.fx.ability('treasury.patron.3', t.x, t.y, t.x, t.y, 0, t);
    ctx.fx.text(t.x, t.y - 0.7, '+' + fmtNum(xp) + ' XP', 'info', TEAL);
  }
  if (wonder > 0) { kind |= PK_WONDER; addWonder(t, wonder, ctx); }
  if (hire > 0) {
    // hired gold waits (bank) when nobody is on the board; one volley fires everything hired so far
    let bank = a[AB_BANK] + hire;
    const cap = BANK_PAYOUTS * t.s.income * (owns(t, 2, 4) ? JP_HIGH : 1);
    if (bank > cap) bank = cap;
    if (fireVolley(t, bank, ctx)) { a[AB_BANK] = 0; kind |= PK_VOLLEY; } else { a[AB_BANK] = bank; kind |= PK_BANKED; }
  }
  if (owns(t, 0, 2) && !owns(t, 0, 5)) { if (dropDust(t, ctx)) kind |= PK_DUST; }
  if (owns(t, 1, 4)) paymasterCoins(t, ctx);
  if (gold > 0) kind |= PK_GOLD;

  a[AB_LAST_AMT] = amount; a[AB_LAST_GOLD] = gold; a[AB_LAST_TUITION] = tuition ? share : 0; a[AB_LAST_HIRE] = hire; a[AB_LAST_XP] = xp;
  a[AB_LAST_WONDER] = wonder; a[AB_LAST_MUL] = mul; a[AB_LAST_KIND] = kind;
  a[AB_SUM_GOLD] += gold; a[AB_SUM_HIRE] += hire; a[AB_SUM_XP] += xp; a[AB_SUM_WONDER] += wonder; a[AB_PAYOUTS]++;
  return gold;
}

/** The core's timer payout. Harvest stops the timer: nothing happens and no gold is paid. */
function timerPayout(t: SimTower, amount: number, ctx: AbilityCtx): number {
  if (owns(t, 2, 2)) return 0;
  return payout(t, amount, ctx);
}

/** `n` payouts paid by the Treasury itself (Harvest); the gold share is paid here. */
function payMany(t: SimTower, n: number, ctx: AbilityCtx): number {
  let gold = 0;
  for (let i = 0; i < n; i++) gold += payout(t, t.s.income, ctx);
  if (gold > 0) ctx.addGold(gold, t.x, t.y - 0.4);
  return gold;
}

/** The path whose payout hook does the work (one per tower; the others pass the amount through unchanged). */
function payLeader(t: SimTower): number {
  if (t.paths[0] >= 2) return 0;
  if (t.paths[1] >= 1) return 1;
  if (t.paths[2] >= 2) return 2;
  return -1;
}
const payA = (t: SimTower, amount: number, ctx: AbilityCtx): number => (payLeader(t) === 0 ? timerPayout(t, amount, ctx) : amount);
const payB = (t: SimTower, amount: number, ctx: AbilityCtx): number => (payLeader(t) === 1 ? timerPayout(t, amount, ctx) : amount);
const payC = (t: SimTower, amount: number, ctx: AbilityCtx): number => (payLeader(t) === 2 ? timerPayout(t, amount, ctx) : amount);

// ---------------------------------------------------------------------------------------------------------
// Mercenaries volley
// ---------------------------------------------------------------------------------------------------------
function anyEnemy(ctx: AbilityCtx): boolean {
  const es = ctx.enemies;
  for (let i = 0; i < es.length; i++) if (es[i].alive) return true;
  return false;
}

/** Inserts e into tgt[from..from+n) sorted by key descending, keeping at most k; returns the new count. */
function topK(e: SimEnemy, key: number, from: number, n: number, k: number): number {
  if (k <= 0) return 0;
  if (n === k && key <= tgtV[from + n - 1]) return n;
  let i = n < k ? n : k - 1;
  while (i > 0 && tgtV[from + i - 1] < key) { tgt[from + i] = tgt[from + i - 1]; tgtV[from + i] = tgtV[from + i - 1]; i--; }
  tgt[from + i] = e; tgtV[from + i] = key;
  return n < k ? n + 1 : n;
}

/** Fires `hire` gold as one volley; false (nothing spent) when no enemy is alive. */
function fireVolley(t: SimTower, hire: number, ctx: AbilityCtx): boolean {
  if (!(hire > 0) || !anyEnemy(ctx)) return false;
  const shots = MERC_SHOTS;
  const hunters = owns(t, 1, 2);
  const es = ctx.enemies;
  // Bounty Hunters: the toughest (health + shield) first, then the front of the swarm (furthest along the lane).
  let nh = 0;
  if (hunters) for (let i = 0; i < es.length; i++) { const e = es[i]; if (e.alive) nh = topK(e, e.hp + e.shield, 0, nh, HUNTED); }
  let nf = 0;
  const kf = shots - nh;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (!e.alive) continue;
    let dup = false;
    for (let j = 0; j < nh; j++) if (tgt[j] === e) { dup = true; break; }
    if (!dup) nf = topK(e, e.d, nh, nf, kf);
  }
  const k = nh + nf;
  if (k === 0) return false;
  const total = (owns(t, 1, 5) ? ARMY_RATIO : MERC_RATIO) * hire * ctx.hpPerGold;
  const per = total / shots;
  const siege = owns(t, 1, 3);
  const falloff = t.s.falloff ?? SPLASH_SOFTCAP;
  const look = SHOT_LOOK.treasury[t.age];
  volleyGild = hunters ? HUNT_MUL : 0;
  try {
    for (let s = 0; s < shots; s++) {
      // shot s goes to target s (cycling when there are fewer targets); dead ones pass to the next alive
      let e: SimEnemy | null = null;
      for (let j = 0; j < k; j++) { const c = tgt[(s + j) % k]; if (c.alive) { e = c; break; } }
      if (!e) break;
      ctx.beginShot(t);
      ctx.fx.tracer(t.x, t.y, e.x, e.y, t.def.color, look, t.age);
      if (hunters && s < nh) ctx.fx.ability('treasury.mercenaries.2', e.x, e.y, e.x, e.y, e.r, t);
      if (siege) {
        const ex = e.x, ey = e.y;
        const n = ctx.query(ex, ey, SIEGE_R, true, blastBuf);
        const f = n <= falloff ? 1 : Math.sqrt(falloff / n);
        ctx.fx.ability('treasury.mercenaries.3', ex, ey, ex, ey, SIEGE_R, t);
        let hitMain = false;
        for (let b = 0; b < n; b++) {
          if (!ctx.canHit()) break;
          const o = blastBuf[b];
          if (o === e) hitMain = true;
          ctx.hurt(o, per * f, t, o === e ? 0 : F_NOHOOK);
        }
        if (!hitMain && ctx.canHit()) ctx.hurt(e, per * f, t, 0);
      } else ctx.hurt(e, per, t, 0);
    }
  } finally { volleyGild = 0; }
  for (let i = 0; i < k; i++) tgt[i] = null as unknown as SimEnemy; // drop references
  t.ab[AB_LAST_DMG] = total;
  t.ab[AB_SUM_DMG] += total;
  t.recoil = 1;
  sfx(t, 'ability', ctx);
  return true;
}

function paymasterCoins(t: SimTower, ctx: AbilityCtx): void {
  const tw = ctx.towers;
  for (let i = 0; i < tw.length; i++) {
    const o = tw[i];
    if (!paid(t, o)) continue;
    ctx.fx.ability('treasury.mercenaries.4', t.x, t.y, o.x, o.y, 0, t);
  }
}
/** Paymaster pays the troops: towers that fire, within reach. Not itself, not other Treasuries (they do not fire;
 *  their rate is the payout timer, and a faster timer would multiply income). */
function paid(t: SimTower, o: SimTower): boolean {
  if (o === t || o.type === 'treasury') return false;
  const dx = o.x - t.x, dy = o.y - t.y;
  return dx * dx + dy * dy <= PAY_REACH * PAY_REACH + 1e-6;
}

// ---------------------------------------------------------------------------------------------------------
// Patron and Wonder
// ---------------------------------------------------------------------------------------------------------
function wonderPrice(t: SimTower, ctx: AbilityCtx): void {
  if (t.ab[AB_WONDER_COST] > 0 || !(ctx.waveGold > 0)) return;
  t.ab[AB_WONDER_COST] = WONDER_COST * ctx.waveGold * Math.pow(WONDER_GROWTH, t.ab[AB_WONDERS]);
}

/** Wonder progress 1:1; at most one Wonder finishes per payout (overflow carries to the next). A Wonder is priced
 *  only once wave gold is known, so a zero price can never hand out free perks. */
function addWonder(t: SimTower, v: number, ctx: AbilityCtx): void {
  const a = t.ab;
  a[AB_WONDER_PROG] += v;
  wonderPrice(t, ctx);
  if (a[AB_WONDER_COST] > 0 && a[AB_WONDER_PROG] >= a[AB_WONDER_COST]) {
    a[AB_WONDER_PROG] -= a[AB_WONDER_COST];
    a[AB_WONDERS]++;
    a[AB_WONDER_COST] = 0;
    ctx.queueEpic('wonder');
    ctx.fx.ability('treasury.patron.5', t.x, t.y, t.x, t.y, a[AB_WONDERS], t); // r = Wonders finished so far
    sfx(t, 'ability_big', ctx);
    wonderPrice(t, ctx);
  }
  wonderMeter(t);
}
function wonderMeter(t: SimTower): void {
  const c = t.ab[AB_WONDER_COST];
  t.meter = c > 0 ? Math.min(1, t.ab[AB_WONDER_PROG] / c) : 0;
  t.pips = t.ab[AB_WONDERS]; t.pipsMax = t.ab[AB_WONDERS]; // finished Wonders stay drawn
}

// ---------------------------------------------------------------------------------------------------------
// Gold Dust and Golden Road
// ---------------------------------------------------------------------------------------------------------
function findZone(T: SimTower[], t: SimTower): number {
  for (let i = 0; i < T.length; i++) if (T[i] === t) return i;
  return -1;
}
function dropZone(T: SimTower[], Z: SimZone[], i: number, ctx: AbilityCtx, kind: 'dust' | 'road'): void {
  const z = Z[i];
  if (z.src === T[i] && z.kind === kind && ctx.time < z.until) ctx.removeZone(z);
  T[i] = T[T.length - 1]; Z[i] = Z[Z.length - 1];
  T.pop(); Z.pop();
}
function removeZoneOf(t: SimTower, ctx: AbilityCtx): void {
  const s = st(ctx);
  let i = findZone(s.dustT, t); if (i >= 0) dropZone(s.dustT, s.dustZ, i, ctx, 'dust');
  i = findZone(s.roadT, t); if (i >= 0) dropZone(s.roadT, s.roadZ, i, ctx, 'road');
}

/** Moves (or lays) this Treasury's one dust patch onto the nearest lane point; false if the lane is too far. */
function dropDust(t: SimTower, ctx: AbilityCtx): boolean {
  const d = ctx.nearestLane(t.x, t.y);
  if (ctx.near.dist > DUST_REACH) return false;
  const p = ctx.path.at(d, 0, pt);
  const s = st(ctx);
  const i = findZone(s.dustT, t);
  let z: SimZone;
  if (i >= 0 && s.dustZ[i].src === t && s.dustZ[i].kind === 'dust' && ctx.time < s.dustZ[i].until) z = s.dustZ[i];
  else {
    z = ctx.zone(t, 'dust');
    if (i >= 0) s.dustZ[i] = z; else { s.dustT.push(t); s.dustZ.push(z); }
  }
  z.x = p.x; z.y = p.y; z.x1 = p.x; z.y1 = p.y; z.r = DUST_R; z.r0 = DUST_R; z.born = ctx.time; z.until = ctx.time + DUST_DUR;
  z.d = d; z.dps = 0; z.base = 0; z.fam = 'treasury';
  ctx.fx.ability('treasury.toll.2', p.x, p.y, p.x, p.y, DUST_R, t);
  return true;
}

/** Lays this Treasury's permanent road on the 3 tiles of lane nearest to it (once). */
function ensureRoad(t: SimTower, ctx: AbilityCtx): void {
  const s = st(ctx);
  const i = findZone(s.roadT, t);
  if (i >= 0) return;
  const d = ctx.nearestLane(t.x, t.y);
  if (ctx.near.dist > DUST_REACH) return;
  const len = ctx.path.len;
  let d0 = d - ROAD_LEN / 2, d1 = d + ROAD_LEN / 2;
  if (d0 < 0) { d1 -= d0; d0 = 0; }
  if (d1 > len) { d0 = Math.max(0, d0 - (d1 - len)); d1 = len; }
  const z = ctx.zone(t, 'road');
  ctx.path.at(d0, 0, pt); z.x = pt.x; z.y = pt.y;
  ctx.path.at(d1, 0, pt); z.x1 = pt.x; z.y1 = pt.y;
  z.r = ROAD_HALF; z.r0 = ROAD_HALF; z.born = ctx.time; z.until = Infinity;
  z.d = (d0 + d1) / 2; z.dps = 0; z.base = 0; z.fam = 'treasury';
  s.roadT.push(t); s.roadZ.push(z);
  // a road replaces the dust patch
  const j = findZone(s.dustT, t); if (j >= 0) dropZone(s.dustT, s.dustZ, j, ctx, 'dust');
  ctx.fx.ability('treasury.toll.5', z.x, z.y, z.x1, z.y1, ROAD_HALF, t);
}

function stillOwns(t: SimTower, k: number, ctx: AbilityCtx): boolean {
  return t.paths[0] >= k && ctx.towerById(t.id) === t;
}

function tickZones(ctx: AbilityCtx): void {
  const s = st(ctx);
  // dust patches
  for (let i = s.dustT.length - 1; i >= 0; i--) {
    const t = s.dustT[i], z = s.dustZ[i];
    if (!stillOwns(t, 2, ctx) || t.paths[0] >= 5 || z.src !== t || z.kind !== 'dust') { dropZone(s.dustT, s.dustZ, i, ctx, 'dust'); continue; }
    if (ctx.time >= z.until) continue; // expired: the core recycles it; a new payout lays a new one
    const n = ctx.query(z.x, z.y, z.r, true, qbuf);
    for (let k = 0; k < n; k++) {
      const e = qbuf[k];
      if (!ctx.full) slow(e, DUST_SLOW, LINGER, t, ctx);
      gild(e, DUST_GILD, LINGER, ctx);
    }
  }
  // roads: effect by lane distance (the strip follows bends exactly)
  for (let i = s.roadT.length - 1; i >= 0; i--) {
    const t = s.roadT[i], z = s.roadZ[i];
    if (!stillOwns(t, 5, ctx) || z.src !== t || z.kind !== 'road') { dropZone(s.roadT, s.roadZ, i, ctx, 'road'); continue; }
    const mx = (z.x + z.x1) / 2, my = (z.y + z.y1) / 2;
    const n = ctx.query(mx, my, ROAD_LEN / 2 + 1, true, qbuf);
    for (let k = 0; k < n; k++) {
      const e = qbuf[k];
      if (Math.abs(e.d - z.d) > ROAD_LEN / 2) continue;
      if (!ctx.full) slow(e, ROAD_SLOW, LINGER, t, ctx);
      gild(e, ROAD_GILD, LINGER, ctx);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Shakedown: pays SHAKE_STEP of kill gold for each SHAKE_STEP of max health lost while within reach
// ---------------------------------------------------------------------------------------------------------
function tickShakedown(t: SimTower, ctx: AbilityCtx, s: TState): void {
  const n = ctx.query(t.x, t.y, SHAKE_R, false, qbuf);
  for (let k = 0; k < n; k++) {
    const e = qbuf[k];
    if (e.r < BIG_R || !e.alive || e.shakePaid >= SHAKE_MAX - 1e-9) continue;
    let slot = -1, free = -1;
    for (let i = 0; i < SHAKE_CAP; i++) {
      const c = s.shE[i];
      if (c === e) { slot = i; break; }
      if (c === null && free < 0) free = i;
    }
    if (slot < 0) {
      if (free < 0) continue; // tracker full: this enemy waits
      s.shE[free] = e; s.shHp[free] = e.hp; s.shAcc[free] = 0; s.shStamp[free] = s.stamp;
      continue;
    }
    if (s.shStamp[slot] === s.stamp) continue; // already counted this tick (overlapping Shakedowns pay once)
    s.shStamp[slot] = s.stamp;
    const lost = s.shHp[slot] - e.hp;
    s.shHp[slot] = e.hp;
    if (!(lost > 0)) continue;
    const max = e.maxHp0 > 0 ? e.maxHp0 : e.maxHp;
    s.shAcc[slot] += lost / max;
    let paidNow = 0;
    while (s.shAcc[slot] >= SHAKE_STEP - 1e-9 && e.shakePaid + SHAKE_STEP <= SHAKE_MAX + 1e-9) {
      s.shAcc[slot] -= SHAKE_STEP;
      e.shakePaid += SHAKE_STEP;
      paidNow += SHAKE_STEP;
    }
    if (paidNow > 0) {
      const g = paidNow * e.gold * ctx.mods.gold;
      ctx.addGold(g, e.x, e.y - e.r);
      t.ab[AB_SUM_SHAKE] += g;
      ctx.fx.ability('treasury.toll.3', e.x, e.y, t.x, t.y, e.r, t);
    }
  }
}
/** Frees trackers of enemies that died or were not near any Shakedown this tick (loss elsewhere is not paid). */
function sweepShakedown(s: TState): void {
  for (let i = 0; i < SHAKE_CAP; i++) {
    const e = s.shE[i];
    if (e !== null && (!e.alive || s.shStamp[i] !== s.stamp)) s.shE[i] = null;
  }
}

// ---------------------------------------------------------------------------------------------------------
// The family step
// ---------------------------------------------------------------------------------------------------------
function stepFamily(_dt: number, ctx: AbilityCtx): void {
  const s = st(ctx);
  // Lucky Strike coin sprays queued by killToll (kill() may not query)
  if (s.nl > 0) {
    for (let i = 0; i < s.nl; i++) {
      const x = s.lkX[i], y = s.lkY[i], t = s.lkT[i];
      s.lkT[i] = null;
      const n = ctx.query(x, y, LUCKY_R, true, qbuf);
      for (let k = 0; k < n; k++) gild(qbuf[k], DUST_GILD, LINGER, ctx);
      ctx.fx.ability('treasury.toll.4', x, y, x, y, LUCKY_R, t);
      if (t) sfx(t, 'bonus', ctx);
    }
    s.nl = 0;
  }
  if (ctx.time < s.next) return;
  s.next = ctx.time + TICK;
  s.stamp++;
  const tw = ctx.towers;
  for (let i = 0; i < tw.length; i++) {
    const t = tw[i];
    if (t.type !== 'treasury') continue;
    if (t.paths[0] >= 5) ensureRoad(t, ctx);
    if (t.paths[0] >= 3) tickShakedown(t, ctx, s);
    if (t.paths[1] >= 1 && t.ab[AB_BANK] > 0 && fireVolley(t, t.ab[AB_BANK], ctx)) t.ab[AB_BANK] = 0;
    if (t.paths[2] >= 5) { wonderPrice(t, ctx); wonderMeter(t); }
  }
  sweepShakedown(s);
  tickZones(ctx);
}

// ---------------------------------------------------------------------------------------------------------
// Auras: Paymaster and Patron (recompute; strongest wins)
// ---------------------------------------------------------------------------------------------------------
function paymasterAura(t: SimTower, ctx: AbilityCtx): void {
  const tw = ctx.towers;
  for (let i = 0; i < tw.length; i++) {
    const o = tw[i];
    if (!paid(t, o)) continue;
    if (PAY_MUL > o.payRate) o.payRate = PAY_MUL;
    o.marks |= TM_PAID;
  }
}
function patronAura(t: SimTower, ctx: AbilityCtx): void {
  const tw = ctx.towers;
  for (let i = 0; i < tw.length; i++) {
    const o = tw[i];
    if (o === t) continue; // not the Treasury itself (its own age step stays the reduced x1.6 one, at full price)
    const dx = o.x - t.x, dy = o.y - t.y;
    if (dx * dx + dy * dy > PATRON_REACH * PATRON_REACH + 1e-6) continue;
    if (PATRON_MUL < o.patron) o.patron = PATRON_MUL;
    o.marks |= TM_PATRON;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Harvest
// ---------------------------------------------------------------------------------------------------------
function harvestClear(t: SimTower, wave: number, ctx: AbilityCtx): void {
  if (t.ab[AB_HARVEST_WAVE] >= wave) return; // once per wave
  t.ab[AB_HARVEST_WAVE] = wave;
  payMany(t, HARVEST_N, ctx);
  ctx.fx.ability('treasury.patron.2', t.x, t.y, t.x, t.y, HARVEST_N, t);
  ctx.fx.text(t.x, t.y - 0.8, 'HARVEST', 'info', t.def.color);
  sfx(t, 'bonus', ctx);
}
function harvestCall(t: SimTower, wave: number, ctx: AbilityCtx): void {
  if (t.ab[AB_CALL_WAVE] >= wave) return; // once per called wave
  t.ab[AB_CALL_WAVE] = wave;
  payMany(t, HARVEST_CALL, ctx);
  ctx.fx.ability('treasury.patron.2', t.x, t.y, t.x, t.y, HARVEST_CALL, t);
}

// ---------------------------------------------------------------------------------------------------------
export const treasury = defineFamily('treasury', {
  // A. Toll: The lane pays: kills, bosses and gold dust near it pay more.
  A: [
    // Toll Booth: kill gold x2 within 2 tiles (killToll, read by the core in kill()).
    tier('treasury.toll.1', {}),
    // Gold Dust: every payout moves this Treasury's one dust patch onto the nearest lane (4 Hz: slow + gild).
    tier('treasury.toll.2', { payout: payA, sold: removeZoneOf }),
    // Shakedown: stepFamily (4 Hz) pays big enemies' health loss near it; its share counts inside the x4 cap.
    tier('treasury.toll.3', {}),
    // Lucky Strike: 1 in 8 toll-zone kills pay the x4 cap (killToll) and gild around them (stepFamily).
    tier('treasury.toll.4', {}),
    // Golden Road: a permanent road replaces the dust.
    tier('treasury.toll.5', { picked: ensureRoad, built: ensureRoad, sold: removeZoneOf }),
  ],
  // B. Mercenaries: Gold that fights: payouts hire volleys that strike the swarm.
  B: [
    tier('treasury.mercenaries.1', { payout: payB }),
    tier('treasury.mercenaries.2', {}), // Bounty Hunters: inside fireVolley / killToll
    tier('treasury.mercenaries.3', {}), // Siege Crew: inside fireVolley
    tier('treasury.mercenaries.4', { aura: paymasterAura }),
    tier('treasury.mercenaries.5', {}), // Private Army: inside payout (whole payout hired, ratio 3)
  ],
  // C. Patron: The long game: cheaper ages, wave harvests, XP and Wonders.
  C: [
    tier('treasury.patron.1', { aura: patronAura }),
    tier('treasury.patron.2', { payout: payC, waveClear: harvestClear, waveCall: harvestCall }),
    tier('treasury.patron.3', {}), // Tuition: inside payout
    tier('treasury.patron.4', {}), // Jackpot: inside payout
    tier('treasury.patron.5', {
      picked: (t, ctx) => { wonderPrice(t, ctx); wonderMeter(t); },
      cardVars: (_t, vars, ctx) => { vars.wave_gold = ctx ? ctx.waveGold : NaN; },
    }),
  ],
}, { stepFamily });
