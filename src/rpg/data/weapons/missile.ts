// Missile Launcher: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each). Numbers of the lanes and bars are placeholders until the
// lead's balance pass; the forms and synergies keep their round-2 numbers.
//
// The weapon: guided explosive missiles that follow their target, cannot miss and explode on impact. It fires in
// SALVOS (COMBAT.md 2.1, the gun ladders of 12 December 2026, the lead's decision): one salvo of 2 missiles every
// 2 s (0.5 salvos a second), 340 damage a missile, range 5 tiles, missiles 3.5 tiles a second, a blast of 0.6 tile
// at 40%. Its rhythm band is 0.5 to 0.8 salvos a second (src/rpg/model/band.ts): fire rate bought beyond it becomes
// damage per missile. Its Speed lane is half fire rate, half damage. Direct DPS on one target: 340 a second at
// level 1 (2 x 340 / 2 s), under the Gunner's 480; the missile pays for its blast, its reach and never missing.
// Spread on the Missile Launcher: pod missiles at other enemies.
//
// The three forms (COMBAT.md 2.3; each is best at one thing the profile shows):
// - Swarm Launcher: salvos of 4 small missiles, one every 0.7 s, spread over many enemies. Best at crowds.
// - Cruise Missile: one heavy, slow warhead at the toughest enemy, from the longest reach. Best at armour and range.
// - Seeker Battery: salvos of 3 smart missiles with no blast that mark and fly on after a kill. Best at bosses.
//
// As a second weapon the Missile adds HOMING: attacks steer, and turn to a new target when theirs dies.
//
// Caps the model or the fight needs:
// - Fire rate never leaves the band; the Gunner as second weapon, Barrage and Deep Magazines add missiles to the
//   salvo, not salvos.
// - missile.splash (blast damage to others) is capped at 100% in its StatDef.
// - Stuns of the second explosion (cannon.concussion) on a fast launcher: the fight does not stun the same enemy
//   again within 1 s of a stun ending.
// - Re-targets, fly-ons, pierces and jumps are counts with small bases; the fight keeps a hard limit of 10 per missile.
import type { MechanicDef, NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { paid } from '../pairstep';
import { RULES } from '../rules';

const FORM_LEVEL = RULES.keystoneLevel;            // 12
const SYNERGY_LEVEL = RULES.hybridKeystoneLevel;   // 20

/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);
/** Rounds away float noise (0.4 x 3). */
const r2 = (v: number): number => Math.round(v * 100) / 100;

/* =====================================================================================================
 * The weapon's own stats and mechanics (tree p:missile)
 * ===================================================================================================== */

const STATS: StatDef[] = [
  { id: 'missile.speed', label: 'Missile speed' },
  // Every attack is a salvo of this many missiles (each with the tower's Damage), then the launcher's pause.
  { id: 'missile.salvo', label: 'Missiles per salvo', base: 2, integer: true, min: 1 },
  // Blast radius is in range units, like range (4 per tile).
  { id: 'missile.blast', label: 'Blast radius', digits: 1, conditional: true },
  { id: 'missile.splash', label: 'Blast damage to others', unit: '%', min: 0, max: 100, conditional: true },
  // Spread (pod missiles) and the Swarm Launcher
  { id: 'missile.pods', label: 'Pod missiles per launch', base: 0, integer: true, min: 0, conditional: true },
  { id: 'missile.podDamage', label: 'Pod missile damage', unit: '%', base: 30, conditional: true },
  { id: 'missile.spreadTargets', label: 'Spread over enemies', base: 3, integer: true, min: 1, conditional: true },
  // Barrage: more missiles in each salvo while a crowd is in range, as a share of the salvo (fire rate until the
  // guns of 12 December; the same worth). A part of a missile carries over to the next salvo.
  { id: 'missile.barrageMissiles', label: 'Salvo missiles added with a crowd in range', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'missile.rippleEvery', label: 'Ripple every Nth launch', base: 6, lowerIsBetter: true, integer: true, min: 2, conditional: true },
  { id: 'missile.rippleCount', label: 'Ripple missiles', base: 4, integer: true, min: 0, conditional: true },
  { id: 'missile.rippleDamage', label: 'Ripple missile damage', unit: '%', base: 50, conditional: true },
  // Cruise Missile
  { id: 'missile.flightBonus', label: 'Damage at full range', unit: '%', base: 0, conditional: true },
  { id: 'missile.armorPierce', label: 'Armour ignored', unit: '%', base: 0, min: 0, max: 100 },
  { id: 'missile.armorBonus', label: 'Damage to armoured enemies', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'missile.slow', label: 'Blast slow', unit: '%', base: 0, min: 0, max: 60, conditional: true },
  { id: 'missile.slowTime', label: 'Blast slow duration', unit: 's', digits: 1, base: 1, conditional: true },
  // Seeker Battery
  { id: 'missile.markDamage', label: 'Mark: damage taken', unit: '%', base: 0, conditional: true },
  { id: 'missile.markTime', label: 'Mark duration', unit: 's', digits: 1, base: 4, conditional: true },
  { id: 'missile.markCrit', label: 'Crit chance on marked', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'missile.hunts', label: 'Fly-ons after a kill', base: 0, integer: true, min: 0, conditional: true },
];

const MECHANICS: MechanicDef[] = [
  {
    id: 'missile.homing', name: 'Homing Missiles',
    text: 'Missiles steer toward their target and cannot miss.',
    stats: ['missile.speed'],
  },
  {
    id: 'missile.salvo', name: 'Salvos',
    text: 'Every attack is a salvo of {missile.salvo} missiles that leave one after another, then the launcher pauses. A missile whose target died or hid before it left goes to the tower\'s new target.',
    stats: ['missile.salvo'],
  },
  {
    // Forms that remove the blast revoke this mechanic (Seeker Battery, and Thermal Execution of missile+beam).
    id: 'missile.warhead', name: 'Warhead',
    text: 'Missiles explode on impact: every other enemy within {missile.blast} takes {missile.splash} of the hit.',
    stats: ['missile.blast', 'missile.splash'],
  },
  {
    id: 'missile.pods', name: 'Pod Missiles',
    text: 'Each launch also fires {missile.pods} pod missiles at other enemies in range, each dealing {missile.podDamage} of the missile damage.',
    stats: ['missile.pods', 'missile.podDamage'],
  },
  {
    id: 'missile.spread', name: 'Spread Fire',
    text: 'Missiles in a row go to different enemies, up to {missile.spreadTargets}. With one enemy in range, all go to it.',
    stats: ['missile.spreadTargets'],
  },
  {
    id: 'missile.barrage', name: 'Barrage',
    text: 'While at least {missile.spreadTargets} enemies are in range (enough to spread over), every salvo carries {missile.barrageMissiles} more missiles; a part of a missile carries over to the next salvo.',
    stats: ['missile.barrageMissiles', 'missile.spreadTargets'],
  },
  {
    id: 'missile.ripple', name: 'Ripple Fire',
    text: 'Every {missile.rippleEvery}th launch fires {missile.rippleCount} extra missiles at once, each dealing {missile.rippleDamage} damage, spread over enemies in range.',
    stats: ['missile.rippleEvery', 'missile.rippleCount', 'missile.rippleDamage'],
  },
  {
    id: 'missile.swarm', name: 'Swarm Launcher',
    text: 'Fires quick salvos of {missile.salvo} small missiles with little damage each, spread over up to {missile.spreadTargets} enemies.',
    stats: ['missile.salvo', 'missile.spreadTargets'],
  },
  {
    id: 'missile.longFlight', name: 'Long Flight',
    text: 'Missiles gain damage as they fly: up to +{missile.flightBonus} on a target at the edge of range.',
    stats: ['missile.flightBonus'],
  },
  {
    id: 'missile.penetrator', name: 'Penetrator Tip',
    text: 'Missiles and their blasts ignore {missile.armorPierce} of armour, and missiles deal +{missile.armorBonus} damage to an enemy that has armour.',
    stats: ['missile.armorPierce', 'missile.armorBonus'],
  },
  {
    id: 'missile.shockBlast', name: 'Shock Blast',
    text: 'The enemy a missile hits and every enemy caught in its blast are slowed by {missile.slow} for {missile.slowTime}.',
    stats: ['missile.slow', 'missile.slowTime'],
  },
  {
    id: 'missile.cruise', name: 'Cruise Missile',
    text: 'Fires one heavy cruise missile at a time, always at the enemy with the most health in range.',
    stats: [],
  },
  {
    id: 'missile.mark', name: 'Target Marking',
    text: 'Every hit marks the enemy for {missile.markTime}. Marked enemies take +{missile.markDamage} damage from this tower.',
    stats: ['missile.markDamage', 'missile.markTime'],
  },
  {
    id: 'missile.terminal', name: 'Terminal Guidance',
    text: 'Missiles that hit a marked enemy have +{missile.markCrit} crit chance.',
    stats: ['missile.markCrit'],
  },
  {
    id: 'missile.hunt', name: 'Seeker Battery',
    text: 'A missile that kills its target flies on to the nearest enemy within range with full damage, up to {missile.hunts} times.',
    stats: ['missile.hunts'],
  },
];

/* =====================================================================================================
 * Primary tree p:missile: root, four lanes (row 1), three forms (row 2), three upgrades per form (row 3).
 * ===================================================================================================== */

const ROOT = 'p:missile/root';
const SWARM = 'p:missile/swarm-launcher';
const CRUISE = 'p:missile/cruise-missile';
const SEEKER = 'p:missile/seeker-battery';

/** A lane: 10 steps of 1 point, open from the start. */
const lane = (l: NonNullable<NodeDef['lane']>, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef): NodeDef => ({
  id: `p:missile/${l}`, kind: 'attribute', role: 'lane', lane: l, name, glyph, col, row: 1,
  ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }],
});
/** An upgrade of a form: 3 ranks of 1 point, open once the form is owned. */
const upgrade = (id: string, form: string, path: string, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef, grants?: string[]): NodeDef => ({
  id: `p:missile/${id}`, kind: grants ? 'mechanic' : 'attribute', role: 'upgrade', path, name, glyph, col, row: 3,
  ranks: ranks(3, step), cost: ones(3), requires: [{ node: form }], ...(grants ? { grants } : {}),
});

/** Spread: pod missiles per launch at each step (1, 2 from step 4, 3 from step 8); their damage rises every step. */
const podsAt = (r: number): number => (r >= 8 ? 3 : r >= 4 ? 2 : 1);

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'attribute', name: 'Missile Launcher', glyph: 'missile', col: 2.5, row: 0,
    ranks: [{ text: 'Guided missiles that cannot miss and explode on impact: a salvo of 2 every 2 s, 340 damage each, range 20' }],
    cost: [1], grants: ['missile.homing', 'missile.warhead', 'missile.salvo'],
  },

  /* ---------- lanes ---------- */
  // Speed on a slow gun: half fire rate, half damage per missile (ENEMIES_BUILD.md "The six guns"); full, 0.5 -> 0.75.
  lane('speed', 'Speed', 'rate', 1, (r) => ({ text: `Fire rate +${5 * r}%, damage +${5 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 5 * r }, { stat: 'damage', op: 'pct', value: 5 * r }] })),
  lane('power', 'Power', 'damage', 2, (r) => ({ text: `Damage +${14 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 14 * r }] })),
  lane('reach', 'Reach', 'range', 3, (r) => ({ text: `Range +${4 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 4 * r }] })),
  // Spread: from today's Pod Missiles. Every step raises the pods' damage; steps 4 and 8 add a pod.
  {
    ...lane('spread', 'Spread', 'multi', 4, (r) => ({
      text: `${podsAt(r)} pod missile${podsAt(r) > 1 ? 's' : ''} at other enemies, ${30 + 2 * r}% damage each`,
      mods: [{ stat: 'missile.pods', op: 'add', value: podsAt(r) }, { stat: 'missile.podDamage', op: 'add', value: 2 * r }],
    })),
    grants: ['missile.pods'],
  },

  /* ---------- forms: cost 3, level 12, nothing else; each works on a tower that bought nothing else ---------- */
  {
    // Grants Spread Fire itself (the spreading over enemies); Barrage, the missiles it adds to a crowded salvo, is an
    // upgrade. COMBAT 2.3: salvos of 4 at 150, one every 0.7 s. Its own band, faster than the gun's: 1 to 1.6
    // salvos a second (the guide's "gun's" band was written when the gun's band was 1 to 1.6; at the gun's 0.5 to
    // 0.8 the Swarm's own 1.43 a second could not be).
    id: SWARM, kind: 'keystone', name: 'Swarm Launcher', glyph: 'multi', path: 'swarm', col: 1, row: 2,
    ranks: [{
      text: 'Salvos of 4 small missiles, 1.43 a second, 150 damage each, spread over 6 enemies',
      mods: [
        { stat: 'rate', op: 'mul', value: 2.86 }, { stat: 'damage', op: 'mul', value: 15 / 34 }, { stat: 'missile.salvo', op: 'add', value: 2 },
        { stat: 'missile.spreadTargets', op: 'add', value: 3 }, { stat: 'missile.splash', op: 'add', value: 30 },
      ],
    }],
    band: { min: 1, max: 1.6 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:missile/spec', best: 'Crowds',
    grants: ['missile.swarm', 'missile.spread'],
    tradeoff: 'Small missiles; blasts 70% to others',
  },
  {
    // COMBAT 2.3: one slow missile every two seconds or so, from the longest reach in the game (7 tiles), at the
    // toughest enemy. Its own band, slower than the gun's: 0.45 to 0.72 missiles a second.
    id: CRUISE, kind: 'keystone', name: 'Cruise Missile', glyph: 'missile', path: 'cruise', col: 3, row: 2,
    ranks: [{
      text: 'One heavy missile at the toughest enemy: 0.45 a second, 1900 damage, range +40%',
      mods: [
        { stat: 'damage', op: 'mul', value: 95 / 17 }, { stat: 'rate', op: 'mul', value: 0.9 }, { stat: 'missile.salvo', op: 'add', value: -1 },
        { stat: 'range', op: 'pct', value: 40 }, { stat: 'missile.speed', op: 'mul', value: 0.6 },
      ],
    }],
    band: { min: 0.45, max: 0.72 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:missile/spec', best: 'Armour',
    grants: ['missile.cruise'],
    tradeoff: 'One missile, no salvo; 40% slower',
  },
  {
    // Grants its marking itself (+20% damage taken); Target Marking raises it. COMBAT 2.3: salvos of 3 at 1,560,
    // one every 1.7 s. Its own band: 0.6 to 0.96 salvos a second.
    id: SEEKER, kind: 'keystone', name: 'Seeker Battery', glyph: 'target', path: 'seeker', col: 5, row: 2,
    ranks: [{
      text: 'Salvos of 3 seekers, 0.6 a second, 1560 each: crit +15% and +0.5x, mark +20%, 2 fly-ons',
      mods: [
        { stat: 'damage', op: 'mul', value: 78 / 17 }, { stat: 'rate', op: 'mul', value: 1.2 }, { stat: 'missile.salvo', op: 'add', value: 1 },
        { stat: 'crit', op: 'add', value: 15 }, { stat: 'critMult', op: 'add', value: 0.5 }, { stat: 'missile.markDamage', op: 'add', value: 20 },
        { stat: 'missile.hunts', op: 'add', value: 2 },
      ],
    }],
    band: { min: 0.6, max: 0.96 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:missile/spec', best: 'Bosses',
    grants: ['missile.hunt', 'missile.mark'], revokes: ['missile.warhead'],
    tradeoff: 'No blast',
  },

  /* ---------- Swarm Launcher upgrades ---------- */
  // Barrage was the second half of today's Spread Fire node (+20% at one rank). Until the guns of 12 December it was
  // fire rate +15% a rank; now the same share of missiles more in each salvo (the band holds the rhythm).
  upgrade('barrage', SWARM, 'swarm', 'Barrage', 'multi', 0.5,
    (r) => ({ text: `Salvos +${15 * r}% missiles while 6 enemies are in range`, mods: [{ stat: 'missile.barrageMissiles', op: 'add', value: 15 * r }] }), ['missile.barrage']),
  upgrade('ripple-fire', SWARM, 'swarm', 'Ripple Fire', 'multi', 1, (r) => (r === 1
    ? { text: 'Every 6th launch: 4 extra missiles, 50% damage' }
    : { text: `Every ${7 - r}th launch: 4 extra missiles, 50% damage`, mods: [{ stat: 'missile.rippleEvery', op: 'add', value: 1 - r }] }),
  ['missile.ripple']),
  // Fire rate +8% a rank until the guns of 12 December: now damage, and at rank 3 one missile more in each salvo
  // (4 -> 5 on the Swarm, +25% against the +24% it was).
  upgrade('deep-magazines', SWARM, 'swarm', 'Deep Magazines', 'ammo', 1.5, (r) => (r < 3
    ? { text: `Damage +${8 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 8 * r }] }
    : { text: '1 missile more in each salvo', mods: [{ stat: 'missile.salvo', op: 'add', value: 1 }] })),

  /* ---------- Cruise Missile upgrades ---------- */
  upgrade('long-flight', CRUISE, 'cruise', 'Long Flight', 'speed', 2.5,
    (r) => ({ text: `Up to +${20 * r}% damage at the edge of range`, mods: [{ stat: 'missile.flightBonus', op: 'add', value: 20 * r }] }), ['missile.longFlight']),
  upgrade('penetrator', CRUISE, 'cruise', 'Penetrator Tip', 'armor', 3, (r) => ({
    text: `Ignores ${20 * r}% armour; +${10 * r}% to armoured enemies`,
    mods: [{ stat: 'missile.armorPierce', op: 'add', value: 20 * r }, { stat: 'missile.armorBonus', op: 'add', value: 10 * r }],
  }), ['missile.penetrator']),
  upgrade('shock-blast', CRUISE, 'cruise', 'Shock Blast', 'stagger', 3.5,
    (r) => ({ text: `Blasts slow enemies by ${20 * r}% for 1 s`, mods: [{ stat: 'missile.slow', op: 'add', value: 20 * r }] }), ['missile.shockBlast']),

  /* ---------- Seeker Battery upgrades ---------- */
  upgrade('target-marking', SEEKER, 'seeker', 'Target Marking', 'mark', 4.5,
    (r) => ({ text: `Marked enemies take +${10 * r}% more damage`, mods: [{ stat: 'missile.markDamage', op: 'add', value: 10 * r }] }), ['missile.mark']),
  upgrade('terminal-guidance', SEEKER, 'seeker', 'Terminal Guidance', 'lock', 5,
    (r) => ({ text: `Crit chance +${10 * r}% on marked enemies`, mods: [{ stat: 'missile.markCrit', op: 'add', value: 10 * r }] }), ['missile.terminal']),
  // Today's Long Pursuit was a node of s:missile (range and re-target reach); on the Seeker it carries the fly-ons.
  upgrade('long-pursuit', SEEKER, 'seeker', 'Long Pursuit', 'homing', 5.5, (r) => ({
    text: `Kills fly on ${r} more time${r > 1 ? 's' : ''}; range +${5 * r}%`,
    mods: [{ stat: 'missile.hunts', op: 'add', value: r }, { stat: 'range', op: 'pct', value: 5 * r }],
  })),
];

/* =====================================================================================================
 * Secondary tree s:missile: the gateway only. As a second weapon the Missile adds "Homing": Pursuit.
 *
 * Kept for the pairings that read them (this round keeps every stat and mechanic of the secondary; the lead removes
 * what nobody reads when all five conversions are in): missile.redirects and missile.seekReach (the Gunner's, the
 * Cannon's, the Arc's pairings with the Missile), missile.overkillPass, and the mechanics Second Wind, Overkill
 * Guard, Tracking Mark, Relentless Pursuit and Lethal Tracking, which no node of this file grants any more.
 * ===================================================================================================== */

const SECONDARY_STATS: StatDef[] = [
  { id: 'missile.redirects', label: 'Re-targets', base: 1, integer: true, min: 0, conditional: true },
  { id: 'missile.seekReach', label: 'Re-target reach', digits: 1, base: 8, max: 24, conditional: true },
  { id: 'missile.redirectBonus', label: 'Re-targeted damage', unit: '%', base: 0, conditional: true },
  // Attacks that land at once (Railgun lines, Arc bolts, Beam ticks) re-target at the moment of the kill: the damage
  // beyond the kill goes on to a new enemy. This share of it; Overkill Guard raises it to 100.
  { id: 'missile.overkillPass', label: 'Damage beyond a kill passed on', unit: '%', base: 50, min: 0, max: 100, conditional: true },
  { id: 'missile.tagDamage', label: 'Mark: damage taken', unit: '%', base: 0, conditional: true },
  { id: 'missile.tagTime', label: 'Mark duration', unit: 's', digits: 1, base: 4, conditional: true },
  { id: 'missile.carryOn', label: 'Fly-ons after a kill', base: 0, integer: true, min: 0, conditional: true },
  { id: 'missile.carryDamage', label: 'Fly-on damage', unit: '%', base: 60, conditional: true },
  { id: 'missile.tagCrit', label: 'Crit chance on marked', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  { id: 'missile.tagCritMult', label: 'Crit damage on marked', unit: 'x', digits: 1, base: 0, conditional: true },
];

const SECONDARY_MECHANICS: MechanicDef[] = [
  {
    id: 'missile.redirect', name: 'Pursuit',
    text: 'When its target dies before the attack lands, the attack turns to a new enemy within {missile.seekReach}, up to {missile.redirects} times. Nothing is wasted on empty ground. An attack that lands at once (a Railgun\'s line, an Arc\'s bolt, a Beam\'s tick) re-targets at the moment it kills: {missile.overkillPass} of the damage beyond the kill goes on to a new enemy within {missile.seekReach}, up to {missile.redirects} times.',
    stats: ['missile.redirects', 'missile.seekReach', 'missile.overkillPass'],
  },
  {
    id: 'missile.secondWind', name: 'Second Wind',
    text: 'An attack that has turned to a new target, or damage passed on beyond a kill, deals +{missile.redirectBonus} damage.',
    stats: ['missile.redirectBonus'],
  },
  {
    id: 'missile.overkillGuard', name: 'Overkill Guard',
    text: 'An attack aimed at an enemy that the attacks already on their way will kill turns to another enemy. Attacks that land at once pass on {missile.overkillPass} of the damage beyond a kill.',
    stats: ['missile.overkillPass'],
  },
  {
    id: 'missile.tag', name: 'Tracking Mark',
    text: 'Hits mark the enemy for {missile.tagTime}. Marked enemies take +{missile.tagDamage} damage from this tower.',
    stats: ['missile.tagDamage', 'missile.tagTime'],
  },
  {
    id: 'missile.relentless', name: 'Relentless Pursuit',
    text: 'An attack that kills its target flies on to the next enemy within {missile.seekReach} with {missile.carryDamage} of its damage, up to {missile.carryOn} times.',
    stats: ['missile.carryOn', 'missile.carryDamage', 'missile.seekReach'],
  },
  {
    id: 'missile.lethalTracking', name: 'Lethal Tracking',
    text: 'Attacks on a marked enemy find its weak spots: +{missile.tagCrit} crit chance and +{missile.tagCritMult} crit damage.',
    stats: ['missile.tagCrit', 'missile.tagCritMult'],
  },
];

const SECONDARY: NodeDef[] = [
  {
    id: 's:missile/gateway', kind: 'gateway', name: 'Missile Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Homing: an attack whose target dies turns to a new enemy within 8' }],
    cost: [2], requires: [{ level: RULES.gateway.level }], grants: ['missile.redirect'],
  },
];

/* =====================================================================================================
 * The weapon
 * ===================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'missile',
  name: 'Missile Launcher',
  noun: 'Missiles',
  line: 'Slow salvos of guided missiles that never miss, from far away. They grow into a crowd-filling Swarm Launcher, an armour-cracking Cruise Missile or a boss-hunting Seeker Battery.',
  delivery: 'homing',
  // COMBAT 2.1: 340 a missile, 0.5 salvos a second of 2, 5 tiles, 3.5 tiles a second, a blast of 0.6 tile at 40%.
  base: { damage: 340, rate: 0.5, range: 20, crit: 5, critMult: 2, 'missile.speed': 14, 'missile.blast': 2.4, 'missile.splash': 40 },
  // ENEMIES_BUILD.md "The six guns" and the lead's decision: 0.5 to 0.8 salvos a second, whatever is bought.
  band: { min: 0.5, max: 0.8 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', times: ['missile.salvo'], note: 'Missile damage x missiles per salvo x salvos a second on one target. Blasts, pod missiles, ripples and fly-ons are shown apart.' },
  primary: PRIMARY,
  secondary: {
    adds: 'Homing',
    signature: 'Shots steer onto their target and pick a new one when it dies.',
    paths: [],
    stats: SECONDARY_STATS,
    mechanics: SECONDARY_MECHANICS,
    nodes: SECONDARY,
  },
};

/* =====================================================================================================
 * Pairings with the Missile Launcher as PRIMARY: x:missile+<s>/lane (5 steps), two synergies (level 20, 3 points,
 * one exclusive group) and a bar of 5 steps for each. Kept of round 2's two or three keystones: one for crowds and
 * one for a single big enemy where the pairing has both.
 * They read these stats of the other weapons' secondary trees (their owners keep them): gunner.windUp,
 * gunner.windTime, gunner.windHold; cannon.payload, cannon.radius, cannon.concussion; railgun.passes,
 * railgun.passLoss; arc.chargePerHit, arc.jumps, arc.jumpRange, arc.jumpShare; beam.lockTime, beam.lockPower.
 * ===================================================================================================== */

/** The pairing's lane: 5 steps of 1 point that strengthen what the gateway added. */
const pairLane = (pair: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `x:${pair}/lane`, kind: 'hybrid', role: 'lane', name, glyph, col: 2.5, row: 1, ranks: ranks(5, paid(step)), cost: ones(5),
});
/** A synergy: level 20, 3 points, one of the pairing's exclusive group. */
const synergy = (pair: string, slug: string, name: string, glyph: NodeDef['glyph'], col: number, best: string, rank: RankDef, grants: string[], tradeoff: string, revokes?: string[]): NodeDef => ({
  id: `x:${pair}/${slug}`, kind: 'hybridKeystone', name, glyph, col, row: 2, ranks: [rank], cost: [3],
  requires: [{ level: SYNERGY_LEVEL }], exclusive: `x:${pair}/keystone`, best, tradeoff,
  ...(grants.length ? { grants } : {}), ...(revokes ? { revokes } : {}),
});
/** A synergy's bar: 5 steps of 1 point, open once the synergy is owned. */
const bar = (syn: NodeDef, slug: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `${syn.id.slice(0, syn.id.indexOf('/'))}/${slug}`, kind: 'hybrid', role: 'bar', name, glyph, col: syn.col, row: 3,
  ranks: ranks(5, paid(step)), cost: ones(5), requires: [{ node: syn.id }],
});

/* ---------- missile+gunner: Rapid Missiles (Gunner mastery's wind-up: gunner.windUp, windTime, windHold) ----------
 * The Gunner on a slow gun adds salvos, not a faster stream (ENEMIES_BUILD.md "The six guns"): every salvo carries
 * twice the missiles at half the damage each, then the launcher's normal pause; the wind-up makes the missiles grow
 * (it was fire rate, +40% at full wind-up: the same worth, rate x damage). Missile Hail was fire rate x1.8 with
 * missiles x0.65: now salvos x1.5 with missiles x0.78 (1.8 x 0.65 = 1.5 x 0.78). Reload Surge's fire rate -10% is
 * now damage -10%. */
const HAIL = synergy('missile+gunner', 'missile-hail', 'Missile Hail', 'rate', 1.5, 'One big enemy', {
  text: 'A hail of lighter missiles: salvos +50% missiles, wind-up +20%; blast radius -30%',
  mods: [
    { stat: 'missile.salvo', op: 'pct', value: 50 }, { stat: 'damage', op: 'mul', value: 0.78 },
    { stat: 'gunner.windUp', op: 'add', value: 20 }, { stat: 'missile.blast', op: 'mul', value: 0.7 },
  ],
}, [], 'Damage per missile -22%');
const SURGE = synergy('missile+gunner', 'reload-surge', 'Reload Surge', 'overload', 3.5, 'Crowds', {
  text: 'Every kill loads a missile, up to 3; the next launch fires them all at once',
  mods: [{ stat: 'damage', op: 'mul', value: 0.9 }],
}, ['missile+gunner.surge'], 'Damage -10%');

const MISSILE_GUNNER: PairDef = {
  id: 'missile+gunner', primary: 'missile', secondary: 'gunner',
  name: 'Rapid Missiles',
  text: 'The launcher fires bigger salvos, and its missiles grow the longer it keeps firing.',
  role: 'More missiles at once, harder in long fights; slow to start each wave.',
  bullets: [],
  gateway: {
    text: 'Twice the missiles a salvo at 50%; they grow +40% over 4 s of fire, kept through 1.5 s pauses',
    mods: [
      { stat: 'missile.salvo', op: 'mul', value: 2 }, { stat: 'damage', op: 'mul', value: 0.5 },
      { stat: 'gunner.windUp', op: 'add', value: 15 }, { stat: 'gunner.windHold', op: 'add', value: 0.5 },
    ],
    grants: ['missile+gunner.rapid'],
  },
  stats: [
    { id: 'missile+gunner.surge', label: 'Missiles loaded at most', base: 3, integer: true, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+gunner.rapid', name: 'Rapid Missiles',
      text: 'Every salvo carries {missile.salvo} missiles, then the launcher\'s normal pause. While the launcher keeps firing, its missiles grow over {gunner.windTime} by up to +{gunner.windUp}; a pause longer than {gunner.windHold} resets it.',
      stats: ['missile.salvo', 'gunner.windUp', 'gunner.windTime', 'gunner.windHold'],
    },
    {
      id: 'missile+gunner.surge', name: 'Reload Surge',
      text: 'Every kill by this tower loads one missile, up to {missile+gunner.surge}: its next launch fires all the loaded missiles with it at once, with no reload.',
      stats: ['missile+gunner.surge'],
    },
  ],
  nodes: [
    pairLane('missile+gunner', 'Rapid Missiles', 'reload', (r) => ({ text: `Missile growth at full wind-up +${6 * r}%`, mods: [{ stat: 'gunner.windUp', op: 'add', value: 6 * r }] })),
    HAIL,
    SURGE,
    bar(HAIL, 'belt-feed', 'Belt Feed', 'rate', (r) => ({ text: `Time to full wind-up -${8 * r}%`, mods: [{ stat: 'gunner.windTime', op: 'pct', value: -8 * r }] })),
    bar(SURGE, 'loaded-racks', 'Loaded Racks', 'overload', (r) => ({ text: `Missiles loaded at most +${r}`, mods: [{ stat: 'missile+gunner.surge', op: 'add', value: r }] })),
  ],
};

/* ---------- missile+cannon: Explosive Missiles (Cannon mastery's explosion: cannon.payload, cannon.radius, cannon.concussion) ---------- */
const OVERHEAD = synergy('missile+cannon', 'overhead-detonation', 'Overhead Detonation', 'radius', 1.5, 'Crowds', {
  text: 'Missiles explode overhead: both blasts +80% wider, and all in them take full damage',
  mods: [{ stat: 'missile.blast', op: 'pct', value: 80 }, { stat: 'cannon.radius', op: 'pct', value: 80 }, { stat: 'damage', op: 'mul', value: 0.85 }],
}, ['missile+cannon.airburst'], 'Damage -15%');
const SHOCKWAVE = synergy('missile+cannon', 'shockwave-warhead', 'Shockwave Warhead', 'knockback', 3.5, 'Fast enemies', {
  text: 'The second explosion pushes enemies back 2 and stuns them 0.4 s longer',
  mods: [
    { stat: 'missile+cannon.push', op: 'add', value: 2 }, { stat: 'cannon.concussion', op: 'add', value: 0.4 },
    { stat: 'damage', op: 'mul', value: 0.85 },
  ],
}, ['missile+cannon.shockwave'], 'Damage -15%');

const MISSILE_CANNON: PairDef = {
  id: 'missile+cannon', primary: 'missile', secondary: 'cannon',
  name: 'Explosive Missiles',
  text: 'Every impact explodes twice, and the second explosion stuns enemies for a moment.',
  role: 'Crowd damage and control: two blasts per missile.',
  bullets: [],
  gateway: {
    text: 'Each impact explodes again 0.3 s later: 30% of the hit within 4, stunning for 0.2 s',
    mods: [{ stat: 'cannon.concussion', op: 'add', value: 0.2 }],
    grants: ['missile+cannon.double', 'cannon.concussion'],
  },
  stats: [
    { id: 'missile+cannon.delay', label: 'Second explosion after', unit: 's', digits: 1, base: 0.3, lowerIsBetter: true, conditional: true },
    { id: 'missile+cannon.push', label: 'Push-back', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+cannon.double', name: 'Double Detonation',
      text: 'Every impact sets off a second explosion {missile+cannon.delay} later: {cannon.payload} of the hit to every enemy within {cannon.radius}.',
      stats: ['missile+cannon.delay', 'cannon.payload', 'cannon.radius'],
    },
    {
      id: 'missile+cannon.airburst', name: 'Overhead Detonation',
      text: 'Missiles explode above the target: everyone in the missile\'s blast takes the same damage as the target (a missile with no blast spreads only its second explosion).',
      stats: [],
    },
    {
      id: 'missile+cannon.shockwave', name: 'Shockwave Warhead',
      text: 'The second explosion pushes enemies back {missile+cannon.push}, away from the exit.',
      stats: ['missile+cannon.push'],
    },
  ],
  nodes: [
    pairLane('missile+cannon', 'Explosive Missiles', 'blast', (r) => ({ text: `Second explosion +${8 * r}% of the hit`, mods: [{ stat: 'cannon.payload', op: 'add', value: 8 * r }] })),
    OVERHEAD,
    SHOCKWAVE,
    bar(OVERHEAD, 'wide-blast', 'Wide Blast', 'radius', (r) => ({ text: `Blast radius +${8 * r}%`, mods: [{ stat: 'missile.blast', op: 'pct', value: 8 * r }] })),
    bar(SHOCKWAVE, 'heavy-shockwave', 'Heavy Shockwave', 'knockback', (r) => ({ text: `Pushes enemies back +${r2(0.4 * r)}`, mods: [{ stat: 'missile+cannon.push', op: 'add', value: r2(0.4 * r) }] })),
  ],
};

/* ---------- missile+railgun: Piercing Missiles (Railgun mastery's pierce: railgun.passes, railgun.passLoss) ---------- */
// Unlike a slug, a missile does not go on in a straight line: after each enemy it pierces, it pursues a new one.
const ENDLESS = synergy('missile+railgun', 'endless-pursuit', 'Endless Pursuit', 'homing', 1.5, 'Crowds', {
  text: 'Missiles pierce 5 more enemies in turn and lose 10% less per enemy; the blast comes last',
  mods: [
    { stat: 'railgun.passes', op: 'add', value: 5 }, { stat: 'railgun.passLoss', op: 'add', value: -10 },
    { stat: 'damage', op: 'mul', value: 0.65 },
  ],
}, [], 'Damage -35%');
const RAIL = synergy('missile+railgun', 'rail-launch', 'Rail Launch', 'railgun', 3.5, 'Queues', {
  text: 'Missiles leave on rails at x3 speed and pierce all on the line to their target at half the loss',
  mods: [
    { stat: 'missile.speed', op: 'mul', value: 3 }, { stat: 'range', op: 'mul', value: 0.85 },
    { stat: 'railgun.passLoss', op: 'mul', value: 0.5 },
  ],
}, ['missile+railgun.railLaunch'], 'Range -15%; no pursuit past the target', ['missile+railgun.pursuit']);

const MISSILE_RAILGUN: PairDef = {
  id: 'missile+railgun', primary: 'missile', secondary: 'railgun',
  name: 'Piercing Missiles',
  text: 'A missile pierces its target and pursues the next one before it explodes.',
  role: 'Two or more enemies per missile; strong against queues of tough enemies.',
  bullets: [],
  gateway: {
    text: 'Missiles pierce their target, pursue a new enemy within 12 and explode there, losing 30%',
    grants: ['missile+railgun.pursuit'],
  },
  stats: [
    { id: 'missile+railgun.reach', label: 'Pursuit reach', digits: 1, base: 12, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+railgun.pursuit', name: 'Piercing Pursuit',
      text: 'A missile pierces up to {railgun.passes} enemies without exploding, each time pursuing a new enemy within {missile+railgun.reach}, and loses {railgun.passLoss} damage per enemy pierced. The last one gets the blast.',
      stats: ['railgun.passes', 'railgun.passLoss', 'missile+railgun.reach'],
    },
    {
      id: 'missile+railgun.railLaunch', name: 'Rail Launch',
      text: 'Missiles leave the tube on rails and pierce every enemy on the straight line to their target, losing {railgun.passLoss} damage per enemy pierced, then explode on it. They do not pursue past the target.',
      stats: ['railgun.passLoss'],
    },
  ],
  nodes: [
    pairLane('missile+railgun', 'Piercing Missiles', 'pierce', (r) => ({ text: `Missiles lose ${30 - 4 * r}% per enemy pierced`, mods: [{ stat: 'railgun.passLoss', op: 'add', value: -4 * r }] })),
    ENDLESS,
    RAIL,
    bar(ENDLESS, 'hardened-nose', 'Hardened Nose', 'armor', (r) => ({ text: `Damage lost per enemy pierced -${2 * r}%`, mods: [{ stat: 'railgun.passLoss', op: 'add', value: -2 * r }] })),
    bar(RAIL, 'long-rails', 'Long Rails', 'range', (r) => ({ text: `Range +${3 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 3 * r }] })),
  ],
};

/* ---------- missile+arc: Charged Missiles (Arc mastery's jumps and charge: arc.jumps, arc.jumpRange, arc.jumpShare, arc.chargePerHit) ---------- */
const THUNDERHEAD = synergy('missile+arc', 'thunderhead', 'Thunderhead', 'shock', 1.5, 'Crowds', {
  text: 'Flying storms: a spark every 0.2 s, sparks jump 2 more times; missiles 40% slower',
  mods: [
    { stat: 'missile+arc.sparkEvery', op: 'mul', value: 0.4 }, { stat: 'arc.jumps', op: 'add', value: 2 },
    { stat: 'missile.speed', op: 'mul', value: 0.6 }, { stat: 'damage', op: 'mul', value: 0.7 },
  ],
}, [], 'Damage -30%');
const RELAY = synergy('missile+arc', 'relay-warhead', 'Relay Warhead', 'chain', 3.5, 'Tight groups', {
  text: 'No sparks in flight: each impact sends lightning on to 5 enemies within 8, 70% each',
}, ['missile+arc.relay'], 'No sparks in flight', ['missile+arc.storm']);

const MISSILE_ARC: PairDef = {
  id: 'missile+arc', primary: 'missile', secondary: 'arc',
  name: 'Charged Missiles',
  text: 'Missiles throw sparks of chain lightning at the enemies they fly past.',
  role: 'Hurts the crowd along the missile\'s path.',
  bullets: [],
  gateway: {
    // arc.charge x3 (set when a launcher hit about 3 times a second). Kept at the guns of 12 December: a missile
    // now hits about once a second with 2.3 times the damage, and a discharge is a share of the damage, so charge
    // per hit x3 keeps the discharges' worth in step with the launcher's own (rate x damage).
    text: 'In flight, a spark every 0.5 s for 20% of the damage; every hit adds 30 charge',
    mods: [{ stat: 'arc.chargePerHit', op: 'mul', value: 3 }],
    grants: ['missile+arc.storm', 'arc.charge'],
  },
  stats: [
    { id: 'missile+arc.sparkEvery', label: 'Spark every', unit: 's', digits: 2, base: 0.5, lowerIsBetter: true, min: 0.1, conditional: true },
    { id: 'missile+arc.sparkDamage', label: 'Spark damage', unit: '%', base: 20, conditional: true },
    { id: 'missile+arc.relayJumps', label: 'Relay jumps', base: 5, integer: true, min: 0, conditional: true },
    { id: 'missile+arc.relayDamage', label: 'Relay damage', unit: '%', base: 70, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+arc.storm', name: 'Storm Carrier',
      text: 'Every {missile+arc.sparkEvery} in flight a missile throws a spark at the nearest enemy within {arc.jumpRange} for {missile+arc.sparkDamage} of its damage; the spark jumps {arc.jumps} times, each jump with {arc.jumpShare} of the spark.',
      stats: ['missile+arc.sparkEvery', 'missile+arc.sparkDamage', 'arc.jumps', 'arc.jumpRange', 'arc.jumpShare'],
    },
    {
      id: 'missile+arc.relay', name: 'Relay Warhead',
      text: 'No sparks in flight: on impact lightning jumps from the target to up to {missile+arc.relayJumps} enemies within {arc.jumpRange}, each jump dealing {missile+arc.relayDamage} of the missile\'s damage. The blast stays.',
      stats: ['missile+arc.relayJumps', 'missile+arc.relayDamage', 'arc.jumpRange'],
    },
  ],
  nodes: [
    pairLane('missile+arc', 'Charged Missiles', 'charge', (r) => ({ text: `Spark damage +${5 * r}%`, mods: [{ stat: 'missile+arc.sparkDamage', op: 'add', value: 5 * r }] })),
    THUNDERHEAD,
    RELAY,
    bar(THUNDERHEAD, 'static-charge', 'Quick Sparks', 'shock', (r) => ({ text: `Time between sparks -${6 * r}%`, mods: [{ stat: 'missile+arc.sparkEvery', op: 'pct', value: -6 * r }] })),
    bar(RELAY, 'relay-power', 'Relay Power', 'chain', (r) => ({ text: `Relay damage +${8 * r}%`, mods: [{ stat: 'missile+arc.relayDamage', op: 'add', value: 8 * r }] })),
  ],
};

/* ---------- missile+beam: Lock-on Missiles (Beam mastery's Lock: beam.lockTime, beam.lockPower) ---------- */
const ORBITAL = synergy('missile+beam', 'orbital-strike', 'Orbital Strike', 'star', 1.5, 'Crowds', {
  text: 'Every 4th impact calls a beam down: 150% damage a second within 4, for 2 s',
  mods: [{ stat: 'damage', op: 'mul', value: 0.8 }],
}, ['missile+beam.orbitalStrike'], 'Damage -20%');
const THERMAL = synergy('missile+beam', 'thermal-execution', 'Thermal Execution', 'burn', 3.5, 'One big enemy', {
  text: 'Missiles stick and burn 50% a second for 3 s, each burning away 10% armour, up to 50%',
  mods: [{ stat: 'damage', op: 'mul', value: 0.6 }],
}, ['missile+beam.thermalExecution'], 'No blast; impact damage -40%', ['missile.warhead']);

const MISSILE_BEAM: PairDef = {
  id: 'missile+beam', primary: 'missile', secondary: 'beam',
  name: 'Lock-on Missiles',
  text: 'The longer the launcher stays on one enemy, the harder every missile hits it.',
  role: 'Burns down one tough enemy at a time; a new target empties the Lock.',
  bullets: [],
  gateway: {
    text: 'Staying on one target fills Lock in 4 s; at full Lock missiles deal +35% damage to it',
    grants: ['missile+beam.lens'],
  },
  stats: [
    { id: 'missile+beam.lockDamage', label: 'Missile damage at full Lock', unit: '%', base: 35, conditional: true },
    { id: 'missile+beam.burn', label: 'Burn per second', unit: '%', base: 50, conditional: true },
    { id: 'missile+beam.burnTime', label: 'Burn duration', unit: 's', digits: 1, base: 3, conditional: true },
    { id: 'missile+beam.armorBurn', label: 'Armour burnt per missile', unit: '%', base: 10, conditional: true },
    { id: 'missile+beam.armorBurnMax', label: 'Armour burnt at most', unit: '%', base: 50, max: 100, conditional: true },
    { id: 'missile+beam.strikeEvery', label: 'Strike every Nth impact', base: 4, lowerIsBetter: true, integer: true, min: 2, conditional: true },
    { id: 'missile+beam.strikeDamage', label: 'Strike damage per second', unit: '%', base: 150, conditional: true },
    { id: 'missile+beam.strikeTime', label: 'Strike duration', unit: 's', digits: 1, base: 2, conditional: true },
    { id: 'missile+beam.strikeRadius', label: 'Strike radius', digits: 1, base: 4, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+beam.lens', name: 'Lock-on Missiles',
      text: 'At full Lock, missiles deal +{missile+beam.lockDamage} damage to the locked target, times the Lock strength ({beam.lockPower}).',
      stats: ['missile+beam.lockDamage', 'beam.lockPower'],
    },
    {
      id: 'missile+beam.thermalExecution', name: 'Thermal Execution',
      text: 'Missiles attach instead of exploding and burn for {missile+beam.burn} of their damage per second for {missile+beam.burnTime}. Each attached missile burns away {missile+beam.armorBurn} of the armour, up to {missile+beam.armorBurnMax}.',
      stats: ['missile+beam.burn', 'missile+beam.burnTime', 'missile+beam.armorBurn', 'missile+beam.armorBurnMax'],
    },
    {
      id: 'missile+beam.orbitalStrike', name: 'Orbital Strike',
      text: 'Every {missile+beam.strikeEvery}th impact calls a beam down on the impact point: it stands {missile+beam.strikeTime} and deals {missile+beam.strikeDamage} of the missile damage per second to every enemy within {missile+beam.strikeRadius}.',
      stats: ['missile+beam.strikeEvery', 'missile+beam.strikeDamage', 'missile+beam.strikeTime', 'missile+beam.strikeRadius'],
    },
  ],
  nodes: [
    pairLane('missile+beam', 'Lock-on Missiles', 'lock', (r) => ({ text: `Missile damage at full Lock +${8 * r}%`, mods: [{ stat: 'missile+beam.lockDamage', op: 'add', value: 8 * r }] })),
    ORBITAL,
    THERMAL,
    bar(ORBITAL, 'strike-power', 'Strike Power', 'star', (r) => ({ text: `Strike damage +${20 * r}% a second`, mods: [{ stat: 'missile+beam.strikeDamage', op: 'add', value: 20 * r }] })),
    bar(THERMAL, 'hotter-burn', 'Hotter Burn', 'burn', (r) => ({ text: `Burn +${8 * r}% of the damage a second`, mods: [{ stat: 'missile+beam.burn', op: 'add', value: 8 * r }] })),
  ],
};


/* ---------- missile+plasma: Plasma Missiles (Plasma mastery's lent field: plasma.lendShare, lendTime, lendShield) ----------
 * Every missile leaves a plasma field where it strikes, as wide as its blast (mechanics/plasma/shared.ts lendField:
 * x2.5 against shields, the stacking rule). Numbers of the gateway, the lane and the two synergies are the
 * proposal's (PLASMA_PREVIEW.md section 4). DERIVED, not measured (named without a number; nobody tunes them):
 * - the synergies' tradeoffs: Plasma Carpet "Damage -20%" as Orbital Strike (the launcher's other crowd synergy that
 *   leaves lasting damage on the ground); Disruptor Warhead "Damage -15%" as Overhead Detonation and Shockwave
 *   Warhead (the launcher's smallest damage cost: its +25% counts only on Disrupted enemies);
 * - the bars: Carpet Heat +4 points of field a step (two thirds of the lane's +6); Open Wounds +5 points of damage to
 *   Disrupted enemies a step (+25% at full, the synergy's own figure again);
 * - Plasma Carpet's joining: a missile of the same salvo that strikes within {missile+plasma.carpetReach} of the
 *   strip's end stretches the strip to it (6, a tile and a half, about the spread of one salvo's impacts on a group: the
 *   proposal says only that a salvo's fields join). */
const PLASMA_CARPET = synergy('missile+plasma', 'plasma-carpet', 'Plasma Carpet', 'trail', 1.5, 'Crowds', {
  text: 'A salvo\'s fields join into one strip along the lane that lies 2 s',
  mods: [{ stat: 'damage', op: 'mul', value: 0.8 }],
}, ['missile+plasma.carpet'], 'Damage -20%');
const DISRUPTOR_WARHEAD = synergy('missile+plasma', 'disruptor-warhead', 'Disruptor Warhead', 'shield', 3.5, 'One big enemy', {
  text: 'A shield a missile breaks stays down 3 s, and a Disrupted enemy takes +25% from this tower',
  mods: [
    { stat: 'missile+plasma.disrupt', op: 'add', value: 3 },
    { stat: 'missile+plasma.disruptedDamage', op: 'add', value: 25 },
    { stat: 'damage', op: 'mul', value: 0.85 },
  ],
}, ['missile+plasma.disruptor'], 'Damage -15%');

const PLASMA_MISSILES: PairDef = {
  id: 'missile+plasma', primary: 'missile', secondary: 'plasma',
  name: 'Plasma Missiles',
  text: 'Every missile leaves a field of plasma where it strikes.',
  role: 'Lasting damage where the missiles strike; hurts shields hardest.',
  bullets: [],
  gateway: {
    text: 'Each impact leaves a field as wide as its blast for 1.5 s: 30% of the missile a second',
    grants: ['missile+plasma.impact'],
  },
  stats: [
    { id: 'missile+plasma.carpetTime', label: 'Plasma strip duration', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'missile+plasma.carpetReach', label: 'Plasma strip joins within', digits: 1, base: 6, min: 0, conditional: true },
    { id: 'missile+plasma.disrupt', label: 'Shield kept down by a missile', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'missile+plasma.disruptedDamage', label: 'Damage to Disrupted enemies', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+plasma.impact', name: 'Plasma Missiles',
      text: 'Every missile leaves a plasma field where it strikes, as wide as its blast ({missile.blast}; {plasma.lendRadius} for a missile with no blast), for {plasma.lendTime}: every enemy in it takes {plasma.lendShare} of the missile a second, {plasma.lendShield} against shields.',
      stats: ['missile.blast', 'plasma.lendRadius', 'plasma.lendTime', 'plasma.lendShare', 'plasma.lendShield'],
    },
    {
      id: 'missile+plasma.carpet', name: 'Plasma Carpet',
      text: 'The missiles of one salvo lay one strip of plasma instead of separate fields: each missile that strikes within {missile+plasma.carpetReach} of the strip\'s end stretches it to where it struck, and the strip lies {missile+plasma.carpetTime} from the last of them.',
      stats: ['missile+plasma.carpetReach', 'missile+plasma.carpetTime'],
    },
    {
      id: 'missile+plasma.disruptor', name: 'Disruptor Warhead',
      text: 'A shield a missile breaks cannot regrow for {missile+plasma.disrupt}: the enemy stays Disrupted, whoever hits it next. A Disrupted enemy, whoever disrupted it, takes +{missile+plasma.disruptedDamage} damage from this tower.',
      stats: ['missile+plasma.disrupt', 'missile+plasma.disruptedDamage'],
    },
  ],
  nodes: [
    pairLane('missile+plasma', 'Plasma Missiles', 'radius', (r) => ({ text: `Impact field +${6 * r}% a second`, mods: [{ stat: 'plasma.lendShare', op: 'add', value: 6 * r }] })),
    PLASMA_CARPET,
    DISRUPTOR_WARHEAD,
    bar(PLASMA_CARPET, 'carpet-heat', 'Carpet Heat', 'trail', (r) => ({ text: `Plasma strip +${4 * r}% a second`, mods: [{ stat: 'plasma.lendShare', op: 'add', value: 4 * r }] })),
    bar(DISRUPTOR_WARHEAD, 'open-wounds', 'Open Wounds', 'shield', (r) => ({ text: `Disrupted enemies take +${5 * r}%`, mods: [{ stat: 'missile+plasma.disruptedDamage', op: 'add', value: 5 * r }] })),
  ],
};

export const PAIRS: PairDef[] = [MISSILE_GUNNER, MISSILE_CANNON, MISSILE_RAILGUN, MISSILE_ARC, MISSILE_BEAM, PLASMA_MISSILES];
