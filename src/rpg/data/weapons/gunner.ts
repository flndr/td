// Gunner: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Owner: the Gunner designer. Rules: src/rpg/data/README.md. Numbers are provisional.
//
// The Gunner is the yardstick: damage 48, fire rate 10/s, range 12, crit 5%, crit damage x2 (480 direct DPS).
// Its signature as a secondary is REPETITION: attacking more often, counting hits, repeating attacks.
//
// Cap needed in the fight: fire rate at most 40/s. A full Rapid Fire Gatling at full spin reaches about 43/s
// (10 x 1.45 x 1.5 x 2.0), and Target Lock (gunner+beam) multiplies on top of that. The sheet may show more; the
// fight fires at most 40 shots per second. Chances and armour shares carry max 100; counts are integers.
// Stagger: the fight weakens it on champions and bosses (README ruling); designed for ordinary enemies.
import type { MechanicDef, NodeDef, PairDef, PairId, RankDef, Req, StatDef, WeaponDef, WeaponId } from '../../contract';

const KEYSTONE_LEVEL = 12;      // RULES.keystoneLevel
const HYBRID_LEVEL = 20;        // RULES.hybridKeystoneLevel

/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));

/* =====================================================================================================
 * The weapon's own stats and mechanics (tree p:gunner)
 * ===================================================================================================== */

const STATS: StatDef[] = [
  { id: 'gunner.spinMax', label: 'Spin-up at full spin', unit: '%', base: 0, conditional: true },
  { id: 'gunner.spinTime', label: 'Time to full spin', unit: 's', digits: 1, base: 3, lowerIsBetter: true, conditional: true },
  { id: 'gunner.twinEvery', label: 'Shots per extra bullet', base: 4, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.ricochets', label: 'Ricochets', base: 0, conditional: true, min: 0, integer: true },
  { id: 'gunner.ricochetReach', label: 'Ricochet reach', digits: 1, base: 8, conditional: true },
  { id: 'gunner.armorPen', label: 'Armour penetration', unit: '%', base: 0, max: 100 },
  { id: 'gunner.staggerEvery', label: 'Hits per stagger', base: 8, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.staggerTime', label: 'Stagger', unit: 's', digits: 1, base: 0.3, conditional: true },
  { id: 'gunner.shred', label: 'Armour shred per hit', unit: '%', base: 2, conditional: true, max: 100 },
  { id: 'gunner.shredMax', label: 'Armour shred at most', unit: '%', base: 30, conditional: true, max: 100 },
  { id: 'gunner.weakEvery', label: 'Hits per weak-point crit', base: 6, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.priority', label: 'Damage to the strongest', unit: '%', base: 15, conditional: true },
];

const MECHANICS: MechanicDef[] = [
  {
    id: 'gunner.spinUp', name: 'Spin-Up',
    text: 'While the tower fires without a pause, its fire rate climbs over {gunner.spinTime} to +{gunner.spinMax}. It spins down after 1 s without a target.',
    stats: ['gunner.spinMax', 'gunner.spinTime'],
  },
  {
    id: 'gunner.twinFeed', name: 'Twin Feed',
    text: 'Every {gunner.twinEvery}th shot fires a second bullet at the same target.',
    stats: ['gunner.twinEvery'],
  },
  {
    id: 'gunner.ricochet', name: 'Ricochet',
    text: 'A bullet that kills its target flies on to the nearest enemy within {gunner.ricochetReach}, up to {gunner.ricochets} times.',
    stats: ['gunner.ricochets', 'gunner.ricochetReach'],
  },
  {
    id: 'gunner.armorPen', name: 'Armour-Piercing Rounds',
    text: 'Shots ignore {gunner.armorPen} of the target\'s armour.',
    stats: ['gunner.armorPen'],
  },
  {
    id: 'gunner.stagger', name: 'Stagger',
    text: 'Every {gunner.staggerEvery}th hit on the same enemy staggers it: it stops for {gunner.staggerTime}.',
    stats: ['gunner.staggerEvery', 'gunner.staggerTime'],
  },
  {
    id: 'gunner.shred', name: 'Shredder',
    text: 'Each hit strips {gunner.shred} of the target\'s armour for 3 s, up to {gunner.shredMax}.',
    stats: ['gunner.shred', 'gunner.shredMax'],
  },
  {
    id: 'gunner.weakPoint', name: 'Weak Point',
    text: 'Every {gunner.weakEvery}th hit on the same enemy is a critical hit.',
    stats: ['gunner.weakEvery'],
  },
  {
    id: 'gunner.killOrder', name: 'Kill Order',
    text: 'The tower aims at the enemy with the most health in range and deals it +{gunner.priority} damage.',
    stats: ['gunner.priority'],
  },
  {
    id: 'gunner.steadyShot', name: 'Steady Shot',
    text: 'The first shot at each new target is always a critical hit.',
    stats: [],
  },
];

/* =====================================================================================================
 * Primary tree p:gunner: 65 points in all (root 1, paths 16 + 16 + 17, keystones 3 x 5).
 * Columns: Rapid Fire 0-1, Heavy Fire 2-3, Precision 4-5. Keystones in row 6.
 * ===================================================================================================== */

const ROOT = 'p:gunner/root';

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'attribute', name: 'Gunner', glyph: 'gunner', col: 2.5, row: 0,
    ranks: [{ text: 'Rapid ballistic fire: 48 damage, 10 shots per second, range 12.' }], cost: [1],
  },

  /* ---------- Rapid Fire: more shots, spin-up, crowds ---------- */
  {
    // The owner's mock-up node: three ranks, +15% each.
    id: 'p:gunner/fire-rate', kind: 'attribute', name: 'Fire Rate', glyph: 'rate', path: 'rapid', col: 0, row: 1,
    ranks: ranks(3, (r) => ({ text: `Fire rate +${15 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 15 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: 'p:gunner/spin-up', kind: 'mechanic', name: 'Spin-Up', glyph: 'spin', path: 'rapid', col: 1, row: 2,
    ranks: ranks(2, (r) => ({
      text: `While it fires without a pause, fire rate climbs over 3 s to +${25 * r}%`,
      mods: [{ stat: 'gunner.spinMax', op: 'add', value: 25 * r }],
    })),
    cost: [2, 2], requires: [{ node: 'p:gunner/fire-rate' }], grants: ['gunner.spinUp'],
  },
  {
    id: 'p:gunner/twin-feed', kind: 'mechanic', name: 'Twin Feed', glyph: 'ammo', path: 'rapid', col: 0, row: 3,
    ranks: [{ text: 'Every 4th shot fires a second bullet at the same target' }],
    cost: [2], requires: [{ node: 'p:gunner/fire-rate', rank: 2 }], grants: ['gunner.twinFeed'],
  },
  {
    id: 'p:gunner/coolant', kind: 'attribute', name: 'Coolant Loop', glyph: 'heat', path: 'rapid', col: 1, row: 4,
    ranks: ranks(3, (r) => ({ text: `Time to full spin −${15 * r}%`, mods: [{ stat: 'gunner.spinTime', op: 'pct', value: -15 * r }] })),
    cost: [1, 1, 1], requires: [{ node: 'p:gunner/spin-up' }],
  },
  {
    id: 'p:gunner/ricochet', kind: 'mechanic', name: 'Ricochet', glyph: 'split', path: 'rapid', col: 0, row: 5,
    ranks: [
      { text: 'A bullet that kills its target flies on to the nearest enemy within 8', mods: [{ stat: 'gunner.ricochets', op: 'add', value: 1 }] },
      { text: 'A bullet that kills its target flies on to the nearest enemy within 8, up to 2 times', mods: [{ stat: 'gunner.ricochets', op: 'add', value: 2 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:gunner/twin-feed' }], grants: ['gunner.ricochet'],
  },
  {
    id: 'p:gunner/gatling', kind: 'keystone', name: 'Gatling', glyph: 'spin', path: 'rapid', col: 0.5, row: 6,
    ranks: [{
      text: 'Six rotating barrels. Fire rate +50%, damage −30% per shot. Spin-up climbs 50 points higher (+50% even without Spin-Up)',
      mods: [
        { stat: 'rate', op: 'mul', value: 1.5 },
        { stat: 'damage', op: 'mul', value: 0.7 },
        { stat: 'gunner.spinMax', op: 'add', value: 50 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:gunner', path: 'rapid', points: 8 }, { level: KEYSTONE_LEVEL }],
    exclusive: 'p:gunner/spec', grants: ['gunner.spinUp'],
    tradeoff: 'Damage per shot −30%: armour takes a bigger share of every bullet, and full power needs time to spin up.',
  },

  /* ---------- Heavy Fire: calibre, armour, stagger ---------- */
  {
    id: 'p:gunner/heavy-calibre', kind: 'attribute', name: 'Heavy Calibre', glyph: 'damage', path: 'heavy', col: 2, row: 1,
    ranks: ranks(3, (r) => ({ text: `Damage +${12 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 12 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: 'p:gunner/ap-rounds', kind: 'mechanic', name: 'Armour-Piercing Rounds', glyph: 'armor', path: 'heavy', col: 3, row: 2,
    ranks: ranks(2, (r) => ({ text: `Shots ignore ${25 * r}% of armour`, mods: [{ stat: 'gunner.armorPen', op: 'add', value: 25 * r }] })),
    cost: [2, 2], requires: [{ node: 'p:gunner/heavy-calibre' }], grants: ['gunner.armorPen'],
  },
  {
    id: 'p:gunner/stagger', kind: 'mechanic', name: 'Stagger Rounds', glyph: 'stagger', path: 'heavy', col: 2, row: 3,
    ranks: [{ text: 'Every 8th hit on the same enemy stops it for 0.3 s' }],
    cost: [2], requires: [{ node: 'p:gunner/heavy-calibre' }], grants: ['gunner.stagger'],
  },
  {
    id: 'p:gunner/dense-core', kind: 'attribute', name: 'Dense Core', glyph: 'damage', path: 'heavy', col: 3, row: 4,
    ranks: ranks(5, (r) => ({ text: `Damage +${6 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 6 * r }] })),
    cost: [1, 1, 1, 1, 1], requires: [{ node: 'p:gunner/ap-rounds' }],
  },
  {
    id: 'p:gunner/shredder', kind: 'mechanic', name: 'Shredder', glyph: 'armor', path: 'heavy', col: 2, row: 5,
    ranks: [{ text: 'Each hit strips 2% of the target\'s armour for 3 s, up to 30%' }],
    cost: [2], requires: [{ node: 'p:gunner/stagger' }], grants: ['gunner.shred'],
  },
  {
    id: 'p:gunner/autocannon', kind: 'keystone', name: 'Autocannon', glyph: 'stagger', path: 'heavy', col: 2.5, row: 6,
    ranks: [{
      text: 'Heavy-calibre barrel. Damage +90%, fire rate −45%. Shots ignore 40% more armour, and every 4th hit on the same enemy staggers it',
      mods: [
        { stat: 'damage', op: 'mul', value: 1.9 },
        { stat: 'rate', op: 'mul', value: 0.55 },
        { stat: 'gunner.armorPen', op: 'add', value: 40 },
        { stat: 'gunner.staggerEvery', op: 'add', value: -4 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:gunner', path: 'heavy', points: 8 }, { level: KEYSTONE_LEVEL }],
    exclusive: 'p:gunner/spec', grants: ['gunner.armorPen', 'gunner.stagger'],
    tradeoff: 'Fire rate −45%: fewer hits, so swarms and fast enemies slip past, and damage beyond a kill is wasted.',
  },

  /* ---------- Precision: range, crits, weak points ---------- */
  {
    id: 'p:gunner/long-barrel', kind: 'attribute', name: 'Long Barrel', glyph: 'range', path: 'precision', col: 5, row: 1,
    ranks: ranks(3, (r) => ({ text: `Range +${8 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 8 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: 'p:gunner/optics', kind: 'attribute', name: 'Targeting Optics', glyph: 'crit', path: 'precision', col: 4, row: 2,
    ranks: ranks(3, (r) => ({ text: `Crit chance +${4 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 4 * r }] })),
    cost: [1, 1, 1], requires: [{ node: 'p:gunner/long-barrel' }],
  },
  {
    id: 'p:gunner/weak-point', kind: 'mechanic', name: 'Weak Point', glyph: 'target', path: 'precision', col: 5, row: 3,
    ranks: [
      { text: 'Every 6th hit on the same enemy is a critical hit' },
      { text: 'Every 4th hit on the same enemy is a critical hit', mods: [{ stat: 'gunner.weakEvery', op: 'add', value: -2 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:gunner/long-barrel' }], grants: ['gunner.weakPoint'],
  },
  {
    id: 'p:gunner/expanding-rounds', kind: 'attribute', name: 'Expanding Rounds', glyph: 'critDamage', path: 'precision', col: 4, row: 4,
    ranks: ranks(5, (r) => ({
      text: `Crit damage +${Math.round(2 * r) / 10}x`,
      mods: [{ stat: 'critMult', op: 'add', value: Math.round(2 * r) / 10 }],
    })),
    cost: [1, 1, 1, 1, 1], requires: [{ node: 'p:gunner/optics' }],
  },
  {
    id: 'p:gunner/kill-order', kind: 'mechanic', name: 'Kill Order', glyph: 'mark', path: 'precision', col: 5, row: 5,
    ranks: [{ text: 'Aims at the enemy with the most health in range and deals it +15% damage' }],
    cost: [2], requires: [{ node: 'p:gunner/weak-point' }], grants: ['gunner.killOrder'],
  },
  {
    id: 'p:gunner/sniper', kind: 'keystone', name: 'Sniper', glyph: 'target', path: 'precision', col: 4.5, row: 6,
    ranks: [{
      text: 'Long precision barrel. Range +60%, damage x3, fire rate −70%. Crit chance +10%, crit damage +1x. The first shot at each new target is a critical hit',
      mods: [
        { stat: 'range', op: 'mul', value: 1.6 },
        { stat: 'damage', op: 'mul', value: 3 },
        { stat: 'rate', op: 'mul', value: 0.3 },
        { stat: 'crit', op: 'add', value: 10 },
        { stat: 'critMult', op: 'add', value: 1 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:gunner', path: 'precision', points: 8 }, { level: KEYSTONE_LEVEL }],
    exclusive: 'p:gunner/spec', grants: ['gunner.steadyShot'],
    tradeoff: 'Fire rate −70%: one target at a time, slow against crowds, and a shot that overkills is wasted.',
  },
];

/* =====================================================================================================
 * Secondary tree s:gunner: REPETITION on somebody else's attack. 20 points besides the gateway
 * (paths 6 + 6, keystones 4 + 4; a tower can own one keystone, so 16 at most).
 *
 * For the designers of <other>+gunner pairings, the shared parameters live here:
 * - gunner.windUp / windTime / windHold: wind-up, fire rate that climbs during an unbroken attack.
 * - gunner.nth: hits per counted effect (base 8). gunner.countPower: the counted effect's strength (base 100%).
 *   The plain counted effect (mechanic gunner.count) repeats the attack; a pairing may grant it and add its own
 *   "every N hits" effect scaled by gunner.countPower / 100, counting with gunner.nth.
 * - gunner.repeat: chance that an attack repeats at once (keystone Twin Trigger).
 * "Hit" means one application of the primary's damage: a shell, a missile, a rail shot, a chain jump's first
 * target, a beam tick.
 * ===================================================================================================== */

const SEC_STATS: StatDef[] = [
  { id: 'gunner.windUp', label: 'Wind-up', unit: '%', base: 25, conditional: true },
  { id: 'gunner.windTime', label: 'Time to full wind-up', unit: 's', digits: 1, base: 4, lowerIsBetter: true, conditional: true },
  { id: 'gunner.windHold', label: 'Wind-up kept through pauses of', unit: 's', digits: 1, base: 1, conditional: true },
  { id: 'gunner.nth', label: 'Hits per repeat', base: 8, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.countPower', label: 'Repeat damage', unit: '%', base: 100, conditional: true },
  { id: 'gunner.repeat', label: 'Repeat chance', unit: '%', base: 0, conditional: true, max: 100 },
];

const SEC_MECHANICS: MechanicDef[] = [
  {
    id: 'gunner.windUp', name: 'Wind-Up',
    text: 'While the tower attacks without a pause, its fire rate climbs over {gunner.windTime} to +{gunner.windUp}. A pause longer than {gunner.windHold} resets it.',
    stats: ['gunner.windUp', 'gunner.windTime', 'gunner.windHold'],
  },
  {
    id: 'gunner.count', name: 'Hit Counter',
    text: 'Every {gunner.nth} hits, the next attack repeats at once with {gunner.countPower} damage.',
    stats: ['gunner.nth', 'gunner.countPower'],
  },
  {
    id: 'gunner.critCount', name: 'Crits Count Twice',
    text: 'Critical hits count twice toward the hit counter.',
    stats: [],
  },
  {
    id: 'gunner.repeat', name: 'Twin Trigger',
    text: 'Each attack has a {gunner.repeat} chance to repeat at once at full damage.',
    stats: ['gunner.repeat'],
  },
];

const SEC_NODES: NodeDef[] = [
  {
    id: 's:gunner/gateway', kind: 'gateway', name: 'Gunner Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Repetition: the tower attacks more often and repeats its attacks. What it does first depends on the tower\'s weapon.' }],
    cost: [2], requires: [{ level: 8 }],
  },
  /* Cadence: attack more often. */
  {
    id: 's:gunner/quick-cycle', kind: 'attribute', name: 'Quick Cycle', glyph: 'rate', path: 'cadence', col: 1, row: 1,
    ranks: ranks(3, (r) => ({ text: `Fire rate +${8 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 8 * r }] })),
    cost: [1, 1, 1], requires: [{ node: 's:gunner/gateway' }],
  },
  {
    id: 's:gunner/wind-up', kind: 'mechanic', name: 'Wind-Up', glyph: 'spin', path: 'cadence', col: 0, row: 2,
    ranks: [{ text: 'While it attacks without a pause, fire rate climbs over 4 s to +25%' }],
    cost: [1], requires: [{ node: 's:gunner/quick-cycle' }], grants: ['gunner.windUp'],
  },
  {
    id: 's:gunner/momentum', kind: 'mechanic', name: 'Momentum', glyph: 'duration', path: 'cadence', col: 1, row: 3,
    ranks: [{
      text: 'Wind-up climbs to +50% and survives pauses of up to 3 s',
      mods: [{ stat: 'gunner.windUp', op: 'add', value: 25 }, { stat: 'gunner.windHold', op: 'add', value: 2 }],
    }],
    cost: [2], requires: [{ node: 's:gunner/wind-up' }],
  },
  /* Hit Counter: every Nth hit, something happens again. */
  {
    id: 's:gunner/hit-counter', kind: 'mechanic', name: 'Hit Counter', glyph: 'multi', path: 'count', col: 4, row: 1,
    ranks: [{ text: 'Every 8 hits, the next attack repeats at once at full damage' }],
    cost: [1], requires: [{ node: 's:gunner/gateway' }], grants: ['gunner.count'],
  },
  {
    id: 's:gunner/echo-weight', kind: 'attribute', name: 'Heavy Repeats', glyph: 'damage', path: 'count', col: 5, row: 2,
    ranks: ranks(3, (r) => ({
      text: `Repeated attacks deal ${100 + 15 * r}% damage`,
      mods: [{ stat: 'gunner.countPower', op: 'add', value: 15 * r }],
    })),
    cost: [1, 1, 1], requires: [{ node: 's:gunner/hit-counter' }],
  },
  {
    id: 's:gunner/crit-count', kind: 'mechanic', name: 'Fast Count', glyph: 'crit', path: 'count', col: 4, row: 3,
    ranks: [{
      text: 'A repeat every 6 hits instead of 8; critical hits count twice',
      mods: [{ stat: 'gunner.nth', op: 'add', value: -2 }],
    }],
    cost: [2], requires: [{ node: 's:gunner/hit-counter' }], grants: ['gunner.critCount'],
  },
  /* Keystones: specialise the lent mechanic. */
  {
    id: 's:gunner/twin-trigger', kind: 'keystone', name: 'Twin Trigger', glyph: 'reload', path: 'cadence', col: 1, row: 4,
    ranks: [{
      text: 'Each attack has a 25% chance to repeat at once at full damage. Fire rate −10%',
      mods: [{ stat: 'gunner.repeat', op: 'add', value: 25 }, { stat: 'rate', op: 'mul', value: 0.9 }],
    }],
    cost: [4], requires: [{ tree: 's:gunner', path: 'cadence', points: 3 }, { level: KEYSTONE_LEVEL }],
    exclusive: 's:gunner/spec', grants: ['gunner.repeat'],
    tradeoff: 'Fire rate −10%: the second trigger takes time to reset.',
  },
  {
    id: 's:gunner/drumbeat', kind: 'keystone', name: 'Drumbeat', glyph: 'overload', path: 'count', col: 4, row: 4,
    ranks: [{
      text: 'Repeats come twice as often (every 4 hits, every 3 with Fast Count) but deal 30% less damage',
      mods: [{ stat: 'gunner.nth', op: 'mul', value: 0.5 }, { stat: 'gunner.countPower', op: 'mul', value: 0.7 }],
    }],
    cost: [4], requires: [{ tree: 's:gunner', path: 'count', points: 3 }, { level: KEYSTONE_LEVEL }],
    exclusive: 's:gunner/spec', grants: ['gunner.count'],
    tradeoff: 'Each repeat deals 30% less damage.',
  },
];

/* =====================================================================================================
 * The weapon
 * ===================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'gunner',
  name: 'Gunner',
  line: 'A versatile ballistic tower with high sustained damage.',
  delivery: 'projectile',
  base: { damage: 48, rate: 10, range: 12, crit: 5, critMult: 2 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', note: 'Damage per shot x shots per second, with crits at their expected value.' },
  primary: PRIMARY,
  secondary: {
    signature: 'Repetition: attacks come faster and repeat',
    paths: [{ id: 'cadence', name: 'Cadence' }, { id: 'count', name: 'Hit Counter' }],
    stats: SEC_STATS,
    mechanics: SEC_MECHANICS,
    nodes: SEC_NODES,
  },
};

/* =====================================================================================================
 * Pairings with the Gunner as PRIMARY. Each: 4 hybrid nodes (13 or 14 points) and 2 or 3 hybrid keystones.
 * Hybrid nodes are tied to one primary path each, so the three specializations play each pairing differently.
 * ===================================================================================================== */

const keystoneReqs = (secondary: WeaponId, pair: PairId): Req[] => [
  { level: HYBRID_LEVEL },
  { tree: `s:${secondary}`, points: 6 },
  { tree: `x:${pair}`, points: 4 },
];

/* ---------- gunner+arc: Conductive Ammunition (the owner's showcase) ----------
 * Gatling: many small hits fill charge fast, so enemies discharge often (Static Build-Up, Thunderstorm).
 * Autocannon: few heavy hits; discharges scale with the tower's damage, so each one is big and, with
 *   Shockbreaker, tears shields.
 * Sniper: slow, but every crit fills the target's charge at once (Thunderstrike) and the lightning reaches far. */
const GUNNER_ARC: PairDef = {
  id: 'gunner+arc', primary: 'gunner', secondary: 'arc',
  name: 'Conductive Ammunition',
  text: 'Every bullet leaves electrical charge in its target. A fully charged enemy discharges, and lightning leaps from it to the enemies around it.',
  role: 'Turns a stream of bullets into lightning that spreads through groups.',
  bullets: ['Hits build charge on enemies', 'Charged enemies discharge into nearby targets', 'Faster fire means more discharges'],
  gateway: {
    text: 'Each hit adds 10% charge. At 100% the enemy discharges: lightning strikes it and 2 enemies within 8 for 120% of the tower\'s damage.',
    grants: ['gunner+arc.charge'],
  },
  stats: [
    { id: 'gunner+arc.charge', label: 'Charge per hit', unit: '%', base: 10, conditional: true },
    { id: 'gunner+arc.discharge', label: 'Discharge damage', unit: '%', base: 120, conditional: true },
    { id: 'gunner+arc.targets', label: 'Discharge targets', base: 2, conditional: true, min: 0, integer: true },
    { id: 'gunner+arc.reach', label: 'Discharge reach', digits: 1, base: 8, conditional: true },
    { id: 'gunner+arc.shield', label: 'Discharge damage to shields', unit: 'x', digits: 1, base: 1, conditional: true },
    { id: 'gunner+arc.spread', label: 'Charge passed on', unit: '%', base: 40, conditional: true },
    { id: 'gunner+arc.overloadEvery', label: 'Shots per overload round', base: 8, lowerIsBetter: true, conditional: true, min: 2, integer: true },
    { id: 'gunner+arc.overloadDamage', label: 'Overload round damage', unit: '%', base: 250, conditional: true },
    { id: 'gunner+arc.overloadJumps', label: 'Overload jumps', base: 3, conditional: true, min: 0, integer: true },
    { id: 'gunner+arc.fieldRadius', label: 'Field radius', digits: 1, base: 8, conditional: true },
    { id: 'gunner+arc.fieldDps', label: 'Field damage (of direct DPS)', unit: '%', base: 25, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+arc.charge', name: 'Conductive Ammunition',
      text: 'Each hit adds {gunner+arc.charge} charge. At 100% the enemy discharges: lightning strikes it and up to {gunner+arc.targets} enemies within {gunner+arc.reach} for {gunner+arc.discharge} of the tower\'s damage ({gunner+arc.shield} against shields).',
      stats: ['gunner+arc.charge', 'gunner+arc.discharge', 'gunner+arc.targets', 'gunner+arc.reach', 'gunner+arc.shield'],
    },
    {
      id: 'gunner+arc.thunderstrike', name: 'Thunderstrike',
      text: 'A critical hit fills its target\'s charge at once, and that discharge reaches twice as far.',
      stats: [],
    },
    {
      // Loop guard: an enemy discharges at most once per second, and charge passed on cannot discharge an enemy
      // in the same instant (it waits for the next hit).
      id: 'gunner+arc.thunderstorm', name: 'Thunderstorm',
      text: 'Every enemy a discharge strikes gains {gunner+arc.spread} charge, so lightning runs on through a crowd. An enemy discharges at most once per second.',
      stats: ['gunner+arc.spread'],
    },
    {
      id: 'gunner+arc.overload', name: 'Overload Rounds',
      text: 'Every {gunner+arc.overloadEvery}th shot is an overload round: {gunner+arc.overloadDamage} damage, it fills its target\'s charge, and lightning jumps from it to {gunner+arc.overloadJumps} more enemies.',
      stats: ['gunner+arc.overloadEvery', 'gunner+arc.overloadDamage', 'gunner+arc.overloadJumps'],
    },
    {
      id: 'gunner+arc.field', name: 'Conductive Field',
      text: 'While the tower fires without a pause, an electric field grows around it over 3 s to radius {gunner+arc.fieldRadius}. Enemies inside take {gunner+arc.fieldDps} of the tower\'s direct DPS each second and gain 20% charge each second.',
      stats: ['gunner+arc.fieldRadius', 'gunner+arc.fieldDps'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+arc/static-build-up', kind: 'hybrid', name: 'Static Build-Up', glyph: 'charge', col: 0.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Each hit adds ${10 + 5 * r}% charge`, mods: [{ stat: 'gunner+arc.charge', op: 'add', value: 5 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: 'x:gunner+arc/shockbreaker', kind: 'hybrid', name: 'Shockbreaker', glyph: 'shield', col: 2, row: 0,
      ranks: ranks(2, (r) => ({
        text: `Discharges deal ${120 + 40 * r}% of the tower's damage, and double damage to shields`,
        mods: [{ stat: 'gunner+arc.discharge', op: 'add', value: 40 * r }, { stat: 'gunner+arc.shield', op: 'add', value: 1 }],
      })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: 'x:gunner+arc/thunderstrike', kind: 'hybrid', name: 'Thunderstrike', glyph: 'crit', col: 3.5, row: 0,
      ranks: [{ text: 'A critical hit fills its target\'s charge at once, and that discharge reaches twice as far' }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:arc', points: 3 }],
      grants: ['gunner+arc.thunderstrike'],
    },
    {
      id: 'x:gunner+arc/conductor-mesh', kind: 'hybrid', name: 'Conductor Mesh', glyph: 'chain', col: 5, row: 0,
      ranks: [{ text: 'Discharges strike 3 nearby enemies instead of 2', mods: [{ stat: 'gunner+arc.targets', op: 'add', value: 1 }] }],
      cost: [3], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:arc', points: 5 }],
    },
    {
      id: 'x:gunner+arc/thunderstorm', kind: 'hybridKeystone', name: 'Thunderstorm', glyph: 'shock', col: 0.5, row: 2,
      ranks: [{
        text: 'Every enemy a discharge strikes gains 40% charge, so lightning runs on through a crowd. Each hit adds 5% more charge. Damage −15%',
        mods: [{ stat: 'gunner+arc.charge', op: 'add', value: 5 }, { stat: 'damage', op: 'mul', value: 0.85 }],
      }],
      cost: [5], requires: keystoneReqs('arc', 'gunner+arc'), exclusive: 'x:gunner+arc/keystone',
      grants: ['gunner+arc.thunderstorm'],
      tradeoff: 'Damage per shot −15%: the bullets give up power to the storm.',
    },
    {
      id: 'x:gunner+arc/overload-rounds', kind: 'hybridKeystone', name: 'Overload Rounds', glyph: 'overload', col: 2.5, row: 2,
      ranks: [{
        text: 'Every 8th shot is an overload round: 250% damage, it fills its target\'s charge, and lightning jumps from it to 3 more enemies. Fire rate −15%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.85 }],
      }],
      cost: [5], requires: keystoneReqs('arc', 'gunner+arc'), exclusive: 'x:gunner+arc/keystone',
      grants: ['gunner+arc.overload'],
      tradeoff: 'Fire rate −15%: loading overload rounds slows the feed.',
    },
    {
      id: 'x:gunner+arc/conductive-field', kind: 'hybridKeystone', name: 'Conductive Field', glyph: 'radius', col: 4.5, row: 2,
      ranks: [{
        text: 'While the tower fires without a pause, an electric field grows around it to radius 8: enemies inside take 25% of its direct DPS each second and gain charge. Range −20%',
        mods: [{ stat: 'range', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: keystoneReqs('arc', 'gunner+arc'), exclusive: 'x:gunner+arc/keystone',
      grants: ['gunner+arc.field'],
      tradeoff: 'Range −20%: the field draws power from the barrels, so the tower holds the ground close to it.',
    },
  ],
};

/* ---------- gunner+beam: Target Lock (the owner's) ----------
 * Gatling: lock and spin-up multiply, so a locked Gatling hits the fire rate cap; Hand-Off and Rolling Lock keep
 *   it going through a crowd.
 * Autocannon: slow fire gains the most from the lock; Burn-Through makes a locked Autocannon ignore armour.
 * Sniper: few shots per target, so the lock builds rarely; Tracking Optics and Fixation make it a boss killer. */
const GUNNER_BEAM: PairDef = {
  id: 'gunner+beam', primary: 'gunner', secondary: 'beam',
  name: 'Target Lock',
  text: 'The guns focus like a beam: the longer the tower stays on one target, the faster it fires at it.',
  role: 'Melts tough single targets; loses its lock when it changes target.',
  bullets: ['Fire rate climbs while attacking the same target', 'The lock resets on a new target', 'Best against bosses and armoured enemies'],
  gateway: {
    text: 'While it attacks the same target, fire rate climbs 6% each second, up to +30%. A new target starts from zero.',
    grants: ['gunner+beam.lock'],
  },
  stats: [
    { id: 'gunner+beam.lockStep', label: 'Lock per second', unit: '%', base: 6, conditional: true },
    { id: 'gunner+beam.lockMax', label: 'Full lock', unit: '%', base: 30, conditional: true },
    { id: 'gunner+beam.lockKeep', label: 'Lock kept on a kill', unit: '%', base: 0, conditional: true, max: 100 },
    { id: 'gunner+beam.lockPen', label: 'Armour ignored at full lock', unit: '%', base: 0, conditional: true, max: 100 },
    { id: 'gunner+beam.lockCrit', label: 'Crit chance at full lock', unit: '%', base: 0, conditional: true, max: 100 },
    { id: 'gunner+beam.tracer', label: 'Tracer beam damage (of direct DPS)', unit: '%', base: 30, conditional: true },
    { id: 'gunner+beam.killLock', label: 'Lock gained per kill', unit: '%', base: 10, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+beam.lock', name: 'Target Lock',
      text: 'While it attacks the same target, fire rate climbs {gunner+beam.lockStep} each second, up to +{gunner+beam.lockMax}. On a kill it keeps {gunner+beam.lockKeep} of the lock; any other new target starts from zero.',
      stats: ['gunner+beam.lockStep', 'gunner+beam.lockMax', 'gunner+beam.lockKeep', 'gunner+beam.lockPen', 'gunner+beam.lockCrit'],
    },
    {
      id: 'gunner+beam.fixation', name: 'Fixation',
      text: 'The tower keeps its target until it dies or leaves range, even when other enemies come closer.',
      stats: [],
    },
    {
      id: 'gunner+beam.tracer', name: 'Tracer Beam',
      text: 'At full lock a beam joins the gun to its target: every enemy on that line takes {gunner+beam.tracer} of the tower\'s direct DPS each second.',
      stats: ['gunner+beam.tracer'],
    },
    {
      id: 'gunner+beam.rolling', name: 'Rolling Lock',
      text: 'A new target does not reset the lock: it falls 10% each second instead. Each kill adds {gunner+beam.killLock} lock.',
      stats: ['gunner+beam.killLock'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+beam/deep-lock', kind: 'hybrid', name: 'Deep Lock', glyph: 'lock', col: 0.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Full lock: fire rate +${30 + 15 * r}%`, mods: [{ stat: 'gunner+beam.lockMax', op: 'add', value: 15 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: 'x:gunner+beam/hand-off', kind: 'hybrid', name: 'Hand-Off', glyph: 'target', col: 2, row: 0,
      ranks: [{ text: 'When the locked target dies, half the lock carries over to the next one', mods: [{ stat: 'gunner+beam.lockKeep', op: 'add', value: 50 }] }],
      cost: [2], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: 'x:gunner+beam/burn-through', kind: 'hybrid', name: 'Burn-Through', glyph: 'armor', col: 3.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `At full lock, shots ignore ${25 * r}% of armour`, mods: [{ stat: 'gunner+beam.lockPen', op: 'add', value: 25 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: 'x:gunner+beam/tracking-optics', kind: 'hybrid', name: 'Tracking Optics', glyph: 'crit', col: 5, row: 0,
      ranks: ranks(2, (r) => ({ text: `At full lock, crit chance +${10 * r}%`, mods: [{ stat: 'gunner+beam.lockCrit', op: 'add', value: 10 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: 'x:gunner+beam/fixation', kind: 'hybridKeystone', name: 'Fixation', glyph: 'focus', col: 0.5, row: 2,
      ranks: [{
        text: 'Lock builds twice as fast and climbs 40 points higher. The tower keeps its target until it dies or leaves range. Damage −10%',
        mods: [
          { stat: 'gunner+beam.lockStep', op: 'mul', value: 2 },
          { stat: 'gunner+beam.lockMax', op: 'add', value: 40 },
          { stat: 'damage', op: 'mul', value: 0.9 },
        ],
      }],
      cost: [5], requires: keystoneReqs('beam', 'gunner+beam'), exclusive: 'x:gunner+beam/keystone',
      grants: ['gunner+beam.fixation'],
      tradeoff: 'Damage −10%, and the tower ignores everything else while its target lives.',
    },
    {
      id: 'x:gunner+beam/tracer-beam', kind: 'hybridKeystone', name: 'Tracer Beam', glyph: 'beam', col: 2.5, row: 2,
      ranks: [{
        text: 'At full lock a beam joins the gun to its target: every enemy on that line takes 30% of the tower\'s direct DPS each second. Lock builds half as fast',
        mods: [{ stat: 'gunner+beam.lockStep', op: 'mul', value: 0.5 }],
      }],
      cost: [5], requires: keystoneReqs('beam', 'gunner+beam'), exclusive: 'x:gunner+beam/keystone',
      grants: ['gunner+beam.tracer'],
      tradeoff: 'Lock builds half as fast.',
    },
    {
      id: 'x:gunner+beam/rolling-lock', kind: 'hybridKeystone', name: 'Rolling Lock', glyph: 'chain', col: 4.5, row: 2,
      ranks: [{
        text: 'A new target no longer resets the lock: it falls 10% each second instead, and each kill adds 10% lock. Full lock 10 points lower',
        mods: [{ stat: 'gunner+beam.lockMax', op: 'add', value: -10 }],
      }],
      cost: [5], requires: keystoneReqs('beam', 'gunner+beam'), exclusive: 'x:gunner+beam/keystone',
      grants: ['gunner+beam.rolling'],
      tradeoff: 'Full lock is 10 points lower.',
    },
  ],
};

/* ---------- gunner+cannon: Detonator Rounds ----------
 * Gatling: reaches the hit counts fastest; Short Fuse and Saturation Barrage (one barrage per 40 hits) suit it.
 * Autocannon: explosions are a share of the tower's damage, so its heavy shots make heavy bursts; Shell Rounds
 *   gives every shot a burst.
 * Sniper: few hits, so counted blasts are rare; Primed Crits makes its crits explode. */
const GUNNER_CANNON: PairDef = {
  id: 'gunner+cannon', primary: 'gunner', secondary: 'cannon',
  name: 'Detonator Rounds',
  text: 'Explosive rounds are mixed into the belt. Every few hits a round detonates on impact and hurts every enemy around the target.',
  role: 'Adds area damage to a single-target gun; the more it fires, the more it explodes.',
  bullets: ['Every 10th hit explodes', 'Explosions hurt all enemies near the target', 'Sustained fire can call a barrage'],
  gateway: {
    text: 'Every 10th hit is an explosive round: it bursts for 100% of the tower\'s damage on every enemy within 4 of the target.',
    grants: ['gunner+cannon.blast'],
  },
  stats: [
    { id: 'gunner+cannon.blastEvery', label: 'Hits per explosive round', base: 10, lowerIsBetter: true, conditional: true, min: 3, integer: true },
    { id: 'gunner+cannon.blastDamage', label: 'Explosion damage', unit: '%', base: 100, conditional: true },
    { id: 'gunner+cannon.blastRadius', label: 'Explosion radius', digits: 1, base: 4, conditional: true },
    { id: 'gunner+cannon.barrageEvery', label: 'Hits per barrage', base: 40, lowerIsBetter: true, conditional: true, min: 2, integer: true },
    { id: 'gunner+cannon.barrageShells', label: 'Barrage shells', base: 6, conditional: true, min: 0, integer: true },
    { id: 'gunner+cannon.barrageDamage', label: 'Barrage shell damage', unit: '%', base: 200, conditional: true },
    { id: 'gunner+cannon.splash', label: 'Burst on every shot', unit: '%', base: 40, conditional: true },
    { id: 'gunner+cannon.chainDepth', label: 'Chain explosions in a row', base: 3, conditional: true, min: 0, integer: true },
  ],
  mechanics: [
    {
      id: 'gunner+cannon.blast', name: 'Detonator Rounds',
      text: 'Every {gunner+cannon.blastEvery}th hit is an explosive round: it bursts for {gunner+cannon.blastDamage} of the tower\'s damage on every enemy within {gunner+cannon.blastRadius} of the target.',
      stats: ['gunner+cannon.blastEvery', 'gunner+cannon.blastDamage', 'gunner+cannon.blastRadius'],
    },
    {
      id: 'gunner+cannon.primedCrits', name: 'Primed Crits',
      text: 'Every critical hit is an explosive round too.',
      stats: [],
    },
    {
      id: 'gunner+cannon.barrage', name: 'Saturation Barrage',
      text: 'Every {gunner+cannon.barrageEvery} hits call a barrage: {gunner+cannon.barrageShells} shells land over 1.5 s on the most crowded spot in range, each {gunner+cannon.barrageDamage} of the tower\'s damage within 6. At most one barrage every 2 s.',
      stats: ['gunner+cannon.barrageEvery', 'gunner+cannon.barrageShells', 'gunner+cannon.barrageDamage'],
    },
    {
      id: 'gunner+cannon.shellRounds', name: 'Shell Rounds',
      text: 'Every shot also bursts for {gunner+cannon.splash} of its damage on the enemies within {gunner+cannon.blastRadius} of the target.',
      stats: ['gunner+cannon.splash', 'gunner+cannon.blastRadius'],
    },
    {
      // Loop guard: a chain stops after chainDepth explosions; an enemy can only be the source of one.
      id: 'gunner+cannon.chain', name: 'Chain Reaction',
      text: 'An enemy killed by an explosion explodes too, for 100% of the tower\'s damage within 4; up to {gunner+cannon.chainDepth} in a row.',
      stats: ['gunner+cannon.chainDepth'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+cannon/short-fuse', kind: 'hybrid', name: 'Short Fuse', glyph: 'cooldown', col: 0.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Every ${10 - 2 * r}th hit is an explosive round`, mods: [{ stat: 'gunner+cannon.blastEvery', op: 'add', value: -2 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: 'x:gunner+cannon/packed-charges', kind: 'hybrid', name: 'Packed Charges', glyph: 'blast', col: 2, row: 0,
      ranks: ranks(2, (r) => ({ text: `Explosive rounds burst for ${100 + 40 * r}% of the tower's damage`, mods: [{ stat: 'gunner+cannon.blastDamage', op: 'add', value: 40 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: 'x:gunner+cannon/primed-crits', kind: 'hybrid', name: 'Primed Crits', glyph: 'crit', col: 3.5, row: 0,
      ranks: [{ text: 'Every critical hit is an explosive round too' }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:cannon', points: 3 }],
      grants: ['gunner+cannon.primedCrits'],
    },
    {
      id: 'x:gunner+cannon/wide-burst', kind: 'hybrid', name: 'Wide Burst', glyph: 'radius', col: 5, row: 0,
      ranks: [{ text: 'Explosions reach 6 instead of 4', mods: [{ stat: 'gunner+cannon.blastRadius', op: 'add', value: 2 }] }],
      cost: [3], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:cannon', points: 5 }],
    },
    {
      // Our own form of the owner's Saturation Protocol idea (written for Gunner + Mortar).
      id: 'x:gunner+cannon/saturation-barrage', kind: 'hybridKeystone', name: 'Saturation Barrage', glyph: 'cannon', col: 0.5, row: 2,
      ranks: [{
        text: 'Every 40 hits call a barrage: 6 shells land over 1.5 s on the most crowded spot in range, each 200% of the tower\'s damage. Fire rate −10%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.9 }],
      }],
      cost: [5], requires: keystoneReqs('cannon', 'gunner+cannon'), exclusive: 'x:gunner+cannon/keystone',
      grants: ['gunner+cannon.barrage'],
      tradeoff: 'Fire rate −10%: part of every belt goes to the spotter rounds.',
    },
    {
      id: 'x:gunner+cannon/shell-rounds', kind: 'hybridKeystone', name: 'Shell Rounds', glyph: 'blast', col: 2.5, row: 2,
      ranks: [{
        text: 'Every shot also bursts for 40% of its damage around the target. Fire rate −20%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: keystoneReqs('cannon', 'gunner+cannon'), exclusive: 'x:gunner+cannon/keystone',
      grants: ['gunner+cannon.shellRounds'],
      tradeoff: 'Fire rate −20%: shell rounds are heavier to feed.',
    },
    {
      id: 'x:gunner+cannon/chain-reaction', kind: 'hybridKeystone', name: 'Chain Reaction', glyph: 'split', col: 4.5, row: 2,
      ranks: [{
        text: 'An enemy killed by an explosion explodes too, for 100% of the tower\'s damage; up to 3 in a row. Explosive rounds come 2 hits later',
        mods: [{ stat: 'gunner+cannon.blastEvery', op: 'add', value: 2 }],
      }],
      cost: [5], requires: keystoneReqs('cannon', 'gunner+cannon'), exclusive: 'x:gunner+cannon/keystone',
      grants: ['gunner+cannon.chain'],
      tradeoff: 'Explosive rounds come 2 hits later.',
    },
  ],
};

/* ---------- gunner+missile: Seeker Rounds ----------
 * Gatling: no bullet is wasted on a dead target, which matters most at 20 to 40 shots a second; Long Pursuit and
 *   Swarm Fire carry the stream through a crowd.
 * Autocannon: Gap Finder adds armour penetration, and Rocket Battery puts heavy rockets between heavy shots.
 * Sniper: its slow, costly shots never miss a target that dies first; Weak-Spot Seeker adds crit chance. */
const GUNNER_MISSILE: PairDef = {
  id: 'gunner+missile', primary: 'gunner', secondary: 'missile',
  name: 'Seeker Rounds',
  text: 'Bullets steer in flight. A bullet whose target dies on the way turns to another enemy, and the belt carries small homing rockets.',
  role: 'No wasted shots: keeps full damage against fast or dying targets.',
  bullets: ['Bullets turn to a new target when theirs dies', 'Range +10%', 'Can mix homing micro-rockets into the belt'],
  gateway: {
    text: 'A bullet whose target dies on the way turns to the nearest enemy within 8 instead of being lost. Range +10%.',
    mods: [{ stat: 'range', op: 'pct', value: 10 }],
    grants: ['gunner+missile.seek'],
  },
  stats: [
    { id: 'gunner+missile.reach', label: 'Seeking reach', digits: 1, base: 8, conditional: true },
    { id: 'gunner+missile.rocketEvery', label: 'Shots per micro-rocket', base: 6, lowerIsBetter: true, conditional: true, min: 2, integer: true },
    { id: 'gunner+missile.rocketDamage', label: 'Micro-rocket damage', unit: '%', base: 150, conditional: true },
    { id: 'gunner+missile.fragments', label: 'Fragments per hit', base: 2, conditional: true, min: 0, integer: true },
    { id: 'gunner+missile.fragmentDamage', label: 'Fragment damage', unit: '%', base: 35, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+missile.seek', name: 'Seeker Rounds',
      text: 'A bullet whose target dies on the way turns to the nearest enemy within {gunner+missile.reach} instead of being lost.',
      stats: ['gunner+missile.reach'],
    },
    {
      id: 'gunner+missile.rocket', name: 'Micro-Rockets',
      text: 'Every {gunner+missile.rocketEvery}th shot is a micro-rocket: it homes in and bursts for {gunner+missile.rocketDamage} of the tower\'s damage within 4.',
      stats: ['gunner+missile.rocketEvery', 'gunner+missile.rocketDamage'],
    },
    {
      // Fragments do not split again and do not count as hits for other counters.
      id: 'gunner+missile.swarm', name: 'Swarm Fire',
      text: 'Each bullet that hits splits into {gunner+missile.fragments} homing fragments that seek other enemies, each with {gunner+missile.fragmentDamage} of its damage.',
      stats: ['gunner+missile.fragments', 'gunner+missile.fragmentDamage'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+missile/long-pursuit', kind: 'hybrid', name: 'Long Pursuit', glyph: 'homing', col: 0.5, row: 0,
      ranks: [{ text: 'Bullets turn to enemies within 16 instead of 8', mods: [{ stat: 'gunner+missile.reach', op: 'add', value: 8 }] }],
      cost: [2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:missile', points: 3 }],
    },
    {
      id: 'x:gunner+missile/micro-rockets', kind: 'hybrid', name: 'Micro-Rockets', glyph: 'missile', col: 2, row: 0,
      ranks: [
        { text: 'Every 6th shot is a micro-rocket: it homes in and bursts for 150% of the tower\'s damage within 4' },
        { text: 'Every 4th shot is a micro-rocket: it homes in and bursts for 150% of the tower\'s damage within 4', mods: [{ stat: 'gunner+missile.rocketEvery', op: 'add', value: -2 }] },
      ],
      cost: [2, 2], requires: [{ tree: 'p:gunner', points: 4 }, { tree: 's:missile', points: 3 }],
      grants: ['gunner+missile.rocket'],
    },
    {
      id: 'x:gunner+missile/weak-spot-seeker', kind: 'hybrid', name: 'Weak-Spot Seeker', glyph: 'crit', col: 3.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Bullets curve onto weak spots: crit chance +${5 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 5 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:missile', points: 3 }],
    },
    {
      id: 'x:gunner+missile/gap-finder', kind: 'hybrid', name: 'Gap Finder', glyph: 'armor', col: 5, row: 0,
      ranks: [{ text: 'Bullets find gaps in armour: shots ignore 25% more armour', mods: [{ stat: 'gunner.armorPen', op: 'add', value: 25 }] }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:missile', points: 3 }],
      grants: ['gunner.armorPen'],
    },
    {
      id: 'x:gunner+missile/swarm-fire', kind: 'hybridKeystone', name: 'Swarm Fire', glyph: 'split', col: 1.5, row: 2,
      ranks: [{
        text: 'Each bullet that hits splits into 2 homing fragments that seek other enemies, each with 35% of its damage. Damage −10%',
        mods: [{ stat: 'damage', op: 'mul', value: 0.9 }],
      }],
      cost: [5], requires: keystoneReqs('missile', 'gunner+missile'), exclusive: 'x:gunner+missile/keystone',
      grants: ['gunner+missile.swarm'],
      tradeoff: 'Damage −10% on the bullet itself; the fragments pay off only when other enemies are near.',
    },
    {
      id: 'x:gunner+missile/rocket-battery', kind: 'hybridKeystone', name: 'Rocket Battery', glyph: 'missile', col: 3.5, row: 2,
      ranks: [{
        text: 'Micro-rockets come twice as often and burst for 250% of the tower\'s damage. Damage −25%',
        mods: [
          { stat: 'gunner+missile.rocketEvery', op: 'mul', value: 0.5 },
          { stat: 'gunner+missile.rocketDamage', op: 'add', value: 100 },
          { stat: 'damage', op: 'mul', value: 0.75 },
        ],
      }],
      cost: [5], requires: keystoneReqs('missile', 'gunner+missile'), exclusive: 'x:gunner+missile/keystone',
      grants: ['gunner+missile.rocket'],
      tradeoff: 'Damage −25%: the belt carries rockets in place of bullets.',
    },
  ],
};

/* ---------- gunner+railgun: Penetrator Rounds ----------
 * Gatling: a stream of piercing bullets down a lane; Lane Fire and Needle Stream make it a corridor shredder.
 * Autocannon: heavy bullets keep most of their damage through the line (Tungsten Core, Kinetic Spike).
 * Sniper: Over-Penetration: a crit goes through every enemy in line at full damage. Kept apart from the
 *   Railgun's own identity: the Gunner pierces a few enemies with many bullets, not one with a slug. */
const GUNNER_RAILGUN: PairDef = {
  id: 'gunner+railgun', primary: 'gunner', secondary: 'railgun',
  name: 'Penetrator Rounds',
  text: 'Bullets are hardened and accelerated: each one passes through its target and goes on into the enemies behind it.',
  role: 'Hits lines of enemies in a lane; strong where enemies queue up.',
  bullets: ['Bullets pass through their target', 'Hit the enemy behind for 50% damage', 'More pierce with investment'],
  gateway: {
    text: 'Bullets pierce: each passes through its target and hits 1 more enemy behind it for 50% damage.',
    grants: ['gunner+railgun.pierce'],
  },
  stats: [
    { id: 'gunner+railgun.pierce', label: 'Enemies pierced', base: 1, conditional: true, min: 0, integer: true },
    { id: 'gunner+railgun.pierceDamage', label: 'Damage after piercing', unit: '%', base: 50, conditional: true },
    { id: 'gunner+railgun.spike', label: 'Damage gained per enemy pierced', unit: '%', base: 25, conditional: true },
    { id: 'gunner+railgun.breach', label: 'Breach: damage taken', unit: '%', base: 15, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+railgun.pierce', name: 'Penetrator Rounds',
      text: 'Each bullet passes through its target and hits up to {gunner+railgun.pierce} more enemies behind it for {gunner+railgun.pierceDamage} damage.',
      stats: ['gunner+railgun.pierce', 'gunner+railgun.pierceDamage'],
    },
    {
      id: 'gunner+railgun.laneFire', name: 'Lane Fire',
      text: 'The tower aims at the enemy with the most other enemies behind it.',
      stats: [],
    },
    {
      id: 'gunner+railgun.overPen', name: 'Over-Penetration',
      text: 'A critical hit passes through every enemy in its line, up to its range, at full damage.',
      stats: [],
    },
    {
      id: 'gunner+railgun.spike', name: 'Kinetic Spike',
      text: 'A bullet gains damage as it pierces: +{gunner+railgun.spike} for each enemy it has passed through.',
      stats: ['gunner+railgun.spike'],
    },
    {
      id: 'gunner+railgun.breach', name: 'Breach Rounds',
      text: 'Every enemy a bullet passes through is breached for 3 s: it takes +{gunner+railgun.breach} damage from all towers.',
      stats: ['gunner+railgun.breach'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+railgun/lane-fire', kind: 'hybrid', name: 'Lane Fire', glyph: 'target', col: 0.5, row: 0,
      ranks: [{ text: 'The tower aims at the enemy with the most other enemies behind it' }],
      cost: [2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:railgun', points: 3 }],
      grants: ['gunner+railgun.laneFire'],
    },
    {
      id: 'x:gunner+railgun/tungsten-core', kind: 'hybrid', name: 'Tungsten Core', glyph: 'pierce', col: 2, row: 0,
      ranks: ranks(2, (r) => ({ text: `Bullets pierce ${1 + r} enemies`, mods: [{ stat: 'gunner+railgun.pierce', op: 'add', value: r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:railgun', points: 3 }],
    },
    {
      id: 'x:gunner+railgun/over-penetration', kind: 'hybrid', name: 'Over-Penetration', glyph: 'crit', col: 3.5, row: 0,
      ranks: [{ text: 'A critical hit passes through every enemy in its line at full damage' }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:railgun', points: 3 }],
      grants: ['gunner+railgun.overPen'],
    },
    {
      id: 'x:gunner+railgun/kept-velocity', kind: 'hybrid', name: 'Kept Velocity', glyph: 'speed', col: 5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Pierced enemies take ${50 + 20 * r}% damage`, mods: [{ stat: 'gunner+railgun.pierceDamage', op: 'add', value: 20 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:railgun', points: 5 }],
    },
    {
      id: 'x:gunner+railgun/needle-stream', kind: 'hybridKeystone', name: 'Needle Stream', glyph: 'railgun', col: 0.5, row: 2,
      ranks: [{
        text: 'Bullets pierce up to 10 more enemies. Damage −25%',
        mods: [{ stat: 'gunner+railgun.pierce', op: 'add', value: 10 }, { stat: 'damage', op: 'mul', value: 0.75 }],
      }],
      cost: [5], requires: keystoneReqs('railgun', 'gunner+railgun'), exclusive: 'x:gunner+railgun/keystone',
      tradeoff: 'Damage −25%: thin needles go through everything and hit each enemy softer.',
    },
    {
      id: 'x:gunner+railgun/kinetic-spike', kind: 'hybridKeystone', name: 'Kinetic Spike', glyph: 'speed', col: 2.5, row: 2,
      ranks: [{
        text: 'A bullet gains 25% damage for each enemy it passes through. Fire rate −20%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: keystoneReqs('railgun', 'gunner+railgun'), exclusive: 'x:gunner+railgun/keystone',
      grants: ['gunner+railgun.spike'],
      tradeoff: 'Fire rate −20%: the accelerator needs time between shots.',
    },
    {
      id: 'x:gunner+railgun/breach-rounds', kind: 'hybridKeystone', name: 'Breach Rounds', glyph: 'mark', col: 4.5, row: 2,
      ranks: [{
        text: 'Every enemy a bullet passes through takes +15% damage from all towers for 3 s. Pierced enemies take 20 points less damage',
        mods: [{ stat: 'gunner+railgun.pierceDamage', op: 'add', value: -20 }],
      }],
      cost: [5], requires: keystoneReqs('railgun', 'gunner+railgun'), exclusive: 'x:gunner+railgun/keystone',
      grants: ['gunner+railgun.breach'],
      tradeoff: 'Pierced enemies take 20 points less of the bullet\'s damage.',
    },
  ],
};

export const PAIRS: PairDef[] = [GUNNER_ARC, GUNNER_BEAM, GUNNER_CANNON, GUNNER_MISSILE, GUNNER_RAILGUN];
