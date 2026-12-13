// Gunner: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each). Numbers of the lanes and bars are placeholders until the
// lead's balance pass; the forms and synergies keep their round-2 numbers.
//
// The Gunner is the game's only machine gun, a hose of small bullets: damage 40, 12 shots a second, range 3 tiles
// (12 range units), crit 5%, crit damage x2 (480 direct DPS; COMBAT.md 2.1, the gun ladders of 12 December 2026).
// Its rhythm band is 12 to 30 shots a second, whatever is bought (src/rpg/model/band.ts): fire rate bought or spun
// up beyond 30 becomes damage per bullet at the same worth. Its Speed lane stays fire rate alone (full: 24 a
// second). Its three forms (COMBAT.md 2.3):
// - Gatling: CROWDS. 18 a second at once, 30 at full spin (1.5 s); hits glance on once.
// - Autocannon: ARMOUR. 6 heavy shells a second (band 6 to 9) that ignore 40% of armour and stun every 4th hit.
// - Sniper: BIG ENEMIES. 2.4 hard shots a second (band 2.4 to 3.6), 4.5 tiles, crits; +50% against tough enemies
//   (the fight's one meaning, EnemyView.tough: a boss, or at least TOUGH Grunts of health; gunner.bigHp shows it).
// As a second weapon it adds "Rapid"; on a slow gun the pairing (the other gun's file) turns it into salvos.
// Chances and armour shares carry max 100; counts are integers. Stuns are weaker on champions and bosses.
import type { MechanicDef, NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { paid } from '../pairstep';
import { RULES } from '../rules';
import { TOUGH } from '../../sim/rules';

const FORM_LEVEL = RULES.keystoneLevel;
const SYNERGY_LEVEL = RULES.hybridKeystoneLevel;

/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);
/** Rounds away float noise (0.1 x 3). */
const r2 = (v: number): number => Math.round(v * 100) / 100;

/* =====================================================================================================
 * The weapon's own stats and mechanics (tree p:gunner)
 * ===================================================================================================== */

const STATS: StatDef[] = [
  { id: 'gunner.spinMax', label: 'Spin-up at full spin', unit: '%', base: 0, conditional: true },
  { id: 'gunner.spinTime', label: 'Time to full spin', unit: 's', digits: 1, base: 1.5, lowerIsBetter: true, conditional: true },
  { id: 'gunner.spinGrace', label: 'Spin kept without a target', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
  // Coolant (12 December 2026): the band now turns fire rate beyond 30 a second into damage for every Gunner, so
  // Coolant's old share of it became damage per bullet at full spin, at the worth it had (see the upgrade).
  { id: 'gunner.overflow', label: 'Damage per bullet at full spin', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'gunner.bounce', label: 'Bounce chance', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  { id: 'gunner.ricochets', label: 'Ricochets', base: 0, conditional: true, min: 0, integer: true },
  { id: 'gunner.ricochetReach', label: 'Ricochet reach', digits: 1, base: 8, conditional: true },
  { id: 'gunner.glanceShare', label: 'Damage kept per ricochet', unit: '%', base: 70, min: 0, max: 100, conditional: true },
  { id: 'gunner.armorPen', label: 'Armour ignored', unit: '%', base: 0, min: 0, max: 100 },
  { id: 'gunner.apDamage', label: 'Damage to armoured enemies', unit: '%', base: 0, min: -90, conditional: true },
  { id: 'gunner.staggerEvery', label: 'Hits per stun round', base: 8, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.staggerTime', label: 'Stun', unit: 's', digits: 1, base: 0.3, conditional: true },
  { id: 'gunner.staggerAmp', label: 'Damage to stunned enemies', unit: '%', base: 50, min: 0, conditional: true },
  { id: 'gunner.shred', label: 'Armour shred per hit', unit: '%', base: 2, conditional: true, min: 0, max: 100 },
  { id: 'gunner.shredMax', label: 'Armour shred at most', unit: '%', base: 30, conditional: true, max: 100 },
  { id: 'gunner.shredTime', label: 'Armour shred duration', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'gunner.weakEvery', label: 'Hits per weak-point crit', base: 6, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.priority', label: 'Damage to the strongest', unit: '%', base: 40, conditional: true },
  { id: 'gunner.priorityPick', label: 'Kill Order chooses among the first', base: 3, min: 1, integer: true, conditional: true },
  // Big Game (owner, 12 December 2026): no longer by rank ("champion" is a tier any enemy can have) but against tough
  // enemies, the fight's one definition (EnemyView.tough: a boss, or maximum health at least TOUGH times its wave's
  // Grunt's; src/rpg/sim/rules.ts). gunner.bigHp only prints that number in the text: it is TOUGH, no node changes it.
  { id: 'gunner.bossDamage', label: 'Damage to tough enemies', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'gunner.bigHp', label: 'Tough from Grunts of health', digits: 1, base: TOUGH, min: TOUGH, max: TOUGH, conditional: true },
];

const MECHANICS: MechanicDef[] = [
  {
    id: 'gunner.bounce', name: 'Bounce',
    text: 'After a hit, a bullet has a {gunner.bounce} chance to bounce on to the nearest enemy within {gunner.ricochetReach}, keeping {gunner.glanceShare} of its damage. On a Gatling, whose bullets glance on anyway, it is a chance of one more ricochet.',
    stats: ['gunner.bounce', 'gunner.ricochetReach', 'gunner.glanceShare'],
  },
  {
    id: 'gunner.spinUp', name: 'Spin-Up',
    text: 'While the tower fires without a pause, its fire rate climbs over {gunner.spinTime} to +{gunner.spinMax}. It spins down after {gunner.spinGrace} without a target.',
    stats: ['gunner.spinMax', 'gunner.spinTime', 'gunner.spinGrace'],
  },
  {
    id: 'gunner.overflow', name: 'Overflow',
    text: 'Bullets deal up to +{gunner.overflow} damage, growing with the spin to its full amount at full spin.',
    stats: ['gunner.overflow'],
  },
  {
    id: 'gunner.ricochet', name: 'Ricochet',
    text: 'A bullet that kills its target, or finds it already dead, flies on to the nearest enemy within {gunner.ricochetReach}, up to {gunner.ricochets} times.',
    stats: ['gunner.ricochets', 'gunner.ricochetReach'],
  },
  {
    id: 'gunner.glance', name: 'Glancing Fire',
    text: 'After every hit, not only a kill, a bullet ricochets on to the nearest enemy within {gunner.ricochetReach}, up to {gunner.ricochets} times, keeping {gunner.glanceShare} of its damage each time. No bullet ricochets off an armoured enemy. Spread adds a {gunner.bounce} chance of one more ricochet.',
    stats: ['gunner.glanceShare', 'gunner.ricochets', 'gunner.ricochetReach', 'gunner.bounce'],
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
    text: 'Hits against tough enemies (bosses, and enemies with at least {gunner.bigHp} Grunts of health) deal +{gunner.bossDamage} damage.',
    stats: ['gunner.bossDamage', 'gunner.bigHp'],
  },
];

/* =====================================================================================================
 * Primary tree p:gunner: root, four lanes (row 1), three forms (row 2), three upgrades per form (row 3).
 * ===================================================================================================== */

const ROOT = 'p:gunner/root';
const GATLING = 'p:gunner/gatling';
const AUTOCANNON = 'p:gunner/autocannon';
const SNIPER = 'p:gunner/sniper';

/** A lane: 10 steps of 1 point, open from the start. */
const lane = (l: NonNullable<NodeDef['lane']>, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef): NodeDef => ({
  id: `p:gunner/${l}`, kind: 'attribute', role: 'lane', lane: l, name, glyph, col, row: 1,
  ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }],
});
/** An upgrade of a form: 3 ranks of 1 point, open once the form is owned. */
const upgrade = (id: string, form: string, path: string, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef, grants?: string[]): NodeDef => ({
  id: `p:gunner/${id}`, kind: grants ? 'mechanic' : 'attribute', role: 'upgrade', path, name, glyph, col, row: 3,
  ranks: ranks(3, step), cost: ones(3), requires: [{ node: form }], ...(grants ? { grants } : {}),
});

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'attribute', name: 'Gunner', glyph: 'gunner', col: 2.5, row: 0,
    ranks: [{ text: 'A hose of small bullets: 40 damage, 12 shots a second, range 12' }], cost: [1],
  },

  /* ---------- lanes ---------- */
  // The Gunner's Speed stays fire rate alone (ENEMIES_BUILD.md "The six guns"): full, 12 -> 24, inside the band.
  lane('speed', 'Speed', 'rate', 1, (r) => ({ text: `Fire rate +${10 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 10 * r }] })),
  lane('power', 'Power', 'damage', 2, (r) => ({ text: `Damage +${14 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 14 * r }] })),
  lane('reach', 'Reach', 'range', 3, (r) => ({ text: `Range +${4 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 4 * r }] })),
  // Spread: from today's Ricochet and Glancing Fire. Every step is a 10% chance more that a hit bounces on.
  { ...lane('spread', 'Spread', 'split', 4, (r) => ({ text: `${10 * r}% of hits bounce on to another enemy`, mods: [{ stat: 'gunner.bounce', op: 'add', value: 10 * r }] })), grants: ['gunner.bounce'] },

  /* ---------- forms: cost 3, level 12, nothing else; each works on a tower that bought nothing else ---------- */
  {
    // The Gatling grants Spin-Up itself and its glancing fire (one ricochet after every hit, at 70%). COMBAT 2.3:
    // 18 a second at once, 30 at full spin after 1.5 s (gunner.spinTime), 104 a bullet. Its own -30% against armour
    // went on 12 December 2026: armour itself now takes the most off small bullets.
    id: GATLING, kind: 'keystone', name: 'Gatling', glyph: 'spin', path: 'rapid', col: 1, row: 2,
    ranks: [{
      text: 'Six spinning barrels: 18 shots a second, +67% at full spin, damage x2.6; hits glance on once',
      mods: [
        { stat: 'rate', op: 'mul', value: 1.5 },
        { stat: 'damage', op: 'mul', value: 2.6 },
        { stat: 'gunner.spinMax', op: 'add', value: 67 },
        { stat: 'gunner.ricochets', op: 'add', value: 1 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:gunner/spec', best: 'Crowds',
    grants: ['gunner.spinUp', 'gunner.ricochet', 'gunner.glance'],
    tradeoff: 'Small bullets: armour takes the most off them',
  },
  {
    id: AUTOCANNON, kind: 'keystone', name: 'Autocannon', glyph: 'stagger', path: 'heavy', col: 3, row: 2,
    ranks: [{
      text: 'Heavy barrel: damage x15.5, ignores 0.4 of armour; every 4th hit stuns 0.6 s (+75% damage taken)',
      mods: [
        { stat: 'damage', op: 'mul', value: 15.5 },
        { stat: 'rate', op: 'mul', value: 0.5 },
        { stat: 'armourPen', op: 'add', value: 0.4 },
        { stat: 'gunner.staggerEvery', op: 'add', value: -4 },
        { stat: 'gunner.staggerTime', op: 'add', value: 0.3 },
        { stat: 'gunner.staggerAmp', op: 'add', value: 25 },
      ],
    }],
    // COMBAT 2.3: 6 a second of 620; its own band, slower than the gun's (6 to 9 a second). Its armour piercing is
    // the pipeline's armourPen (every hit of the tower), no longer the Gunner's own gunner.armorPen.
    band: { min: 6, max: 9 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:gunner/spec', best: 'Armour',
    grants: ['gunner.stagger'],
    tradeoff: '6 shells a second, half the gun\'s',
  },
  {
    id: SNIPER, kind: 'keystone', name: 'Sniper', glyph: 'target', path: 'precision', col: 5, row: 2,
    ranks: [{
      text: 'Long barrel: range +50%, damage x19.5, crit +10% and +1x; first shots crit; tough enemies +50%',
      mods: [
        { stat: 'range', op: 'mul', value: 1.5 },
        { stat: 'damage', op: 'mul', value: 19.5 },
        { stat: 'gunner.bossDamage', op: 'add', value: 50 },
        { stat: 'rate', op: 'mul', value: 0.2 },
        { stat: 'crit', op: 'add', value: 10 },
        { stat: 'critMult', op: 'add', value: 1 },
      ],
    }],
    // COMBAT 2.3: 2.4 hard shots a second of 780, 4.5 tiles (the Railgun keeps the longest reach); its own band
    // (2.4 to 3.6 a second).
    band: { min: 2.4, max: 3.6 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:gunner/spec', best: 'Bosses',
    grants: ['gunner.steadyShot', 'gunner.bigGame'],
    tradeoff: '2.4 shots a second',
  },

  /* ---------- Gatling upgrades ---------- */
  upgrade('spin-up', GATLING, 'rapid', 'Spin-Up', 'spin', 0.5,
    (r) => ({ text: `Full spin: fire rate +${15 * r}% (past 30: damage)`, mods: [{ stat: 'gunner.spinMax', op: 'add', value: 15 * r }] }), ['gunner.spinUp']),
  upgrade('ricochet', GATLING, 'rapid', 'Ricochet', 'split', 1,
    (r) => ({ text: `Hits glance on ${r} more time${r > 1 ? 's' : ''}`, mods: [{ stat: 'gunner.ricochets', op: 'add', value: r }] }), ['gunner.ricochet']),
  // Round 2: a faster climb alone was worth under 2%; the coolant also turned fire rate over the old cap of 40 a
  // second into damage (40/70/100% of it). Since 12 December 2026 the band does that for every Gunner, so that part
  // became damage per bullet at full spin at the worth it had on a Gatling with the Speed lane full (old: 30 a second
  // x 1.5 at full spin = 45 against the cap of 40, +12.5% at 100%): +5/9/13%.
  upgrade('coolant', GATLING, 'rapid', 'Coolant', 'heat', 1.5, (r) => ({
    text: `Spin time -${15 * r}%; damage +${[5, 9, 13][r - 1]}% at full spin`,
    mods: [{ stat: 'gunner.spinTime', op: 'pct', value: -15 * r }, { stat: 'gunner.overflow', op: 'add', value: [5, 9, 13][r - 1] }],
  }), ['gunner.overflow']),

  /* ---------- Autocannon upgrades ---------- */
  upgrade('ap-rounds', AUTOCANNON, 'heavy', 'Armour-Piercing', 'armor', 2.5, (r) => ({
    text: `Armour ignored +${15 * r}%, +${5 * r}% damage to armour`,
    mods: [{ stat: 'gunner.armorPen', op: 'add', value: 15 * r }, { stat: 'gunner.apDamage', op: 'add', value: 5 * r }],
  }), ['gunner.armorPen', 'gunner.apCore']),
  upgrade('stagger', AUTOCANNON, 'heavy', 'Stun Rounds', 'stagger', 3, (r) => ({
    text: `Stun +${r2(0.1 * r)} s; stunned enemies take +${10 * r}%`,
    mods: [{ stat: 'gunner.staggerTime', op: 'add', value: r2(0.1 * r) }, { stat: 'gunner.staggerAmp', op: 'add', value: 10 * r }],
  }), ['gunner.stagger']),
  // Round 2: the torn plating also makes the enemy take as much more damage from every tower.
  upgrade('shredder', AUTOCANNON, 'heavy', 'Shredder', 'armor', 3.5, (r) => (r === 1
    ? { text: 'Hits strip 2% armour, up to 30%' }
    : { text: `Hits strip ${1 + r}% armour, up to ${25 + 5 * r}%`, mods: [{ stat: 'gunner.shred', op: 'add', value: r - 1 }, { stat: 'gunner.shredMax', op: 'add', value: 5 * (r - 1) }] }),
  ['gunner.shred']),

  /* ---------- Sniper upgrades ---------- */
  upgrade('weak-point', SNIPER, 'precision', 'Weak Point', 'target', 4.5, (r) => (r === 1
    ? { text: 'Every 6th hit on one enemy is a crit' }
    : { text: `Every ${7 - r}th hit on one enemy is a crit`, mods: [{ stat: 'gunner.weakEvery', op: 'add', value: 1 - r }] }),
  ['gunner.weakPoint']),
  upgrade('expanding-rounds', SNIPER, 'precision', 'Expanding Rounds', 'critDamage', 5,
    (r) => ({ text: `Crit damage +${r2(0.4 * r)}x`, mods: [{ stat: 'critMult', op: 'add', value: r2(0.4 * r) }] })),
  // Round 2: it picks among the 3 enemies nearest the gate (aiming at a boss over all the range let its horde through).
  upgrade('kill-order', SNIPER, 'precision', 'Kill Order', 'mark', 5.5, (r) => (r === 1
    ? { text: 'Toughest of the front 3 enemies: +40% damage' }
    : { text: `Toughest of the front 3 enemies: +${25 + 15 * r}% damage`, mods: [{ stat: 'gunner.priority', op: 'add', value: 15 * (r - 1) }] }),
  ['gunner.killOrder']),
];

/* =====================================================================================================
 * Secondary tree s:gunner: the gateway only. As a second weapon the Gunner adds "Rapid": the wind-up.
 *
 * For the owners of <other>+gunner pairings, the shared parameters live here:
 * - gunner.windUp / windTime / windHold: wind-up, what grows during an unbroken attack (the Rapid addition). The
 *   mechanic gunner.windUp raises the live fire rate (the band turns what passes the gun's fastest into damage); a
 *   slow gun's pairing grants its own salvo mechanic that reads these three stats instead (ENEMIES_BUILD.md step 5).
 * - gunner.nth / gunner.countPower and the mechanic gunner.count (every nth hit repeats the attack): kept only for
 *   the pairings that still grant it; nothing in this file does.
 * ===================================================================================================== */

const SEC_STATS: StatDef[] = [
  { id: 'gunner.windUp', label: 'Wind-up', unit: '%', base: 25, conditional: true },
  { id: 'gunner.windTime', label: 'Time to full wind-up', unit: 's', digits: 1, base: 4, lowerIsBetter: true, conditional: true },
  { id: 'gunner.windHold', label: 'Wind-up kept through pauses of', unit: 's', digits: 1, base: 1, conditional: true },
  { id: 'gunner.nth', label: 'Hits per repeat', base: 8, lowerIsBetter: true, conditional: true, min: 2, integer: true },
  { id: 'gunner.countPower', label: 'Repeat damage', unit: '%', base: 100, conditional: true },
];

const SEC_MECHANICS: MechanicDef[] = [
  {
    id: 'gunner.windUp', name: 'Wind-Up',
    text: 'While the tower attacks without a pause, its fire rate climbs over {gunner.windTime} to +{gunner.windUp}; beyond the gun\'s fastest it adds damage instead. A pause longer than {gunner.windHold} resets it.',
    stats: ['gunner.windUp', 'gunner.windTime', 'gunner.windHold'],
  },
  {
    id: 'gunner.count', name: 'Hit Counter',
    text: 'Every {gunner.nth} hits, the next attack repeats at once with {gunner.countPower} damage.',
    stats: ['gunner.nth', 'gunner.countPower'],
  },
];

const SEC_NODES: NodeDef[] = [
  {
    id: 's:gunner/gateway', kind: 'gateway', name: 'Gunner Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Rapid: the longer the tower fires without a pause, the harder it hits: salvos on a slow gun' }],
    cost: [2], requires: [{ level: 8 }],
  },
];

/* =====================================================================================================
 * The weapon
 * ===================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'gunner',
  name: 'Gunner',
  noun: 'Rounds',
  line: 'The fastest gun: a hose of small bullets at one enemy. It grows into a crowd-spraying Gatling, an armour-breaking Autocannon or a big-game Sniper.',
  delivery: 'projectile',
  base: { damage: 40, rate: 12, range: 12, crit: 5, critMult: 2 },
  // ENEMIES_BUILD.md "The six guns": 12 to 30 shots a second, whatever is bought (src/rpg/model/band.ts).
  band: { min: 12, max: 30 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', note: 'Damage per shot x shots per second, with crits at their expected value.' },
  primary: PRIMARY,
  secondary: {
    adds: 'Rapid',
    signature: 'Attacks grow while the tower fires without a pause: salvos on a slow gun, never a faster stream.',
    paths: [],
    stats: SEC_STATS,
    mechanics: SEC_MECHANICS,
    nodes: SEC_NODES,
  },
};

/* =====================================================================================================
 * Pairings with the Gunner as PRIMARY: x:gunner+<s>/lane (5 steps), two synergies (level 20, 3 points, one
 * exclusive group) and a bar of 5 steps for each. Kept of round 2's two or three keystones: one for crowds and one
 * for a single big enemy where the pairing has both.
 * They read these stats of the other weapons' secondary trees (their owners keep them): arc.chargePerHit,
 * arc.chargeMax, arc.cascadeDepth, arc.dischargeGuard; beam.lockPower, beam.lockTime, beam.lockKeep; cannon.payload,
 * cannon.targets, cannon.radius; missile.redirects, missile.seekReach; railgun.passes, railgun.passLoss.
 * ===================================================================================================== */

/** The pairing's lane: 5 steps of 1 point that strengthen what the gateway added. */
const pairLane = (pair: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `x:${pair}/lane`, kind: 'hybrid', role: 'lane', name, glyph, col: 2.5, row: 1, ranks: ranks(5, paid(step)), cost: ones(5),
});
/** A synergy: level 20, 3 points, one of the pairing's exclusive group. */
const synergy = (pair: string, slug: string, name: string, glyph: NodeDef['glyph'], col: number, best: string, rank: RankDef, grants: string[], tradeoff: string): NodeDef => ({
  id: `x:${pair}/${slug}`, kind: 'hybridKeystone', name, glyph, col, row: 2, ranks: [rank], cost: [3],
  requires: [{ level: SYNERGY_LEVEL }], exclusive: `x:${pair}/keystone`, best, grants, tradeoff,
});
/** A synergy's bar: 5 steps of 1 point, open once the synergy is owned. */
const bar = (syn: NodeDef, slug: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `${syn.id.slice(0, syn.id.indexOf('/'))}/${slug}`, kind: 'hybrid', role: 'bar', name, glyph, col: syn.col, row: 3,
  ranks: ranks(5, paid(step)), cost: ones(5), requires: [{ node: syn.id }],
});

/* ---------- gunner+arc: Charged Rounds (Arc mastery's charge and discharge, arc.charge) ----------
 * Boosted Rounds was Overload Rounds until 12 December 2026 (Overload is Electricity's word now). */
const THUNDERSTORM = synergy('gunner+arc', 'thunderstorm', 'Thunderstorm', 'shock', 1.5, 'Crowds', {
  text: 'Jumps leave 50 charge: lightning runs on through crowds, up to 3 discharges in a row; charge +100%',
  mods: [
    { stat: 'gunner+arc.stormCharge', op: 'add', value: 50 },
    { stat: 'arc.cascadeDepth', op: 'add', value: 3 },
    { stat: 'arc.chargePerHit', op: 'pct', value: 100 },
    { stat: 'damage', op: 'mul', value: 0.9 },
  ],
}, ['gunner+arc.thunderstorm'], 'Damage -10%');
const OVERLOAD = synergy('gunner+arc', 'overload-rounds', 'Boosted Rounds', 'overload', 3.5, 'One big enemy', {
  text: 'Every 8th shot is a boosted round: 250% damage, a full charge, lightning to 3 more enemies',
  mods: [{ stat: 'arc.chargePerHit', op: 'pct', value: -30 }],
}, ['gunner+arc.overload'], 'Charge per hit -30%');

const GUNNER_ARC: PairDef = {
  id: 'gunner+arc', primary: 'gunner', secondary: 'arc',
  name: 'Charged Rounds',
  text: 'Every bullet charges its target; a full enemy discharges lightning into the enemies around it.',
  role: 'Spreads damage through groups; the faster it fires, the more it discharges.',
  bullets: [],
  gateway: {
    text: 'Each hit adds 10 charge; at 100 the enemy discharges 150% of the tower\'s damage, jumping to 2 more',
    grants: ['arc.charge'],
  },
  stats: [
    { id: 'gunner+arc.stormCharge', label: 'Charge left by each jump', base: 0, min: 0, conditional: true },
    { id: 'gunner+arc.overloadEvery', label: 'Shots per boosted round', base: 8, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+arc.overloadDamage', label: 'Boosted round damage', unit: '%', base: 250, conditional: true },
    { id: 'gunner+arc.overloadJumps', label: 'Boosted round jumps', base: 3, min: 0, integer: true, conditional: true },
  ],
  mechanics: [
    {
      // Loop guards: at most arc.cascadeDepth discharges in a row after the first, and an enemy discharges at most
      // once every arc.dischargeGuard seconds, whatever fills its charge.
      id: 'gunner+arc.thunderstorm', name: 'Thunderstorm',
      text: 'Each jump leaves {gunner+arc.stormCharge} charge on the enemy it reaches (of {arc.chargeMax} to discharge), so discharges set off more discharges through a crowd, up to {arc.cascadeDepth} in a row after the first. An enemy discharges at most once every {arc.dischargeGuard}.',
      stats: ['gunner+arc.stormCharge', 'arc.chargeMax', 'arc.cascadeDepth', 'arc.dischargeGuard'],
    },
    {
      id: 'gunner+arc.overload', name: 'Boosted Rounds',
      text: 'Every {gunner+arc.overloadEvery}th shot is a boosted round: {gunner+arc.overloadDamage} damage, it fills its target\'s charge, and lightning jumps from it to {gunner+arc.overloadJumps} more enemies.',
      stats: ['gunner+arc.overloadEvery', 'gunner+arc.overloadDamage', 'gunner+arc.overloadJumps'],
    },
  ],
  nodes: [
    pairLane('gunner+arc', 'Charged Rounds', 'charge', (r) => ({ text: `Charge per hit +${15 * r}%`, mods: [{ stat: 'arc.chargePerHit', op: 'pct', value: 15 * r }] })),
    THUNDERSTORM,
    OVERLOAD,
    bar(THUNDERSTORM, 'storm-charge', 'Storm Charge', 'shock', (r) => ({ text: `Charge left by each jump +${5 * r}`, mods: [{ stat: 'gunner+arc.stormCharge', op: 'add', value: 5 * r }] })),
    bar(OVERLOAD, 'overload-power', 'Boost Power', 'overload', (r) => ({ text: `Boosted round damage +${30 * r}%`, mods: [{ stat: 'gunner+arc.overloadDamage', op: 'add', value: 30 * r }] })),
  ],
};

/* ---------- gunner+beam: Lock-on Rounds (Beam mastery's Lock: beam.lockTime, beam.lockPower, beam.lockKeep) ---------- */
const FIXATION = synergy('gunner+beam', 'fixation', 'Fixation', 'focus', 1.5, 'One big enemy', {
  text: 'Lock fills twice as fast and full Lock gives +20% more fire rate; it keeps its target till it dies',
  mods: [
    { stat: 'beam.lockTime', op: 'mul', value: 0.5 },
    { stat: 'gunner+beam.lockRate', op: 'add', value: 20 },
    { stat: 'range', op: 'mul', value: 0.85 },
  ],
}, ['gunner+beam.fixation'], 'Range -15%');
const ROLLING = synergy('gunner+beam', 'rolling-lock', 'Rolling Lock', 'chain', 3.5, 'Crowds', {
  text: 'Switching target keeps 70% more of the Lock, and each kill adds 20% Lock on the next one',
  mods: [{ stat: 'beam.lockKeep', op: 'add', value: 70 }, { stat: 'gunner+beam.lockRate', op: 'add', value: -10 }],
}, ['gunner+beam.rolling'], 'Fire rate at full Lock -10%');

const GUNNER_BEAM: PairDef = {
  id: 'gunner+beam', primary: 'gunner', secondary: 'beam',
  name: 'Lock-on Rounds',
  text: 'The longer the tower stays on one target, the faster it fires at it.',
  role: 'Melts tough single targets; the Lock empties on a new target.',
  bullets: [],
  gateway: {
    text: 'Fire rate up to +40% at full Lock on one target; past 30 a second, damage',
    grants: ['gunner+beam.targetLock'],
  },
  stats: [
    { id: 'gunner+beam.lockRate', label: 'Fire rate at full Lock', unit: '%', base: 40, conditional: true },
    { id: 'gunner+beam.killLock', label: 'Lock gained per kill', unit: '%', base: 20, max: 100, conditional: true },
  ],
  mechanics: [
    {
      // Fight: rate x (1 + lockRate/100 x lockPower/100 x Lock fill); the band (30 a second) turns the rest into damage.
      id: 'gunner+beam.targetLock', name: 'Lock-on Rounds',
      text: 'Fire rate climbs as Lock fills, up to +{gunner+beam.lockRate} at full Lock, scaled by Lock strength ({beam.lockPower}). Beyond the gun\'s fastest it adds damage per bullet instead.',
      stats: ['gunner+beam.lockRate'],
    },
    {
      id: 'gunner+beam.fixation', name: 'Fixation',
      text: 'The tower keeps its target until it dies or leaves range, even when other enemies come closer.',
      stats: [],
    },
    {
      id: 'gunner+beam.rolling', name: 'Rolling Lock',
      text: 'Each kill adds {gunner+beam.killLock} Lock on the next target.',
      stats: ['gunner+beam.killLock'],
    },
  ],
  nodes: [
    pairLane('gunner+beam', 'Lock-on Rounds', 'lock', (r) => ({ text: `Fire rate at full Lock +${5 * r}%`, mods: [{ stat: 'gunner+beam.lockRate', op: 'add', value: 5 * r }] })),
    FIXATION,
    ROLLING,
    bar(FIXATION, 'deep-lock', 'Deep Lock', 'lock', (r) => ({ text: `Fire rate at full Lock +${4 * r}%`, mods: [{ stat: 'gunner+beam.lockRate', op: 'add', value: 4 * r }] })),
    bar(ROLLING, 'kill-lock', 'Kill Lock', 'chain', (r) => ({ text: `Lock gained per kill +${6 * r}%`, mods: [{ stat: 'gunner+beam.killLock', op: 'add', value: 6 * r }] })),
  ],
};

/* ---------- gunner+cannon: Explosive Rounds (Cannon mastery's explosion: cannon.payload, cannon.targets, cannon.radius) ---------- */
const BARRAGE = synergy('gunner+cannon', 'saturation-barrage', 'Saturation Barrage', 'cannon', 1.5, 'Crowds', {
  text: 'Every 40 hits call a barrage: 6 shells on the most crowded spot, each 200% of the damage',
  mods: [{ stat: 'damage', op: 'mul', value: 0.9 }],
}, ['gunner+cannon.barrage'], 'Damage -10%');
const LIMPET = synergy('gunner+cannon', 'limpet-rounds', 'Limpet Rounds', 'mark', 3.5, 'One big enemy', {
  text: 'Hits stick charges worth 25% of the hit; at 10, or when it dies, they explode together',
  mods: [{ stat: 'cannon.payload', op: 'add', value: -10 }],
}, ['gunner+cannon.limpet'], 'Explosion damage -10 points');

const GUNNER_CANNON: PairDef = {
  id: 'gunner+cannon', primary: 'gunner', secondary: 'cannon',
  name: 'Explosive Rounds',
  text: 'Every few hits an explosive round strikes hard and hurts the enemies around its target.',
  role: 'Adds area damage to a single-target gun.',
  bullets: [],
  gateway: {
    text: 'Every 10th hit is an explosive round: 3x damage, and 30% of it to the 4 nearest enemies within 4',
    grants: ['gunner+cannon.blast'],
  },
  stats: [
    { id: 'gunner+cannon.blastEvery', label: 'Hits per explosive round', base: 10, lowerIsBetter: true, min: 3, integer: true, conditional: true },
    { id: 'gunner+cannon.blastMult', label: 'Explosive round damage', unit: 'x', digits: 1, base: 3, conditional: true },
    { id: 'gunner+cannon.barrageEvery', label: 'Hits per barrage', base: 40, lowerIsBetter: true, min: 10, integer: true, conditional: true },
    { id: 'gunner+cannon.barrageShells', label: 'Barrage shells', base: 6, min: 0, integer: true, conditional: true },
    { id: 'gunner+cannon.barrageDamage', label: 'Barrage shell damage', unit: '%', base: 200, conditional: true },
    { id: 'gunner+cannon.barrageSpan', label: 'Barrage duration', unit: 's', digits: 1, base: 1.5, min: 0, conditional: true },
    { id: 'gunner+cannon.barrageGuard', label: 'Time between barrages', unit: 's', digits: 1, base: 2, min: 0, lowerIsBetter: true, conditional: true },
    { id: 'gunner+cannon.limpetMax', label: 'Charges to detonate', base: 10, min: 2, integer: true, conditional: true },
    { id: 'gunner+cannon.limpetDamage', label: 'Charge (of the damage of the hit that sticks it)', unit: '%', base: 25, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+cannon.blast', name: 'Explosive Rounds',
      text: 'Every {gunner+cannon.blastEvery}th hit is an explosive round: it deals {gunner+cannon.blastMult} damage and explodes for {cannon.payload} of that hit on the {cannon.targets} nearest enemies within {cannon.radius}.',
      stats: ['gunner+cannon.blastEvery', 'gunner+cannon.blastMult', 'cannon.payload', 'cannon.targets', 'cannon.radius'],
    },
    {
      id: 'gunner+cannon.barrage', name: 'Saturation Barrage',
      text: 'Every {gunner+cannon.barrageEvery} hits call a barrage: {gunner+cannon.barrageShells} shells land over {gunner+cannon.barrageSpan} on the most crowded spot in range, each an explosion of {gunner+cannon.barrageDamage} of the tower\'s damage on the {cannon.targets} nearest enemies within {cannon.radius}. At most one barrage every {gunner+cannon.barrageGuard}.',
      stats: ['gunner+cannon.barrageEvery', 'gunner+cannon.barrageShells', 'gunner+cannon.barrageDamage', 'cannon.targets', 'cannon.radius', 'gunner+cannon.barrageSpan', 'gunner+cannon.barrageGuard'],
    },
    {
      id: 'gunner+cannon.limpet', name: 'Limpet Rounds',
      text: 'Hits stick charges on the target, each worth {gunner+cannon.limpetDamage} of the damage its hit did. At {gunner+cannon.limpetMax} charges, or when it dies, they all go off as one explosion on the {cannon.targets} nearest enemies within {cannon.radius}.',
      stats: ['gunner+cannon.limpetMax', 'gunner+cannon.limpetDamage', 'cannon.targets', 'cannon.radius'],
    },
  ],
  nodes: [
    pairLane('gunner+cannon', 'Explosive Rounds', 'blast', (r) => ({ text: `Every ${10 - r}th hit is an explosive round`, mods: [{ stat: 'gunner+cannon.blastEvery', op: 'add', value: -r }] })),
    BARRAGE,
    LIMPET,
    bar(BARRAGE, 'heavy-barrage', 'Heavy Barrage', 'cannon', (r) => ({ text: `Barrage shell damage +${30 * r}%`, mods: [{ stat: 'gunner+cannon.barrageDamage', op: 'add', value: 30 * r }] })),
    bar(LIMPET, 'heavy-limpets', 'Heavy Limpets', 'mark', (r) => ({ text: `Limpet charge +${3 * r}% of the hit`, mods: [{ stat: 'gunner+cannon.limpetDamage', op: 'add', value: 3 * r }] })),
  ],
};

/* ---------- gunner+missile: Homing Rounds (Missile mastery's pursuit: missile.redirects, missile.seekReach) ---------- */
const SWARM = synergy('gunner+missile', 'swarm-fire', 'Swarm Fire', 'split', 1.5, 'Crowds', {
  text: 'Each bullet that hits splits into 2 homing fragments, each with 60% of its damage',
  mods: [{ stat: 'damage', op: 'mul', value: 0.9 }],
}, ['gunner+missile.swarm'], 'Damage -10%');
const ROCKETS = synergy('gunner+missile', 'rocket-battery', 'Rocket Battery', 'missile', 3.5, 'Tough groups', {
  text: 'Every 3rd shot is a homing micro-rocket that explodes for 120% of the damage within 4',
  mods: [{ stat: 'gunner+missile.rocketEvery', op: 'mul', value: 0.5 }, { stat: 'range', op: 'mul', value: 0.8 }],
}, ['gunner+missile.rocket'], 'Range -20%');

const GUNNER_MISSILE: PairDef = {
  id: 'gunner+missile', primary: 'gunner', secondary: 'missile',
  name: 'Homing Rounds',
  text: 'Bullets steer onto their target and turn to a new one when it dies.',
  role: 'No wasted shots against fast or dying enemies.',
  bullets: [],
  gateway: {
    text: 'Bullets curve onto their target and never miss a moving enemy; range +10%',
    mods: [{ stat: 'range', op: 'pct', value: 10 }],
    grants: ['gunner+missile.guided'],
  },
  stats: [
    { id: 'gunner+missile.rocketEvery', label: 'Shots per micro-rocket', base: 6, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+missile.rocketDamage', label: 'Micro-rocket damage', unit: '%', base: 120, conditional: true },
    { id: 'gunner+missile.rocketRadius', label: 'Micro-rocket radius', digits: 1, base: 4, min: 0, conditional: true },
    { id: 'gunner+missile.fragments', label: 'Fragments per hit', base: 2, min: 0, integer: true, conditional: true },
    { id: 'gunner+missile.fragmentDamage', label: 'Fragment damage', unit: '%', base: 60, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+missile.guided', name: 'Homing Rounds',
      text: 'Bullets curve onto their target and never miss a moving enemy. A bullet whose target dies first turns to another enemy within {missile.seekReach}, up to {missile.redirects} times.',
      stats: ['missile.redirects', 'missile.seekReach'],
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
    pairLane('gunner+missile', 'Homing Rounds', 'homing', (r) => ({
      text: `Range +${3 * r}%; re-aims ${1 + r} times`,
      mods: [{ stat: 'range', op: 'pct', value: 3 * r }, { stat: 'missile.redirects', op: 'add', value: r }],
    })),
    SWARM,
    ROCKETS,
    bar(SWARM, 'sharp-fragments', 'Sharp Fragments', 'split', (r) => ({ text: `Fragment damage +${8 * r}%`, mods: [{ stat: 'gunner+missile.fragmentDamage', op: 'add', value: 8 * r }] })),
    bar(ROCKETS, 'bigger-rockets', 'Bigger Rockets', 'missile', (r) => ({ text: `Micro-rocket damage +${12 * r}%`, mods: [{ stat: 'gunner+missile.rocketDamage', op: 'add', value: 12 * r }] })),
  ],
};

/* ---------- gunner+railgun: Piercing Rounds (Railgun mastery's pierce: railgun.passes, railgun.passLoss) ---------- */
const SPIKE = synergy('gunner+railgun', 'kinetic-spike', 'Kinetic Spike', 'speed', 1.5, 'Crowds', {
  text: 'Bullets pierce 2 more enemies, lose no damage and gain 10% more at each enemy they pierce',
  mods: [{ stat: 'railgun.passes', op: 'add', value: 2 }, { stat: 'railgun.passLoss', op: 'mul', value: 0 }, { stat: 'damage', op: 'mul', value: 0.9 }],
}, ['gunner+railgun.spike'], 'Damage -10%');
const RAIL = synergy('gunner+railgun', 'rail-round', 'Rail Round', 'railgun', 3.5, 'Big enemies', {
  text: 'Every 6th shot is a rail round: 200% damage, piercing the whole line with no loss',
  mods: [{ stat: 'railgun.passes', op: 'add', value: -1 }],
}, ['gunner+railgun.railRound'], 'Other bullets pierce 1 enemy fewer');

const GUNNER_RAILGUN: PairDef = {
  id: 'gunner+railgun', primary: 'gunner', secondary: 'railgun',
  name: 'Piercing Rounds',
  text: 'Bullets pierce their target into the enemies behind it.',
  role: 'Hits lines of enemies; strong where they queue up.',
  bullets: [],
  gateway: {
    text: 'Bullets pierce 1 more enemy, losing 30% damage per enemy, and each one counts as hit',
    grants: ['gunner+railgun.throughCount'],
  },
  stats: [
    { id: 'gunner+railgun.spike', label: 'Damage gained per enemy pierced', unit: '%', base: 10, conditional: true },
    { id: 'gunner+railgun.railEvery', label: 'Shots per rail round', base: 6, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+railgun.railDamage', label: 'Rail round damage', unit: '%', base: 200, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+railgun.throughCount', name: 'Piercing Rounds',
      text: 'Bullets pierce their target and go on to up to {railgun.passes} more enemies, losing {railgun.passLoss} damage per enemy pierced, and every enemy pierced counts as hit for Stun Rounds, Weak Point, Shredder and Ricochet.',
      stats: ['railgun.passes', 'railgun.passLoss'],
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
    pairLane('gunner+railgun', 'Piercing Rounds', 'pierce', (r) => ({ text: `Bullets lose ${30 - 4 * r}% per enemy pierced`, mods: [{ stat: 'railgun.passLoss', op: 'add', value: -4 * r }] })),
    SPIKE,
    RAIL,
    bar(SPIKE, 'kinetic-gain', 'Kinetic Gain', 'speed', (r) => ({ text: `Damage gained per enemy pierced +${4 * r}%`, mods: [{ stat: 'gunner+railgun.spike', op: 'add', value: 4 * r }] })),
    bar(RAIL, 'heavy-rail', 'Heavy Rail', 'railgun', (r) => ({ text: `Rail round damage +${25 * r}%`, mods: [{ stat: 'gunner+railgun.railDamage', op: 'add', value: 25 * r }] })),
  ],
};


/* ---------- gunner+plasma: Plasma Rounds (Plasma mastery's lent field: plasma.lendShare, lendRadius, lendTime, lendShield) ----------
 * Every few bullets a plasma round: a hard hit that breaks shields at x2.5 and leaves a small plasma field under its
 * target (the lent field of mechanics/plasma/shared.ts lendField: x2.5 against shields, the stacking rule). Numbers
 * of the gateway, the lane and the two synergies are the proposal's (PLASMA_PREVIEW.md section 4). DERIVED, not
 * measured (the proposal names them without a number; nobody tunes them):
 * - the synergies' tradeoffs: Plasma Belt "Damage -10%" as every Gunner crowd synergy (Thunderstorm, Saturation
 *   Barrage, Swarm Fire, Kinetic Spike); Disruptor Round "Plasma fields -30%" as Boosted Rounds pays with its own
 *   pairing's effect (charge per hit -30%);
 * - the bars: Belt Fields +4 points of field damage a step (two thirds of the general lent lane's +6, as Deep Lock's
 *   +4 against its lane's +5); Lasting Disruption +0.4 s a step (+2 s at full, under the Lance's Long Disruption +3). */
const PLASMA_BELT = synergy('gunner+plasma', 'plasma-belt', 'Plasma Belt', 'radius', 1.5, 'Crowds', {
  text: 'Every 4th bullet is a plasma round, and their fields are 50% wider',
  mods: [
    { stat: 'gunner+plasma.roundEvery', op: 'add', value: -4 },
    { stat: 'plasma.lendRadius', op: 'pct', value: 50 },
    { stat: 'damage', op: 'mul', value: 0.9 },
  ],
}, [], 'Damage -10%');
const DISRUPTOR_ROUND = synergy('gunner+plasma', 'disruptor-round', 'Disruptor Round', 'shield', 3.5, 'One big enemy', {
  text: 'Plasma rounds deal x5, and a shield one breaks stays down 3 s',
  mods: [
    { stat: 'gunner+plasma.roundMult', op: 'add', value: 2 },
    { stat: 'gunner+plasma.disrupt', op: 'add', value: 3 },
    { stat: 'plasma.lendShare', op: 'mul', value: 0.7 },
  ],
}, ['gunner+plasma.disruptor'], 'Plasma fields -30%');

const PLASMA_ROUNDS: PairDef = {
  id: 'gunner+plasma', primary: 'gunner', secondary: 'plasma',
  name: 'Plasma Rounds',
  text: 'Every few bullets a plasma round hits shields hard and leaves a small plasma field under its target.',
  role: 'Opens shields for the board and leaves lasting damage under the target.',
  bullets: [],
  gateway: {
    text: 'Every 8th bullet is a plasma round: x3 damage, x2.5 to shields, a field of 30% of it a second for 1.5 s',
    grants: ['gunner+plasma.round'],
  },
  stats: [
    { id: 'gunner+plasma.roundEvery', label: 'Hits per plasma round', base: 8, lowerIsBetter: true, min: 2, integer: true, conditional: true },
    { id: 'gunner+plasma.roundMult', label: 'Plasma round damage', unit: 'x', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'gunner+plasma.roundShield', label: 'Plasma round against shields', unit: 'x', digits: 1, base: 2.5, min: 0.5, max: 3, conditional: true },
    { id: 'gunner+plasma.disrupt', label: 'Shield kept down by a plasma round', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'gunner+plasma.round', name: 'Plasma Rounds',
      text: 'Every {gunner+plasma.roundEvery}th bullet that hits is a plasma round: it deals {gunner+plasma.roundMult} damage and {gunner+plasma.roundShield} to shields, and leaves a plasma field of radius {plasma.lendRadius} under its target for {plasma.lendTime}: every enemy in it takes {plasma.lendShare} of the round a second, {plasma.lendShield} against shields.',
      stats: ['gunner+plasma.roundEvery', 'gunner+plasma.roundMult', 'gunner+plasma.roundShield', 'plasma.lendRadius', 'plasma.lendTime', 'plasma.lendShare', 'plasma.lendShield'],
    },
    {
      id: 'gunner+plasma.disruptor', name: 'Disruptor Round',
      text: 'A shield a plasma round breaks cannot regrow for {gunner+plasma.disrupt}: the enemy stays Disrupted, whoever hits it next.',
      stats: ['gunner+plasma.disrupt'],
    },
  ],
  nodes: [
    pairLane('gunner+plasma', 'Plasma Rounds', 'radius', (r) => ({ text: `Plasma round damage +${20 * r}%`, mods: [{ stat: 'gunner+plasma.roundMult', op: 'pct', value: 20 * r }] })),
    PLASMA_BELT,
    DISRUPTOR_ROUND,
    bar(PLASMA_BELT, 'belt-fields', 'Belt Fields', 'radius', (r) => ({ text: `Round fields +${4 * r}% a second`, mods: [{ stat: 'plasma.lendShare', op: 'add', value: 4 * r }] })),
    bar(DISRUPTOR_ROUND, 'lasting-disruption', 'Lasting Disruption', 'shield', (r) => ({ text: `Shields stay down +${r2(0.4 * r)} s`, mods: [{ stat: 'gunner+plasma.disrupt', op: 'add', value: r2(0.4 * r) }] })),
  ],
};

export const PAIRS: PairDef[] = [GUNNER_ARC, GUNNER_BEAM, GUNNER_CANNON, GUNNER_MISSILE, GUNNER_RAILGUN, PLASMA_ROUNDS];
