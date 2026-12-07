// Missile Launcher: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Owner: the Missile Launcher's designer. Rules: src/rpg/data/README.md.
//
// The weapon: guided explosive missiles that follow their target, cannot miss and explode on impact.
// Direct DPS on one target sits a little under the Gunner (150 x 3/s = 450 against 480); the missile pays for its
// blast and for never missing.
//
// Three paths, three tactical identities (round 2: each keystone is best at one thing the profile shows):
// - Swarm (Swarm Launcher): many small missiles over many enemies. Fire rate, pod missiles, ripples, Barrage.
//   Best at crowds (the profile's crowd column at levels 20 and 40); armour is taken off each of its many hits.
// - Warhead (Cruise Missile): one big, slow warhead for far, tough targets. Damage, blast, range, armour piercing,
//   damage that grows with flight distance. Best at range (the longest reach of the three); slowest against a
//   stream of fast enemies.
// - Guidance (Seeker Battery): smart missiles that pick, mark and never lose targets. Crits, re-targeting, marks,
//   no overkill. Best at bosses and armour (direct DPS x12 on one target); slower fire and no blast, so the least
//   against a crowd.
//
// As a secondary mastery the Missile lends HOMING AND PURSUIT: attacks steer, re-target when their target dies,
// follow it, and are never wasted.
//
// Caps the model or the fight needs (said here as the README asks):
// - Fire rate: Swarm Launcher (x3.5) with Missile Hail (x1.8), Barrage and a full Belt Feed reaches about 40/s; the s:gunner
//   tree can push it past. Cap fire rate at 40/s.
// - missile.splash (blast damage to others) could reach 110% with Blast Charge and Superheated Warheads: capped at
//   100% in its StatDef (Overhead Detonation sets it to the target's damage anyway).
// - Stuns (cannon.concussion via Double Detonation) on a fast Swarm with Bursting Pods could hold a crowd forever:
//   the fight should not stun the same enemy again within 1 s of a stun ending.
// - Re-targets, hunts, pierces, jumps and chain reactions are counts with small bases; the fight should still keep a
//   hard limit of 10 targets per missile.
import type { NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { RULES } from '../rules';

const P = 'p:missile';
const S = 's:missile';
const KEY_LEVEL = { level: RULES.keystoneLevel };
const HYBRID_KEY_LEVEL = { level: RULES.hybridKeystoneLevel };

/** n ranks from a function of the rank (1-based). */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));

/* ======================================================================================================== */
/* The weapon                                                                                                */
/* ======================================================================================================== */

const STATS: StatDef[] = [
  { id: 'missile.speed', label: 'Missile speed' },
  // Blast radius is in range units, like range (4 per tile).
  { id: 'missile.blast', label: 'Blast radius', digits: 1, conditional: true },
  { id: 'missile.splash', label: 'Blast damage to others', unit: '%', min: 0, max: 100, conditional: true },
  // Swarm
  { id: 'missile.pods', label: 'Pod missiles per launch', base: 0, integer: true, min: 0, conditional: true },
  { id: 'missile.podDamage', label: 'Pod missile damage', unit: '%', base: 30, conditional: true },
  { id: 'missile.spreadTargets', label: 'Spread over enemies', base: 3, integer: true, min: 1, conditional: true },
  { id: 'missile.barrageRate', label: 'Fire rate with a crowd in range', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'missile.rippleEvery', label: 'Ripple every Nth launch', base: 6, lowerIsBetter: true, integer: true, min: 2, conditional: true },
  { id: 'missile.rippleCount', label: 'Ripple missiles', base: 4, integer: true, min: 0, conditional: true },
  { id: 'missile.rippleDamage', label: 'Ripple missile damage', unit: '%', base: 50, conditional: true },
  // Warhead
  { id: 'missile.flightBonus', label: 'Damage at full range', unit: '%', base: 0, conditional: true },
  { id: 'missile.armorPierce', label: 'Armour ignored', unit: '%', base: 0, min: 0, max: 100 },
  { id: 'missile.armorBonus', label: 'Damage to armoured enemies', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'missile.slow', label: 'Blast slow', unit: '%', base: 0, min: 0, max: 60, conditional: true },
  { id: 'missile.slowTime', label: 'Blast slow duration', unit: 's', digits: 1, base: 1, conditional: true },
  // Guidance
  { id: 'missile.retargets', label: 'Re-targets', base: 0, integer: true, min: 0, conditional: true },
  { id: 'missile.threatDamage', label: 'Damage to elites, champions, bosses', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'missile.markDamage', label: 'Mark: damage taken', unit: '%', base: 0, conditional: true },
  { id: 'missile.markTime', label: 'Mark duration', unit: 's', digits: 1, base: 4, conditional: true },
  { id: 'missile.markCrit', label: 'Crit chance on marked', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'missile.hunts', label: 'Fly-ons after a kill', base: 0, integer: true, min: 0, conditional: true },
];

const MECHANICS = [
  {
    id: 'missile.homing', name: 'Homing Missiles',
    text: 'Missiles steer toward their target and cannot miss.',
    stats: ['missile.speed'],
  },
  {
    // Keystones that remove the blast revoke this mechanic (Seeker Battery, Thermal Execution).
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
    text: 'While at least {missile.spreadTargets} enemies are in range (enough to spread over), fire rate +{missile.barrageRate}.',
    stats: ['missile.barrageRate', 'missile.spreadTargets'],
  },
  {
    id: 'missile.ripple', name: 'Ripple Fire',
    text: 'Every {missile.rippleEvery}th launch fires {missile.rippleCount} extra missiles at once, each dealing {missile.rippleDamage} damage, spread over enemies in range.',
    stats: ['missile.rippleEvery', 'missile.rippleCount', 'missile.rippleDamage'],
  },
  {
    id: 'missile.swarm', name: 'Swarm Launcher',
    text: 'Fires swarms of small missiles: many launches with little damage each, spread over up to {missile.spreadTargets} enemies.',
    stats: ['missile.spreadTargets'],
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
    id: 'missile.retarget', name: 'Pursuit Logic',
    text: 'If its target dies before impact, a missile turns to the nearest enemy within range instead of exploding on empty ground, up to {missile.retargets} times.',
    stats: ['missile.retargets'],
  },
  {
    id: 'missile.threatSort', name: 'Threat Sorting',
    text: 'Aims at the enemy nearest the exit first and counts missiles already in flight: no enemy gets more missiles than it needs to die. Missiles deal +{missile.threatDamage} damage to elites, champions and bosses.',
    stats: ['missile.threatDamage'],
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

/* ---------- the primary tree p:missile (63 points) ---------- */

const ROOT = `${P}/root`;

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'attribute', name: 'Missile Launcher', glyph: 'missile', col: 2.5, row: 0,
    ranks: [{ text: 'Guided missiles: they follow their target, cannot miss and explode on impact' }],
    cost: [1], grants: ['missile.homing', 'missile.warhead'],
  },

  // ---- Swarm: many small missiles over many targets (15 points) ----
  {
    id: `${P}/rapid-racks`, kind: 'attribute', name: 'Rapid Racks', glyph: 'reload', path: 'swarm', col: 0, row: 1,
    ranks: ranks(3, (r) => ({ text: `Fire rate +${12 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 12 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: `${P}/pod-missiles`, kind: 'mechanic', name: 'Pod Missiles', glyph: 'multi', path: 'swarm', col: 1, row: 1,
    ranks: [
      { text: 'Each launch also fires 1 pod missile at another enemy in range, for 30% of the damage', mods: [{ stat: 'missile.pods', op: 'add', value: 1 }] },
      { text: 'Each launch also fires 2 pod missiles at other enemies in range, for 30% of the damage each', mods: [{ stat: 'missile.pods', op: 'add', value: 2 }] },
    ],
    cost: [1, 2], requires: [{ node: ROOT }], grants: ['missile.pods'],
  },
  {
    id: `${P}/spread-fire`, kind: 'mechanic', name: 'Spread Fire', glyph: 'split', path: 'swarm', col: 0, row: 2,
    ranks: [{
      text: 'Missiles in a row go to different enemies, up to 3, instead of piling onto one (with one enemy in range, all go to it). While it has that many enemies in range, fire rate +20%',
      mods: [{ stat: 'missile.barrageRate', op: 'add', value: 20 }],
    }],
    cost: [1], requires: [{ node: `${P}/rapid-racks` }], grants: ['missile.spread', 'missile.barrage'],
  },
  {
    id: `${P}/pod-racks`, kind: 'attribute', name: 'Pod Racks', glyph: 'ammo', path: 'swarm', col: 1, row: 3,
    ranks: ranks(3, (r) => ({ text: `Pod missile damage +${10 * r} points (${30 + 10 * r}% of the damage)`, mods: [{ stat: 'missile.podDamage', op: 'add', value: 10 * r }] })),
    cost: [1, 1, 1], requires: [{ node: `${P}/pod-missiles` }],
  },
  {
    id: `${P}/ripple-fire`, kind: 'mechanic', name: 'Ripple Fire', glyph: 'multi', path: 'swarm', col: 0, row: 4,
    ranks: [{ text: 'Every 6th launch fires 4 extra missiles at once, 50% damage each, spread over enemies in range' }],
    cost: [2], requires: [{ node: `${P}/spread-fire` }], grants: ['missile.ripple'],
  },
  {
    id: `${P}/deep-magazines`, kind: 'attribute', name: 'Deep Magazines', glyph: 'rate', path: 'swarm', col: 1, row: 5,
    ranks: ranks(3, (r) => ({ text: `Fire rate +${8 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 8 * r }] })),
    cost: [1, 1, 1], requires: [{ node: `${P}/pod-racks` }],
  },

  // ---- Warhead: one big slow warhead for far, tough targets (18 points) ----
  {
    id: `${P}/heavy-warhead`, kind: 'attribute', name: 'Heavy Warhead', glyph: 'damage', path: 'cruise', col: 2, row: 1,
    ranks: ranks(3, (r) => ({ text: `Damage +${12 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 12 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: `${P}/blast-charge`, kind: 'attribute', name: 'Blast Charge', glyph: 'radius', path: 'cruise', col: 3, row: 1,
    ranks: ranks(3, (r) => ({
      text: `Damage +${4 * r}%, blast radius +${15 * r}%, blast damage to others +${10 * r} points`,
      mods: [{ stat: 'damage', op: 'pct', value: 4 * r }, { stat: 'missile.blast', op: 'pct', value: 15 * r }, { stat: 'missile.splash', op: 'add', value: 10 * r }],
    })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: `${P}/long-flight`, kind: 'mechanic', name: 'Long Flight', glyph: 'speed', path: 'cruise', col: 2, row: 2,
    ranks: [
      { text: 'Missiles gain damage as they fly: up to +20% on a target at the edge of range', mods: [{ stat: 'missile.flightBonus', op: 'add', value: 20 }] },
      { text: 'Missiles gain damage as they fly: up to +40% on a target at the edge of range', mods: [{ stat: 'missile.flightBonus', op: 'add', value: 40 }] },
    ],
    cost: [1, 2], requires: [{ node: `${P}/heavy-warhead` }], grants: ['missile.longFlight'],
  },
  {
    id: `${P}/extended-fuel`, kind: 'attribute', name: 'Extended Fuel', glyph: 'range', path: 'cruise', col: 3, row: 3,
    ranks: ranks(3, (r) => ({ text: `Range +${8 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 8 * r }] })),
    cost: [1, 1, 1], requires: [{ node: `${P}/blast-charge` }],
  },
  {
    id: `${P}/penetrator`, kind: 'mechanic', name: 'Penetrator Tip', glyph: 'armor', path: 'cruise', col: 2, row: 4,
    ranks: [
      { text: 'Missiles and their blasts ignore 25% of armour; missiles deal +10% damage to an enemy that has armour', mods: [{ stat: 'missile.armorPierce', op: 'add', value: 25 }, { stat: 'missile.armorBonus', op: 'add', value: 10 }] },
      { text: 'Missiles and their blasts ignore 50% of armour; missiles deal +20% damage to an enemy that has armour', mods: [{ stat: 'missile.armorPierce', op: 'add', value: 50 }, { stat: 'missile.armorBonus', op: 'add', value: 20 }] },
    ],
    cost: [2, 2], requires: [{ node: `${P}/long-flight` }], grants: ['missile.penetrator'],
  },
  {
    id: `${P}/shock-blast`, kind: 'mechanic', name: 'Shock Blast', glyph: 'stagger', path: 'cruise', col: 3, row: 5,
    ranks: [{ text: 'The enemy a missile hits and every enemy caught in its blast are slowed by 25% for 1 s', mods: [{ stat: 'missile.slow', op: 'add', value: 25 }] }],
    cost: [2], requires: [{ node: `${P}/extended-fuel` }], grants: ['missile.shockBlast'],
  },

  // ---- Guidance: smart missiles that pick, mark and never lose targets (16 points) ----
  {
    id: `${P}/target-optics`, kind: 'attribute', name: 'Target Optics', glyph: 'crit', path: 'seeker', col: 4, row: 1,
    ranks: ranks(3, (r) => ({ text: `Crit chance +${4 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 4 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: `${P}/pursuit-logic`, kind: 'mechanic', name: 'Pursuit Logic', glyph: 'homing', path: 'seeker', col: 5, row: 1,
    ranks: [{ text: 'If its target dies first, a missile turns to the nearest enemy within range instead of exploding on empty ground, up to 2 times', mods: [{ stat: 'missile.retargets', op: 'add', value: 2 }] }],
    cost: [1], requires: [{ node: ROOT }], grants: ['missile.retarget'],
  },
  {
    id: `${P}/threat-sorting`, kind: 'mechanic', name: 'Threat Sorting', glyph: 'target', path: 'seeker', col: 4, row: 2,
    ranks: [{
      text: 'Aims at the enemy nearest the exit and counts missiles in flight: no enemy gets more missiles than it needs to die. Missiles deal +15% damage to elites, champions and bosses',
      mods: [{ stat: 'missile.threatDamage', op: 'add', value: 15 }],
    }],
    cost: [1], requires: [{ node: `${P}/target-optics` }], grants: ['missile.threatSort'],
  },
  {
    id: `${P}/target-marking`, kind: 'mechanic', name: 'Target Marking', glyph: 'mark', path: 'seeker', col: 5, row: 3,
    ranks: [
      { text: 'Every hit marks the enemy for 4 s; marked enemies take +10% damage from this tower', mods: [{ stat: 'missile.markDamage', op: 'add', value: 10 }] },
      { text: 'Every hit marks the enemy for 4 s; marked enemies take +30% damage from this tower', mods: [{ stat: 'missile.markDamage', op: 'add', value: 30 }] },
    ],
    cost: [2, 2], requires: [{ node: `${P}/pursuit-logic` }], grants: ['missile.mark'],
  },
  {
    id: `${P}/weak-point`, kind: 'attribute', name: 'Weak-Point Seeker', glyph: 'critDamage', path: 'seeker', col: 4, row: 4,
    ranks: ranks(3, (r) => ({ text: `Crit damage +${(0.3 * r).toFixed(1)}x`, mods: [{ stat: 'critMult', op: 'add', value: Math.round(3 * r) / 10 }] })),
    cost: [1, 1, 1], requires: [{ node: `${P}/threat-sorting` }],
  },
  {
    id: `${P}/terminal-guidance`, kind: 'mechanic', name: 'Terminal Guidance', glyph: 'lock', path: 'seeker', col: 5, row: 5,
    ranks: [
      { text: 'Missiles that hit a marked enemy have +10% crit chance', mods: [{ stat: 'missile.markCrit', op: 'add', value: 10 }] },
      { text: 'Missiles that hit a marked enemy have +20% crit chance', mods: [{ stat: 'missile.markCrit', op: 'add', value: 20 }] },
    ],
    cost: [2, 2], requires: [{ node: `${P}/target-marking` }], grants: ['missile.terminal'],
  },

  // ---- Keystones (5 points each, one per tower) ----
  {
    id: `${P}/swarm-launcher`, kind: 'keystone', name: 'Swarm Launcher', glyph: 'multi', path: 'swarm', col: 0.5, row: 6,
    ranks: [{
      text: 'Fires swarms of small missiles: fire rate x3.5, damage per missile x0.8 (direct DPS x2.8). Missiles spread over up to 6 enemies, and each blast deals +30 points of the hit to the others',
      mods: [
        { stat: 'rate', op: 'mul', value: 3.5 }, { stat: 'damage', op: 'mul', value: 0.8 },
        { stat: 'missile.spreadTargets', op: 'add', value: 3 }, { stat: 'missile.splash', op: 'add', value: 30 },
      ],
    }],
    cost: [5], requires: [{ tree: P, path: 'swarm', points: 7 }, KEY_LEVEL],
    exclusive: `${P}/spec`, grants: ['missile.swarm', 'missile.spread'],
    // Best at crowds: the profile's crowd column at levels 20 and 40 (concept/docs/TOWER_RPG_ROUND2.md, missile report).
    tradeoff: 'Small warheads: each missile deals 20% less damage (x0.8), and armour is taken off every one of its many hits.',
  },
  {
    id: `${P}/cruise-missile`, kind: 'keystone', name: 'Cruise Missile', glyph: 'missile', path: 'cruise', col: 2.5, row: 6,
    ranks: [{
      text: 'One heavy cruise missile at a time, at the enemy with the most health: damage x8, fire rate x0.3 (direct DPS x2.4), range +40%, missile speed -40%',
      mods: [
        { stat: 'damage', op: 'mul', value: 8 }, { stat: 'rate', op: 'mul', value: 0.3 },
        { stat: 'range', op: 'pct', value: 40 }, { stat: 'missile.speed', op: 'mul', value: 0.6 },
      ],
    }],
    cost: [5], requires: [{ tree: P, path: 'cruise', points: 7 }, KEY_LEVEL],
    exclusive: `${P}/spec`, grants: ['missile.cruise'],
    // Best at range: the longest reach of the three keystones.
    tradeoff: 'Fire rate x0.3 and missile speed -40%: a stream of fast enemies slips past between launches, and weak enemies are overkilled.',
  },
  {
    id: `${P}/seeker-battery`, kind: 'keystone', name: 'Seeker Battery', glyph: 'target', path: 'seeker', col: 4.5, row: 6,
    ranks: [{
      text: 'Seeker missiles: damage x16, fire rate x0.75 (direct DPS x12), crit chance +15%, crit damage +0.5x. Every hit marks (+20% damage taken). A missile that kills flies on to the nearest enemy within range with full damage, up to 2 times. No blast: blast damage to others 0',
      mods: [
        { stat: 'damage', op: 'mul', value: 16 }, { stat: 'rate', op: 'mul', value: 0.75 }, { stat: 'crit', op: 'add', value: 15 },
        { stat: 'critMult', op: 'add', value: 0.5 }, { stat: 'missile.markDamage', op: 'add', value: 20 },
        { stat: 'missile.hunts', op: 'add', value: 2 },
      ],
    }],
    cost: [5], requires: [{ tree: P, path: 'seeker', points: 7 }, KEY_LEVEL],
    exclusive: `${P}/spec`, grants: ['missile.hunt', 'missile.mark'], revokes: ['missile.warhead'],
    // Best at bosses (and armour): the profile's boss column at every level.
    tradeoff: 'Fire rate x0.75 and no blast (blast damage to others 0): fewer missiles, each on one enemy, so a packed crowd takes the least from it of the three.',
  },
];

/* ---------- the secondary tree s:missile: homing and pursuit on another weapon's attack (20 points + gateway) ---------- */

const GATEWAY = `${S}/gateway`;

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

const SECONDARY_MECHANICS = [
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
    id: GATEWAY, kind: 'gateway', name: 'Missile Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Pursuit: when its target dies before an attack lands, the attack turns to a new enemy within 8, once. An attack that lands at once (Railgun, Arc, Beam) passes 50% of the damage beyond a kill on to a new enemy within 8 instead. What else homing does depends on the primary weapon' }],
    cost: [2], requires: [{ level: RULES.gateway.level }], grants: ['missile.redirect'],
  },
  // ---- Pursuit: attacks follow and re-target (6 points) ----
  {
    id: `${S}/redirect`, kind: 'mechanic', name: 'Redirect', glyph: 'homing', path: 'pursuit', col: 1, row: 1,
    ranks: [
      { text: 'Attacks re-target 1 more time (2 in all): a flying attack turns again, an instant one passes damage beyond a kill on again', mods: [{ stat: 'missile.redirects', op: 'add', value: 1 }] },
      { text: 'Attacks re-target 2 more times (3 in all): a flying attack turns again, an instant one passes damage beyond a kill on again', mods: [{ stat: 'missile.redirects', op: 'add', value: 2 }] },
    ],
    cost: [1, 1], requires: [{ node: GATEWAY }],
  },
  {
    id: `${S}/second-wind`, kind: 'mechanic', name: 'Second Wind', glyph: 'damage', path: 'pursuit', col: 0, row: 2,
    ranks: [{ text: 'An attack that has turned to a new target, or damage passed on beyond a kill, deals +30% damage', mods: [{ stat: 'missile.redirectBonus', op: 'add', value: 30 }] }],
    cost: [1], requires: [{ node: `${S}/redirect` }], grants: ['missile.secondWind'],
  },
  {
    id: `${S}/long-pursuit`, kind: 'attribute', name: 'Long Pursuit', glyph: 'range', path: 'pursuit', col: 1, row: 3,
    ranks: ranks(3, (r) => ({ text: `Range +${8 * r}%, re-target reach +${2 * r}`, mods: [{ stat: 'range', op: 'pct', value: 8 * r }, { stat: 'missile.seekReach', op: 'add', value: 2 * r }] })),
    cost: [1, 1, 1], requires: [{ node: `${S}/redirect` }],
  },
  // ---- Tracking: attacks pick, tag and never waste (6 points) ----
  {
    id: `${S}/guided-impact`, kind: 'attribute', name: 'Guided Impact', glyph: 'crit', path: 'tracking', col: 4, row: 1,
    ranks: ranks(3, (r) => ({ text: `Crit chance +${4 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 4 * r }] })),
    cost: [1, 1, 1], requires: [{ node: GATEWAY }],
  },
  {
    id: `${S}/overkill-guard`, kind: 'mechanic', name: 'Overkill Guard', glyph: 'target', path: 'tracking', col: 5, row: 2,
    ranks: [{
      text: 'An attack aimed at an enemy that the attacks already on their way will kill turns to another enemy. Attacks that land at once pass on all the damage beyond a kill (100% instead of 50%)',
      mods: [{ stat: 'missile.overkillPass', op: 'add', value: 50 }],
    }],
    cost: [1], requires: [{ node: `${S}/guided-impact` }], grants: ['missile.overkillGuard'],
  },
  {
    id: `${S}/tracking-mark`, kind: 'mechanic', name: 'Tracking Mark', glyph: 'mark', path: 'tracking', col: 4, row: 3,
    ranks: [
      { text: 'Hits mark the enemy for 4 s; marked enemies take +8% damage from this tower', mods: [{ stat: 'missile.tagDamage', op: 'add', value: 8 }] },
      { text: 'Hits mark the enemy for 4 s; marked enemies take +16% damage from this tower', mods: [{ stat: 'missile.tagDamage', op: 'add', value: 16 }] },
    ],
    cost: [1, 1], requires: [{ node: `${S}/guided-impact` }], grants: ['missile.tag'],
  },
  // ---- Keystones (4 points, one of the two) ----
  {
    id: `${S}/relentless`, kind: 'keystone', name: 'Relentless Pursuit', glyph: 'homing', path: 'pursuit', col: 1, row: 4,
    ranks: [{
      text: 'An attack that kills its target flies on to the next enemy within 8 with 60% of its damage, up to 2 times. Fire rate -10%',
      mods: [{ stat: 'missile.carryOn', op: 'add', value: 2 }, { stat: 'rate', op: 'mul', value: 0.9 }],
    }],
    cost: [4], requires: [{ tree: S, path: 'pursuit', points: 3 }, KEY_LEVEL],
    exclusive: `${S}/spec`, grants: ['missile.relentless'],
    tradeoff: 'Fire rate -10%: the tower trusts each attack to finish more than one enemy.',
  },
  {
    id: `${S}/lethal-tracking`, kind: 'keystone', name: 'Lethal Tracking', glyph: 'lock', path: 'tracking', col: 4, row: 4,
    ranks: [{
      text: 'Attacks on a marked enemy find its weak spots: +15% crit chance and +0.5x crit damage against it. Every hit marks. Range -10%',
      mods: [
        { stat: 'missile.tagCrit', op: 'add', value: 15 }, { stat: 'missile.tagCritMult', op: 'add', value: 0.5 },
        { stat: 'range', op: 'mul', value: 0.9 },
      ],
    }],
    cost: [4], requires: [{ tree: S, path: 'tracking', points: 3 }, KEY_LEVEL],
    exclusive: `${S}/spec`, grants: ['missile.lethalTracking', 'missile.tag'],
    tradeoff: 'Range -10%: the tracker needs a closer look.',
  },
];

export const WEAPON: WeaponDef = {
  id: 'missile',
  name: 'Missile Launcher',
  noun: 'Missiles',
  line: 'Guided missiles that never miss. They follow their target and explode on impact.',
  delivery: 'homing',
  base: { damage: 150, rate: 3, range: 14, crit: 5, critMult: 2, 'missile.speed': 16, 'missile.blast': 2, 'missile.splash': 50 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', note: 'Missile damage x fire rate on one target. Blasts, pod missiles, ripples and fly-ons are shown apart.' },
  primary: PRIMARY,
  secondary: {
    adds: 'Homing',
    signature: 'Homing and pursuit: attacks steer, follow, and re-target when their target dies',
    paths: [{ id: 'pursuit', name: 'Pursuit' }, { id: 'tracking', name: 'Tracking' }],
    stats: SECONDARY_STATS,
    mechanics: SECONDARY_MECHANICS,
    nodes: SECONDARY,
  },
};

/* ======================================================================================================== */
/* The five pairings with the Missile Launcher as primary                                                    */
/* ======================================================================================================== */
// Every pairing tree: three hybrid nodes in row 0 (11 points), two or three hybrid keystones side by side in row 2.
// Hybrid nodes need 4 points in the Missile tree (or one of its paths) and 3 in the secondary tree (gateway + 1).
// Hybrid keystones need level 20, 8 points in the Missile tree, 4 in the secondary (the gateway's 2 count) and 3 in
// the pairing tree, so a level 20 tower can own one (the data fix).

const hybridKeyReqs = (s: string, x: string) => [
  HYBRID_KEY_LEVEL, { tree: P, points: 8 } as const, { tree: s, points: 4 } as const, { tree: x, points: 3 } as const,
] as NodeDef['requires'];

/* ---------- missile+beam: Focused Warheads (owner's three alternatives) ----------
 * Beam lends Focus Lock (s:beam: staying on one target fills Lock; its tree makes Lock faster, stronger, kept on a
 * switch). On the launcher a full Lock makes every missile hit harder.
 * Swarm + Beam: Spread Fire moves off the target and empties the Lock; a swarm wants s:beam's Split Focus (Lock on
 *   three enemies) or skips Spread Fire. Solar Pursuit with a swarm fills the air with short beams.
 * Cruise + Beam: slow launches still Lock in time (Lock is time on target, not hits); Superheated Warheads and
 *   Orbital Strike turn each big impact into a burning zone.
 * Seeker + Beam: Lock Relay carries the Lock through kills and fly-ons; Thermal Execution strips the armour off a
 *   boss. */
const MB = 'x:missile+beam';
const MISSILE_BEAM: PairDef = {
  id: 'missile+beam', primary: 'missile', secondary: 'beam',
  name: 'Focused Warheads',
  text: 'Beam mastery puts a focusing lens on the launcher: the longer it stays on one enemy, the harder every missile hits it.',
  role: 'Burns down one tough enemy at a time; at level 20 picks one of three beam forms.',
  bullets: [
    'A full Focus Lock gives missiles +35% damage',
    'Switching targets empties the Lock',
    'Three exclusive forms: Solar Pursuit, Thermal Execution, Orbital Strike',
  ],
  gateway: {
    text: 'Focus Lock: staying on one target fills Lock in 4 s. At full Lock, missiles deal +35% damage. Switching target empties it',
    grants: ['missile+beam.lens'],
  },
  stats: [
    { id: 'missile+beam.lockDamage', label: 'Missile damage at full Lock', unit: '%', base: 35, conditional: true },
    { id: 'missile+beam.lockBlast', label: 'Blast damage at full Lock', unit: '%', base: 0, conditional: true },
    { id: 'missile+beam.flightBeam', label: 'Flight beam damage per second', unit: '%', base: 40, conditional: true },
    { id: 'missile+beam.flightReach', label: 'Flight beam reach', digits: 1, base: 8, conditional: true },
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
      id: 'missile+beam.lens', name: 'Focused Warheads',
      text: 'At full Focus Lock, missiles deal +{missile+beam.lockDamage} damage, times the Lock strength ({beam.lockPower}).',
      stats: ['missile+beam.lockDamage', 'beam.lockPower'],
    },
    {
      id: 'missile+beam.lockRelay', name: 'Lock Relay',
      text: 'When the locked target dies, the Lock passes in full to the next target; on a switch away from a living enemy it keeps {beam.lockKeep}.',
      stats: ['beam.lockKeep'],
    },
    {
      id: 'missile+beam.superheated', name: 'Superheated Warheads',
      text: 'At full Lock, the blast deals +{missile+beam.lockBlast} damage to others, scaled by Lock strength ({beam.lockPower}). A missile with no blast (Seeker Battery, Thermal Execution) deals that much more damage to the locked target instead.',
      stats: ['missile+beam.lockBlast', 'beam.lockPower'],
    },
    {
      id: 'missile+beam.solarPursuit', name: 'Solar Pursuit',
      text: 'While it flies, each missile beams the nearest enemy within {missile+beam.flightReach} for {missile+beam.flightBeam} of its damage per second.',
      stats: ['missile+beam.flightBeam', 'missile+beam.flightReach'],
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
    {
      id: `${MB}/lens-charge`, kind: 'hybrid', name: 'Lens Charge', glyph: 'focus', col: 0.5, row: 0,
      ranks: [
        { text: 'Lock fills 0.5 s sooner; missile damage at full Lock +10 points (+45%)', mods: [{ stat: 'missile+beam.lockDamage', op: 'add', value: 10 }, { stat: 'beam.lockTime', op: 'add', value: -0.5 }] },
        { text: 'Lock fills 1 s sooner; missile damage at full Lock +20 points (+55%)', mods: [{ stat: 'missile+beam.lockDamage', op: 'add', value: 20 }, { stat: 'beam.lockTime', op: 'add', value: -1 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: `${MB}/lock-relay`, kind: 'hybrid', name: 'Lock Relay', glyph: 'lock', col: 4.5, row: 0,
      ranks: [{ text: 'When the locked target dies, the Lock passes in full to the next target' }],
      cost: [3], requires: [{ tree: P, path: 'seeker', points: 4 }, { tree: 's:beam', points: 3 }], grants: ['missile+beam.lockRelay'],
    },
    {
      id: `${MB}/superheated`, kind: 'hybrid', name: 'Superheated Warheads', glyph: 'blast', col: 2.5, row: 0,
      ranks: [
        { text: 'At full Lock, blast damage to others +15 points (with no blast: missile damage +15% at full Lock)', mods: [{ stat: 'missile+beam.lockBlast', op: 'add', value: 15 }] },
        { text: 'At full Lock, blast damage to others +30 points (with no blast: missile damage +30% at full Lock)', mods: [{ stat: 'missile+beam.lockBlast', op: 'add', value: 30 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:beam', points: 3 }], grants: ['missile+beam.superheated'],
    },
    {
      id: `${MB}/solar-pursuit`, kind: 'hybridKeystone', name: 'Solar Pursuit', glyph: 'beam', col: 0.5, row: 2,
      ranks: [{
        text: 'Missiles emit a beam while they fly: each burns the nearest enemy within 8 for 40% of its damage per second until impact. Missile speed -30%',
        mods: [{ stat: 'missile.speed', op: 'mul', value: 0.7 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:beam', MB), exclusive: `${MB}/keystone`,
      grants: ['missile+beam.solarPursuit'],
      tradeoff: 'Missiles fly 30% slower to keep their beams on: impacts come later and fast enemies are reached late.',
    },
    {
      id: `${MB}/thermal-execution`, kind: 'hybridKeystone', name: 'Thermal Execution', glyph: 'burn', col: 2.5, row: 2,
      ranks: [{
        text: 'Missiles attach to the enemy instead of exploding: impact damage x0.6, then a burn of 50% damage per second for 3 s. Each attached missile burns away 10% of its armour, up to 50%. No blast',
        mods: [
          { stat: 'damage', op: 'mul', value: 0.6 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:beam', MB), exclusive: `${MB}/keystone`,
      grants: ['missile+beam.thermalExecution'], revokes: ['missile.warhead'],
      tradeoff: 'No blast, and 40% less damage on impact: the rest burns in over 3 s, wasted on enemies that die first.',
    },
    {
      id: `${MB}/orbital-strike`, kind: 'hybridKeystone', name: 'Orbital Strike', glyph: 'star', col: 4.5, row: 2,
      ranks: [{
        text: 'Every 4th impact calls a beam down on the impact point: it stands 2 s and deals 150% of the missile damage per second to every enemy within 4. Fire rate -20%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:beam', MB), exclusive: `${MB}/keystone`,
      grants: ['missile+beam.orbitalStrike'],
      tradeoff: 'Fire rate -20%, and the strike stands still: enemies walk out of it.',
    },
  ],
};

/* ---------- missile+arc: Storm Carrier (owner's name) ----------
 * Sparks jump like Arc lightning: their jumps, jump range and jump damage are the s:arc tree's (arc.jumps,
 * arc.jumpRange, arc.jumpShare), so its Conduction path pays off here directly.
 * Swarm + Arc: many missiles in the air means many sparks; Forked Sparks makes a swarm a storm over the road.
 * Cruise + Arc: slow, long flights spark the longest; Static Charge and Thunderhead suit it best.
 * Seeker + Arc: fly-ons keep a charged missile in the air longer; Relay Warhead turns each impact into a chain
 *   without the blast the Seeker lacks anyway. */
const MA = 'x:missile+arc';
const MISSILE_ARC: PairDef = {
  id: 'missile+arc', primary: 'missile', secondary: 'arc',
  name: 'Storm Carrier',
  text: 'Arc mastery charges the missiles: while they fly they throw sparks of chain lightning at the enemies they pass.',
  role: 'Damages the crowd along the missile\'s path; best where enemies bunch along the road.',
  bullets: [
    'Missiles spark at enemies they fly past',
    'Sparks jump on like Arc lightning',
    'Two exclusive forms: Thunderhead (more sparks) or Relay Warhead (lightning on impact)',
  ],
  gateway: {
    // arc.charge (the data fix): every missile hit charges its enemy, so the Arc mastery's Charge path (Static
    // Build-Up, Heavy Discharge, Shock, Capacitor Burst) and Conduction work here. x3: a launcher hits about 3 times
    // a second against the Gunner's 10, as the Railgun's x3 and the Cannon's x4.
    text: 'Every 0.5 s in flight a missile throws a spark at the nearest enemy within 8 for 20% of its damage; the spark then jumps 2 times, 50% of its damage each. Every missile hit adds 30 charge to its enemy',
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
    {
      id: `${MA}/charged-fuel`, kind: 'hybrid', name: 'Charged Fuel', glyph: 'charge', col: 0.5, row: 0,
      ranks: [
        { text: 'Spark damage +10 points (30% of the damage); Relay Warhead jumps +10 points', mods: [{ stat: 'missile+arc.sparkDamage', op: 'add', value: 10 }, { stat: 'missile+arc.relayDamage', op: 'add', value: 10 }] },
        { text: 'Spark damage +20 points (40% of the damage); Relay Warhead jumps +20 points', mods: [{ stat: 'missile+arc.sparkDamage', op: 'add', value: 20 }, { stat: 'missile+arc.relayDamage', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: `${MA}/forked-sparks`, kind: 'hybrid', name: 'Forked Sparks', glyph: 'chain', col: 4.5, row: 0,
      ranks: [
        { text: 'Sparks and Relay Warhead lightning jump 1 more time', mods: [{ stat: 'arc.jumps', op: 'add', value: 1 }, { stat: 'missile+arc.relayJumps', op: 'add', value: 1 }] },
        { text: 'Sparks and Relay Warhead lightning jump 2 more times', mods: [{ stat: 'arc.jumps', op: 'add', value: 2 }, { stat: 'missile+arc.relayJumps', op: 'add', value: 2 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'swarm', points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: `${MA}/static-charge`, kind: 'hybrid', name: 'Static Charge', glyph: 'shock', col: 2.5, row: 0,
      ranks: [{ text: 'Sparks come 30% more often (every 0.35 s); Relay Warhead lightning jumps 1 more time', mods: [{ stat: 'missile+arc.sparkEvery', op: 'mul', value: 0.7 }, { stat: 'missile+arc.relayJumps', op: 'add', value: 1 }] }],
      cost: [3], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: `${MA}/thunderhead`, kind: 'hybridKeystone', name: 'Thunderhead', glyph: 'shock', col: 1.5, row: 2,
      ranks: [{
        text: 'Missiles become flying storms: a spark every 0.2 s, and sparks jump 2 more times. Missile speed -40%, damage -30%',
        mods: [
          { stat: 'missile+arc.sparkEvery', op: 'mul', value: 0.4 }, { stat: 'arc.jumps', op: 'add', value: 2 },
          { stat: 'missile.speed', op: 'mul', value: 0.6 }, { stat: 'damage', op: 'mul', value: 0.7 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:arc', MA), exclusive: `${MA}/keystone`,
      tradeoff: 'Damage -30% and missiles 40% slower: the storm is in the air, not in the warhead.',
    },
    {
      id: `${MA}/relay-warhead`, kind: 'hybridKeystone', name: 'Relay Warhead', glyph: 'chain', col: 3.5, row: 2,
      ranks: [{
        text: 'Missiles hold their charge for the impact: no sparks in flight; on impact lightning jumps from the target to up to 5 enemies within 8, each jump dealing 70% of the missile\'s damage. The blast stays',
      }],
      cost: [5], requires: hybridKeyReqs('s:arc', MA), exclusive: `${MA}/keystone`, grants: ['missile+arc.relay'],
      revokes: ['missile+arc.storm'],
      tradeoff: 'No sparks in flight (0 sparks): enemies the missile passes on its way take nothing; all the lightning comes at the target.',
    },
  ],
};

/* ---------- missile+railgun: Piercing Pursuit (owner's name) ----------
 * Piercing reads the s:railgun tree's numbers (railgun.passes, railgun.passLoss; its gateway also gives armour
 * ignored), so Hardened Tips, Deep Penetration and Lancing Line all work on the missile. Unlike a slug, a missile
 * does not go on in a straight line: after each enemy it passes, it pursues a new one.
 * Swarm + Railgun: Needle Pods make every small missile a skewer; good against tight queues.
 * Cruise + Railgun: Hardened Nose drives one heavy warhead through a whole column of tough enemies.
 * Seeker + Railgun: every pierced enemy is marked, and Endless Pursuit never lets a seeker stop. */
const MR = 'x:missile+railgun';
const MISSILE_RAILGUN: PairDef = {
  id: 'missile+railgun', primary: 'missile', secondary: 'railgun',
  name: 'Piercing Pursuit',
  text: 'Railgun mastery hardens the missile nose: a missile pierces its target and pursues the next one before it explodes.',
  role: 'Hits two or more enemies per missile; strong against queues of tough enemies.',
  bullets: [
    'Missiles pierce their first target for full damage',
    'They pursue a new enemy and explode there',
    'Two exclusive forms: Endless Pursuit or Rail Launch',
  ],
  gateway: {
    text: 'A missile pierces its first target for full damage without exploding, then pursues a new enemy within 12 and explodes there, losing 30% damage per enemy pierced',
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
      id: 'missile+railgun.needlePods', name: 'Needle Pods',
      text: 'Pod missiles and ripple missiles pierce and pursue like the main missile.',
      stats: [],
    },
    {
      id: 'missile+railgun.railLaunch', name: 'Rail Launch',
      text: 'Missiles leave the tube on rails and pierce every enemy on the straight line to their target, losing {railgun.passLoss} damage per enemy pierced, then explode on it. They do not pursue past the target.',
      stats: ['railgun.passLoss'],
    },
  ],
  nodes: [
    {
      id: `${MR}/sabot-casing`, kind: 'hybrid', name: 'Sabot Casing', glyph: 'pierce', col: 0.5, row: 0,
      ranks: [
        { text: 'Missiles lose 10 points less damage per enemy pierced', mods: [{ stat: 'railgun.passLoss', op: 'add', value: -10 }] },
        { text: 'Missiles lose 20 points less damage per enemy pierced', mods: [{ stat: 'railgun.passLoss', op: 'add', value: -20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:railgun', points: 3 }],
    },
    {
      id: `${MR}/hardened-nose`, kind: 'hybrid', name: 'Hardened Nose', glyph: 'armor', col: 4.5, row: 0,
      ranks: [
        { text: 'Missiles pierce 1 more enemy', mods: [{ stat: 'railgun.passes', op: 'add', value: 1 }] },
        { text: 'Missiles pierce 2 more enemies', mods: [{ stat: 'railgun.passes', op: 'add', value: 2 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:railgun', points: 3 }],
    },
    {
      id: `${MR}/needle-pods`, kind: 'hybrid', name: 'Needle Pods', glyph: 'split', col: 2.5, row: 0,
      ranks: [{ text: 'Pod missiles and ripple missiles pierce and pursue like the main missile' }],
      cost: [3], requires: [{ tree: P, path: 'swarm', points: 4 }, { tree: 's:railgun', points: 3 }],
      grants: ['missile+railgun.needlePods'],
    },
    {
      id: `${MR}/endless-pursuit`, kind: 'hybridKeystone', name: 'Endless Pursuit', glyph: 'homing', col: 1.5, row: 2,
      ranks: [{
        text: 'Missiles pierce 5 more enemies, pursuing each in turn, and lose 10 points less damage per enemy; the blast comes at the end. Fire rate -35%',
        mods: [
          { stat: 'railgun.passes', op: 'add', value: 5 }, { stat: 'railgun.passLoss', op: 'add', value: -10 },
          { stat: 'rate', op: 'mul', value: 0.65 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:railgun', MR), exclusive: `${MR}/keystone`,
      tradeoff: 'Fire rate -35%: one missile does the work of several, but the tower answers a sudden rush slowly.',
    },
    {
      id: `${MR}/rail-launch`, kind: 'hybridKeystone', name: 'Rail Launch', glyph: 'railgun', col: 3.5, row: 2,
      ranks: [{
        text: 'Missiles leave on rails at x3 speed and pierce every enemy on the straight line to their target, losing half the usual damage per enemy pierced (15% instead of 30%), then explode on it. Replaces Piercing Pursuit: no pursuit past the target, so Hardened Nose does nothing. Range -15%',
        mods: [
          { stat: 'missile.speed', op: 'mul', value: 3 }, { stat: 'range', op: 'mul', value: 0.85 },
          { stat: 'railgun.passLoss', op: 'mul', value: 0.5 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:railgun', MR), exclusive: `${MR}/keystone`, grants: ['missile+railgun.railLaunch'],
      revokes: ['missile+railgun.pursuit'],
      tradeoff: 'Range -15% and no pursuit past the target: it only pierces what stands between the tower and its target.',
    },
  ],
};

/* ---------- missile+gunner: Belt-Fed Launcher (designed here; the catalogue has none) ----------
 * Gunner lends repetition and attack frequency: the launcher winds up like a gun. The wind-up is the s:gunner
 * tree's (gunner.windUp, gunner.windTime, gunner.windHold), so Wind-Up, Momentum and Quick Cycle all feed it; the
 * gateway grants it at once and raises it to +40% (a launcher has few launches a second to wind on).
 * Swarm + Gunner: the fastest launcher in the game; Missile Hail on a Swarm Launcher meets the fire rate cap.
 * Cruise + Gunner: Heavy Feed halves the wind-up time, so a slow Cruise Missile still reaches full speed.
 * Seeker + Gunner: Steady Feed keeps the wind-up through fly-ons and gaps; Reload Surge answers each kill with a
 *   volley. */
const MG = 'x:missile+gunner';
const MISSILE_GUNNER: PairDef = {
  id: 'missile+gunner', primary: 'missile', secondary: 'gunner',
  name: 'Belt-Fed Launcher',
  text: 'Gunner mastery feeds the launcher like a gun: it winds up while it keeps firing, so the longer it fires, the faster it reloads.',
  role: 'Sustained fire against long waves; slow to get going at the start of each wave.',
  bullets: [
    'Fire rate winds up to +40% while it keeps firing',
    'The wind-up is lost after 1.5 s without a target',
    'Two exclusive forms: Missile Hail or Reload Surge',
  ],
  gateway: {
    text: 'Wind-up: while the launcher keeps firing, fire rate climbs over 4 s to +40%; it is lost after 1.5 s without a target',
    mods: [{ stat: 'gunner.windUp', op: 'add', value: 15 }, { stat: 'gunner.windHold', op: 'add', value: 0.5 }],
    grants: ['gunner.windUp'],
  },
  stats: [
    { id: 'missile+gunner.surge', label: 'Missiles loaded at most', base: 3, integer: true, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+gunner.surge', name: 'Reload Surge',
      text: 'Every kill by this tower loads one missile, up to {missile+gunner.surge}: its next launch fires all the loaded missiles with it at once, with no reload.',
      stats: ['missile+gunner.surge'],
    },
  ],
  nodes: [
    {
      id: `${MG}/long-belt`, kind: 'hybrid', name: 'Long Belt', glyph: 'ammo', col: 0.5, row: 0,
      ranks: [
        { text: 'Wind-up +10 points (+50% at full)', mods: [{ stat: 'gunner.windUp', op: 'add', value: 10 }] },
        { text: 'Wind-up +20 points (+60% at full)', mods: [{ stat: 'gunner.windUp', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'swarm', points: 4 }, { tree: 's:gunner', points: 3 }],
    },
    {
      id: `${MG}/heavy-feed`, kind: 'hybrid', name: 'Heavy Feed', glyph: 'reload', col: 2.5, row: 0,
      ranks: [{ text: 'Time to full wind-up -50%', mods: [{ stat: 'gunner.windTime', op: 'pct', value: -50 }] }],
      cost: [3], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:gunner', points: 3 }],
    },
    {
      id: `${MG}/steady-feed`, kind: 'hybrid', name: 'Steady Feed', glyph: 'duration', col: 4.5, row: 0,
      ranks: [
        { text: 'The wind-up survives pauses 1.5 s longer (3 s)', mods: [{ stat: 'gunner.windHold', op: 'add', value: 1.5 }] },
        { text: 'The wind-up survives pauses 3 s longer (4.5 s)', mods: [{ stat: 'gunner.windHold', op: 'add', value: 3 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'seeker', points: 4 }, { tree: 's:gunner', points: 3 }],
    },
    {
      id: `${MG}/missile-hail`, kind: 'hybridKeystone', name: 'Missile Hail', glyph: 'rate', col: 1.5, row: 2,
      ranks: [{
        text: 'Fire rate x1.8, damage per missile x0.55, wind-up +20 points. Blast radius -30%',
        mods: [
          { stat: 'rate', op: 'mul', value: 1.8 }, { stat: 'damage', op: 'mul', value: 0.55 },
          { stat: 'gunner.windUp', op: 'add', value: 20 }, { stat: 'missile.blast', op: 'mul', value: 0.7 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:gunner', MG), exclusive: `${MG}/keystone`,
      tradeoff: 'Each missile deals 45% less damage and its blast is 30% smaller; the power is only there once the launcher has wound up.',
    },
    {
      id: `${MG}/reload-surge`, kind: 'hybridKeystone', name: 'Reload Surge', glyph: 'overload', col: 3.5, row: 2,
      ranks: [{
        text: 'Every kill by this tower loads one missile, up to 3: the next launch fires all the loaded missiles with it at once, with no reload. Fire rate -10%',
        mods: [{ stat: 'rate', op: 'mul', value: 0.9 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:gunner', MG), exclusive: `${MG}/keystone`, grants: ['missile+gunner.surge'],
      tradeoff: 'Fire rate -10%: against one enemy that does not die, nothing is loaded.',
    },
  ],
};

/* ---------- missile+cannon: Double Detonation (designed here; the catalogue has none) ----------
 * Cannon lends impact and detonation. The missile already explodes, so the Cannon gives it a SECOND detonation: a
 * Cannon explosion (s:cannon's cannon.payload within cannon.radius, its stun cannon.concussion) right after the
 * missile's own blast. Every s:cannon node (payload, radius, concussion, volatile, chain reaction) works on it.
 * Swarm + Cannon: Bursting Pods give pods and ripples their own second detonation: a carpet of small explosions.
 * Cruise + Cannon: Packed Charge and Overhead Detonation turn the cruise missile's single heavy hit into wide blasts.
 * Seeker + Cannon: the Seeker Battery has no blast of its own, but the second detonation still comes: the Cannon
 *   gives a Seeker back some area. */
const MC = 'x:missile+cannon';
const MISSILE_CANNON: PairDef = {
  id: 'missile+cannon', primary: 'missile', secondary: 'cannon',
  name: 'Double Detonation',
  text: 'Cannon mastery packs a second charge behind the warhead: every impact explodes twice, and the second explosion stuns enemies for a moment.',
  role: 'Crowd damage and control: two blasts per missile that hold groups in place.',
  bullets: [
    'Every impact sets off a second explosion',
    'The second explosion stuns enemies for 0.2 s',
    'Two exclusive forms: Overhead Detonation or Shockwave Warhead',
  ],
  gateway: {
    text: 'Every impact sets off a second explosion 0.3 s later: 30% of the hit to every enemy within 4, and it stuns them for 0.2 s',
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
      id: 'missile+cannon.burstingPods', name: 'Bursting Pods',
      text: 'Pod missiles and ripple missiles also set off the second explosion.',
      stats: [],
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
    {
      id: `${MC}/shock-front`, kind: 'hybrid', name: 'Shock Front', glyph: 'stagger', col: 0.5, row: 0,
      ranks: [
        { text: 'The second explosion stuns enemies 0.1 s longer', mods: [{ stat: 'cannon.concussion', op: 'add', value: 0.1 }] },
        { text: 'The second explosion stuns enemies 0.2 s longer', mods: [{ stat: 'cannon.concussion', op: 'add', value: 0.2 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: `${MC}/packed-charge`, kind: 'hybrid', name: 'Packed Charge', glyph: 'blast', col: 4.5, row: 0,
      ranks: [
        { text: 'Second explosion damage +10 points of the hit', mods: [{ stat: 'cannon.payload', op: 'add', value: 10 }] },
        { text: 'Second explosion damage +20 points of the hit', mods: [{ stat: 'cannon.payload', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: `${MC}/bursting-pods`, kind: 'hybrid', name: 'Bursting Pods', glyph: 'cannon', col: 2.5, row: 0,
      ranks: [{ text: 'Pod missiles and ripple missiles also set off the second explosion' }],
      cost: [3], requires: [{ tree: P, path: 'swarm', points: 4 }, { tree: 's:cannon', points: 3 }],
      grants: ['missile+cannon.burstingPods'],
    },
    {
      id: `${MC}/overhead-detonation`, kind: 'hybridKeystone', name: 'Overhead Detonation', glyph: 'radius', col: 1.5, row: 2,
      ranks: [{
        text: 'Missiles explode above the target: blast radius +80% and second explosion radius +80%, and everyone in the blast takes the same damage as the target. Fire rate -15%',
        mods: [{ stat: 'missile.blast', op: 'pct', value: 80 }, { stat: 'cannon.radius', op: 'pct', value: 80 }, { stat: 'rate', op: 'mul', value: 0.85 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:cannon', MC), exclusive: `${MC}/keystone`, grants: ['missile+cannon.airburst'],
      tradeoff: 'Fire rate -15%: the explosion spreads the warhead out, so a lone tough enemy takes 15% less.',
    },
    {
      id: `${MC}/shockwave-warhead`, kind: 'hybridKeystone', name: 'Shockwave Warhead', glyph: 'stagger', col: 3.5, row: 2,
      ranks: [{
        text: 'The second explosion pushes enemies back 2, away from the exit, and stuns them 0.4 s longer. Fire rate -15%',
        mods: [
          { stat: 'missile+cannon.push', op: 'add', value: 2 }, { stat: 'cannon.concussion', op: 'add', value: 0.4 },
          { stat: 'rate', op: 'mul', value: 0.85 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:cannon', MC), exclusive: `${MC}/keystone`, grants: ['missile+cannon.shockwave'],
      tradeoff: 'Fire rate -15%: the tower holds the road rather than clearing it.',
    },
  ],
};

export const PAIRS: PairDef[] = [MISSILE_GUNNER, MISSILE_CANNON, MISSILE_RAILGUN, MISSILE_ARC, MISSILE_BEAM];
