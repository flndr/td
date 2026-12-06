// Bombard abilities: three paths, 5 tiers each. Owner: the bombard ability agent.
//
// How it is built
//  - The family `fire` replaces the core fireLob for a Bombard owning any tier (a copy of fireLob, extended):
//    one shot = 1 shell (2 with Twin Salvo), led onto the lane like the core, plus the counters in t.ab (Echo and
//    free shots count): shots for Carpet / The Big One, shells for Flare / Skyfall (their lines say "shell").
//    With Artillery the aim spreads: no second shell at an enemy one of its shells is already flying to.
//  - The core blast in shellStep() does the damage of every shell (root shells, bomblets, skips, aftershocks,
//    carpet blasts): query(x1, y1, radius), crowd falloff, hurt(F_CRIT). Then ONE central land routine (attached
//    to the first tier of each path, run once per landing) applies the on-hit abilities to the blast's hits and
//    spawns the follow-up shells: Cluster bomblets, Skip Shot re-arm (returns true), Aftershock, Carpet.
//  - Sub-blasts per root shell are capped at SUB_CAP (12), carried down in shell.sub. Live shell cap: when
//    ctx.lob() returns null, bomblets merge into one wider extra blast (radius x1.3) of their parent.
//  - Pushes only through statuses.shove (shared Shoved budget and the live-cap rule), Cracked/Burning/Exposed only
//    through statuses.ts, damage only through ctx.hurt with F_NOHOOK for secondary damage.
//  - Skyfall goes through ctx.claimStrike() (shared Skystrike rule) from stepFamily, 0.6 s before it lands.
//  - Per-shell crowd falloff (The Big One 32, Skyfall 16) is written to `shell.falloff`, which the core blast reads.
//  - No allocation in fire / land / stepFamily: module-level scratch buffers only.
import { fireSound } from '../audio-map';
import { COLS, MAX_SLOW, SHELL_FLIGHT, SPLASH_SOFTCAP } from '../config';
import { AGE_IDS } from '../data/ages';
import { TIERS } from '../data/abilities';
import type { PathPoint } from '../types';
import {
  F_CRIT, F_NOHOOK, F_PIERCE, F_QUIET,
  type AbilityCtx, type LandHook, type SimEnemy, type SimShell, type SimTower, type SimZone, type StatsHook,
} from './api';
import { defineFamily, num, tier } from './define';
import { armorNow, BIG_R, burn, crack, expose, isPoisoned, poisonLeft, shove } from './statuses';

// ---------------------------------------------------------------- numbers (generated data)
const CB_N = num('bombard.cluster.1', 'bomblets');
const CB_DMG = num('bombard.cluster.1', 'damage');
const CB_R = num('bombard.cluster.1', 'radius');
const CB_OFF: readonly number[] = TIERS['bombard.cluster.1'].numbers.offsets as readonly number[];
const SK_HOPS = num('bombard.cluster.2', 'hops');
const SK_LEN = num('bombard.cluster.2', 'hop_length');
const SK_DMG = num('bombard.cluster.2', 'damage');
const AS_DELAY = num('bombard.cluster.3', 'delay');
const AS_DMG = num('bombard.cluster.3', 'damage');
const CC_N = num('bombard.cluster.4', 'minis_per_bomblet');
const CC_DMG = num('bombard.cluster.4', 'damage');
const CC_R = num('bombard.cluster.4', 'radius');
const SUB_CAP = num('bombard.cluster.4', 'cap_per_shell');
const CP_EVERY = num('bombard.cluster.5', 'every');
const CP_N = num('bombard.cluster.5', 'blasts');
const CP_STEP = num('bombard.cluster.5', 'step');
const CP_INT = num('bombard.cluster.5', 'interval');
const HP_RATE = num('bombard.heavy.1', 'rate_mul');
const HP_DMG = num('bombard.heavy.1', 'damage_mul');
const HP_R = num('bombard.heavy.1', 'radius_mul');
const HP_FALL = num('bombard.heavy.1', 'falloff_from');
const SW_PUSH = num('bombard.heavy.2', 'push');
const SW_LARGE = num('bombard.heavy.2', 'push_large');
const SW_BOSS = num('bombard.heavy.2', 'push_boss');
const SU_CRACK = num('bombard.heavy.3', 'cracked');
const SU_DUR = num('bombard.heavy.3', 'duration');
const DH_MUL = num('bombard.heavy.4', 'damage_mul');
const BO_EVERY = num('bombard.heavy.5', 'every');
const BO_DMG = num('bombard.heavy.5', 'damage_mul');
const BO_R = num('bombard.heavy.5', 'radius_mul');
const BO_FALL = num('bombard.heavy.5', 'falloff_from');
const AR_RANGE = num('bombard.siege.1', 'range_mul');
const AR_R = num('bombard.siege.1', 'radius_mul');
const AR_MIN = num('bombard.siege.1', 'min_range');
const AR_FLIGHT = num('bombard.siege.1', 'flight');
const IN_SHARE = num('bombard.siege.2', 'burn_share');
const IN_BURST = num('bombard.siege.2', 'poison_burst_mul');
const TS_N = num('bombard.siege.3', 'shells');
const TS_DMG = num('bombard.siege.3', 'damage');
const TS_APART = num('bombard.siege.3', 'min_apart');
const FL_EVERY = num('bombard.siege.4', 'every');
const FL_EXP = num('bombard.siege.4', 'exposed');
const FL_DUR = num('bombard.siege.4', 'duration');
const FL_R = num('bombard.siege.4', 'radius_mul');
const SF_EVERY = num('bombard.siege.5', 'every');
const SF_DMG = num('bombard.siege.5', 'damage_mul');
const SF_R = num('bombard.siege.5', 'radius_mul');
const SF_DELAY = num('bombard.siege.5', 'delay');
const SF_FALL = num('bombard.siege.5', 'falloff_from');

// ---------------------------------------------------------------- constants from rule text / shared rules
// (not in the generated numbers; the values are those written in FINAL.md)
const BOMBLET_FLIGHT = 0.18;  // Cluster Bomb: "land 0.18 s later"
const LANE_JITTER = 0.15;     // Cluster Bomb: "lane offset alternating +-0.15"
const SKIP_TIME = 0.22;       // Skip Shot: "hops 1.0 tile ... (0.22 s)"
const MINI_OFF = 0.55;        // Chain Cluster: "+-0.55 tiles along the lane"
const MERGE_R = 1.3;          // live-shell cap: "new bomblets merge into their parent blast (radius x1.3)"
const MARKER_LEAD = 0.6;      // Skystrike: "shows a target marker 0.6 s before it lands"
const SKY_WAIT_MAX = 1;       // Skyfall: give up waiting for a strike slot after this long (then lands on its target)
const SHAKE_HEAVY = 0.25, SHAKE_BIG = 0.5, SHAKE_CARPET = 0.2; // "shake 0.25 / 0.5 / 0.2"
const TWIN_K = 8;             // Twin Salvo: candidates looked at for the second target

// ---------------------------------------------------------------- t.ab slots (bombard towers)
const AB_SHOTS = 0;           // shots fired (Carpet "every 4th shot", The Big One); survives advances
const AB_SHELLS = 1;          // shells fired (Flare "every 3rd shell", Skyfall "every 4th shell": Twin Salvo fires 2 a shot)
const AB_PEND = 4;            // Artillery spread aim: PEND_N pairs (enemy id, landing time) of this tower's shells in flight
const PEND_N = 8;

// ---------------------------------------------------------------- shell.tag bits
const ROLE = 7;               // low 3 bits: role of the shell
const R_ROOT = 0;             // a shell fired by the tower (also after its Skip hop)
const R_BOMBLET = 1;          // Cluster bomblet (may split with Chain Cluster)
const R_MINI = 2;             // Chain Cluster mini-bomblet
const R_AFTER = 3;            // Aftershock
const R_CARPET = 4;           // Carpet blast (clusters, no second split)
const R_CBOMBLET = 5;         // bomblet of a Carpet blast (never splits)
const T_SKY = 8;              // Skyfall shell
const T_UNCLAIMED = 16;       // Skyfall shell still waiting for its strike tile
const T_FLARE = 32;           // Flare shell
const T_BIG = 64;             // The Big One
const T_CARPET = 128;         // Carpet shell (lands as a carpet)
const SKIP_SHIFT = 9;         // bits 9..10: Skip hops done
const SKIP_MASK = 3 << SKIP_SHIFT;
/** What synergy nodes (src/abilities/synergies.ts) need of a shell's tag: the role of a landing shell, the role
 *  for a blast that must never split (a secondary shell), and two tag bits this module never reads or clears
 *  (a Skip hop keeps them; a new shell starts without them). */
export const SHELL = {
  ROLE, ROOT: R_ROOT, BOMBLET: R_BOMBLET, MINI: R_MINI, AFTER: R_AFTER, CARPET: R_CARPET, INERT: R_CBOMBLET,
  SYN_A: 1 << 11, SYN_B: 1 << 12,
} as const;

// ---------------------------------------------------------------- scratch (module level, allocated once)
const tb: SimEnemy[] = new Array(TWIN_K);
const pick: SimEnemy[] = new Array(Math.max(2, TS_N));
const qb: SimEnemy[] = [];    // own query buffer (grows once to the largest crowd, then reused)
const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };

function splash(n: number, from: number): number { return n <= from ? 1 : Math.sqrt(from / n); }
function falloffOf(sh: SimShell): number { return sh.falloff; }
function setFalloff(sh: SimShell, v: number): void { sh.falloff = v; }
/** Fire sound of each age's form (built once: fireSound builds strings). */
const FIRE_SND = AGE_IDS.map((a) => fireSound('bombard', a));
/** Even share of `total` over `parts`, part i. */
function share(total: number, parts: number, i: number): number {
  if (parts <= 0 || total <= 0) return 0;
  const b = Math.floor(total / parts);
  return b + (i < total - b * parts ? 1 : 0);
}
/** Enemy speed right now (mirrors game.ts speedOf), for leading the target. */
function speedOf(e: SimEnemy, ctx: AbilityCtx): number {
  if (ctx.full) return e.speed;
  if (ctx.time < e.frozenUntil) return 0;
  return e.speed * (ctx.time < e.slowUntil ? 1 - Math.min(e.slow, MAX_SLOW) : 1);
}

// ---------------------------------------------------------------- Skyfall: shells waiting for a strike
interface SkyState {
  n: number;
  sh: (SimShell | null)[];
  src: (SimTower | null)[];
  zone: (SimZone | null)[];
  t0: Float64Array;           // launch time (detects recycled shells)
  fx: Float64Array; fy: Float64Array; // fallback landing point (the normal target)
  due: Float64Array;          // original landing time (for SKY_WAIT_MAX)
}
const SKY_MAX = 64;
function skyState(ctx: AbilityCtx): SkyState {
  return ctx.famState<SkyState>('bombard', () => ({
    n: 0, sh: new Array(SKY_MAX).fill(null), src: new Array(SKY_MAX).fill(null), zone: new Array(SKY_MAX).fill(null),
    t0: new Float64Array(SKY_MAX), fx: new Float64Array(SKY_MAX), fy: new Float64Array(SKY_MAX), due: new Float64Array(SKY_MAX),
  }));
}
function skyRemove(st: SkyState, i: number, ctx: AbilityCtx): void {
  const z = st.zone[i];
  if (z) ctx.removeZone(z);
  const j = --st.n;
  st.sh[i] = st.sh[j]; st.src[i] = st.src[j]; st.zone[i] = st.zone[j];
  st.t0[i] = st.t0[j]; st.fx[i] = st.fx[j]; st.fy[i] = st.fy[j]; st.due[i] = st.due[j];
  st.sh[j] = null; st.src[j] = null; st.zone[j] = null;
}

function stepFamily(_dt: number, ctx: AbilityCtx): void {
  const st = skyState(ctx);
  for (let i = 0; i < st.n; i++) {
    const s = st.sh[i]!;
    if (!(s.tag & T_SKY) || s.src !== st.src[i] || s.t0 !== st.t0[i]) { skyRemove(st, i, ctx); i--; continue; } // landed or recycled
    if (!(s.tag & T_UNCLAIMED)) continue;
    const left = s.t0 + s.dur - ctx.time;
    if (left > MARKER_LEAD) continue;
    const ti = ctx.claimStrike();
    if (ti >= 0) {
      s.x1 = (ti % COLS) + 0.5; s.y1 = Math.floor(ti / COLS) + 0.5;
    } else if (ctx.time - st.due[i] < SKY_WAIT_MAX) {
      if (left < 0.05) s.dur += 0.05; // no strike slot this frame: wait (shared rule "later ones wait a frame")
      continue;
    } else {
      s.x1 = st.fx[i]; s.y1 = st.fy[i];  // waited too long: land on the normal target
    }
    s.tag &= ~T_UNCLAIMED;
    const z = ctx.zone(s.src, 'strike');
    z.x = s.x1; z.y = s.y1; z.x1 = s.x1; z.y1 = s.y1; z.r = s.radius; z.born = ctx.time; z.until = s.t0 + s.dur;
    st.zone[i] = z;
  }
}

// ---------------------------------------------------------------- fire (copy of game.ts fireLob, extended)
/** Artillery: true while a shell of t aimed at e is still in flight. */
function pending(t: SimTower, e: SimEnemy, now: number): boolean {
  const ab = t.ab;
  for (let i = 0; i < PEND_N; i++) if (ab[AB_PEND + 2 * i] === e.id && ab[AB_PEND + 2 * i + 1] > now) return true;
  return false;
}
/** Artillery: remember that a shell of t lands on e at `until` (replaces the slot that ends first). */
function addPending(t: SimTower, e: SimEnemy, until: number): void {
  const ab = t.ab;
  let best = 0;
  for (let i = 1; i < PEND_N; i++) if (ab[AB_PEND + 2 * i + 1] < ab[AB_PEND + 2 * best + 1]) best = i;
  ab[AB_PEND + 2 * best] = e.id; ab[AB_PEND + 2 * best + 1] = until;
}

/** Fires one shell at e, led onto the lane; `back` = tiles behind the lead point (Artillery spread aim). */
function launch(t: SimTower, e: SimEnemy, dmg: number, radius: number, tag: number, ctx: AbilityCtx, back = 0): SimShell | null {
  const flight = t.paths[2] >= 1 ? AR_FLIGHT : SHELL_FLIGHT;
  const p = ctx.path.at(Math.max(0, Math.min(ctx.path.len, e.d + speedOf(e, ctx) * flight - back)), e.off, pt);
  const sh = ctx.lob(t, p.x, p.y, dmg, radius, flight);
  if (!sh) return null;
  if (t.paths[2] >= 1) addPending(t, e, sh.t0 + sh.dur);
  sh.gen = 0; sh.tag = tag; sh.sub = SUB_CAP;
  sh.aim = t.paths[1] >= 4 ? e : null;   // Direct Hit: homes on the aimed enemy
  sh.size = 1; sh.high = t.paths[2] >= 1 ? 2 : 1;
  setFalloff(sh, t.s.falloff ?? SPLASH_SOFTCAP);
  return sh;
}

function fire(t: SimTower, ctx: AbilityCtx): boolean {
  const C = t.paths[0], H = t.paths[1], S = t.paths[2];
  const shells = S >= 3 ? TS_N : 1;
  let k = ctx.targets(t, shells > 1 || S >= 1 ? TWIN_K : 1, tb);
  if (k === 0) return false;
  // Artillery spreads its aim: skip enemies a shell of this tower is already flying to; when every candidate
  // has one, aim at the front enemy's lead point 0.5 x radius further back (the pack behind it)
  let back = 0;
  if (S >= 1) {
    let n = 0;
    const now = ctx.time;
    for (let j = 0; j < k; j++) if (!pending(t, tb[j], now)) tb[n++] = tb[j];
    if (n === 0) { k = 1; back = 0.5 * t.s.radius; } else k = n;
  }
  ctx.beginShot(t);
  const e0 = tb[0];
  t.aim = e0;
  t.angle = Math.atan2(e0.y - t.y, e0.x - t.x);
  t.recoil = 1;
  ctx.fx.towerEvent(t, 'fire');

  const shot = t.ab[AB_SHOTS] + 1;
  t.ab[AB_SHOTS] = shot;
  const carpet = C >= 5 && shot % CP_EVERY === 0;
  const big = H >= 5 && shot % BO_EVERY === 0;

  // Twin Salvo: the best targets at least TS_APART from every other chosen one; spare shells on the first
  pick[0] = e0;
  let m = 1;
  const a2 = TS_APART * TS_APART;
  for (let j = 1; j < k && m < shells; j++) {
    const c = tb[j];
    let ok = true;
    for (let q = 0; q < m; q++) { const dx = c.x - pick[q].x, dy = c.y - pick[q].y; if (dx * dx + dy * dy < a2) { ok = false; break; } }
    if (ok) pick[m++] = c;
  }
  const dmg = t.s.dmg * (shells > 1 ? TS_DMG : 1);
  const r = t.s.radius;
  for (let i = 0; i < shells; i++) {
    const e = i < m ? pick[i] : e0;
    const shell = t.ab[AB_SHELLS] + 1;
    t.ab[AB_SHELLS] = shell;
    const flare = S >= 4 && shell % FL_EVERY === 0;
    const sky = S >= 5 && shell % SF_EVERY === 0;
    const tag = R_ROOT | (flare ? T_FLARE : 0) | (i === 0 && carpet ? T_CARPET : 0);
    if (sky) {
      // goes straight up; the landing tile is claimed 0.6 s before it lands (stepFamily). x4 of the tower's
      // damage: it leaves the Twin Salvo pair, so the 75% does not apply (the card shows 4 x dmg)
      const sh = ctx.lob(t, t.x, t.y, t.s.dmg * SF_DMG, r * SF_R, SF_DELAY);
      if (!sh) continue;
      sh.gen = 0; sh.tag = tag | T_SKY | T_UNCLAIMED; sh.sub = SUB_CAP; sh.aim = null; sh.size = 1.4; sh.high = 4;
      setFalloff(sh, Math.max(SF_FALL, t.s.falloff ?? SPLASH_SOFTCAP));
      const p = ctx.path.at(Math.min(ctx.path.len, e.d + speedOf(e, ctx) * SF_DELAY), e.off, pt);
      const st = skyState(ctx);
      if (st.n >= SKY_MAX) { sh.tag &= ~T_UNCLAIMED; sh.x1 = p.x; sh.y1 = p.y; continue; }
      const j = st.n++;
      st.sh[j] = sh; st.src[j] = t; st.zone[j] = null; st.t0[j] = sh.t0; st.fx[j] = p.x; st.fy[j] = p.y;
      st.due[j] = sh.t0 + sh.dur;
      continue;
    }
    if (i === 0 && big) {
      const sh = launch(t, e, dmg * BO_DMG, r * BO_R, tag | T_BIG, ctx, back);
      if (sh) { sh.size = 2; setFalloff(sh, Math.max(BO_FALL, t.s.falloff ?? SPLASH_SOFTCAP)); }
      continue;
    }
    launch(t, e, dmg, r, tag, ctx, back);
  }

  // counter ring: the showpiece counter, else Flare
  const every = C >= 5 ? CP_EVERY : H >= 5 ? BO_EVERY : S >= 5 ? SF_EVERY : S >= 4 ? FL_EVERY : 0;
  t.pipsMax = every;
  t.pips = every ? (S >= 4 && C < 5 && H < 5 ? t.ab[AB_SHELLS] : shot) % every : 0;
  ctx.towerSound(t, FIRE_SND[t.age]);
  return true;
}

// ---------------------------------------------------------------- landing
/** Spawns `count` bomblets around (x, y) along the lane. Returns how many could not fly (live-shell cap). */
function cluster(t: SimTower, x: number, y: number, count: number, dmg: number, r: number, role: number, gen: number,
  subTotal: number, ctx: AbilityCtx): void {
  if (count <= 0) return;
  const d0 = ctx.nearestLane(x, y);
  let merged = 0;
  for (let i = 0; i < count; i++) {
    const p = ctx.path.at(Math.max(0, Math.min(ctx.path.len, d0 + CB_OFF[i % CB_OFF.length])), i & 1 ? -LANE_JITTER : LANE_JITTER, pt);
    const c = ctx.lob(t, p.x, p.y, dmg, r, BOMBLET_FLIGHT);
    if (!c) { merged++; continue; }
    c.x0 = x; c.y0 = y; c.gen = gen; c.tag = role; c.aim = null; c.size = 0.5; c.high = 0.5;
    c.sub = share(subTotal, count, i);
    setFalloff(c, t.s.falloff ?? SPLASH_SOFTCAP);
  }
  if (merged) mergeBlast(t, x, y, r / CB_R * MERGE_R, dmg * merged, ctx);
  ctx.fx.ability('bombard.cluster.1', x, y, x, y, r, t);
}

/** Bomblets that could not fly (live-shell cap) merge into one wider blast of their parent, right now. */
function mergeBlast(t: SimTower, x: number, y: number, r: number, dmg: number, ctx: AbilityCtx): void {
  const n = ctx.query(x, y, r, true, qb);
  const f = splash(n, t.s.falloff ?? SPLASH_SOFTCAP);
  for (let k = 0; k < n && ctx.canHit(); k++) ctx.hurt(qb[k], dmg * f, t, F_CRIT | F_NOHOOK | F_QUIET);
}

function minis(t: SimTower, sh: SimShell, count: number, dmg: number, r: number, ctx: AbilityCtx): void {
  if (count <= 0) return;
  const d0 = ctx.nearestLane(sh.x1, sh.y1);
  let merged = 0;
  for (let i = 0; i < count; i++) {
    const off = (i & 1 ? -MINI_OFF : MINI_OFF) * (1 + (i >> 1));
    const p = ctx.path.at(Math.max(0, Math.min(ctx.path.len, d0 + off)), 0, pt);
    const c = ctx.lob(t, p.x, p.y, dmg, r, BOMBLET_FLIGHT);
    if (!c) { merged++; continue; }
    c.x0 = sh.x1; c.y0 = sh.y1; c.gen = 2; c.tag = R_MINI; c.aim = null; c.sub = 0; c.size = 0.35; c.high = 0.4;
    setFalloff(c, t.s.falloff ?? SPLASH_SOFTCAP);
  }
  if (merged) mergeBlast(t, sh.x1, sh.y1, sh.radius * MERGE_R, dmg * merged, ctx);
  ctx.fx.ability('bombard.cluster.4', sh.x1, sh.y1, sh.x1, sh.y1, r, t);
}

function landAll(t: SimTower, sh: SimShell, hits: readonly SimEnemy[], n: number, ctx: AbilityCtx): boolean {
  const C = t.paths[0], H = t.paths[1], S = t.paths[2];
  const tag = sh.tag, role = tag & ROLE, skips = (tag & SKIP_MASK) >> SKIP_SHIFT;
  const root = role === R_ROOT;
  const first = root && skips === 0;
  const D = sh.dmg, R = sh.radius, x = sh.x1, y = sh.y1;
  const f = splash(n, falloffOf(sh));
  const time = ctx.time;

  // Heavy 4, Direct Hit: the aimed enemy takes x3 in all, through armour (the core blast already dealt ~1x)
  if (first && H >= 4 && sh.aim && sh.aim.alive) {
    const e = sh.aim;
    let inBlast = false;
    for (let k = 0; k < n; k++) if (hits[k] === e) { inBlast = true; break; }
    if (inBlast && ctx.canHit()) {
      const dealt = Math.max(D * f - armorNow(e, time), D * f * 0.3);
      ctx.hurt(e, DH_MUL * D - dealt, t, F_PIERCE | F_NOHOOK);
      ctx.fx.ability('bombard.heavy.4', e.x, e.y, e.x, e.y, e.r, t);
    }
  }

  // on-hit statuses of every blast (bomblets, skips, aftershocks, carpet blasts included)
  if (H >= 2 || S >= 2) {
    const push = tag & T_BIG ? 2 : 1;
    let burst = false;
    for (let k = 0; k < n; k++) {
      const e = hits[k];
      if (!e.alive) continue;
      if (H >= 2) {
        const dx = e.x - x, dy = e.y - y;
        const rel = R > 0 ? Math.min(1, Math.sqrt(dx * dx + dy * dy) / R) : 0;
        const base = e.boss ? SW_BOSS : e.r >= BIG_R ? SW_LARGE : SW_PUSH;
        shove(e, base * push * (1 - 0.5 * rel), ctx);
      }
      if (H >= 3) crack(e, SU_CRACK, SU_DUR, ctx);
      if (S >= 2) {
        burn(e, IN_SHARE * D * f, t.s.dmg, t, ctx);
        // poison detonation: root shells only (one per landing of a fired shell), so bomblets do not repeat it
        if (root && isPoisoned(e, time) && ctx.canHit()) {
          ctx.hurt(e, poisonLeft(e, time) * IN_BURST, t, F_PIERCE | F_NOHOOK);
          burst = true;
        }
      }
    }
    if (burst) ctx.fx.ability('bombard.siege.2', x, y, x, y, R, t);
  }

  // Flare: lights everything within 1.5x the radius (not hits: no hit cap; at most one query per flare shell)
  if (first && tag & T_FLARE) {
    const m = ctx.query(x, y, R * FL_R, true, qb);
    for (let k = 0; k < m; k++) expose(qb[k], FL_EXP, FL_DUR, ctx);
    ctx.fx.ability('bombard.siege.4', x, y, x, y, R * FL_R, t);
  }

  // impact visuals of fired shells
  if (first) {
    if (tag & T_BIG) { ctx.fx.ability('bombard.heavy.5', x, y, x, y, R, t); ctx.fx.shake(SHAKE_BIG); }
    else if (H >= 1) { ctx.fx.ability('bombard.heavy.1', x, y, x, y, R, t); ctx.fx.shake(SHAKE_HEAVY); }
    if (H >= 2) ctx.fx.ability('bombard.heavy.2', x, y, x, y, R, t);
    if (tag & T_SKY) {
      ctx.fx.ability('bombard.siege.5', x, y, x, y, R, t);
      const st = skyState(ctx);
      for (let i = 0; i < st.n; i++) if (st.sh[i] === sh) { skyRemove(st, i, ctx); break; }
      sh.tag &= ~T_SKY;
    }
  }

  // follow-up shells (Cluster path)
  if (root) {
    if (first && tag & T_CARPET) {
      // Carpet: CP_N blasts (the impact + CP_N - 1 more) walking toward the exit; each clusters (no split)
      const d0 = ctx.nearestLane(x, y);
      const blasts = Math.min(CP_N - 1, sh.sub);
      sh.sub -= blasts;
      const left = sh.sub, parts = blasts + 1;
      let lx = x, ly = y;
      for (let i = 1; i <= blasts; i++) {
        const p = ctx.path.at(Math.max(0, Math.min(ctx.path.len, d0 + CP_STEP * i)), 0, pt);
        const c = ctx.lob(t, p.x, p.y, D, R, CP_INT * i);
        if (!c) continue;
        c.x0 = p.x; c.y0 = p.y; c.gen = 1; c.tag = R_CARPET; c.aim = null; c.size = 1; c.high = 0;
        c.sub = Math.min(CB_N, share(left, parts, i));
        setFalloff(c, falloffOf(sh));
        lx = p.x; ly = p.y;
      }
      const own = Math.min(CB_N, share(left, parts, 0));
      sh.sub -= own;
      cluster(t, x, y, own, D * CB_DMG, R * CB_R, R_CBOMBLET, 2, 0, ctx);
      ctx.fx.ability('bombard.cluster.5', x, y, lx, ly, R, t);
      ctx.fx.shake(SHAKE_CARPET);
      return false;
    }
    const orig = D / Math.pow(SK_DMG, skips);
    if (first && C >= 3 && sh.sub > 0) {
      // Aftershock: a stationary shell at the impact point, landing AS_DELAY later
      const c = ctx.lob(t, x, y, orig * AS_DMG, R, AS_DELAY);
      if (c) {
        sh.sub--;
        c.x0 = x; c.y0 = y; c.gen = 1; c.tag = R_AFTER; c.aim = null; c.sub = 0; c.size = 1; c.high = 0;
        setFalloff(c, falloffOf(sh));
        ctx.fx.ability('bombard.cluster.3', x, y, x, y, R, t);
      }
    }
    if (C >= 2 && skips < SK_HOPS && sh.sub > 0) {
      // Skip Shot: re-arm this shell for a hop toward the entrance
      const d1 = Math.max(0, ctx.nearestLane(x, y) - SK_LEN);
      const p = ctx.path.at(d1, 0, pt);
      ctx.fx.ability('bombard.cluster.2', x, y, p.x, p.y, R, t);
      sh.sub--;
      sh.x0 = x; sh.y0 = y; sh.x1 = p.x; sh.y1 = p.y; sh.t0 = time; sh.dur = SKIP_TIME;
      sh.dmg = D * SK_DMG; sh.aim = null; sh.high = 0.4;
      sh.tag = (tag & ~(SKIP_MASK | T_FLARE | T_BIG)) | ((skips + 1) << SKIP_SHIFT);
      return true;
    }
    if (C >= 1) {
      // Cluster Bomb on the last landing; Chain Cluster splits use what is left of the 12 sub-blasts
      const count = Math.min(CB_N, sh.sub);
      sh.sub -= count;
      const rest = C >= 4 ? sh.sub : 0;
      sh.sub -= rest;
      cluster(t, x, y, count, orig * CB_DMG, R * CB_R, R_BOMBLET, 1, rest, ctx);
    }
    return false;
  }
  if (role === R_CARPET) {
    cluster(t, x, y, Math.min(CB_N, sh.sub), D * CB_DMG, R * CB_R, R_CBOMBLET, 2, 0, ctx);
    return false;
  }
  if (role === R_BOMBLET && C >= 4) {
    // Chain Cluster: 25% of the shell's damage, 40% of its radius (this bomblet has 40% / 55% of them)
    minis(t, sh, Math.min(CC_N, sh.sub), D * (CC_DMG / CB_DMG), R * (CC_R / CB_R), ctx);
  }
  return false;
}

// One central land routine. It is attached to the first tier of each path (every tower with a tier owns at
// least one of them); only the first of them in the tower's hook list does the work, the others return the
// same answer, so the routine runs once per landing however the core combines the return values.
let landKeep = false;
function lander(): LandHook {
  const f: LandHook = (t, sh, hits, n, ctx) => {
    const list = t.hk.land;
    if (list && list[0] === f) landKeep = landAll(t, sh, hits, n, ctx);
    return landKeep;
  };
  return f;
}

// ---------------------------------------------------------------- stats
const heavyStats: StatsHook = (_t, s) => {
  s.rate *= HP_RATE; s.dmg *= HP_DMG; s.radius *= HP_R;
  s.falloff = Math.max(s.falloff ?? SPLASH_SOFTCAP, HP_FALL);
};
const artilleryStats: StatsHook = (_t, s) => {
  s.range *= AR_RANGE; s.radius *= AR_R;
  s.minRange = Math.max(s.minRange ?? 0, AR_MIN);
};

export const bombard = defineFamily('bombard', {
  // A. Cluster: More bangs: shells burst, skip and erupt down the lane.
  A: [
    tier('bombard.cluster.1', { land: lander() }), // Cluster Bomb: Each shell bursts into 3 bomblets that land along the lane.
    tier('bombard.cluster.2', {}), // Skip Shot: Shells bounce once up the lane and blast again where they land.
    tier('bombard.cluster.3', {}), // Aftershock: The ground erupts again where the shell hit, 0.6 s later.
    tier('bombard.cluster.4', {}), // Chain Cluster: Bomblets burst again: each throws 2 small ones further on.
    tier('bombard.cluster.5', {}), // Carpet (showpiece): Every 4th shot is a carpet: 6 full blasts walking down the lane.
  ],
  // B. Heavy: Fewer, bigger shells that shove the swarm back and crack armour.
  B: [
    tier('bombard.heavy.1', { stats: heavyStats, land: lander() }), // Heavy Payload: Fires 60% slower; each shot hits 3x harder in a 50% bigger blast.
    tier('bombard.heavy.2', {}), // Shockwave: Blasts knock enemies back down the lane.
    tier('bombard.heavy.3', {}), // Sunder: Blasts crack armour: everything hit loses 60% armour for 4 s.
    tier('bombard.heavy.4', {}), // Direct Hit: The enemy it aims at takes 3x damage, ignoring armour; shells home in.
    tier('bombard.heavy.5', {}), // The Big One (showpiece): Every 5th shell is the Big One: 6x damage, double blast, huge shove.
  ],
  // C. Siege: Far reach and fire: long range, burning shells, flares, strikes from the sky.
  C: [
    tier('bombard.siege.1', { stats: artilleryStats, land: lander() }), // Artillery: Range x2, a slightly bigger blast; cannot hit right next to itself.
    tier('bombard.siege.2', {}), // Incendiary: Blasts set enemies Burning; poisoned ones take their poison at once.
    tier('bombard.siege.3', {}), // Twin Salvo: Fires two shells at two different enemies, each at 75%.
    tier('bombard.siege.4', {}), // Flare: Every 3rd shell is a flare: enemies it lights are Exposed +25% for 4 s.
    tier('bombard.siege.5', {
      sold: (t, ctx) => {
        const st = skyState(ctx);
        for (let i = 0; i < st.n; i++) if (st.src[i] === t) { skyRemove(st, i, ctx); i--; }
      },
    }), // Skyfall (showpiece): Every 4th shell falls on the biggest crowd anywhere on the map: 4x.
  ],
}, { fire, stepFamily });
