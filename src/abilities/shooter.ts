// Shooter abilities: three paths, 5 tiers each. Owner: the shooter ability agent.
//
// The Shooter fires more often than any other tower, so everything here is on the hottest paths of the game:
//  - one family fire function (a copy of game.ts firePulse, extended) does targets, spare shots, piercing,
//    Focus Fire, Barrage and Golden Shot, with module-level buffers only;
//  - per-hit tiers (Ricochet, Shred, Pinning Fire, Deep Pierce, Firestorm) are small preHit/hit hooks;
//  - secondary damage (Ricochet bounces, Shrapnel fragments) uses F_NOHOOK and never recurses;
//  - tracers go through ctx.tracer (the core keeps one per target slot per 1/30 s); above 15 shots/s the module
//    also thins them to one batch per STREAM_GAP (tracers live ~0.09 s, so the batches join into a stream line);
//  - sounds go through ctx.towerSound (at most one per tower per 60 ms), with pitch/volume from one shared object.
// Numbers come from src/data/abilities.ts through num().
import { defineFamily, num, tier } from './define';
import { TIERS, type TierId } from '../data/abilities';
import {
  F_CRIT, F_DOT, F_FORCECRIT, F_NOHOOK, F_PIERCE, F_QUIET, MAX_MULTI, SYN_GUN_FEED,
  type AbilityCtx, type HitMod, type SimEnemy, type SimTower,
} from './api';
import { burn, expose, isSlowed, shred, slow } from './statuses';
import { EF_FAMILY, TM_SPUN } from '../data/marks';
import { AGES, fireSound } from '../audio-map';
import type { PlayOptions, SoundName } from '../audio';

// ---------------------------------------------------------------- numbers (generated data)
/** A tier number that may not be in the data yet (new keys proposed to the balance agent): `def` until it is. */
function numOr(id: TierId, key: string, def: number): number {
  const v = TIERS[id].numbers[key];
  return typeof v === 'number' ? v : def;
}
const V1_EXTRA = num('shooter.volley.1', 'extra_targets');
const V2_EXTRA = num('shooter.volley.2', 'extra_targets');           // total (+2), so this tier adds V2 - V1
// Side shots: the targets the Volley tiers add (and Triple Shot's spare shots) take this share of a shot. Targets
// from anywhere else (the Twin Feed item) stay full shots, so a Volley tier always adds to them.
const SIDE = numOr('shooter.volley.1', 'side_damage', 1);
const RICO_R = num('shooter.volley.3', 'bounce_range');
const RICO_MAX = num('shooter.volley.3', 'max_bounces');
const FRAG_N = num('shooter.volley.4', 'fragments');
const FRAG_R = num('shooter.volley.4', 'radius');
const FRAG_SHARE = num('shooter.volley.4', 'damage_share');           // share of the VICTIM's max health
const BAR_EVERY = num('shooter.volley.5', 'every');
const BAR_MAX = num('shooter.volley.5', 'max_targets');
const HAIL_RANGE = num('shooter.hailstorm.1', 'range_mul');
const HAIL_RATE = num('shooter.hailstorm.1', 'rate_mul');
const WU_PER_S = num('shooter.hailstorm.2', 'per_second');
const WU_MAX = num('shooter.hailstorm.2', 'max');
const WU_RESET = num('shooter.hailstorm.2', 'reset_after');
const SHRED_STEP = num('shooter.hailstorm.3', 'cracked_per_hit');
const SHRED_CAP = num('shooter.hailstorm.3', 'cracked_cap');
const SHRED_TIME = num('shooter.hailstorm.3', 'duration');
const SHRED_SHIELD = num('shooter.hailstorm.3', 'shield_mul');
const SHRED_EXPOSED = numOr('shooter.hailstorm.3', 'exposed', 0.1);  // Exposed while Cracked is at the cap
const FOCUS_STEP = num('shooter.hailstorm.4', 'per_hit');
const FOCUS_MAX = num('shooter.hailstorm.4', 'max');
const FOCUS_N = Math.ceil(FOCUS_MAX / FOCUS_STEP - 1e-9);               // hits in a row to reach the cap
const FS_MAX = num('shooter.hailstorm.5', 'windup_max');
const FS_BURN = num('shooter.hailstorm.5', 'burn_share');
// burn_time (2 s) equals the shared Burning duration (statuses.BURN_TIME); burn() always uses that.
const EAGLE_RANGE = num('shooter.longshot.1', 'range_mul');
const EAGLE_RATE = num('shooter.longshot.1', 'rate_mul');
const PIERCE_N = num('shooter.longshot.2', 'pierce');
const PIERCE_L = num('shooter.longshot.2', 'length');
const PIERCE_D = num('shooter.longshot.2', 'damage');
const PIERCE_W = 0.2;                                                  // "within 0.2 tiles of it" (rule text)
const PIN_SLOW = num('shooter.longshot.3', 'slow');
const PIN_TIME = num('shooter.longshot.3', 'slow_time');
const PIN_CRIT = num('shooter.longshot.3', 'crit_bonus');
const DEEP_N = num('shooter.longshot.4', 'pierce');
const DEEP_L = num('shooter.longshot.4', 'length');
const DEEP_D = num('shooter.longshot.4', 'damage');
const GOLD_EVERY = num('shooter.longshot.5', 'every');
const GOLD_MUL = num('shooter.longshot.5', 'damage_mul');
const GOLD_W = num('shooter.longshot.5', 'width');
const GOLD_FALL = num('shooter.longshot.5', 'falloff_from');

// ---------------------------------------------------------------- engine constants (not balance numbers)
const STREAM_RATE = 15;         // above this many shots per second a tower draws a stream instead
const STREAM_GAP = 0.08;        // one tracer batch per 0.08 s: tracers live ~0.09 s, so they join into a line
const FX_GAP = 1 / 30;          // Ricochet zig-zags per tower
const DYN_GAP = 0.25;           // dynRate written at most 4 times a second
const FOCUS_FX_GAP = 0.25;      // Focus Fire reticle refresh
const EF_SHRAP = EF_FAMILY.shooter; // this enemy was killed by a Shrapnel tower and owes fragments
const HIT_CAP = 48;

// ---------------------------------------------------------------- per-tower slots (t.ab)
const S_TRACER_AT = 0;  // next time a tracer batch may be drawn (stream thinning above 15 shots/s)
// slot 1 was the module's own sound gate (now ctx.towerSound); left unused
const S_FX_AT = 2;      // next time a Ricochet zig-zag may be drawn
const S_FIRE_UNTIL = 3; // Wind-Up: fired recently while time < this
const S_SPIN = 4;       // Wind-Up: current bonus (0..cap); > 0 also means "this module wrote dynRate"
const S_DYN_AT = 5;     // Wind-Up: next dynRate write
const S_LOCK_ID = 6;    // Focus Fire: id of the locked main target
const S_LOCK_N = 7;     // Focus Fire: hits in a row on it (0..50)
const S_BAR_N = 8;      // Barrage counter (0..7)
const S_GOLD_N = 9;     // Golden Shot counter (0..11)
const S_FOCUS_FX_AT = 10;

// ---------------------------------------------------------------- module scratch (no allocation per call)
const TGT: SimEnemy[] = [];   // main targets / barrage targets
const LINE: SimEnemy[] = [];  // pierce and golden line
const BOUNCE: SimEnemy[] = []; // Ricochet search
const FRAG: SimEnemy[] = [];  // Shrapnel search
const SND: PlayOptions = { vol: 1, pitch: 1 };  // reused for every sound (no allocation)
const FIRE_SND: readonly SoundName[] = AGES.map((a) => fireSound('shooter', a));

// State of the shot being fired by fire() (hit hooks run synchronously inside ctx.hurt and read it).
let curT: SimTower | null = null; // tower whose fire() is running
let curPd = 0;                    // damage passed to the hurt() in progress (pre-crit)
let curMark = 0;                  // shot mark of the running shot
let bounceMark = -1;              // shot mark the bounce budget belongs to
let bounceLeft = 0;               // Ricochet bounces left in this shot (per projectile in a Barrage)
let inFrag = false;               // Shrapnel fragments are being dealt: their kills make no fragments

/** Synergy nodes that count the gun's secondary hits (Charge Feed; src/abilities/synergies.ts sets it): called
 *  after a Ricochet bounce or a Shrapnel fragment of t landed on e, only for a module that carries SYN_GUN_FEED. */
export const gunSynergy = { secondary: null as ((t: SimTower, e: SimEnemy, ctx: AbilityCtx) => void) | null };
function told(t: SimTower, e: SimEnemy, ctx: AbilityCtx): void { if (gunSynergy.secondary) gunSynergy.secondary(t, e, ctx); }

/** Damage of the hit in progress for t (falls back to the tower's damage for hits from outside fire()). */
function hitDmg(t: SimTower): number { return curT === t ? curPd : t.s.dmg; }

// ---------------------------------------------------------------- per-game state: Shrapnel ring
interface ShooterState { ringE: (SimEnemy | null)[]; ringT: (SimTower | null)[]; ringD: Float64Array; head: number }
const RING = 128;
function initState(): ShooterState {
  return { ringE: new Array<SimEnemy | null>(RING).fill(null), ringT: new Array<SimTower | null>(RING).fill(null), ringD: new Float64Array(RING), head: 0 };
}

// ---------------------------------------------------------------- fire
/** One projectile: hit e, then pierce behind it. Draws its tracer (to the last enemy pierced) in target slot
 *  `slot`, or none when slot < 0. */
function projectile(t: SimTower, e: SimEnemy, mul: number, extraMul: number, pierce: boolean, slot: number, ctx: AbilityCtx): void {
  if (!e.alive || !ctx.canHit()) return;
  const ex = e.x, ey = e.y;
  let endX = ex, endY = ey;
  e.mark = curMark;
  curPd = t.s.dmg * mul;
  ctx.hurt(e, curPd, t, F_CRIT);
  const lp = t.paths[2];
  if (pierce && lp >= 2) {
    const deep = lp >= 4;
    const maxN = deep ? DEEP_N : PIERCE_N, len = deep ? DEEP_L : PIERCE_L;
    let ux = ex - t.x, uy = ey - t.y;
    const l = Math.hypot(ux, uy) || 1;
    ux /= l; uy /= l;
    const n = ctx.line(ex, ey, ex + ux * len, ey + uy * len, PIERCE_W, LINE);
    const pd = t.s.dmg * (deep ? DEEP_D : PIERCE_D) * extraMul;
    let k = 0;
    for (let i = 0; i < n && k < maxN; i++) {
      const o = LINE[i];
      if (o === e || o.mark === curMark || !o.alive) continue;
      if (!ctx.canHit()) break;
      o.mark = curMark;
      endX = o.x; endY = o.y;
      curPd = pd;
      ctx.hurt(o, pd, t, F_CRIT | (k >= 2 ? F_QUIET : 0));
      k++;
    }
  }
  if (slot >= 0) ctx.tracer(t, slot, endX, endY);
}

/** Golden Shot: x15, always crits, every enemy on the line to the end of the range (crowd falloff). */
function golden(t: SimTower, e: SimEnemy, mul: number, extraMul: number, ctx: AbilityCtx): void {
  let ux = e.x - t.x, uy = e.y - t.y;
  const l = Math.hypot(ux, uy) || 1;
  ux /= l; uy /= l;
  const x1 = t.x + ux * t.s.range, y1 = t.y + uy * t.s.range;
  let n = ctx.line(t.x, t.y, x1, y1, GOLD_W, LINE);
  if (n > HIT_CAP) n = HIT_CAP;
  const f = n <= GOLD_FALL ? 1 : Math.sqrt(GOLD_FALL / n);
  const base = t.s.dmg * GOLD_MUL * f;
  for (let i = 0; i < n; i++) {
    const o = LINE[i];
    if (!o.alive) continue;
    if (!ctx.canHit()) break;
    o.mark = curMark;
    curPd = base * (o === e ? mul : extraMul);
    ctx.hurt(o, curPd, t, F_CRIT | F_FORCECRIT | (i >= 4 ? F_QUIET : 0));
  }
  ctx.fx.ability('shooter.longshot.5', t.x, t.y, x1, y1, GOLD_W, t);
}

function fire(t: SimTower, ctx: AbilityCtx): boolean {
  const ab = t.ab, time = ctx.time;
  const pa = t.paths[0], pb = t.paths[1], pc = t.paths[2];
  // Wind-Up was taken away by a changed pick: undo what it wrote (its step hook no longer runs).
  if (pb < 2 && ab[S_SPIN] > 0) { ab[S_SPIN] = 0; t.dynRate = 1; t.meter = -1; t.marks &= ~TM_SPUN; }

  const k = 1 + t.s.multi;
  // targets [0, full) are full shots; the Volley tiers' own extra targets come last and are side shots
  const full = SIDE === 1 ? k : Math.max(1, k - (pa >= 2 ? V2_EXTRA : pa >= 1 ? V1_EXTRA : 0));
  const barrage = pa >= 5 && ab[S_BAR_N] + 1 >= BAR_EVERY;
  const gold = pc >= 5 && ab[S_GOLD_N] + 1 >= GOLD_EVERY;
  const n = ctx.targets(t, barrage ? Math.max(k, BAR_MAX) : k, TGT);
  if (n === 0) return false;
  const main = TGT[0];
  const mark = ctx.beginShot(t);
  curT = t; curMark = mark;
  bounceMark = mark; bounceLeft = RICO_MAX;
  for (let i = 0; i < n; i++) TGT[i].mark = mark; // other main targets are not pierced or bounced into

  // fired(): turn the head, recoil
  t.aim = main;
  t.angle = Math.atan2(main.y - t.y, main.x - t.x);
  t.recoil = 1;
  ctx.fx.towerEvent(t, 'fire');

  // Focus Fire: hits in a row on the same main target
  let mul = 1, extraMul = 1;
  if (pb >= 4) {
    if (ab[S_LOCK_ID] === main.id) { if (ab[S_LOCK_N] < FOCUS_N) ab[S_LOCK_N]++; }
    else { ab[S_LOCK_ID] = main.id; ab[S_LOCK_N] = 0; }
    const bonus = Math.min(FOCUS_MAX, FOCUS_STEP * ab[S_LOCK_N]); // exact cap even if max is not a whole step
    mul = 1 + bonus; extraMul = 1 + bonus * 0.5;
    if (bonus > 0 && time >= ab[S_FOCUS_FX_AT]) {
      ab[S_FOCUS_FX_AT] = time + FOCUS_FX_GAP;
      ctx.fx.ability('shooter.hailstorm.4', main.x, main.y, main.x, main.y, bonus, t);
    }
  }

  // tracers: the core coalesces per slot (1/30 s); a stream (> 15 shots/s) is thinned further here
  let draw = true;
  if (t.s.rate * t.dynRate * (t.dynRateIn ?? 1) > STREAM_RATE) {
    draw = time >= ab[S_TRACER_AT];
    if (draw) ab[S_TRACER_AT] = time + STREAM_GAP;
  }

  if (barrage) {
    for (let i = 0; i < n && ctx.canHit(); i++) {
      bounceLeft = RICO_MAX; // every barrage shot carries its own bounces
      // (a Golden Shot that falls on a Barrage shot is fired at the main target, not lost: every 24th shot was)
      if (i === 0 && gold) golden(t, main, mul, extraMul, ctx);
      else { const sh = i < full ? 1 : SIDE; projectile(t, TGT[i], (i === 0 ? mul : extraMul) * sh, extraMul * sh, true, -1, ctx); }
    }
    ctx.fx.ability('shooter.volley.5', t.x, t.y, t.x, t.y, t.s.range, t);
  } else {
    const m = n < k ? n : k;
    for (let i = 0; i < m; i++) {
      const sh = i < full ? 1 : SIDE;
      if (i === 0 && gold) golden(t, main, mul, extraMul, ctx);
      else projectile(t, TGT[i], (i === 0 ? mul : extraMul) * sh, extraMul * sh, true, draw ? i : -1, ctx);
    }
    // Triple Shot: spare shots go into the main target (own crit roll each)
    if (pa >= 2) for (let s = n; s < k; s++) { const sh = s < full ? 1 : SIDE; projectile(t, main, mul * sh, extraMul * sh, false, draw ? s : -1, ctx); }
  }
  curT = null;

  // Hailstorm: higher and quieter so the stream is not louder than the board; Wind-Up: pitch rises with spin;
  // Golden Shot: louder and lower.
  if (gold) { SND.vol = 1; SND.pitch = 0.75; }
  else { SND.vol = pb >= 1 ? 0.7 : 1; SND.pitch = (pb >= 1 ? 1.1 : 1) + 0.15 * ab[S_SPIN]; }
  ctx.towerSound(t, FIRE_SND[t.age], SND);
  return true;
}

// ---------------------------------------------------------------- Ricochet (hit hook, volley.3)
function ricochet(t: SimTower, e: SimEnemy, _taken: number, crit: boolean, ctx: AbilityCtx): void {
  if (!crit || ctx.hitFlags & F_DOT) return;
  const mark = ctx.shotMark;
  if (bounceMark !== mark) { bounceMark = mark; bounceLeft = RICO_MAX; }
  e.mark = mark;
  const dmg = hitDmg(t);
  const flags = F_NOHOOK | (t.paths[2] >= 4 ? F_PIERCE : 0);
  const pin = t.paths[2] >= 3;
  let cur = e;
  let b = 0;
  while (bounceLeft > 0 && ctx.canHit()) {
    const n = ctx.query(cur.x, cur.y, RICO_R, true, BOUNCE);
    let best: SimEnemy | null = null, bd = Infinity;
    for (let i = 0; i < n; i++) {
      const o = BOUNCE[i];
      if (o === cur || o.mark === mark || !o.alive) continue;
      const d = (o.x - cur.x) * (o.x - cur.x) + (o.y - cur.y) * (o.y - cur.y);
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) break;
    bounceLeft--; b++;
    best.mark = mark;
    // fresh crit roll (bounces skip hooks, so Pinning Fire's bonus is added here)
    let ch = t.s.crit + (pin && isSlowed(best, ctx.time) ? PIN_CRIT : 0);
    if (ch > 1) ch = 1;
    const c = ch > 0 && ctx.rnd() < ch;
    ctx.hurt(best, dmg, t, flags | (c ? F_FORCECRIT : 0));
    if (t.hk.flags & SYN_GUN_FEED) told(t, best, ctx);
    if (ctx.time >= t.ab[S_FX_AT]) {
      ctx.fx.ability('shooter.volley.3', cur.x, cur.y, best.x, best.y, b, t);
      if (b >= RICO_MAX || !c) t.ab[S_FX_AT] = ctx.time + FX_GAP;
    }
    if (c) { SND.vol = 0.8; SND.pitch = 1 + 0.15 * b; ctx.towerSound(t, 'crit', SND); } // rises per bounce
    if (!c) break;
    cur = best;
  }
}

// ---------------------------------------------------------------- Shrapnel (kill hook + family onDeath, volley.4)
function shrapnelKill(t: SimTower, e: SimEnemy, ctx: AbilityCtx): void {
  if (inFrag) return; // fragment kills make no more fragments
  const st = ctx.famState('shooter', initState);
  const i = st.head;
  st.ringE[i] = e; st.ringT[i] = t; st.ringD[i] = e.maxHp * FRAG_SHARE; // what each fragment carries (pre-cap)
  st.head = (i + 1) % RING;
  e.eflags |= EF_SHRAP; // the core queues the death (listensDeaths); onDeath pays the fragments
}

function onDeath(e: SimEnemy, _killer: SimTower | null, ctx: AbilityCtx): void {
  if (!(e.eflags & EF_SHRAP)) return;
  e.eflags &= ~EF_SHRAP;
  const st = ctx.famState('shooter', initState);
  let slot = -1;
  for (let j = 1; j <= RING; j++) {
    const i = (st.head - j + RING) % RING;
    if (st.ringE[i] === e) { slot = i; break; }
  }
  if (slot < 0) return; // overwritten (more than 128 pending): dropped, like the queue cap
  const t = st.ringT[slot]!, dmg = st.ringD[slot];
  st.ringE[slot] = null; st.ringT[slot] = null;
  // the FRAG_N nearest living enemies within FRAG_R
  const n = ctx.query(e.x, e.y, FRAG_R, true, FRAG);
  let a: SimEnemy | null = null, b: SimEnemy | null = null, c: SimEnemy | null = null;
  let da = Infinity, db = Infinity, dc = Infinity;
  for (let i = 0; i < n; i++) {
    const o = FRAG[i];
    const d = (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y);
    if (d < da) { c = b; dc = db; b = a; db = da; a = o; da = d; }
    else if (d < db) { c = b; dc = db; b = o; db = d; }
    else if (d < dc) { c = o; dc = d; }
  }
  ctx.fx.ability('shooter.volley.4', e.x, e.y, e.x, e.y, FRAG_R, t);
  if (!(dmg > 0)) return;
  const flags = F_NOHOOK | F_QUIET | (t.paths[2] >= 4 ? F_PIERCE : 0);
  inFrag = true;
  // a share of the victim's max health, through pctHurt: capped at PCT_HIT_MUL x the tower's own hit
  if (a && FRAG_N >= 1) ctx.pctHurt(a, dmg / a.maxHp, t, flags);
  if (b && FRAG_N >= 2) ctx.pctHurt(b, dmg / b.maxHp, t, flags);
  if (c && FRAG_N >= 3) ctx.pctHurt(c, dmg / c.maxHp, t, flags);
  inFrag = false;
  if (t.hk.flags & SYN_GUN_FEED) { if (a) told(t, a, ctx); if (b) told(t, b, ctx); if (c) told(t, c, ctx); }
}

// ---------------------------------------------------------------- Wind-Up / Firestorm (hailstorm.2, .5)
function windUpCap(t: SimTower): number { return t.paths[1] >= 5 ? FS_MAX : WU_MAX; }

function windUpStep(t: SimTower, dt: number, ctx: AbilityCtx): void {
  const ab = t.ab, cap = windUpCap(t);
  let spin = ab[S_SPIN];
  if (ctx.time < ab[S_FIRE_UNTIL]) { spin += WU_PER_S * dt; if (spin > cap) spin = cap; }
  else spin = 0;
  ab[S_SPIN] = spin;
  t.meter = spin / cap;
  if (ctx.time >= ab[S_DYN_AT] || (spin === 0 && t.dynRate !== 1)) {
    ab[S_DYN_AT] = ctx.time + DYN_GAP;
    t.dynRate = 1 + spin;
  }
  if (t.paths[1] >= 5 && spin >= cap) t.marks |= TM_SPUN; else t.marks &= ~TM_SPUN;
}

function windUpShot(t: SimTower, _free: boolean, ctx: AbilityCtx): void { t.ab[S_FIRE_UNTIL] = ctx.time + WU_RESET; }

function firestormHit(t: SimTower, e: SimEnemy, taken: number, _crit: boolean, ctx: AbilityCtx): void {
  if (!e.alive || t.ab[S_SPIN] < FS_MAX || ctx.hitFlags & F_DOT) return;
  burn(e, taken * FS_BURN, hitDmg(t), t, ctx);
}

// ---------------------------------------------------------------- counters (Barrage, Golden Shot)
function barrageShot(t: SimTower): void {
  let c = t.ab[S_BAR_N] + 1;
  if (c >= BAR_EVERY) c = 0;
  t.ab[S_BAR_N] = c;
  t.pips = c; t.pipsMax = BAR_EVERY;
}
function goldShot(t: SimTower): void {
  let c = t.ab[S_GOLD_N] + 1;
  if (c >= GOLD_EVERY) c = 0;
  t.ab[S_GOLD_N] = c;
  t.pips = c; t.pipsMax = GOLD_EVERY;
}

// ---------------------------------------------------------------- the family
export const shooter = defineFamily('shooter', {
  // A. Volley: More bullets: every shot hits several enemies.
  A: [
    // Double Shot: Every shot also hits a second enemy.
    tier('shooter.volley.1', {
      stats: (_t, s) => { s.multi = Math.min(MAX_MULTI, s.multi + V1_EXTRA); },
      // Card templates count targets as "{1+multi}" / "{2+multi}" with multi = the extra targets from elsewhere
      // (Twin-Link). pickOffer's vars hold the tower's multi before the offered tier, which already includes
      // Double Shot once it is owned; t.s here is the tower WITH the offered tier, so subtract our own share.
      cardVars: (t, vars) => {
        const own = t.paths[0] >= 2 ? V2_EXTRA : V1_EXTRA;
        vars.multi = Math.max(0, t.s.multi - own);
      },
    }),
    // Triple Shot: Hits a third enemy. Spare shots hit the main target instead. (spare shots: fire())
    tier('shooter.volley.2', {
      stats: (_t, s) => { s.multi = Math.min(MAX_MULTI, s.multi + V2_EXTRA - V1_EXTRA); },
    }),
    // Ricochet: Critical hits bounce to a nearby enemy and can crit again.
    tier('shooter.volley.3', { hit: ricochet }),
    // Shrapnel: Enemies it kills burst into 3 fragments that hit enemies nearby.
    tier('shooter.volley.4', { kill: shrapnelKill }, { listensDeaths: true }),
    // Barrage (showpiece): Every 8th shot fires at every enemy in range at once. (the burst itself: fire())
    tier('shooter.volley.5', {
      shot: (t) => barrageShot(t),
      picked: (t) => { t.pips = t.ab[S_BAR_N]; t.pipsMax = BAR_EVERY; },
      cardVars: (t, vars, ctx) => { if (ctx) vars.n_in_range = Math.min(BAR_MAX, ctx.inRange(t, TGT)); },
    }),
  ],
  // B. Hailstorm: Close and furious: short range, extreme fire rate, shreds armour.
  B: [
    // Hailstorm: Range x0.6, fire rate x2.5. Put it right at a bend.
    tier('shooter.hailstorm.1', {
      stats: (_t, s) => { s.range *= HAIL_RANGE; s.rate *= HAIL_RATE; },
    }),
    // Wind-Up: The longer it keeps firing, the faster it fires: up to double.
    tier('shooter.hailstorm.2', {
      step: windUpStep, shot: windUpShot,
      picked: (t) => { t.meter = t.ab[S_SPIN] / windUpCap(t); },
    }),
    // Shred: Each hit cracks armour a little more: up to half of it gone. Own shield damage x2.
    tier('shooter.hailstorm.3', {
      preHit: (_t, e, h: HitMod) => {
        // x2 against the shield only: the part of the hit the shield absorbs counts double
        if (e.shield > 0 && !(h.flags & F_DOT)) { const extra = e.shield / SHRED_SHIELD; h.dmg += h.dmg < extra ? h.dmg * (SHRED_SHIELD - 1) : extra * (SHRED_SHIELD - 1); }
      },
      hit: (_t, e, _taken, _crit, ctx) => {
        if (!e.alive || ctx.hitFlags & F_DOT) return;
        shred(e, SHRED_STEP, SHRED_CAP, SHRED_TIME, ctx);
        // at the cap the armour is as open as Shred gets it: the enemy is also Exposed for as long as the crack lasts
        if (e.cracked >= SHRED_CAP - 1e-9 && SHRED_EXPOSED > 0) expose(e, SHRED_EXPOSED, SHRED_TIME, ctx);
      },
    }),
    // Focus Fire: Each hit in a row on the same enemy deals 4% more, up to triple. (lock: fire())
    tier('shooter.hailstorm.4', {}),
    // Firestorm (showpiece): At full spin it fires at triple speed and sets enemies Burning.
    tier('shooter.hailstorm.5', { hit: firestormHit }),
  ],
  // C. Longshot: Far and piercing: covers a long stretch, shots go through.
  C: [
    // Eagle Eye: Range x1.8, fire rate x0.8. Covers a long stretch of lane.
    tier('shooter.longshot.1', {
      stats: (_t, s) => { s.range *= EAGLE_RANGE; s.rate *= EAGLE_RATE; },
    }),
    // Piercing: Shots go through their target and hit the 2 enemies behind it. (fire())
    tier('shooter.longshot.2', {}),
    // Pinning Fire: Hits slow enemies 20%; slowed enemies are crit 40% more often.
    tier('shooter.longshot.3', {
      preHit: (_t, e, h, ctx) => { if (isSlowed(e, ctx.time)) h.critAdd += PIN_CRIT; },
      hit: (t, e, _taken, _crit, ctx) => { if (e.alive && !ctx.full && !(ctx.hitFlags & F_DOT)) slow(e, PIN_SLOW, PIN_TIME, t, ctx); },
    }),
    // Deep Pierce: Shots ignore armour and go through 4 enemies, 2.5 tiles deep. (pierce numbers: fire())
    tier('shooter.longshot.4', {
      preHit: (_t, _e, h) => { h.flags |= F_PIERCE; },
    }),
    // Golden Shot (showpiece): Every 12th shot is golden: 15x damage, always crits, hits all in line.
    tier('shooter.longshot.5', {
      shot: (t) => goldShot(t),
      picked: (t) => { t.pips = t.ab[S_GOLD_N]; t.pipsMax = GOLD_EVERY; },
    }),
  ],
}, { fire, onDeath });
