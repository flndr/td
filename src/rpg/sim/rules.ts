// The fight's numbers: economy, pace, enemies, caps and loop guards. Owner: the combat architect. Provisional:
// phase 2 tunes them with bots. Every number a mechanic does not read from the sheet lives here.
import { RULES } from '../data/rules';
import { SPEED_SCALE } from '../data/waves';
import type { Cause, EnemyKind } from './contract';

/* ---------- loop guards and budgets (rules 2 to 7 of the mechanic API) ---------- */

/** Proc coefficient of a hit by its cause: chance procs (ctx.chance) are scaled by it. */
export const PROC: Readonly<Record<Cause, number>> = {
  attack: 1, repeat: 1, projectile: 0.5, chain: 0.5, discharge: 0.5, explosion: 0.25, dot: 0, zone: 0.25, link: 0.25, effect: 0.25,
  element: 0,
};

export const LIMITS = {
  /** No effect runs deeper than this (the tower's attack is depth 0). */
  maxDepth: 6,
  /** Enemies one explosion or zone tick hurts at most (the nearest first). */
  areaTargets: 40,
  /** Jumps of one chain, pierces and turns of one shot, carries after kills (the Missile designer's 10). */
  chainJumps: 10,
  pierce: 12,
  retargets: 10,
  /** Effects (queued actions) one tower may start in one tick, and all towers together. */
  actionsPerTower: 96,
  actionsPerTick: 4000,
  /** Secondary projectiles alive in all, and launched by one tower in one tick. */
  projectiles: 1500,
  launchesPerTower: 24,
  /** Zones and links one tower keeps at once. */
  zonesPerTower: 8,
  linksPerTower: 24,
  /** Tag slots per enemy (oldest-ending evicted). */
  tagsPerEnemy: 16,
  /** Ticks a frame() may run (speed and slow phones). */
  ticksPerFrame: 8,
} as const;

/* ---------- the caps the data asks for (applied by the core after every mechanic) ---------- */

export const CAPS = {
  /** Shots per second (Gatling with Target Lock and wind-up would pass it). */
  rate: 40,
  /** Range in range units (the README: never above 30). */
  range: 30,
  crit: 1,
  armorIgnore: 1,
  /** ONE cap on extra damage taken: every mark (this tower) + every exposed (all towers) + a hit's own amp,
   *  summed, at most +100%. Cannon crack, Beam Exposed, Lock Mark, Missile and Tracking marks, Exit Wound,
   *  Ionize, Breach all count under it. */
  damageTaken: 1,
  /** Armour shred from all sources together at most 75%; armour ignored by a hit then applies to what is left. */
  shred: 0.75,
  /** Slows never take more than 60% of an enemy's speed (the designers capped slows at 60). */
  slow: 0.6,
};

/* ---------- the element layer: EVERY limit of the elements, in one place (ELEMENTS_BUILD.md, decision 6) ----------
 * An element's own numbers are stats in its data file (src/rpg/data/elements/<element>.ts); these are the hard
 * limits the core applies on top of them, whatever the data says. The caps above (CAPS: slows 60%, shred 75%, extra
 * damage taken +100%, the boss rule) hold for elements and weapons together. */
export const ELEMENT_LIMITS = {
  /** Towers whose contribution an enemy keeps per element (decision 7): the weakest goes when a fifth comes. */
  contributions: 4,
  /** No meter goes above this, whatever an element's `max` stat says; stacks likewise. */
  meterMax: 400,
  stacksMax: 50,
  /** An elemental status lasts at most this long after its last build-up, whatever its `seconds` stat says. */
  secondsMax: 20,
  /** How often statuses tick (damage over time, decay, expiry), seconds: the same cadence as the weapons' burns. */
  tick: 0.25,
  /** The application resolver (decision 5): a hit applies `buildup x (seconds of the tower's fire the hit is worth)
   *  x share`, where the main target of an attack (cause attack or repeat, the first enemy) has share 1, and every
   *  other enemy the attack reaches has the share of its cause (an enemy pierced: `pierce`). One attack never
   *  applies more to one enemy than its largest single share (a shell's hit and its blast are not added). A hit is
   *  worth at most `maxSeconds` of fire. Elemental damage ('element') applies nothing by itself. The balance pass
   *  (ELEMENTS_BALANCE.md) lowered `explosion` from 0.35 to 0.2: an area weapon's blast filled every enemy's meter
   *  almost as fast as its main target's, so its elements were worth two to three times a single-target tower's. */
  apply: {
    pierce: 0.6,
    share: { attack: 1, repeat: 1, projectile: 0.5, chain: 0.5, discharge: 0.5, explosion: 0.2, zone: 0.4, link: 0.4, dot: 0, effect: 0, element: 0 } as Readonly<Record<Cause, number>>,
    maxSeconds: 2,
  },
  /** Build-up taken by the fight's status class (champions and bosses partly resist elements: spec section 22). */
  resist: { normal: 1, large: 1, champion: 0.6, boss: 0.4 },
  /** A threshold fires at most once per this many seconds per enemy and element (its ability may add its own). */
  thresholdGuard: 0.25,
  /** Propagation (spread, chain, bursts that apply): build-up carries a depth, +1 per step; nothing applies deeper
   *  than `depth`. One step passes on at most `spreadShare` of what it spreads from (attenuation), to at most
   *  `spreadTargets` enemies; an enemy takes one spread of an element per `spreadGuard` seconds. */
  depth: 4,
  spreadShare: 0.8,
  spreadTargets: 8,
  spreadGuard: 0.25,
  /** Enemies one elemental explosion hits at most (the nearest first), jumps of one elemental chain. */
  explosionTargets: 24,
  chainJumps: 8,
  /** Effects (explosions, spreads, chains, zones, direct damage) elements may start in one tick, by one tower and
   *  in all; queued triggers (threshold, hit, attack, impact) per tick. Over a budget an effect is dropped and
   *  counted in FightStats.droppedBy ('element effects'). */
  actionsPerTower: 120,
  actionsPerTick: 1500,
  triggersPerTick: 1200,
  /** Cosmetic element events per tick (beyond: thinned, never counted). */
  eventsPerTick: 96,
  /** Ground zones: per tower and in all (the oldest gives way), at most `overlap` zones of one element count on one
   *  enemy per zone tick (capped stacking), at most `targets` enemies per zone tick, radius and seconds bounds, and
   *  a new zone of the same tower and mechanic closer than `merge` x radius to an old one renews the old one.
   *  `targets` was 30; the balance pass made it 16 so that a pool, rift or field in a dense pack is bounded. */
  zones: { perTower: 6, total: 48, overlap: 2, targets: 16, every: 0.5, minEvery: 0.1, maxR: 3, maxSeconds: 15, merge: 0.6 },
  /** Gravity (decision 8): pulls move an enemy back along the lane towards an anchor behind it, never forward, at
   *  most `perTick` tiles a tick from all anchors together (overlapping fields are capped, not summed), and at most
   *  `budget` tiles in its whole life by class (no permanent hold), times `resist` by class. Enemies within reach
   *  but before the anchor are slowed by `behindSlow` instead (under the slow cap). */
  pull: {
    perTick: 0.08,
    budget: { normal: 4, large: 2.5, champion: 1.2, boss: 0.5 },
    resist: { normal: 1, large: 0.6, champion: 0.35, boss: 0.15 },
    behindSlow: 0.3,
    show: 0.3,
  },
  /** Freezing is a stun under the boss rule (STATUS_RULE); after a freeze ends the enemy cannot be frozen for at
   *  least `immune` seconds (or the boss rule's own immunity if longer). */
  freeze: { immune: 3 },
  /** Damage by maximum health: one call deals at most `share` of it, times `resist` by class, and never more than
   *  `capHits` times the wave's reference hit (refHit: the yardstick armour uses), so ever bigger enemies do not mean
   *  ever more damage. */
  health: { share: 0.1, capHits: 20, resist: { normal: 1, large: 1, champion: 0.35, boss: 0.15 } },
  /** The element engine's work budget per tick (a unit: one enemy trigger or death run, plus one per enemy its effects
   *  reach, plus one per zone or single damage) and the share of the tower's and the tick's effects kept spare (once
   *  only that much is left, queued work waits instead of being dropped); its queues' sizes. */
  work: { units: 300, spare: 0.25 },
  queue: { enemy: 4000, deaths: 2000 },
  /** Elemental damage against shields: x this, clamped. */
  shieldMult: { min: 0.25, max: 3 },
  /** Healing and regeneration (today: the healers' heals and shield recharge) cut by elements: at most this. */
  healCut: 0.75,
  regenCut: 0.75,
} as const;

/* ---------- tunable objects (CONFIG, src/rpg/balance/config) ----------
 * The plain numbers of this file that the balancing framework may change, moved here WITH THE SAME VALUES. The old
 * exports (ARMOR_FLOOR, START_GOLD, GATE, KILL_XP, HP_SECONDS, REPAIR_CAP ...) keep their names and values: they are
 * copies of these objects, refreshed by syncRules() after a configuration changed one. The curves below read the
 * objects directly. Nothing else may write to them. */
export const ENEMY_RULES = {
  /** ARMOR_FLOOR: a hit never falls below this share of itself after armour. */
  armourFloor: 0.25,
  /** GRUNT_SPEED, REPAIR_CAP, PROTECT_CAP, STATUS_FLOOR, TOUGH (their comments below). */
  gruntSpeed: 0.8, repairCap: 0.1, protectCap: 0.5, statusFloor: 0.5, tough: 4,
};
export const ECONOMY = {
  /** START_GOLD, GATE, GATE_REGEN, MAX_TOWERS, RESPEC_COST, KILL_XP, SHARED, CALL_BONUS, TRAIN_RATE (comments below). */
  startGold: 250, gate: 100, gateRegen: 2, maxTowers: 30, respecCost: 0, killXp: 0.2, shared: 0.3, callBonus: 0.25, trainRate: 1,
};
export const CURVES = {
  /** towerXp past its last knot: x this a wave. */
  towerXpLate: 1.04,
  /** expectedTowers(w) = min(max, base + w / perWaves). */
  expectedTowers: { base: 2, perWaves: 6, max: 24 },
  /** waveGold(w) = base x growth^(w-1). */
  waveGold: { base: 60, growth: 1.04 },
  /** refTowerDps(w) = base x growth^(L-1) x (1 + perLevel x L) at the paced level L; refHit(w) = that / hitDivisor. */
  refTowerDps: { base: 480, growth: 1.03, perLevel: 0.025, hitDivisor: 10 },
  /** waveBudget(w) = base + perWave x w + perWave2 x w x w. */
  waveBudget: { base: 8, perWave: 4.6, perWave2: 0.03 },
  /** HP_SECONDS and LATE (comments at waveHp). */
  hpSeconds: 20, late: 1.05,
};
/** How the core's deliveries fly (moved from fight.ts with the same values; ENGINE). Read by the fight at every use,
 *  so a configuration that changes one needs no syncRules(). Speeds in tiles a second. */
export const PROJECTILES = {
  /** A flying bullet (the Gunner's plain shot, and a mechanic's launch without a speed of its own). */
  bulletSpeed: 30,
  /** A lobbed shell's flight: shellBase seconds + distance / shellSpeed. */
  shellBase: 0.35,
  shellSpeed: 9,
  /** A missile turns this many radians a second, plus turnGrowth for every second it has flown. */
  missileTurn: 5,
  missileTurnGrowth: 12,
};
/** Copies the tunable objects into the old exports (CONFIG calls it after changing an object). */
export function syncRules(): void {
  ARMOR_FLOOR = ENEMY_RULES.armourFloor; GRUNT_SPEED = ENEMY_RULES.gruntSpeed; REPAIR_CAP = ENEMY_RULES.repairCap;
  PROTECT_CAP = ENEMY_RULES.protectCap; STATUS_FLOOR = ENEMY_RULES.statusFloor; TOUGH = ENEMY_RULES.tough;
  START_GOLD = ECONOMY.startGold; GATE = ECONOMY.gate; GATE_REGEN = ECONOMY.gateRegen; MAX_TOWERS = ECONOMY.maxTowers;
  RESPEC_COST = ECONOMY.respecCost; KILL_XP = ECONOMY.killXp; SHARED = ECONOMY.shared; CALL_BONUS = ECONOMY.callBonus;
  TRAIN_RATE = ECONOMY.trainRate; HP_SECONDS = CURVES.hpSeconds; LATE = CURVES.late;
}

/** Armour is a flat cut per hit; a hit never falls below this share of itself (old game: 0.3). */
export let ARMOR_FLOOR = ENEMY_RULES.armourFloor;

/** The boss rule: stuns, slows and push-back on champions and bosses. `stun` scales the duration, `immune` is
 *  the pause after a stun ends before the next one takes (ordinary enemies too: stun-locks become rhythms),
 *  `slow` scales the share, `push` is the lifetime budget of push-back in tiles. */
export const STATUS_RULE: Readonly<Record<'normal' | 'large' | 'champion' | 'boss', { stun: number; immune: number; slow: number; push: number }>> = {
  normal: { stun: 1, immune: 1, slow: 1, push: 2 },
  large: { stun: 1, immune: 1, slow: 1, push: 1.2 },
  champion: { stun: 0.5, immune: 2, slow: 0.5, push: 0.6 },
  boss: { stun: 0.25, immune: 4, slow: 0.35, push: 0.3 },
};

/* ---------- towers, gold and experience ---------- */

export let START_GOLD = ECONOMY.startGold;
export let GATE = ECONOMY.gate;
/** Phase 3, so that leaks have a slope instead of a cliff:
 *  - LEAK: an enemy that reaches the gate costs its kind's `gate` x (floor + (1 - floor) x the share of its health
 *    and shield it still has): a brute shot down to a sliver costs a third of a whole brute. Rounded to 0.1.
 *  - GATE_REGEN: a wave cleared without a leak of its own gives the gate back this much, up to GATE: a strong
 *    build wins back what a hard wave took. */
export const LEAK = { floor: 0.3 };
export let GATE_REGEN = ECONOMY.gateRegen;
/** Most towers on the board (the board has room for more; the phone does not). */
export let MAX_TOWERS = ECONOMY.maxTowers;
/** Placing: PRICE.base x PRICE.growth ^ (towers on the board). The weapon does not change the price. */
export const PRICE = { base: 100, growth: 1.25 };
/** Selling refunds this share of the placing price and of the training gold. Experience is lost. */
export const SELL = { price: 0.7, training: 0.5 };
/** Moving a tower: a fee of this share of its PURCHASE price (phase 3: training is not counted, so a trained tower
 *  is not dear to move); it stands still for `pause` seconds. */
export const MOVE = { fee: 0.1, pause: 1 };
/** Taking back the last placing or move (FightCommands.takeBack): allowed for this many seconds of FIGHT time after
 *  it (5 s on the screen at the fastest speed), while it is still the last thing bought. Not a tunable of the
 *  balancing framework: it changes nothing in a fight that does not take back. */
export const TAKE_BACK = { seconds: 15 };
/** Gold to reset a tower's points (the lead: free for now). */
export let RESPEC_COST = ECONOMY.respecCost;
/** Weapons whose attack hits an area or a crowd: they are offered the 'thickest' targeting. */
export const AREA_WEAPONS: readonly string[] = ['cannon', 'missile', 'arc'];

/** The pace (the lead's ruling, phase 2) for a tower that fights all the time with an average share of the
 *  board's work: level 10 by wave 8, 20 by wave 25, 30 by wave 45, 40 by wave 70. */
export const PACE = [[1, 1], [8, 10], [25, 20], [45, 30], [70, 40]] as const;

/** Experience one average tower earns in wave w (geometric between knots, then +4% a wave), fitted with
 *  RULES.xpToNext to PACE. A tower placed late earns by the same wave curve, so it catches up quickly. */
export const TOWER_XP = [[1, 125], [8, 130], [25, 100], [45, 330], [70, 430]] as const;
export function towerXp(w: number): number {
  const last = TOWER_XP[TOWER_XP.length - 1];
  return w > last[0] ? last[1] * Math.pow(CURVES.towerXpLate, w - last[0]) : knot(TOWER_XP, Math.max(1, w), true);
}

/** Towers we expect on the board at wave w (the economy below affords about this many). */
export function expectedTowers(w: number): number { const E = CURVES.expectedTowers; return Math.min(E.max, E.base + w / E.perWaves); }

/** Experience of a whole wave: what towerXp gives to the expected towers. Spread over its enemies by health,
 *  so a tower earns by the share of the wave's health it takes away (damage), and a kill carries KILL_XP of
 *  the enemy's worth: experience = (1 - KILL_XP) x worth x damage / health, + KILL_XP x worth on the kill. */
export function waveXp(w: number): number { return towerXp(w) * expectedTowers(w); }
export let KILL_XP = ECONOMY.killXp;
/** Assists (the lead's ruling): a tower that put a status, mark, pull or tag on an enemy in its last
 *  `window` seconds counts, when it dies, as if it had dealt `share` of its health (a top-up of the damage part
 *  for towers that dealt less). A tower's assist experience in a wave is at most `cap` x its own damage
 *  experience in that wave, so one cheap slow cannot farm. */
export const ASSIST = { window: 3, share: 0.15, cap: 1 };
/** Phase 3, so that every tower grows (the owner's power fantasy):
 *  - SHARED: this share of every killed enemy's worth is not paid by damage and kill but goes into its wave's
 *    pool, split evenly, when the wave is cleared, among the towers that fought in it (had one of its enemies as
 *    a target). A tower that stands where the enemies come earns, whoever kills them.
 *  - CATCH_UP: a tower more than `free` levels below the highest other tower on the board earns its fight
 *    experience x base^(gap - free), at most x max (training is never multiplied). As experience per level grows
 *    12% a level, a tower far behind climbs fast and slows as it nears the top; the top tower is never helped,
 *    so the pace (PACE) holds. */
export let SHARED = ECONOMY.shared;
export const CATCH_UP = { base: 1.2, free: 2, max: 20 };
export function catchUp(gap: number): number {
  return gap > CATCH_UP.free ? Math.min(CATCH_UP.max, Math.pow(CATCH_UP.base, gap - CATCH_UP.free)) : 1;
}

/** Kill gold of a whole wave: 60 x 1.04^(w-1). Spread over its enemies by their kind's gold weight. */
export function waveGold(w: number): number { const G = CURVES.waveGold; return G.base * Math.pow(G.growth, Math.max(0, w - 1)); }
/** Calling a wave early pays up to this share of its gold (the share of the countdown skipped). */
export let CALL_BONUS = ECONOMY.callBonus;

/** Training: gold per point of experience at wave w. One wave's kill gold buys about one average tower's
 *  experience of that wave (TRAIN_RATE 1). */
export let TRAIN_RATE = ECONOMY.trainRate;
export function trainRate(w: number): number { return ECONOMY.trainRate * waveGold(Math.max(1, w)) / towerXp(Math.max(1, w)); }

/** Experience from `level` (with `xp` into it) to `target`. */
export function xpBetween(level: number, xp: number, target: number): number {
  let need = -xp;
  for (let l = level; l < target && l < RULES.levelCap; l++) need += RULES.xpToNext(l);
  return Math.max(0, need);
}

/* ---------- enemies and waves ---------- */

export interface KindDef {
  kind: EnemyKind;
  /** Health weight inside a wave (a mite is 1), gold weight, wave-budget weight, radius, speed (tiles/s). */
  hp: number;
  gold: number;
  w: number;
  r: number;
  speed: number;
  /** Armour as a share of the reference hit of the wave (refHit). */
  armor: number;
  /** Regenerating shield as a share of health. */
  shield: number;
  /** Mites released on death, sharing half its health. */
  split: number;
  /** Share of max health healed per second to enemies around it. */
  heal: number;
  /** Gate strength lost when it leaks. */
  gate: number;
  /** First wave it appears in. */
  from: number;
  /** Mites and the like come in packs. */
  pack: number;
}

// Adapted from the old game's ENEMIES (src/config.ts) with its swarm density folded in (health and gold / 5).
// Balance (TOWER_RPG_BALANCE.md, the run): gate costs follow health, so a leaking horde costs what a mixed wave of
// the same health costs (swarmling 1 -> 0.4, runner 1 -> 0.7), and a champion or boss that slips through is a step
// the gate recovers from, not the end (champion 15 -> 5, boss 30 -> 10).
export const KINDS: Readonly<Record<EnemyKind, KindDef>> = {
  mite:      { kind: 'mite',      hp: 1,    gold: 1,   w: 1,    r: 0.13,  speed: 0.8,  armor: 0,    shield: 0,   split: 0, heal: 0,     gate: 1, from: 1,  pack: 6 },
  runner:    { kind: 'runner',    hp: 0.6,  gold: 1,   w: 1.4,  r: 0.12,  speed: 2.4,  armor: 0,    shield: 0,   split: 0, heal: 0,     gate: 0.7, from: 3,  pack: 6 },
  swarmling: { kind: 'swarmling', hp: 0.32, gold: 0.4, w: 0.36, r: 0.085, speed: 1.0,  armor: 0,    shield: 0,   split: 0, heal: 0,     gate: 0.4, from: 5,  pack: 10 },
  brute:     { kind: 'brute',     hp: 6,    gold: 6,   w: 4.5,  r: 0.24,  speed: 0.48, armor: 0.35, shield: 0,   split: 0, heal: 0,     gate: 3, from: 7,  pack: 3 },
  shield:    { kind: 'shield',    hp: 2.2,  gold: 3.5, w: 3.2,  r: 0.18,  speed: 0.72, armor: 0,    shield: 0.5, split: 0, heal: 0,     gate: 2, from: 11, pack: 3 },
  splitter:  { kind: 'splitter',  hp: 3.8,  gold: 3,   w: 5.5,  r: 0.22,  speed: 0.64, armor: 0,    shield: 0,   split: 4, heal: 0,     gate: 2, from: 14, pack: 3 },
  healer:    { kind: 'healer',    hp: 3,    gold: 5,   w: 3.5,  r: 0.17,  speed: 0.68, armor: 0,    shield: 0,   split: 0, heal: 0.015, gate: 2, from: 17, pack: 3 },
  champion:  { kind: 'champion',  hp: 0,    gold: 0,   w: 0,    r: 0.36,  speed: 0.42, armor: 0.25, shield: 0,   split: 0, heal: 0,     gate: 5, from: 10, pack: 1 },
  boss:      { kind: 'boss',      hp: 0,    gold: 0,   w: 0,    r: 0.42,  speed: 0.36, armor: 0.3,  shield: 0,   split: 0, heal: 0,     gate: 25, from: 10, pack: 1 },
};

/** Champions and a boss every 10th wave. Their health and gold are a share of the wave's (on top of the ordinary
 *  enemies): one champion is about 12% of its wave.
 *  The boss (playtest 2: from wave 30 to 110 every enemy died where it entered and the gate stood at 100 until the
 *  run ended at once): the run's danger comes from its bosses, not from the average wave, because a board either
 *  kills a whole wave at the entry or drowns in it (the bots show no state in between, whatever the health). One
 *  boss carries BOSS_HP(w) x its wave's health: it walks the whole lane under every tower's fire, a board without
 *  enough damage on one big enemy lets it through, and that costs the boss kind's `gate` (25, less by the health
 *  it lost) which the waves after it win back 2 at a time. BOSS.hp is the first boss's share; later ones follow
 *  BOSS_HP. */
export const CHAMPION = { every: 10, hp: 0.12, gold: 0.12 };
export const BOSS = { every: 10, hp: 0.6, gold: 0.3 };
export const BOSS_HP = [[10, 0.6], [20, 1.2], [30, 2.5], [50, 4], [80, 5]] as const;
export function bossShare(w: number): number { return w <= BOSS_HP[0][0] ? BOSS.hp : knot(BOSS_HP, w, false); }
/** Elites: one ordinary enemy in this many has x3 health (and pays x3). */
export const ELITE = { chance: 0.06, hp: 3 };
/** Spread inside a wave: health x 0.7..1.3, speed x 0.8..1.2. */
export const SPREAD = { hp: 0.6, speed: 0.4 };

/** The expected power of the board at wave w (direct DPS of the expected towers at the paced level), for the
 *  health curve. A tower's direct DPS grows about 480 x 1.03^(L-1) x (1 + 0.025 L) with its level and points. */
export function paceLevel(w: number): number { return knot(PACE, w, false); }
export function refTowerDps(w: number): number {
  const L = paceLevel(w);
  const D = CURVES.refTowerDps;
  return D.base * Math.pow(D.growth, L - 1) * (1 + D.perLevel * L);
}
/** The reference hit of wave w (a Gunner's bullet at the paced level): armour is a share of it. */
export function refHit(w: number): number { return refTowerDps(w) / CURVES.refTowerDps.hitDivisor; }

/** Health of a whole wave (ordinary enemies): HP_SECONDS of the expected board's direct DPS, times a
 *  difficulty that starts gentle (the first waves are a power fantasy) and climbs past wave 100 until the gate
 *  falls: x DIFFICULTY between knots, then x LATE per wave.
 *  Phase 3: the reference board (direct DPS only) badly under-counts a real board once mechanics, keystones and
 *  pairings come in, so from wave 8 to 45 the knots climb x3 above phase 2's (0.6, 1.0, 1.45 at 1, 10, 30; 1.55,
 *  1.65 at 60, 100). Before, a board killed everything in the first tenth of the lane from wave 10 to 90 and then
 *  fell off a cliff; now a thoughtless board starts to leak between waves 20 and 30 and a good one is pressed
 *  between 30 and 80, wins its gate back, and erodes from 120 on (bot tables in TOWER_RPG_FIGHT.md). */
export let HP_SECONDS = CURVES.hpSeconds;
// Balance (the run, after the playtest): the climb of waves 20 to 45 eased and spread to wave 60 (a first-time
// player died in a wall at waves 18 to 22), the plateau after 60 slightly higher (the rebalanced weapons are stronger
// late). Was [[1,0.6],[8,0.91],[20,2.0],[30,3.6],[45,4.5],[60,4.65],[100,4.95]].
// Balance after the lanes rebuild: before its form (level 12) a tower now has only lane steps, which are worth less
// per point than the old early nodes were, so a typical player's board (few towers, forms around wave 22 to 25)
// fell at waves 18 to 35 again. The climb from wave 8 to 60 is gentler; the end is unchanged.
// Was [[1,0.6],[8,0.91],[20,1.6],[30,2.4],[40,3.3],[50,4.3],[60,4.8],[100,5.2]].
export const DIFFICULTY = [[1, 0.6], [8, 0.85], [20, 1.3], [30, 1.9], [40, 2.8], [50, 3.9], [60, 4.6], [100, 5.2]] as const;
export let LATE = CURVES.late;
export function waveHp(w: number): number {
  const late = w > 100 ? Math.pow(CURVES.late, w - 100) : 1;
  return CURVES.hpSeconds * expectedTowers(w) * refTowerDps(Math.min(w, 100)) * knot(DIFFICULTY, w, false) * late;
}

/** Enemies in one wave (wave budget, as the old game) and the most in one wave: past it a wave's enemies are
 *  tougher instead of more (performance: hundreds, not thousands). */
export function waveBudget(w: number): number { const B = CURVES.waveBudget; return B.base + B.perWave * w + B.perWave2 * w * w; }
export const MAX_COUNT = [[1, 20], [10, 80], [20, 160], [30, 240], [50, 340], [80, 420]] as const;
export function maxCount(w: number): number { return Math.round(knot(MAX_COUNT, w, false)); }
/** Spawning holds while this many enemies are alive. */
export const HARD_CAP = 450;
/** Seconds over which a wave spawns, and the gap after its last spawn before the next wave goes by itself. */
// Balance (the run): waves spawn over a longer time as the run goes on (12 s at wave 7, 19 s at 30, 25 s at 50, 30 s
// from 67; was 10 + 0.12 w, at most 18), so a run lasts longer and later waves are less packed. The first waves are
// as fast as before. Was { base: 10, perWave: 0.12, max: 18 }.
export const WAVE_DUR = { base: 10, perWave: 0.3, max: 30 };
export const WAVE_GAP = 4;
/** The timer does not send the next wave while more than this share of it (at least 20) is still alive. */
export const ROAD = { share: 0.25, min: 20 };
/** Calling early is refused while two waves still spawn or this many enemies are alive. */
export const MAX_SPAWNING = 2;
export const MAX_LIVE_CALL = 300;
/** Enemy speed grows with the wave to x1.2 at wave 100, flat after it: ONE curve, the wave generator's
 *  (src/rpg/data/waves SPEED_SCALE; WaveSpec.speedScale is the same number). */
export function speedScale(w: number): number { return knot(SPEED_SCALE, w, false); }
/** Every ordinary shield comes back this long after the last hit, at this share of the full shield a second (the
 *  brief). Damage over time (burning, zones, links, elements) hurts a shield but does not reset its clock. */
export const SHIELD = { delay: 1, regen: 0.5 };

/* ---------- the enemy framework (ENEMIES_BUILD.md; the brief's settled numbers) ---------- */

/** A Grunt's walking speed in tiles a second at wave 1 (EnemyDef.speed is a multiple of it). */
export let GRUNT_SPEED = ENEMY_RULES.gruntSpeed;
/** Health of one Grunt of wave w: the wave's health over the number of Grunt-sized enemies it holds. Offspring, test
 *  spawns and boss guards size themselves by it (the wave generator sizes the enemies it places itself). */
export function gruntHp(w: number): number { return waveHp(w) / Math.max(1, Math.min(waveBudget(w), maxCount(w))); }
/** All repair an enemy receives (its own regeneration and every healer's) is capped at this share of its health
 *  a second. */
export let REPAIR_CAP = ENEMY_RULES.repairCap;
/** Protection (damage taken x (1 - p)): the strongest counts, never above this. */
export let PROTECT_CAP = ENEMY_RULES.protectCap;
/** Status resistance (Resistant: durations x, Unstoppable: slow strength x) never below this multiplier. */
export let STATUS_FLOOR = ENEMY_RULES.statusFloor;
/** A tower's total shield multiplier (its weapon's shieldMult with everything else) is kept inside this band. */
export const SHIELD_MULT = { min: 0.5, max: 3 };
/** A beam meets armour once per this many seconds of its damage (a quarter-second packet); a beam ticking slower
 *  than that meets it once per tick. */
export const BEAM_PACKET = 0.25;
/** Targeting modes are re-judged this often (a valid target is kept between). */
export const REJUDGE = 0.25;
/** A tower that had no target this long is "after a pause": its windUp applies before its first shot. */
export const WINDUP_PAUSE = 0.5;
/** Offspring: places kept free for them inside HARD_CAP, the most seconds one waits for a place, the seconds over
 *  which it eases from its parent's speed to its own, and the share of the parent's experience they carry. */
export const OFFSPRING = { reserve: 30, wait: 2, ease: 1, xpShare: 1 / 3 };
/** "Tough" (EnemyView.tough): a boss, or an enemy whose maximum health is at least this many times its wave's Grunt
 *  health. The one meaning of "a big enemy" for the guns (Elite and Champion are tiers now, not sizes). */
export let TOUGH = ENEMY_RULES.tough;
/** The campaign: wave `last` cleared wins it; endless play goes on after it for whoever wants. */
export const CAMPAIGN = { last: 100 };
/** A healer heals once per 0.5 s within this radius; one heal per enemy per HEAL.gap. */
export const HEAL = { radius: 1.3, gap: 0.49 };

/** A curve as knots [x, value], straight between knots, flat outside. */
export function knot(k: readonly (readonly [number, number])[], x: number, geo: boolean): number {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    const a = k[i - 1], b = k[i];
    if (x <= b[0]) {
      const f = (x - a[0]) / (b[0] - a[0]);
      return geo ? a[1] * Math.pow(b[1] / a[1], f) : a[1] + (b[1] - a[1]) * f;
    }
  }
  return k[k.length - 1][1];
}
