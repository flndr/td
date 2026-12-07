// Gunner: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Owner: the Gunner designer. Rules: src/rpg/data/README.md. Numbers are provisional.
//
// The Gunner is the yardstick: damage 48, fire rate 10/s, range 12, crit 5%, crit damage x2 (480 direct DPS).
// Its signature as a secondary is REPETITION: attacking more often, counting hits, repeating attacks.
//
// Cap needed in the fight: fire rate at most 40/s. A full Rapid Fire Gatling at full spin reaches about 43/s
// (10 x 1.45 x 1.5 x 2.0), and Target Lock (gunner+beam) multiplies on top of that. The sheet may show more; the
// fight fires at most 40 shots per second. Chances and armour shares carry max 100; counts are integers.
// Stuns: the fight weakens them on champions and bosses (README ruling); designed for ordinary enemies.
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
  { id: 'gunner.twinEvery', label: 'Shots per extra bullet', base: 3, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.ricochets', label: 'Ricochets', base: 0, conditional: true, min: 0, integer: true },
  { id: 'gunner.ricochetReach', label: 'Ricochet reach', digits: 1, base: 8, conditional: true },
  { id: 'gunner.armorPen', label: 'Armour ignored', unit: '%', base: 0, min: 0, max: 100 },
  { id: 'gunner.staggerEvery', label: 'Hits per stun round', base: 8, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.staggerTime', label: 'Stun', unit: 's', digits: 1, base: 0.3, conditional: true },
  { id: 'gunner.shred', label: 'Armour shred per hit', unit: '%', base: 2, conditional: true, min: 0, max: 100 },
  { id: 'gunner.shredMax', label: 'Armour shred at most', unit: '%', base: 30, conditional: true, max: 100 },
  { id: 'gunner.weakEvery', label: 'Hits per weak-point crit', base: 6, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.priority', label: 'Damage to the strongest', unit: '%', base: 40, conditional: true },
  { id: 'gunner.priorityPick', label: 'Kill Order chooses among the first', base: 3, min: 1, integer: true, conditional: true },
  { id: 'gunner.spinGrace', label: 'Spin kept without a target', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
  { id: 'gunner.shredTime', label: 'Armour shred duration', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  // Round 2: Stun Rounds, AP Rounds and the Gatling got an effect that shows where the old one did nothing.
  { id: 'gunner.staggerAmp', label: 'Damage to stunned enemies', unit: '%', base: 50, min: 0, conditional: true },
  { id: 'gunner.apDamage', label: 'Damage to armoured enemies', unit: '%', base: 0, min: -90, conditional: true },
  { id: 'gunner.glanceShare', label: 'Damage kept per ricochet', unit: '%', base: 70, min: 0, max: 100, conditional: true },
  { id: 'gunner.bossDamage', label: 'Damage to champions and bosses', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'gunner.overflow', label: 'Fire rate over the cap turned into damage', unit: '%', base: 0, min: 0, max: 100, conditional: true },
];

const MECHANICS: MechanicDef[] = [
  {
    id: 'gunner.spinUp', name: 'Spin-Up',
    text: 'While the tower fires without a pause, its fire rate climbs over {gunner.spinTime} to +{gunner.spinMax}. It spins down after {gunner.spinGrace} without a target.',
    stats: ['gunner.spinMax', 'gunner.spinTime', 'gunner.spinGrace'],
  },
  {
    id: 'gunner.overflow', name: 'Overflow',
    text: 'At the fire-rate cap, {gunner.overflow} of the fire rate beyond it turns into damage.',
    stats: ['gunner.overflow'],
  },
  {
    id: 'gunner.twinFeed', name: 'Twin Feed',
    text: 'Every {gunner.twinEvery}th shot fires a second bullet at the same target.',
    stats: ['gunner.twinEvery'],
  },
  {
    id: 'gunner.ricochet', name: 'Ricochet',
    text: 'A bullet that kills its target, or finds it already dead, flies on to the nearest enemy within {gunner.ricochetReach}, up to {gunner.ricochets} times.',
    stats: ['gunner.ricochets', 'gunner.ricochetReach'],
  },
  {
    id: 'gunner.armorPen', name: 'Armour-Piercing Rounds',
    text: 'Shots ignore {gunner.armorPen} of the target\'s armour.',
    stats: ['gunner.armorPen'],
  },
  {
    id: 'gunner.apCore', name: 'Hard Core',
    text: 'Hits on an armoured enemy deal {gunner.apDamage} more damage (less, below zero).',
    stats: ['gunner.apDamage'],
  },
  {
    id: 'gunner.stagger', name: 'Stun Rounds',
    text: 'Every {gunner.staggerEvery}th hit is a stun round: it stuns the enemy it hits for {gunner.staggerTime}, unless that enemy still resists from its last stun (champions and bosses longer, and for less). A stunned enemy takes +{gunner.staggerAmp} damage from this tower.',
    stats: ['gunner.staggerEvery', 'gunner.staggerTime', 'gunner.staggerAmp'],
  },
  {
    id: 'gunner.shred', name: 'Shredder',
    text: 'Each hit on an armoured enemy strips {gunner.shred} of its armour for {gunner.shredTime}, up to {gunner.shredMax}, and it takes as much more damage from every tower.',
    stats: ['gunner.shred', 'gunner.shredMax', 'gunner.shredTime'],
  },
  {
    id: 'gunner.glance', name: 'Glancing Fire',
    text: 'After every hit, not only a kill, a bullet ricochets on to the nearest enemy within {gunner.ricochetReach}, up to {gunner.ricochets} times, keeping {gunner.glanceShare} of its damage each time. No bullet ricochets off an armoured enemy.',
    stats: ['gunner.glanceShare', 'gunner.ricochets', 'gunner.ricochetReach'],
  },
  {
    id: 'gunner.weakPoint', name: 'Weak Point',
    text: 'Every {gunner.weakEvery}th hit on the same enemy is a critical hit.',
    stats: ['gunner.weakEvery'],
  },
  {
    id: 'gunner.killOrder', name: 'Kill Order',
    text: 'Of the {gunner.priorityPick} enemies in range nearest the gate, the tower aims at the one with the most health and deals it +{gunner.priority} damage.',
    stats: ['gunner.priority', 'gunner.priorityPick'],
  },
  {
    id: 'gunner.steadyShot', name: 'Steady Shot',
    text: 'The first shot at each new target is always a critical hit.',
    stats: [],
  },
  {
    id: 'gunner.bigGame', name: 'Big Game',
    text: 'Hits on champions and bosses deal +{gunner.bossDamage} damage.',
    stats: ['gunner.bossDamage'],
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
    ranks: [{ text: 'Rapid ballistic fire: 48 damage, 10 shots per second, range 12' }], cost: [1],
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
    ranks: [{ text: 'Every 3rd shot fires a second bullet at the same target' }],
    cost: [2], requires: [{ node: 'p:gunner/fire-rate', rank: 2 }], grants: ['gunner.twinFeed'],
  },
  {
    id: 'p:gunner/coolant', kind: 'attribute', name: 'Coolant Loop', glyph: 'heat', path: 'rapid', col: 1, row: 4,
    // Round 2: a faster climb alone was worth under 2% (a Gatling spins up in seconds and then sits at the
    // fire-rate cap); the loop now also turns the fire rate that the cap would waste into damage.
    ranks: ranks(3, (r) => ({
      text: `Time to full spin -${15 * r}%; ${[40, 70, 100][r - 1]}% of the fire rate beyond the cap turns into damage`,
      mods: [{ stat: 'gunner.spinTime', op: 'pct', value: -15 * r }, { stat: 'gunner.overflow', op: 'add', value: [40, 70, 100][r - 1] }],
    })),
    cost: [1, 1, 1], requires: [{ node: 'p:gunner/spin-up' }], grants: ['gunner.overflow'],
  },
  {
    id: 'p:gunner/ricochet', kind: 'mechanic', name: 'Ricochet', glyph: 'split', path: 'rapid', col: 0, row: 5,
    ranks: [
      { text: 'A bullet that kills its target, or finds it already dead, flies on to the nearest enemy within 8, up to 2 times', mods: [{ stat: 'gunner.ricochets', op: 'add', value: 2 }] },
      { text: 'A bullet that kills its target, or finds it already dead, flies on to the nearest enemy within 8, up to 4 times', mods: [{ stat: 'gunner.ricochets', op: 'add', value: 4 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:gunner/twin-feed' }], grants: ['gunner.ricochet'],
  },
  {
    id: 'p:gunner/gatling', kind: 'keystone', name: 'Gatling', glyph: 'spin', path: 'rapid', col: 0.5, row: 6,
    ranks: [{
      text: 'Six rotating barrels. Fire rate +50%, damage x3.5. Spin-up climbs 50 points higher (+50% even without Spin-Up). Glancing fire: after every hit a bullet ricochets on to the nearest enemy, 1 more time, keeping 70% of its damage each time; no ricochet off an armoured enemy. Damage to armoured enemies -30%',
      mods: [
        { stat: 'rate', op: 'mul', value: 1.5 },
        { stat: 'damage', op: 'mul', value: 3.5 },
        { stat: 'gunner.spinMax', op: 'add', value: 50 },
        { stat: 'gunner.ricochets', op: 'add', value: 1 },
        { stat: 'gunner.apDamage', op: 'add', value: -30 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:gunner', path: 'rapid', points: 7 }, { level: KEYSTONE_LEVEL }],
    exclusive: 'p:gunner/spec', grants: ['gunner.spinUp', 'gunner.ricochet', 'gunner.glance', 'gunner.apCore'],
    tradeoff: 'Damage to armoured enemies -30%: its light bullets glance off crowds, not armour, so brutes, champions and bosses take one weaker bullet at a time (no ricochet off them). Full fire needs spun-up barrels: it climbs again after every pause.',
  },

  /* ---------- Heavy Fire: calibre, armour, stun ---------- */
  {
    id: 'p:gunner/heavy-calibre', kind: 'attribute', name: 'Heavy Calibre', glyph: 'damage', path: 'heavy', col: 2, row: 1,
    ranks: ranks(3, (r) => ({ text: `Damage +${25 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 25 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: 'p:gunner/ap-rounds', kind: 'mechanic', name: 'Armour-Piercing Rounds', glyph: 'armor', path: 'heavy', col: 3, row: 2,
    // Round 2: on a tower whose hits dwarf the armour (Autocannon, Sniper) ignoring it did nothing; the hard core
    // adds damage against every armoured enemy, whatever the hit.
    ranks: ranks(2, (r) => ({
      text: `Shots ignore ${25 * r}% of armour and deal +${5 * r}% damage to armoured enemies`,
      mods: [{ stat: 'gunner.armorPen', op: 'add', value: 25 * r }, { stat: 'gunner.apDamage', op: 'add', value: 5 * r }],
    })),
    cost: [2, 2], requires: [{ node: 'p:gunner/heavy-calibre' }], grants: ['gunner.armorPen', 'gunner.apCore'],
  },
  {
    // Round 2: the stun alone was under 1% of every build; a stunned enemy is now open to this tower's fire.
    id: 'p:gunner/stagger', kind: 'mechanic', name: 'Stun Rounds', glyph: 'stagger', path: 'heavy', col: 2, row: 3,
    // Counted over the tower's hits, not per enemy (round 2): a Sniper that switches targets never put 8 hits on
    // one enemy, so the node did nothing there.
    ranks: [{ text: 'Every 8th hit is a stun round: it stuns its enemy for 0.3 s; stunned enemies take +50% damage from this tower' }],
    cost: [2], requires: [{ node: 'p:gunner/heavy-calibre' }], grants: ['gunner.stagger'],
  },
  {
    id: 'p:gunner/dense-core', kind: 'attribute', name: 'Dense Core', glyph: 'damage', path: 'heavy', col: 3, row: 4,
    ranks: ranks(5, (r) => ({ text: `Damage +${12 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 12 * r }] })),
    cost: [1, 1, 1, 1, 1], requires: [{ node: 'p:gunner/ap-rounds' }],
  },
  {
    id: 'p:gunner/shredder', kind: 'mechanic', name: 'Shredder', glyph: 'armor', path: 'heavy', col: 2, row: 5,
    // Round 2: shredding armour did nothing for an Autocannon that ignores ~90% of it; the torn plating now also
    // makes the enemy take as much more damage from every tower.
    ranks: [{ text: 'Each hit on an armoured enemy strips 2% of its armour for 3 s, up to 30%, and it takes as much more damage from every tower' }],
    cost: [2], requires: [{ node: 'p:gunner/stagger' }], grants: ['gunner.shred'],
  },
  {
    id: 'p:gunner/autocannon', kind: 'keystone', name: 'Autocannon', glyph: 'stagger', path: 'heavy', col: 2.5, row: 6,
    ranks: [{
      text: 'Heavy-calibre barrel. Damage x15, fire rate -45%. Shots ignore 40% more armour. Every 4th hit is a stun round, its stun 0.3 s longer, and stunned enemies take 25 points more damage from it',
      mods: [
        { stat: 'damage', op: 'mul', value: 15 },
        { stat: 'rate', op: 'mul', value: 0.55 },
        { stat: 'gunner.armorPen', op: 'add', value: 40 },
        { stat: 'gunner.staggerEvery', op: 'add', value: -4 },
        { stat: 'gunner.staggerTime', op: 'add', value: 0.3 },
        { stat: 'gunner.staggerAmp', op: 'add', value: 25 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:gunner', path: 'heavy', points: 7 }, { level: KEYSTONE_LEVEL }],
    exclusive: 'p:gunner/spec', grants: ['gunner.armorPen', 'gunner.stagger'],
    tradeoff: 'Fire rate -45%: fewer hits, so swarms and fast enemies slip past, and damage beyond a kill is wasted.',
  },

  /* ---------- Precision: range, crits, weak points ---------- */
  {
    id: 'p:gunner/extended-barrel', kind: 'attribute', name: 'Extended Barrel', glyph: 'range', path: 'precision', col: 5, row: 1,
    ranks: ranks(3, (r) => ({ text: `Range +${8 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 8 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: 'p:gunner/optics', kind: 'attribute', name: 'Targeting Optics', glyph: 'crit', path: 'precision', col: 4, row: 2,
    ranks: ranks(3, (r) => ({ text: `Crit chance +${8 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 8 * r }] })),
    cost: [1, 1, 1], requires: [{ node: 'p:gunner/extended-barrel' }],
  },
  {
    id: 'p:gunner/weak-point', kind: 'mechanic', name: 'Weak Point', glyph: 'target', path: 'precision', col: 5, row: 3,
    ranks: [
      { text: 'Every 6th hit on the same enemy is a critical hit' },
      { text: 'Every 4th hit on the same enemy is a critical hit', mods: [{ stat: 'gunner.weakEvery', op: 'add', value: -2 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:gunner/extended-barrel' }], grants: ['gunner.weakPoint'],
  },
  {
    id: 'p:gunner/expanding-rounds', kind: 'attribute', name: 'Expanding Rounds', glyph: 'critDamage', path: 'precision', col: 4, row: 4,
    ranks: ranks(5, (r) => ({
      text: `Crit damage +${Math.round(4 * r) / 10}x`,
      mods: [{ stat: 'critMult', op: 'add', value: Math.round(4 * r) / 10 }],
    })),
    cost: [1, 1, 1, 1, 1], requires: [{ node: 'p:gunner/optics' }],
  },
  {
    id: 'p:gunner/kill-order', kind: 'mechanic', name: 'Kill Order', glyph: 'mark', path: 'precision', col: 5, row: 5,
    // Round 2: aiming at the most health in all of the range made a board of Snipers turn every gun on a boss
    // while the horde that comes with it walked through (bosses every 10th wave); it now picks among the first 3.
    ranks: [{ text: 'Of the 3 enemies nearest the gate in range, aims at the one with the most health and deals it +40% damage' }],
    cost: [2], requires: [{ node: 'p:gunner/weak-point' }], grants: ['gunner.killOrder'],
  },
  {
    id: 'p:gunner/sniper', kind: 'keystone', name: 'Sniper', glyph: 'target', path: 'precision', col: 4.5, row: 6,
    ranks: [{
      text: 'Long precision barrel. Range +60%, damage x11, fire rate -70%. Crit chance +10%, crit damage +1x. The first shot at each new target is a critical hit, and hits on champions and bosses deal +50% damage',
      mods: [
        { stat: 'range', op: 'mul', value: 1.6 },
        { stat: 'damage', op: 'mul', value: 11 },
        { stat: 'gunner.bossDamage', op: 'add', value: 50 },
        { stat: 'rate', op: 'mul', value: 0.3 },
        { stat: 'crit', op: 'add', value: 10 },
        { stat: 'critMult', op: 'add', value: 1 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:gunner', path: 'precision', points: 7 }, { level: KEYSTONE_LEVEL }],
    exclusive: 'p:gunner/spec', grants: ['gunner.steadyShot', 'gunner.bigGame'],
    tradeoff: 'Fire rate -70%: one target at a time, slow against crowds, and a shot that overkills is wasted.',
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
    ranks: [{ text: 'Repetition: the tower attacks more often and repeats its attacks. What it does first depends on the tower\'s weapon' }],
    cost: [2], requires: [{ level: 8 }],
  },
  /* Cadence: attack more often. */
  {
    id: 's:gunner/quick-cycle', kind: 'attribute', name: 'Quick Cycle', glyph: 'rate', path: 'cadence', col: 1, row: 1,
    // On a Beam the fire rate is the tick rate: more ticks (more hit-counter beats, Stray Bolts), not more damage.
    ranks: ranks(3, (r) => ({ text: `Fire rate +${8 * r}% (on a Beam: more ticks, not more damage)`, mods: [{ stat: 'rate', op: 'pct', value: 8 * r }] })),
    cost: [1, 1, 1], requires: [{ node: 's:gunner/gateway' }],
  },
  {
    id: 's:gunner/wind-up', kind: 'mechanic', name: 'Wind-Up', glyph: 'spin', path: 'cadence', col: 0, row: 2,
    // The Missile Launcher's and the Cannon's pairings switch the wind-up on in their gateway, Storm Gatling
    // (Arc + Gunner) in its keystone; Rotary Lens (Beam) reads the wind-up as damage without it. Round 2: the node
    // switched on nothing new there (0% on a Missile Launcher); its 10 points of wind-up now count everywhere.
    ranks: [{
      text: 'While it attacks without a pause, fire rate climbs over 4 s to +35%; where the wind-up is already on (Missile Launcher, Cannon, Storm Gatling): wind-up +10 points (on a Beam: more ticks, not more damage)',
      mods: [{ stat: 'gunner.windUp', op: 'add', value: 10 }],
    }],
    cost: [1], requires: [{ node: 's:gunner/quick-cycle' }], grants: ['gunner.windUp'],
  },
  {
    id: 's:gunner/momentum', kind: 'mechanic', name: 'Momentum', glyph: 'duration', path: 'cadence', col: 1, row: 3,
    ranks: [{
      text: 'Wind-up +25 points (+60% with Wind-Up) and it survives pauses of up to 3 s',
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
      text: 'Each attack has a 25% chance to repeat at once at full damage. Range -10%',
      mods: [{ stat: 'gunner.repeat', op: 'add', value: 25 }, { stat: 'range', op: 'mul', value: 0.9 }],
    }],
    cost: [4], requires: [{ tree: 's:gunner', path: 'cadence', points: 3 }, { level: KEYSTONE_LEVEL }],
    exclusive: 's:gunner/spec', grants: ['gunner.repeat'],
    // Round 2 (ruling 7): its old price, fire rate -10%, made the sheet read "DPS -10%" on a keystone that gives
    // +12.5% on one target; the price is now one the sheet shows apart from the damage.
    tradeoff: 'Range -10%: the second trigger shortens the barrel\'s steady aim.',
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
  noun: 'Rounds',
  line: 'Fast bullets at one enemy. It grows into a crowd-spraying Gatling, an armour-breaking Autocannon or a boss-hunting Sniper.',
  delivery: 'projectile',
  base: { damage: 48, rate: 10, range: 12, crit: 5, critMult: 2 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', note: 'Damage per shot x shots per second, with crits at their expected value.' },
  primary: PRIMARY,
  secondary: {
    adds: 'Rapid',
    signature: 'Repetition: attacks come faster and repeat',
    paths: [{ id: 'cadence', name: 'Cadence' }, { id: 'count', name: 'Hit Counter' }],
    stats: SEC_STATS,
    mechanics: SEC_MECHANICS,
    nodes: SEC_NODES,
  },
};


/* =====================================================================================================
 * Pairings with the Gunner as PRIMARY. Each: 4 hybrid nodes (12 to 14 points) and 2 or 3 hybrid keystones.
 * Each pairing builds on its secondary tree's shared mechanic and stats (arc.charge, beam.lock,
 * cannon.explosion, missile.redirect, railgun.passThrough), so points in s:<other> always matter; the pairing
 * adds only what is particular to a gun. Three of the four hybrid nodes are tied to one primary path each, so
 * the three specializations play each pairing differently.
 * ===================================================================================================== */

const keystoneReqs = (secondary: WeaponId, pair: PairId): Req[] => [
  { level: HYBRID_LEVEL },
  { tree: 'p:gunner', points: 8 },
  { tree: `s:${secondary}`, points: 4 },
  { tree: `x:${pair}`, points: 3 },
];

/* ---------- gunner+arc: Conductive Ammunition (the owner's showcase) ----------
 * Uses the Arc mastery's charge and discharge (arc.charge: arc.chargePerHit, arc.discharge, arc.jumps ...).
 * Gatling: charge is per hit, so 20 to 40 hits a second fill it fast and enemies discharge often (Rapid Charge,
 *   Thunderstorm).
 * Autocannon: few hits, but a discharge is a share of the tower's damage, so each one is heavy; Shockbreaker
 *   adds more and breaks shields.
 * Sniper: slow, but with Thunderstrike every crit fills the target's charge at once and the lightning reaches
 *   twice as far. */
const GUNNER_ARC: PairDef = {
  id: 'gunner+arc', primary: 'gunner', secondary: 'arc',
  name: 'Conductive Ammunition',
  text: 'Every bullet leaves electrical charge in its target. A fully charged enemy discharges, and lightning jumps from it to the enemies around it.',
  role: 'Turns a stream of bullets into lightning that spreads through groups.',
  bullets: ['Hits build charge on enemies', 'Charged enemies discharge into nearby targets', 'Faster fire means more discharges'],
  gateway: {
    text: 'Each hit adds 10 charge to the enemy. At 100 it discharges: 150% of the tower\'s damage to it, then 2 jumps to enemies within 8, each with 50% of the discharge',
    grants: ['arc.charge'],
  },
  stats: [
    { id: 'gunner+arc.shield', label: 'Discharge damage to shields', unit: 'x', digits: 1, base: 1, conditional: true },
    { id: 'gunner+arc.overloadEvery', label: 'Shots per overload round', base: 8, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+arc.overloadDamage', label: 'Overload round damage', unit: '%', base: 250, conditional: true },
    { id: 'gunner+arc.overloadJumps', label: 'Overload jumps', base: 3, min: 0, integer: true, conditional: true },
    { id: 'gunner+arc.fieldRadius', label: 'Field radius', digits: 1, base: 8, conditional: true },
    { id: 'gunner+arc.fieldDps', label: 'Field damage (of direct DPS)', unit: '%', base: 25, conditional: true },
    { id: 'gunner+arc.fieldCharge', label: 'Field charge per second', base: 20, conditional: true },
    { id: 'gunner+arc.fieldGrow', label: 'Field growth time', unit: 's', digits: 1, base: 3, min: 0, lowerIsBetter: true, conditional: true },
    { id: 'gunner+arc.strikeReach', label: 'Thunderstrike jump reach', unit: 'x', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'gunner+arc.stormCharge', label: 'Charge left by each jump', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+arc.shockbreaker', name: 'Shockbreaker',
      text: 'Discharges deal {gunner+arc.shield} damage to shields.',
      stats: ['gunner+arc.shield'],
    },
    {
      id: 'gunner+arc.thunderstrike', name: 'Thunderstrike',
      text: 'A critical hit fills its target\'s charge at once, and the jumps of that discharge reach {gunner+arc.strikeReach} as far.',
      stats: ['gunner+arc.strikeReach'],
    },
    {
      // Loop guards: at most arc.cascadeDepth discharges in a row after the first, and an enemy discharges at most
      // once every arc.dischargeGuard seconds, whatever fills its charge.
      id: 'gunner+arc.thunderstorm', name: 'Thunderstorm',
      text: 'Each jump leaves {gunner+arc.stormCharge} charge on the enemy it reaches (of {arc.chargeMax} to discharge), so discharges set off more discharges through a crowd, up to {arc.cascadeDepth} in a row after the first. An enemy discharges at most once every {arc.dischargeGuard}.',
      stats: ['gunner+arc.stormCharge', 'arc.chargeMax', 'arc.cascadeDepth', 'arc.dischargeGuard'],
    },
    {
      id: 'gunner+arc.overload', name: 'Overload Rounds',
      text: 'Every {gunner+arc.overloadEvery}th shot is an overload round: {gunner+arc.overloadDamage} damage, it fills its target\'s charge, and lightning jumps from it to {gunner+arc.overloadJumps} more enemies.',
      stats: ['gunner+arc.overloadEvery', 'gunner+arc.overloadDamage', 'gunner+arc.overloadJumps'],
    },
    {
      id: 'gunner+arc.field', name: 'Conductive Field',
      text: 'While the tower fires without a pause, an electric field grows around it over {gunner+arc.fieldGrow} to radius {gunner+arc.fieldRadius}. Enemies inside take {gunner+arc.fieldDps} of the tower\'s direct DPS each second and gain {gunner+arc.fieldCharge} charge each second.',
      stats: ['gunner+arc.fieldRadius', 'gunner+arc.fieldGrow', 'gunner+arc.fieldDps', 'gunner+arc.fieldCharge'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+arc/rapid-charge', kind: 'hybrid', name: 'Rapid Charge', glyph: 'charge', col: 0.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Charge per hit +${30 * r}%`, mods: [{ stat: 'arc.chargePerHit', op: 'pct', value: 30 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: 'x:gunner+arc/shockbreaker', kind: 'hybrid', name: 'Shockbreaker', glyph: 'shield', col: 2, row: 0,
      ranks: ranks(2, (r) => ({
        text: `Discharge damage +${40 * r} points; discharges deal double damage to shields`,
        mods: [{ stat: 'arc.discharge', op: 'add', value: 40 * r }, { stat: 'gunner+arc.shield', op: 'add', value: 1 }],
      })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:arc', points: 3 }],
      grants: ['gunner+arc.shockbreaker'],
    },
    {
      id: 'x:gunner+arc/thunderstrike', kind: 'hybrid', name: 'Thunderstrike', glyph: 'crit', col: 3.5, row: 0,
      ranks: [{ text: 'A critical hit fills its target\'s charge at once, and that discharge jumps twice as far' }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:arc', points: 3 }],
      grants: ['gunner+arc.thunderstrike'],
    },
    {
      id: 'x:gunner+arc/conductor-mesh', kind: 'hybrid', name: 'Conductor Mesh', glyph: 'chain', col: 5, row: 0,
      ranks: [{ text: 'Discharges jump to 1 more enemy', mods: [{ stat: 'arc.jumps', op: 'add', value: 1 }] }],
      cost: [3], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:arc', points: 4 }],
    },
    {
      id: 'x:gunner+arc/thunderstorm', kind: 'hybridKeystone', name: 'Thunderstorm', glyph: 'shock', col: 0.5, row: 2,
      ranks: [{
        text: 'Each jump leaves 35 charge on the enemy it reaches, so lightning runs on through a crowd, up to 3 discharges in a row after the first. Charge per hit +50%. Damage -15%',
        mods: [
          { stat: 'gunner+arc.stormCharge', op: 'add', value: 35 },
          { stat: 'arc.cascadeDepth', op: 'add', value: 3 },
          { stat: 'arc.chargePerHit', op: 'pct', value: 50 },
          { stat: 'damage', op: 'mul', value: 0.85 },
        ],
      }],
      cost: [5], requires: keystoneReqs('arc', 'gunner+arc'), exclusive: 'x:gunner+arc/keystone',
      grants: ['gunner+arc.thunderstorm'],
      tradeoff: 'Damage per shot -15%: the bullets give up power to the storm.',
    },
    {
      id: 'x:gunner+arc/overload-rounds', kind: 'hybridKeystone', name: 'Overload Rounds', glyph: 'overload', col: 2.5, row: 2,
      ranks: [{
        text: 'Every 8th shot is an overload round: 250% damage, it fills its target\'s charge, and lightning jumps from it to 3 more enemies. Charge per hit -30%',
        mods: [{ stat: 'arc.chargePerHit', op: 'pct', value: -30 }],
      }],
      cost: [5], requires: keystoneReqs('arc', 'gunner+arc'), exclusive: 'x:gunner+arc/keystone',
      grants: ['gunner+arc.overload'],
      // Round 2 (ruling 7): its old price, fire rate -15%, made the sheet read "DPS -15%" while the rounds give the
      // target as much back; the price is now in the charge, which the sheet shows apart.
      tradeoff: 'Charge per hit -30%: the overload rounds draw the charge the plain bullets would leave.',
    },
    {
      id: 'x:gunner+arc/conductive-field', kind: 'hybridKeystone', name: 'Conductive Field', glyph: 'radius', col: 4.5, row: 2,
      ranks: [{
        text: 'While the tower fires without a pause, an electric field grows around it over 3 s to radius 8: enemies inside take 25% of its direct DPS each second and gain 20 charge each second. Range -20%',
        mods: [{ stat: 'range', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: keystoneReqs('arc', 'gunner+arc'), exclusive: 'x:gunner+arc/keystone',
      grants: ['gunner+arc.field'],
      tradeoff: 'Range -20%: the field draws power from the barrels, so the tower holds the ground close to it.',
    },
  ],
};

/* ---------- gunner+beam: Target Lock (the owner's) ----------
 * Uses the Beam mastery's Lock (beam.lock: fills while the tower stays on one target; beam.lockTime,
 * beam.lockPower, beam.lockKeep). On a gun, a full Lock means more shots per second.
 * Gatling: Lock and spin-up multiply, so a locked Gatling reaches the 40/s cap; Rolling Lock keeps it through a
 *   crowd.
 * Autocannon: slow fire gains the most from more shots; Searing Lock makes a locked Autocannon ignore armour.
 * Sniper: Tracking Optics and Fixation turn it into a boss killer; each Lock fill also fires a Lock Volley. */
const GUNNER_BEAM: PairDef = {
  id: 'gunner+beam', primary: 'gunner', secondary: 'beam',
  name: 'Target Lock',
  text: 'The guns focus like a beam: the longer the tower stays on one target, the faster it fires at it.',
  role: 'Melts tough single targets; loses its Lock when it changes target.',
  bullets: ['Fire rate climbs while attacking the same target', 'The Lock empties on a new target', 'Best against bosses and armoured enemies'],
  gateway: {
    text: 'Fire rate climbs as Lock fills on one target, up to +40% at full Lock',
    grants: ['gunner+beam.targetLock'],
  },
  stats: [
    { id: 'gunner+beam.lockRate', label: 'Fire rate at full Lock', unit: '%', base: 40, conditional: true },
    { id: 'gunner+beam.volley', label: 'Lock volley bullets', base: 8, min: 0, integer: true, conditional: true },
    { id: 'gunner+beam.lockPen', label: 'Armour ignored at full Lock', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'gunner+beam.lockSear', label: 'Damage to armoured enemies at full Lock', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'gunner+beam.lockCrit', label: 'Crit chance at full Lock', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'gunner+beam.tracer', label: 'Tracer beam damage (of direct DPS)', unit: '%', base: 30, conditional: true },
    { id: 'gunner+beam.killLock', label: 'Lock gained per kill', unit: '%', base: 20, max: 100, conditional: true },
  ],
  mechanics: [
    {
      // Fight: rate x (1 + lockRate/100 x lockPower/100 x Lock fill). Capped at 40 shots per second.
      id: 'gunner+beam.targetLock', name: 'Target Lock',
      text: 'Fire rate climbs as Lock fills, up to +{gunner+beam.lockRate} at full Lock, scaled by Lock strength ({beam.lockPower}).',
      stats: ['gunner+beam.lockRate'],
    },
    {
      id: 'gunner+beam.volley', name: 'Lock Volley',
      text: 'Each time Lock fills ({beam.lockTime} on one target), the tower fires an instant volley of {gunner+beam.volley} bullets at the target.',
      stats: ['gunner+beam.volley', 'beam.lockTime'],
    },
    {
      id: 'gunner+beam.burnThrough', name: 'Searing Lock',
      text: 'At full Lock, shots ignore {gunner+beam.lockPen} of the target\'s armour and deal +{gunner+beam.lockSear} damage to an armoured target, both scaled by Lock strength ({beam.lockPower}).',
      stats: ['gunner+beam.lockPen', 'gunner+beam.lockSear', 'beam.lockPower'],
    },
    {
      id: 'gunner+beam.tracking', name: 'Tracking Optics',
      text: 'At full Lock, crit chance +{gunner+beam.lockCrit}, scaled by Lock strength ({beam.lockPower}).',
      stats: ['gunner+beam.lockCrit', 'beam.lockPower'],
    },
    {
      id: 'gunner+beam.fixation', name: 'Fixation',
      text: 'The tower keeps its target until it dies or leaves range, even when other enemies come closer.',
      stats: [],
    },
    {
      id: 'gunner+beam.tracer', name: 'Tracer Beam',
      text: 'At full Lock a beam joins the gun to its target: every enemy on that line takes {gunner+beam.tracer} of the tower\'s direct DPS each second.',
      stats: ['gunner+beam.tracer'],
    },
    {
      id: 'gunner+beam.rolling', name: 'Rolling Lock',
      text: 'Each kill adds {gunner+beam.killLock} Lock on the next target.',
      stats: ['gunner+beam.killLock'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+beam/deep-lock', kind: 'hybrid', name: 'Deep Lock', glyph: 'lock', col: 0.5, row: 0,
      ranks: ranks(2, (r) => ({
        text: `Lock fills ${0.5 * r} s sooner; full Lock: fire rate +${40 + 15 * r}%`,
        mods: [{ stat: 'gunner+beam.lockRate', op: 'add', value: 15 * r }, { stat: 'beam.lockTime', op: 'add', value: -0.5 * r }],
      })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: 'x:gunner+beam/searing-lock', kind: 'hybrid', name: 'Searing Lock', glyph: 'armor', col: 2, row: 0,
      // One rank of 3 points (was two of 2 for 25% each): a level 20 tower needs a 3-point first rank in the pairing
      // tree to own a keystone at once (the data fix). Same full effect, one point cheaper.
      // Round 2: ignoring armour did nothing for the Autocannon it is meant for (it ignores ~90% already); a full
      // Lock now also sears armoured enemies for more damage.
      ranks: [{
        text: 'At full Lock, shots ignore 50% of armour and deal +20% damage to armoured enemies',
        mods: [{ stat: 'gunner+beam.lockPen', op: 'add', value: 50 }, { stat: 'gunner+beam.lockSear', op: 'add', value: 20 }],
      }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:beam', points: 3 }],
      grants: ['gunner+beam.burnThrough'],
    },
    {
      id: 'x:gunner+beam/tracking-optics', kind: 'hybrid', name: 'Tracking Optics', glyph: 'crit', col: 3.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `At full Lock, crit chance +${10 * r}%`, mods: [{ stat: 'gunner+beam.lockCrit', op: 'add', value: 10 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:beam', points: 3 }],
      grants: ['gunner+beam.tracking'],
    },
    {
      id: 'x:gunner+beam/lock-volley', kind: 'hybrid', name: 'Lock Volley', glyph: 'multi', col: 5, row: 0,
      ranks: [{ text: 'Each time Lock fills, the tower fires an instant volley of 8 bullets at the target' }],
      cost: [2], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:beam', points: 4 }],
      grants: ['gunner+beam.volley'],
    },
    {
      id: 'x:gunner+beam/fixation', kind: 'hybridKeystone', name: 'Fixation', glyph: 'focus', col: 0.5, row: 2,
      ranks: [{
        text: 'Lock fills twice as fast and full Lock gives 40 points more fire rate. The tower keeps its target until it dies or leaves range. Range -15%',
        mods: [
          { stat: 'beam.lockTime', op: 'mul', value: 0.5 },
          { stat: 'gunner+beam.lockRate', op: 'add', value: 40 },
          { stat: 'range', op: 'mul', value: 0.85 },
        ],
      }],
      cost: [5], requires: keystoneReqs('beam', 'gunner+beam'), exclusive: 'x:gunner+beam/keystone',
      grants: ['gunner+beam.fixation'],
      // Round 2 (ruling 7): its old price, damage -10%, made the sheet read "DPS -10%" on the Gunner's strongest
      // single-target keystone of this pairing.
      tradeoff: 'Range -15%, and the tower ignores every other enemy while its target lives.',
    },
    {
      id: 'x:gunner+beam/tracer-beam', kind: 'hybridKeystone', name: 'Tracer Beam', glyph: 'beam', col: 2.5, row: 2,
      ranks: [{
        text: 'At full Lock a beam joins the gun to its target: every enemy on that line takes 30% of the tower\'s direct DPS each second. Lock takes 50% longer to fill',
        mods: [{ stat: 'beam.lockTime', op: 'mul', value: 1.5 }],
      }],
      cost: [5], requires: keystoneReqs('beam', 'gunner+beam'), exclusive: 'x:gunner+beam/keystone',
      grants: ['gunner+beam.tracer'],
      tradeoff: 'Lock takes 50% longer to fill.',
    },
    {
      id: 'x:gunner+beam/rolling-lock', kind: 'hybridKeystone', name: 'Rolling Lock', glyph: 'chain', col: 4.5, row: 2,
      ranks: [{
        text: 'Switching target keeps 70% more of the Lock, and each kill adds 20% Lock. Full Lock gives 10 points less fire rate',
        mods: [{ stat: 'beam.lockKeep', op: 'add', value: 70 }, { stat: 'gunner+beam.lockRate', op: 'add', value: -10 }],
      }],
      cost: [5], requires: keystoneReqs('beam', 'gunner+beam'), exclusive: 'x:gunner+beam/keystone',
      grants: ['gunner+beam.rolling'],
      tradeoff: 'Full Lock gives 10 points less fire rate.',
    },
  ],
};

/* ---------- gunner+cannon: Detonator Rounds ----------
 * Uses the Cannon mastery's explosion (cannon.explosion: cannon.payload of the hit within cannon.radius) and
 * its fuse (cannon.fuse shortens the count to the next explosive round). The owner's Saturation Protocol idea
 * (written for Gunner + Mortar) appears here in our own form as the keystone Saturation Barrage.
 * Gatling: reaches every count fastest; Quick Belt and Saturation Barrage suit it.
 * Autocannon: an explosion is a share of the hit, so heavy hits make heavy blasts; Packed Charges and Shell
 *   Rounds suit it.
 * Sniper: few hits, so counted rounds are rare; Primed Crits makes its crits explode, Limpet Rounds stores up
 *   charges on a boss. */
const GUNNER_CANNON: PairDef = {
  id: 'gunner+cannon', primary: 'gunner', secondary: 'cannon',
  name: 'Detonator Rounds',
  text: 'Explosive rounds are mixed into the belt. Every few hits a round strikes hard and detonates, hurting every enemy around the target.',
  role: 'Adds area damage to a single-target gun; the more it fires, the more it explodes.',
  bullets: ['Every 10th hit is an explosive round', 'Explosions hurt the enemies nearest the target', 'Sustained fire can call a barrage'],
  gateway: {
    text: 'Every 10th hit is an explosive round: it deals 3x damage and explodes, dealing 30% of that hit to the 4 nearest enemies within 4',
    grants: ['gunner+cannon.blast'],
  },
  stats: [
    { id: 'gunner+cannon.blastEvery', label: 'Hits per explosive round', base: 10, lowerIsBetter: true, min: 3, integer: true, conditional: true },
    { id: 'gunner+cannon.blastMult', label: 'Explosive round damage', unit: 'x', digits: 1, base: 3, conditional: true },
    { id: 'gunner+cannon.barrageEvery', label: 'Hits per barrage', base: 40, lowerIsBetter: true, min: 10, integer: true, conditional: true },
    { id: 'gunner+cannon.barrageShells', label: 'Barrage shells', base: 6, min: 0, integer: true, conditional: true },
    { id: 'gunner+cannon.barrageDamage', label: 'Barrage shell damage', unit: '%', base: 200, conditional: true },
    { id: 'gunner+cannon.limpetMax', label: 'Charges to detonate', base: 10, min: 2, integer: true, conditional: true },
    { id: 'gunner+cannon.limpetDamage', label: 'Charge (of the damage of the hit that sticks it)', unit: '%', base: 40, conditional: true },
    { id: 'gunner+cannon.disciplineHits', label: 'Fire Discipline: hits counted', base: 3, min: 1, integer: true, conditional: true },
    { id: 'gunner+cannon.barrageSpan', label: 'Barrage duration', unit: 's', digits: 1, base: 1.5, min: 0, conditional: true },
    { id: 'gunner+cannon.barrageGuard', label: 'Time between barrages', unit: 's', digits: 1, base: 2, min: 0, lowerIsBetter: true, conditional: true },
  ],
  mechanics: [
    {
      // Fight: the count is blastEvery x cannon.fuse / 100, rounded, at least 3.
      id: 'gunner+cannon.blast', name: 'Detonator Rounds',
      text: 'Every {gunner+cannon.blastEvery}th hit is an explosive round: it deals {gunner+cannon.blastMult} damage and explodes for {cannon.payload} of that hit on the {cannon.targets} nearest enemies within {cannon.radius}. The Cannon mastery\'s fuse ({cannon.fuse}) shortens the count.',
      stats: ['gunner+cannon.blastEvery', 'gunner+cannon.blastMult', 'cannon.payload', 'cannon.targets', 'cannon.radius', 'cannon.fuse'],
    },
    {
      id: 'gunner+cannon.primedCrits', name: 'Primed Crits',
      text: 'Every critical hit also explodes, for {cannon.payload} of the hit on the {cannon.targets} nearest enemies within {cannon.radius}.',
      stats: ['cannon.payload', 'cannon.targets', 'cannon.radius'],
    },
    {
      id: 'gunner+cannon.feedback', name: 'Fire Discipline',
      text: 'An explosion that hits {gunner+cannon.disciplineHits} or more enemies counts as that many hits toward the next explosive round.',
      stats: ['gunner+cannon.disciplineHits'],
    },
    {
      id: 'gunner+cannon.barrage', name: 'Saturation Barrage',
      text: 'Every {gunner+cannon.barrageEvery} hits call a barrage: {gunner+cannon.barrageShells} shells land over {gunner+cannon.barrageSpan} on the most crowded spot in range, each an explosion of {gunner+cannon.barrageDamage} of the tower\'s damage on the {cannon.targets} nearest enemies within {cannon.radius}. At most one barrage every {gunner+cannon.barrageGuard}.',
      stats: ['gunner+cannon.barrageEvery', 'gunner+cannon.barrageShells', 'gunner+cannon.barrageDamage', 'cannon.targets', 'cannon.radius', 'gunner+cannon.barrageSpan', 'gunner+cannon.barrageGuard'],
    },
    {
      id: 'gunner+cannon.shellRounds', name: 'Shell Rounds',
      text: 'Every hit sets off an explosion of {cannon.payload} of the hit on the {cannon.targets} nearest enemies within {cannon.radius}, not only explosive rounds.',
      stats: ['cannon.payload', 'cannon.targets', 'cannon.radius'],
    },
    {
      id: 'gunner+cannon.limpet', name: 'Limpet Rounds',
      text: 'Hits stick charges on the target, each worth {gunner+cannon.limpetDamage} of the damage its hit did. At {gunner+cannon.limpetMax} charges, or when it dies, they all go off as one explosion on the {cannon.targets} nearest enemies within {cannon.radius}.',
      stats: ['gunner+cannon.limpetMax', 'gunner+cannon.limpetDamage', 'cannon.targets', 'cannon.radius'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+cannon/quick-belt', kind: 'hybrid', name: 'Quick Belt', glyph: 'cooldown', col: 0.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Every ${10 - 2 * r}th hit is an explosive round`, mods: [{ stat: 'gunner+cannon.blastEvery', op: 'add', value: -2 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: 'x:gunner+cannon/packed-charges', kind: 'hybrid', name: 'Packed Charges', glyph: 'blast', col: 2, row: 0,
      ranks: ranks(2, (r) => ({
        text: `Explosive rounds deal ${3 + r}x damage; explosion damage +${5 * r} points`,
        mods: [{ stat: 'gunner+cannon.blastMult', op: 'add', value: r }, { stat: 'cannon.payload', op: 'add', value: 5 * r }],
      })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: 'x:gunner+cannon/primed-crits', kind: 'hybrid', name: 'Primed Crits', glyph: 'crit', col: 3.5, row: 0,
      ranks: [{ text: 'Every critical hit also explodes' }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:cannon', points: 3 }],
      grants: ['gunner+cannon.primedCrits'],
    },
    {
      id: 'x:gunner+cannon/fire-discipline', kind: 'hybrid', name: 'Fire Discipline', glyph: 'multi', col: 5, row: 0,
      ranks: [{ text: 'An explosion that hits 3 or more enemies counts as 3 hits toward the next explosive round' }],
      cost: [3], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:cannon', points: 4 }],
      grants: ['gunner+cannon.feedback'],
    },
    {
      id: 'x:gunner+cannon/saturation-barrage', kind: 'hybridKeystone', name: 'Saturation Barrage', glyph: 'cannon', col: 0.5, row: 2,
      ranks: [{
        text: 'Every 40 hits call a barrage: 6 shells land over 1.5 s on the most crowded spot in range, each 200% of the tower\'s damage. Fire rate -10%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.9 }],
      }],
      cost: [5], requires: keystoneReqs('cannon', 'gunner+cannon'), exclusive: 'x:gunner+cannon/keystone',
      grants: ['gunner+cannon.barrage'],
      tradeoff: 'Fire rate -10%: part of every belt goes to spotter rounds.',
    },
    {
      id: 'x:gunner+cannon/shell-rounds', kind: 'hybridKeystone', name: 'Shell Rounds', glyph: 'blast', col: 2.5, row: 2,
      ranks: [{
        text: 'Every hit sets off an explosion, not only explosive rounds. Fire rate -30%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.7 }],
      }],
      cost: [5], requires: keystoneReqs('cannon', 'gunner+cannon'), exclusive: 'x:gunner+cannon/keystone',
      grants: ['gunner+cannon.shellRounds'],
      tradeoff: 'Fire rate -30%: shell rounds are heavier to feed (and a lone target gets only the bullets: an explosion spares the enemy that sets it off).',
    },
    {
      id: 'x:gunner+cannon/limpet-rounds', kind: 'hybridKeystone', name: 'Limpet Rounds', glyph: 'mark', col: 4.5, row: 2,
      ranks: [{
        text: 'Hits stick charges on the target, each worth 40% of the damage its hit did; at 10 charges, or when it dies, they go off as one explosion. Explosion damage -10 points (explosive rounds, crits)',
        mods: [{ stat: 'cannon.payload', op: 'add', value: -10 }],
      }],
      cost: [5], requires: keystoneReqs('cannon', 'gunner+cannon'), exclusive: 'x:gunner+cannon/keystone',
      grants: ['gunner+cannon.limpet'],
      // Round 2 (ruling 7): its old price, damage -15%, made the sheet read "DPS -15%" while the limpets give the
      // target +40% back; the price is now in the other explosions, which the sheet shows apart.
      tradeoff: 'Explosion damage -10 points: the explosive rounds and crits give up part of their charge to the limpets.',
    },
  ],
};

/* ---------- gunner+missile: Seeker Rounds ----------
 * Uses the Missile mastery's pursuit (missile.redirect: an attack whose target dies turns to a new one). On a
 * gun, homing also means bullets that never miss and are spread over a group without waste.
 * Gatling: at 20 to 40 shots a second most bullets would be wasted on dying targets; redirect and Fan Tracking
 *   save them, Swarm Fire carries the stream through a crowd.
 * Autocannon: Gap Finder adds armour penetration; Rocket Battery puts heavy rockets between heavy shots.
 * Sniper: no slow, costly shot is wasted; Weak-Spot Seeker adds crit chance. */
const GUNNER_MISSILE: PairDef = {
  id: 'gunner+missile', primary: 'gunner', secondary: 'missile',
  name: 'Seeker Rounds',
  text: 'Bullets steer in flight: they never miss, a bullet whose target dies turns to another enemy, and the belt can carry small homing rockets.',
  role: 'No wasted shots: keeps full damage against fast or dying targets.',
  bullets: ['Bullets curve onto moving targets', 'Bullets turn to a new target when theirs dies', 'Range +10%'],
  gateway: {
    text: 'Bullets curve onto their target and never miss a moving enemy. Range +10%',
    mods: [{ stat: 'range', op: 'pct', value: 10 }],
    grants: ['gunner+missile.guided'],
  },
  stats: [
    { id: 'gunner+missile.fanTargets', label: 'Enemies a stream is spread over', base: 3, min: 1, integer: true, conditional: true },
    { id: 'gunner+missile.rocketEvery', label: 'Shots per micro-rocket', base: 6, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+missile.rocketDamage', label: 'Micro-rocket damage', unit: '%', base: 150, conditional: true },
    { id: 'gunner+missile.fragments', label: 'Fragments per hit', base: 2, min: 0, integer: true, conditional: true },
    { id: 'gunner+missile.fragmentDamage', label: 'Fragment damage', unit: '%', base: 35, conditional: true },
    { id: 'gunner+missile.rocketRadius', label: 'Micro-rocket radius', digits: 1, base: 4, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+missile.guided', name: 'Seeker Rounds',
      text: 'Bullets curve onto their target and never miss a moving enemy. A bullet whose target dies first turns to another enemy within {missile.seekReach}, up to {missile.redirects} times.',
      stats: ['missile.redirects', 'missile.seekReach'],
    },
    {
      id: 'gunner+missile.fan', name: 'Fan Tracking',
      text: 'Bullets in a row steer to different enemies near the target, up to {gunner+missile.fanTargets}, and never to one that the bullets already in flight will kill.',
      stats: ['gunner+missile.fanTargets'],
    },
    {
      id: 'gunner+missile.rocket', name: 'Micro-Rockets',
      text: 'Every {gunner+missile.rocketEvery}th shot is a micro-rocket: it homes in (turning to another enemy within {missile.seekReach} if its target dies) and explodes for {gunner+missile.rocketDamage} of the tower\'s damage on every enemy within {gunner+missile.rocketRadius}.',
      stats: ['gunner+missile.rocketEvery', 'gunner+missile.rocketDamage', 'gunner+missile.rocketRadius', 'missile.seekReach'],
    },
    {
      // Fragments do not split again and do not count as hits for counters.
      id: 'gunner+missile.swarm', name: 'Swarm Fire',
      text: 'Each bullet that hits splits into {gunner+missile.fragments} homing fragments that seek other enemies within {missile.seekReach}, each with {gunner+missile.fragmentDamage} of its damage.',
      stats: ['gunner+missile.fragments', 'gunner+missile.fragmentDamage', 'missile.seekReach'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+missile/fan-tracking', kind: 'hybrid', name: 'Fan Tracking', glyph: 'homing', col: 0.5, row: 0,
      ranks: [{ text: 'Bullets in a row steer to different enemies near the target, up to 3, never to one already as good as dead' }],
      cost: [2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:missile', points: 3 }],
      grants: ['gunner+missile.fan', 'missile.overkillGuard'],
    },
    {
      id: 'x:gunner+missile/gap-finder', kind: 'hybrid', name: 'Gap Finder', glyph: 'armor', col: 2, row: 0,
      // Round 2: more armour ignored did nothing for the Autocannon it is meant for; the gaps now also cost every
      // armoured enemy more damage (the Hard Core of AP Rounds).
      ranks: [{
        text: 'Bullets find gaps in armour: shots ignore 25% more armour and deal +10% damage to armoured enemies',
        mods: [{ stat: 'gunner.armorPen', op: 'add', value: 25 }, { stat: 'gunner.apDamage', op: 'add', value: 10 }],
      }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:missile', points: 3 }],
      grants: ['gunner.armorPen', 'gunner.apCore'],
    },
    {
      id: 'x:gunner+missile/weak-spot-seeker', kind: 'hybrid', name: 'Weak-Spot Seeker', glyph: 'crit', col: 3.5, row: 0,
      ranks: ranks(2, (r) => ({ text: `Bullets curve onto weak spots: crit chance +${5 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 5 * r }] })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:missile', points: 3 }],
    },
    {
      id: 'x:gunner+missile/micro-rockets', kind: 'hybrid', name: 'Micro-Rockets', glyph: 'missile', col: 5, row: 0,
      ranks: [
        { text: 'Every 6th shot is a micro-rocket: it homes in and explodes for 150% of the tower\'s damage within 4' },
        { text: 'Every 4th shot is a micro-rocket: it homes in and explodes for 150% of the tower\'s damage within 4', mods: [{ stat: 'gunner+missile.rocketEvery', op: 'add', value: -2 }] },
      ],
      cost: [2, 2], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:missile', points: 3 }],
      grants: ['gunner+missile.rocket'],
    },
    {
      id: 'x:gunner+missile/swarm-fire', kind: 'hybridKeystone', name: 'Swarm Fire', glyph: 'split', col: 1.5, row: 2,
      ranks: [{
        text: 'Each bullet that hits splits into 2 homing fragments that seek other enemies, each with 35% of its damage. Damage -10%',
        mods: [{ stat: 'damage', op: 'mul', value: 0.9 }],
      }],
      cost: [5], requires: keystoneReqs('missile', 'gunner+missile'), exclusive: 'x:gunner+missile/keystone',
      grants: ['gunner+missile.swarm'],
      tradeoff: 'Damage -10% on the bullet itself; the fragments pay off only when other enemies are near.',
    },
    {
      id: 'x:gunner+missile/rocket-battery', kind: 'hybridKeystone', name: 'Rocket Battery', glyph: 'missile', col: 3.5, row: 2,
      ranks: [{
        text: 'Micro-rockets come twice as often. Range -20%',
        mods: [
          { stat: 'gunner+missile.rocketEvery', op: 'mul', value: 0.5 },
          { stat: 'range', op: 'mul', value: 0.8 },
        ],
      }],
      cost: [5], requires: keystoneReqs('missile', 'gunner+missile'), exclusive: 'x:gunner+missile/keystone',
      grants: ['gunner+missile.rocket'],
      // Round 2 (ruling 7): its old price, damage -25%, made the sheet read "DPS -25%" on the Gunner's best hybrid;
      // every rocket shot is a bullet less, which the rockets' own lines show apart.
      tradeoff: 'Range -20%: the rocket rails replace the long barrel, and every rocket is a bullet less.',
    },
  ],
};

/* ---------- gunner+railgun: Penetrator Rounds ----------
 * Uses the Railgun mastery's piercing (railgun.passThrough: railgun.passes, railgun.passLoss; railgun.breach:
 * railgun.armorIgnore). On a gun, every enemy a bullet pierces counts as a hit for the Gunner's counters.
 * Kept apart from the Railgun's own identity: the Gunner pierces a few enemies with many bullets, not a line
 * with one slug.
 * Gatling: a stream down a lane; every 5th bullet with Riddle goes through the whole line, and Stagger and
 *   Shredder land on everyone the stream passes.
 * Autocannon: Hardened Jackets add armour ignore on top of its own penetration; Kinetic Spike suits heavy bullets.
 * Sniper: Piercing Crits: a crit pierces every enemy in line at full damage; Rail Round adds more. */
const GUNNER_RAILGUN: PairDef = {
  id: 'gunner+railgun', primary: 'gunner', secondary: 'railgun',
  name: 'Penetrator Rounds',
  text: 'Bullets are hardened and accelerated: they pierce their target into the enemies behind it, and every enemy they pierce counts as hit.',
  role: 'Hits lines of enemies in a lane; strong where enemies queue up.',
  bullets: ['Bullets pierce their target', 'Every enemy pierced counts as a hit', 'Ignores part of the armour'],
  gateway: {
    text: 'Bullets pierce their target and hit 1 more enemy behind it, losing 30% damage per enemy pierced, and every enemy a bullet pierces counts as hit: Stun Rounds, Weak Point, Shredder and Ricochet work on each of them',
    grants: ['gunner+railgun.throughCount'],
  },
  stats: [
    { id: 'gunner+railgun.riddleEvery', label: 'Shots per full-line bullet', base: 5, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+railgun.spike', label: 'Damage gained per enemy pierced', unit: '%', base: 10, conditional: true },
    { id: 'gunner+railgun.railEvery', label: 'Shots per rail round', base: 6, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+railgun.railDamage', label: 'Rail round damage', unit: '%', base: 200, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+railgun.throughCount', name: 'Penetrator Rounds',
      text: 'Bullets pierce their target and go on to up to {railgun.passes} more enemies, losing {railgun.passLoss} damage per enemy pierced, and every enemy pierced counts as hit for Stun Rounds, Weak Point, Shredder and Ricochet.',
      stats: ['railgun.passes', 'railgun.passLoss'],
    },
    {
      id: 'gunner+railgun.riddle', name: 'Riddle',
      text: 'Every {gunner+railgun.riddleEvery}th bullet pierces every enemy in its line with no loss of damage.',
      stats: ['gunner+railgun.riddleEvery'],
    },
    {
      id: 'gunner+railgun.overPen', name: 'Piercing Crits',
      text: 'A critical hit pierces every enemy in its line, up to its range, at full damage.',
      stats: [],
    },
    {
      id: 'gunner+railgun.spike', name: 'Kinetic Spike',
      text: 'Bullets lose no damage as they pierce enemies and gain {gunner+railgun.spike} more at each enemy they pierce (the gains compound).',
      stats: ['gunner+railgun.spike'],
    },
    {
      id: 'gunner+railgun.railRound', name: 'Rail Round',
      text: 'Every {gunner+railgun.railEvery}th shot is a rail round: {gunner+railgun.railDamage} damage, piercing every enemy in its line with no loss.',
      stats: ['gunner+railgun.railEvery', 'gunner+railgun.railDamage'],
    },
  ],
  nodes: [
    {
      id: 'x:gunner+railgun/riddle', kind: 'hybrid', name: 'Riddle', glyph: 'pierce', col: 0.5, row: 0,
      ranks: [{ text: 'Every 5th bullet pierces every enemy in its line with no loss of damage' }],
      cost: [2], requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: 's:railgun', points: 3 }],
      grants: ['gunner+railgun.riddle'],
    },
    {
      id: 'x:gunner+railgun/hardened-jackets', kind: 'hybrid', name: 'Hardened Jackets', glyph: 'armor', col: 2, row: 0,
      // Round 2: more armour ignored did nothing for the Autocannon it is meant for; hardened bullets now also hit
      // armoured enemies harder (the Hard Core of AP Rounds).
      ranks: ranks(2, (r) => ({
        text: `Armour ignored +${15 * r} points; +${5 * r}% damage to armoured enemies`,
        mods: [{ stat: 'railgun.armorIgnore', op: 'add', value: 15 * r }, { stat: 'gunner.apDamage', op: 'add', value: 5 * r }],
      })),
      cost: [2, 2], requires: [{ tree: 'p:gunner', path: 'heavy', points: 4 }, { tree: 's:railgun', points: 3 }],
      grants: ['gunner.apCore'],
    },
    {
      id: 'x:gunner+railgun/piercing-crits', kind: 'hybrid', name: 'Piercing Crits', glyph: 'crit', col: 3.5, row: 0,
      ranks: [{ text: 'A critical hit pierces every enemy in its line at full damage' }],
      cost: [3], requires: [{ tree: 'p:gunner', path: 'precision', points: 4 }, { tree: 's:railgun', points: 3 }],
      grants: ['gunner+railgun.overPen'],
    },
    {
      id: 'x:gunner+railgun/long-bore', kind: 'hybrid', name: 'Long Bore', glyph: 'speed', col: 5, row: 0,
      ranks: [{ text: 'Bullets pierce 1 more enemy', mods: [{ stat: 'railgun.passes', op: 'add', value: 1 }] }],
      cost: [3], requires: [{ tree: 'p:gunner', points: 6 }, { tree: 's:railgun', points: 4 }],
    },
    {
      id: 'x:gunner+railgun/kinetic-spike', kind: 'hybridKeystone', name: 'Kinetic Spike', glyph: 'speed', col: 1.5, row: 2,
      ranks: [{
        text: 'Bullets lose no damage as they pierce enemies and gain 10% more at each enemy they pierce. Fire rate -20%',
        mods: [{ stat: 'railgun.passLoss', op: 'mul', value: 0 }, { stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: keystoneReqs('railgun', 'gunner+railgun'), exclusive: 'x:gunner+railgun/keystone',
      grants: ['gunner+railgun.spike'],
      tradeoff: 'Fire rate -20%: the accelerator needs time between shots.',
    },
    {
      id: 'x:gunner+railgun/rail-round', kind: 'hybridKeystone', name: 'Rail Round', glyph: 'railgun', col: 3.5, row: 2,
      ranks: [{
        text: 'Every 6th shot is a rail round: 200% damage, piercing every enemy in its line with no loss. Other bullets pierce 1 enemy fewer',
        mods: [{ stat: 'railgun.passes', op: 'add', value: -1 }],
      }],
      cost: [5], requires: keystoneReqs('railgun', 'gunner+railgun'), exclusive: 'x:gunner+railgun/keystone',
      grants: ['gunner+railgun.railRound'],
      // Round 2 (ruling 7): its old price, fire rate -10%, made the sheet read "DPS -10%" while the rail rounds give
      // the target more back; the price is now the plain bullets' pierce.
      tradeoff: 'Other bullets pierce 1 enemy fewer: the rail round takes the barrel\'s charge.',
    },
  ],
};

export const PAIRS: PairDef[] = [GUNNER_ARC, GUNNER_BEAM, GUNNER_CANNON, GUNNER_MISSILE, GUNNER_RAILGUN];
