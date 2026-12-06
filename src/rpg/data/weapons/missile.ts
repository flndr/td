// Missile Launcher: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Owner: the Missile Launcher's designer. Rules: src/rpg/data/README.md.
//
// The weapon: guided explosive missiles that follow their target, cannot miss and explode on impact.
// Direct DPS on one target sits a little under the Gunner (150 x 3/s = 450 against 480); the missile pays for its
// blast and for never missing.
//
// Three paths, three tactical identities:
// - Swarm (Swarm Launcher): many small missiles over many enemies. Fire rate, pod missiles, ripples. Strong
//   against groups of weak enemies; weak against armour.
// - Warhead (Cruise Missile): one big, slow warhead for far, tough targets. Damage, blast, range, armour piercing,
//   damage that grows with flight distance.
// - Guidance (Seeker Battery): smart missiles that pick, mark and never lose targets. Crits, re-targeting, marks,
//   no overkill. Strong against tough single enemies and against streams of weak ones (a kill flies on).
//
// As a secondary mastery the Missile lends HOMING AND PURSUIT: attacks steer, re-target when their target dies,
// follow it, and are never wasted.
//
// Caps the model or the fight needs (said here as the README asks):
// - Fire rate: Swarm Launcher (x3.5) with Missile Hail (x1.8) and a full Belt Feed reaches about 40/s; the s:gunner
//   tree can push it past. Cap fire rate at 40/s.
// - missile.splash (blast damage to others) can pass 100% with Blast Charge, Impact Warheads and Airburst; cap it
//   at 100%.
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
  { id: 'missile.splash', label: 'Blast damage to others', unit: '%', conditional: true },
  // Swarm
  { id: 'missile.pods', label: 'Pod missiles per launch', base: 0, conditional: true },
  { id: 'missile.podDamage', label: 'Pod missile damage', unit: '%', base: 30, conditional: true },
  { id: 'missile.spreadTargets', label: 'Spread over enemies', base: 3, conditional: true },
  { id: 'missile.rippleEvery', label: 'Ripple every Nth launch', base: 6, lowerIsBetter: true, conditional: true },
  { id: 'missile.rippleCount', label: 'Ripple missiles', base: 4, conditional: true },
  { id: 'missile.rippleDamage', label: 'Ripple missile damage', unit: '%', base: 50, conditional: true },
  // Warhead
  { id: 'missile.flightBonus', label: 'Damage at full range', unit: '%', base: 0, conditional: true },
  { id: 'missile.armorPierce', label: 'Armour ignored', unit: '%', base: 0 },
  { id: 'missile.slow', label: 'Blast slow', unit: '%', base: 0, conditional: true },
  { id: 'missile.slowTime', label: 'Blast slow duration', unit: 's', digits: 1, base: 1, conditional: true },
  // Guidance
  { id: 'missile.retargets', label: 'Re-targets', base: 0, conditional: true },
  { id: 'missile.markDamage', label: 'Mark: damage taken', unit: '%', base: 0, conditional: true },
  { id: 'missile.markTime', label: 'Mark duration', unit: 's', digits: 1, base: 4, conditional: true },
  { id: 'missile.markCrit', label: 'Crit chance on marked', unit: '%', base: 0, conditional: true },
  { id: 'missile.hunts', label: 'Fly-ons after a kill', base: 0, conditional: true },
];

const MECHANICS = [
  {
    id: 'missile.homing', name: 'Homing missiles',
    text: 'Missiles steer toward their target and cannot miss. On impact they explode: other enemies within {missile.blast} take {missile.splash} of the damage.',
    stats: ['missile.speed', 'missile.blast', 'missile.splash'],
  },
  {
    id: 'missile.pods', name: 'Pod missiles',
    text: 'Each launch also fires {missile.pods} pod missiles at other enemies in range, each dealing {missile.podDamage} of the missile damage.',
    stats: ['missile.pods', 'missile.podDamage'],
  },
  {
    id: 'missile.spread', name: 'Spread Fire',
    text: 'Missiles in a row go to different enemies, up to {missile.spreadTargets}. With one enemy in range, all go to it.',
    stats: ['missile.spreadTargets'],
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
    text: 'Missiles ignore {missile.armorPierce} of the target\'s armour.',
    stats: ['missile.armorPierce'],
  },
  {
    id: 'missile.concussion', name: 'Concussion',
    text: 'Enemies caught in the blast are slowed by {missile.slow} for {missile.slowTime}.',
    stats: ['missile.slow', 'missile.slowTime'],
  },
  {
    id: 'missile.cruise', name: 'Cruise Missile',
    text: 'Fires one heavy cruise missile at a time, always at the enemy with the most health in range.',
    stats: [],
  },
  {
    id: 'missile.retarget', name: 'Pursuit Logic',
    text: 'If its target dies before impact, a missile turns to the nearest enemy instead of exploding on empty ground, up to {missile.retargets} times.',
    stats: ['missile.retargets'],
  },
  {
    id: 'missile.threatSort', name: 'Threat Sorting',
    text: 'Aims at the enemy nearest the exit first and counts missiles already in flight: no enemy gets more missiles than it needs to die.',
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
    text: 'A missile that kills its target flies on to the nearest enemy with full damage, up to {missile.hunts} times.',
    stats: ['missile.hunts'],
  },
];

/* ---------- the primary tree p:missile (63 points) ---------- */

const ROOT = `${P}/root`;

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'attribute', name: 'Missile Launcher', glyph: 'missile', col: 2.5, row: 0,
    ranks: [{ text: 'Guided missiles: they follow their target, cannot miss and explode on impact.' }],
    cost: [1], grants: ['missile.homing'],
  },

  // ---- Swarm: many small missiles over many targets (15 points) ----
  {
    id: `${P}/quick-loader`, kind: 'attribute', name: 'Quick Loader', glyph: 'reload', path: 'swarm', col: 0, row: 1,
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
    ranks: [{ text: 'Missiles in a row go to different enemies, up to 3, instead of piling onto one. With one enemy in range, all go to it.' }],
    cost: [1], requires: [{ node: `${P}/quick-loader` }], grants: ['missile.spread'],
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
      text: `Blast radius +${15 * r}%, blast damage to others +${10 * r} points`,
      mods: [{ stat: 'missile.blast', op: 'pct', value: 15 * r }, { stat: 'missile.splash', op: 'add', value: 10 * r }],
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
      { text: 'Missiles ignore 25% of the target\'s armour', mods: [{ stat: 'missile.armorPierce', op: 'add', value: 25 }] },
      { text: 'Missiles ignore 50% of the target\'s armour', mods: [{ stat: 'missile.armorPierce', op: 'add', value: 50 }] },
    ],
    cost: [2, 2], requires: [{ node: `${P}/long-flight` }], grants: ['missile.penetrator'],
  },
  {
    id: `${P}/concussion`, kind: 'mechanic', name: 'Concussion', glyph: 'stagger', path: 'cruise', col: 3, row: 5,
    ranks: [{ text: 'Enemies caught in the blast are slowed by 25% for 1 s', mods: [{ stat: 'missile.slow', op: 'add', value: 25 }] }],
    cost: [2], requires: [{ node: `${P}/extended-fuel` }], grants: ['missile.concussion'],
  },

  // ---- Guidance: smart missiles that pick, mark and never lose targets (16 points) ----
  {
    id: `${P}/target-optics`, kind: 'attribute', name: 'Target Optics', glyph: 'crit', path: 'seeker', col: 4, row: 1,
    ranks: ranks(3, (r) => ({ text: `Crit chance +${4 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 4 * r }] })),
    cost: [1, 1, 1], requires: [{ node: ROOT }],
  },
  {
    id: `${P}/pursuit-logic`, kind: 'mechanic', name: 'Pursuit Logic', glyph: 'homing', path: 'seeker', col: 5, row: 1,
    ranks: [{ text: 'If its target dies first, a missile turns to the nearest enemy instead of exploding on empty ground, up to 2 times', mods: [{ stat: 'missile.retargets', op: 'add', value: 2 }] }],
    cost: [1], requires: [{ node: ROOT }], grants: ['missile.retarget'],
  },
  {
    id: `${P}/threat-sorting`, kind: 'mechanic', name: 'Threat Sorting', glyph: 'target', path: 'seeker', col: 4, row: 2,
    ranks: [{ text: 'Aims at the enemy nearest the exit and counts missiles in flight: no enemy gets more missiles than it needs to die' }],
    cost: [1], requires: [{ node: `${P}/target-optics` }], grants: ['missile.threatSort'],
  },
  {
    id: `${P}/target-marking`, kind: 'mechanic', name: 'Target Marking', glyph: 'mark', path: 'seeker', col: 5, row: 3,
    ranks: [
      { text: 'Every hit marks the enemy for 4 s; marked enemies take +10% damage from this tower', mods: [{ stat: 'missile.markDamage', op: 'add', value: 10 }] },
      { text: 'Every hit marks the enemy for 4 s; marked enemies take +20% damage from this tower', mods: [{ stat: 'missile.markDamage', op: 'add', value: 20 }] },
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
      text: 'Fires swarms of small missiles: fire rate x3.5, damage per missile x0.4 (direct DPS x1.4). Missiles spread over up to 6 enemies. Blast radius -50%.',
      mods: [
        { stat: 'rate', op: 'mul', value: 3.5 }, { stat: 'damage', op: 'mul', value: 0.4 },
        { stat: 'missile.blast', op: 'mul', value: 0.5 }, { stat: 'missile.spreadTargets', op: 'add', value: 3 },
      ],
    }],
    cost: [5], requires: [{ tree: P, path: 'swarm', points: 8 }, KEY_LEVEL],
    exclusive: `${P}/spec`, grants: ['missile.swarm', 'missile.spread'],
    tradeoff: 'Small warheads: each missile deals 60% less damage and its blast is half as wide, so armour blunts it most.',
  },
  {
    id: `${P}/cruise-missile`, kind: 'keystone', name: 'Cruise Missile', glyph: 'missile', path: 'cruise', col: 2.5, row: 6,
    ranks: [{
      text: 'One heavy cruise missile at a time, at the enemy with the most health: damage x3.5, fire rate x0.3 (direct DPS x1.05), range +40%, blast radius +50%, missile speed -40%.',
      mods: [
        { stat: 'damage', op: 'mul', value: 3.5 }, { stat: 'rate', op: 'mul', value: 0.3 },
        { stat: 'range', op: 'pct', value: 40 }, { stat: 'missile.blast', op: 'pct', value: 50 },
        { stat: 'missile.speed', op: 'mul', value: 0.6 },
      ],
    }],
    cost: [5], requires: [{ tree: P, path: 'cruise', points: 8 }, KEY_LEVEL],
    exclusive: `${P}/spec`, grants: ['missile.cruise'],
    tradeoff: 'Very slow fire and slow missiles: weak enemies are overkilled, and a rush of fast enemies slips past between launches.',
  },
  {
    id: `${P}/seeker-battery`, kind: 'keystone', name: 'Seeker Battery', glyph: 'target', path: 'seeker', col: 4.5, row: 6,
    ranks: [{
      text: 'Seeker missiles: damage x1.25, crit chance +15%, crit damage +0.5x. Every hit marks (+10% damage taken). A missile that kills flies on to the next enemy with full damage, up to 2 times. No blast.',
      mods: [
        { stat: 'damage', op: 'mul', value: 1.25 }, { stat: 'crit', op: 'add', value: 15 },
        { stat: 'critMult', op: 'add', value: 0.5 }, { stat: 'missile.markDamage', op: 'add', value: 10 },
        { stat: 'missile.hunts', op: 'add', value: 2 },
        { stat: 'missile.splash', op: 'mul', value: 0 }, { stat: 'missile.blast', op: 'mul', value: 0 },
      ],
    }],
    cost: [5], requires: [{ tree: P, path: 'seeker', points: 8 }, KEY_LEVEL],
    exclusive: `${P}/spec`, grants: ['missile.hunt', 'missile.mark'],
    tradeoff: 'No blast at all: seekers hit one enemy at a time and do nothing to the crowd around it.',
  },
];

/* ---------- the secondary tree s:missile: homing and pursuit on another weapon's attack (20 points + gateway) ---------- */

const GATEWAY = `${S}/gateway`;

const SECONDARY_STATS: StatDef[] = [
  { id: 'missile.redirects', label: 'Re-targets', base: 0, conditional: true },
  { id: 'missile.seekReach', label: 'Re-target reach', unit: 'tiles', digits: 1, base: 2, conditional: true },
  { id: 'missile.redirectBonus', label: 'Re-targeted damage', unit: '%', base: 0, conditional: true },
  { id: 'missile.tagDamage', label: 'Tag: damage taken', unit: '%', base: 0, conditional: true },
  { id: 'missile.tagTime', label: 'Tag duration', unit: 's', digits: 1, base: 4, conditional: true },
  { id: 'missile.carryOn', label: 'Fly-ons after a kill', base: 0, conditional: true },
  { id: 'missile.carryDamage', label: 'Fly-on damage', unit: '%', base: 60, conditional: true },
  { id: 'missile.tagCrit', label: 'Crit chance on tagged', unit: '%', base: 0, conditional: true },
  { id: 'missile.tagCritMult', label: 'Crit damage on tagged', unit: 'x', digits: 1, base: 0, conditional: true },
];

const SECONDARY_MECHANICS = [
  {
    id: 'missile.redirect', name: 'Pursuit',
    text: 'When its target dies before the attack lands, the attack turns to a new enemy within {missile.seekReach}, up to {missile.redirects} times. Nothing is wasted on empty ground.',
    stats: ['missile.redirects', 'missile.seekReach'],
  },
  {
    id: 'missile.secondWind', name: 'Second Wind',
    text: 'An attack that has turned to a new target deals +{missile.redirectBonus} damage.',
    stats: ['missile.redirectBonus'],
  },
  {
    id: 'missile.overkillGuard', name: 'Overkill Guard',
    text: 'An attack aimed at an enemy that the attacks already on their way will kill turns to another enemy.',
    stats: [],
  },
  {
    id: 'missile.tag', name: 'Tagging',
    text: 'Hits tag the enemy for {missile.tagTime}. Tagged enemies take +{missile.tagDamage} damage from this tower.',
    stats: ['missile.tagDamage', 'missile.tagTime'],
  },
  {
    id: 'missile.relentless', name: 'Relentless Pursuit',
    text: 'An attack that kills its target flies on to the next enemy within {missile.seekReach} with {missile.carryDamage} of its damage, up to {missile.carryOn} times.',
    stats: ['missile.carryOn', 'missile.carryDamage', 'missile.seekReach'],
  },
  {
    id: 'missile.lethalTracking', name: 'Lethal Tracking',
    text: 'Attacks on a tagged enemy find its weak spots: +{missile.tagCrit} crit chance and +{missile.tagCritMult} crit damage.',
    stats: ['missile.tagCrit', 'missile.tagCritMult'],
  },
];

const SECONDARY: NodeDef[] = [
  {
    id: GATEWAY, kind: 'gateway', name: 'Missile Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'This tower\'s attacks learn homing and pursuit. What that does to this weapon is the pairing\'s first effect.' }],
    cost: [2], requires: [{ level: RULES.gateway.level }],
  },
  // ---- Pursuit: attacks follow and re-target (6 points) ----
  {
    id: `${S}/redirect`, kind: 'mechanic', name: 'Redirect', glyph: 'homing', path: 'pursuit', col: 1, row: 1,
    ranks: [
      { text: 'When its target dies first, an attack turns to a new enemy within 2 tiles: 1 more re-target', mods: [{ stat: 'missile.redirects', op: 'add', value: 1 }] },
      { text: 'When its target dies first, an attack turns to a new enemy within 2 tiles: 2 more re-targets', mods: [{ stat: 'missile.redirects', op: 'add', value: 2 }] },
    ],
    cost: [1, 1], requires: [{ node: GATEWAY }], grants: ['missile.redirect'],
  },
  {
    id: `${S}/second-wind`, kind: 'mechanic', name: 'Second Wind', glyph: 'damage', path: 'pursuit', col: 0, row: 2,
    ranks: [{ text: 'An attack that has turned to a new target deals +30% damage', mods: [{ stat: 'missile.redirectBonus', op: 'add', value: 30 }] }],
    cost: [1], requires: [{ node: `${S}/redirect` }], grants: ['missile.secondWind'],
  },
  {
    id: `${S}/long-pursuit`, kind: 'attribute', name: 'Long Pursuit', glyph: 'range', path: 'pursuit', col: 1, row: 3,
    ranks: ranks(3, (r) => ({ text: `Range +${8 * r}%, re-target reach +${(0.5 * r).toFixed(1)} tiles`, mods: [{ stat: 'range', op: 'pct', value: 8 * r }, { stat: 'missile.seekReach', op: 'add', value: 0.5 * r }] })),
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
    ranks: [{ text: 'An attack aimed at an enemy that the attacks already on their way will kill turns to another enemy' }],
    cost: [1], requires: [{ node: `${S}/guided-impact` }], grants: ['missile.overkillGuard'],
  },
  {
    id: `${S}/tagging`, kind: 'mechanic', name: 'Tagging', glyph: 'mark', path: 'tracking', col: 4, row: 3,
    ranks: [
      { text: 'Hits tag the enemy for 4 s; tagged enemies take +8% damage from this tower', mods: [{ stat: 'missile.tagDamage', op: 'add', value: 8 }] },
      { text: 'Hits tag the enemy for 4 s; tagged enemies take +16% damage from this tower', mods: [{ stat: 'missile.tagDamage', op: 'add', value: 16 }] },
    ],
    cost: [1, 1], requires: [{ node: `${S}/guided-impact` }], grants: ['missile.tag'],
  },
  // ---- Keystones (4 points, one of the two) ----
  {
    id: `${S}/relentless`, kind: 'keystone', name: 'Relentless Pursuit', glyph: 'homing', path: 'pursuit', col: 1, row: 4,
    ranks: [{
      text: 'An attack that kills its target flies on to the next enemy within 2 tiles with 60% of its damage, up to 2 times. Fire rate -10%.',
      mods: [{ stat: 'missile.carryOn', op: 'add', value: 2 }, { stat: 'rate', op: 'mul', value: 0.9 }],
    }],
    cost: [4], requires: [{ tree: S, path: 'pursuit', points: 3 }, KEY_LEVEL],
    exclusive: `${S}/spec`, grants: ['missile.relentless'],
    tradeoff: 'Fire rate -10%: the tower trusts each attack to finish more than one enemy.',
  },
  {
    id: `${S}/lethal-tracking`, kind: 'keystone', name: 'Lethal Tracking', glyph: 'lock', path: 'tracking', col: 4, row: 4,
    ranks: [{
      text: 'Attacks on a tagged enemy find its weak spots: +15% crit chance and +0.5x crit damage against it. Every hit tags. Range -10%.',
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
  line: 'Guided missiles that follow their target, never miss and explode on impact.',
  delivery: 'homing',
  base: { damage: 150, rate: 3, range: 14, crit: 5, critMult: 2, 'missile.speed': 16, 'missile.blast': 2, 'missile.splash': 50 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', note: 'Missile damage x fire rate on one target. Blasts, pod missiles, ripples and fly-ons are shown apart.' },
  primary: PRIMARY,
  secondary: {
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
// Every pairing tree: three hybrid nodes in rows 0 and 1 (11 points), two or three hybrid keystones in row 2.
// Hybrid nodes need 4 points in the Missile tree (or one of its paths) and 3 in the secondary tree (gateway + 1).
// Hybrid keystones need level 20, 10 points in the Missile tree, 6 in the secondary and 2 in the pairing tree.

const hybridKeyReqs = (s: string, x: string) => [
  HYBRID_KEY_LEVEL, { tree: P, points: 10 } as const, { tree: s, points: 6 } as const, { tree: x, points: 2 } as const,
] as NodeDef['requires'];

/* ---------- missile+beam: Focused Warheads (owner's three alternatives) ----------
 * Swarm + Beam: heat builds in a moment, but Spread Fire moves off the target and drops it, so Heat Memory matters;
 *   Solar Pursuit with a swarm fills the air with short beams.
 * Cruise + Beam: one heat per slow missile builds slowly; Superheated Warheads and Orbital Strike turn each big
 *   impact into a burning zone.
 * Seeker + Beam: Heat Memory keeps the heat through fly-ons; Thermal Execution strips the armour off a boss. */
const MB = 'x:missile+beam';
const MISSILE_BEAM: PairDef = {
  id: 'missile+beam', primary: 'missile', secondary: 'beam',
  name: 'Focused Warheads',
  text: 'Beam mastery gives the missiles a focusing lens: every hit on the same enemy heats it, and each heat makes the next missiles hit harder.',
  role: 'Burns down one tough enemy at a time; at level 20 picks one of three beam forms.',
  bullets: [
    'Hits on the same enemy build heat: up to +32% damage',
    'Heat is lost when the launcher switches targets',
    'Three exclusive forms: Solar Pursuit, Thermal Execution, Orbital Strike',
  ],
  gateway: {
    text: 'Each hit on the same enemy adds 1 heat, up to 8; each heat gives the next missiles +4% damage. Switching targets drops the heat.',
    grants: ['missile+beam.focus'],
  },
  stats: [
    { id: 'missile+beam.heatPer', label: 'Damage per heat', unit: '%', base: 4, conditional: true },
    { id: 'missile+beam.heatMax', label: 'Max heat', base: 8, conditional: true },
    { id: 'missile+beam.heatKeep', label: 'Heat kept on switch', unit: '%', base: 0, conditional: true },
    { id: 'missile+beam.heatBlast', label: 'Blast damage per heat', unit: '%', base: 0, conditional: true },
    { id: 'missile+beam.flightBeam', label: 'Flight beam damage per second', unit: '%', base: 40, conditional: true },
    { id: 'missile+beam.flightReach', label: 'Flight beam reach', unit: 'tiles', digits: 1, base: 2, conditional: true },
    { id: 'missile+beam.burn', label: 'Burn per second', unit: '%', base: 50, conditional: true },
    { id: 'missile+beam.burnTime', label: 'Burn duration', unit: 's', digits: 1, base: 3, conditional: true },
    { id: 'missile+beam.armorBurn', label: 'Armour burnt per missile', unit: '%', base: 10, conditional: true },
    { id: 'missile+beam.armorBurnMax', label: 'Armour burnt at most', unit: '%', base: 50, conditional: true },
    { id: 'missile+beam.strikeEvery', label: 'Strike every Nth impact', base: 4, lowerIsBetter: true, conditional: true },
    { id: 'missile+beam.strikeDamage', label: 'Strike damage per second', unit: '%', base: 150, conditional: true },
    { id: 'missile+beam.strikeTime', label: 'Strike duration', unit: 's', digits: 1, base: 2, conditional: true },
    { id: 'missile+beam.strikeRadius', label: 'Strike radius', unit: 'tiles', digits: 1, base: 1, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+beam.focus', name: 'Focused Warheads',
      text: 'Each hit on the same enemy adds 1 heat, up to {missile+beam.heatMax}; each heat gives +{missile+beam.heatPer} damage. On a switch of target the tower keeps {missile+beam.heatKeep} of its heat.',
      stats: ['missile+beam.heatPer', 'missile+beam.heatMax', 'missile+beam.heatKeep'],
    },
    {
      id: 'missile+beam.superheated', name: 'Superheated Warheads',
      text: 'Each heat also adds +{missile+beam.heatBlast} blast damage to others.',
      stats: ['missile+beam.heatBlast'],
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
      id: `${MB}/deep-focus`, kind: 'hybrid', name: 'Deep Focus', glyph: 'focus', col: 1, row: 0,
      ranks: [
        { text: 'Max heat +2 (up to +40% damage)', mods: [{ stat: 'missile+beam.heatMax', op: 'add', value: 2 }] },
        { text: 'Max heat +4 (up to +48% damage)', mods: [{ stat: 'missile+beam.heatMax', op: 'add', value: 4 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: `${MB}/heat-memory`, kind: 'hybrid', name: 'Heat Memory', glyph: 'heat', col: 4, row: 0,
      ranks: [
        { text: 'On a switch of target the tower keeps half its heat', mods: [{ stat: 'missile+beam.heatKeep', op: 'add', value: 50 }] },
        { text: 'On a switch of target the tower keeps all its heat', mods: [{ stat: 'missile+beam.heatKeep', op: 'add', value: 100 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'seeker', points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: `${MB}/superheated`, kind: 'hybrid', name: 'Superheated Warheads', glyph: 'blast', col: 2.5, row: 1,
      ranks: [{ text: 'Each heat also adds +3% blast damage to others (+24% at 8 heat)', mods: [{ stat: 'missile+beam.heatBlast', op: 'add', value: 3 }] }],
      cost: [3], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:beam', points: 3 }], grants: ['missile+beam.superheated'],
    },
    {
      id: `${MB}/solar-pursuit`, kind: 'hybridKeystone', name: 'Solar Pursuit', glyph: 'beam', col: 1, row: 2,
      ranks: [{
        text: 'Missiles emit a beam while they fly: each burns the nearest enemy within 2 tiles for 40% of its damage per second until impact. Missile speed -30%.',
        mods: [{ stat: 'missile.speed', op: 'mul', value: 0.7 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:beam', MB), exclusive: `${MB}/keystone`,
      grants: ['missile+beam.solarPursuit'],
      tradeoff: 'Missiles fly 30% slower to keep their beams on: impacts come later and fast enemies are reached late.',
    },
    {
      id: `${MB}/thermal-execution`, kind: 'hybridKeystone', name: 'Thermal Execution', glyph: 'burn', col: 2.5, row: 2,
      ranks: [{
        text: 'Missiles attach to the enemy instead of exploding: impact damage x0.6, then a burn of 50% damage per second for 3 s. Each attached missile burns away 10% of its armour, up to 50%. No blast.',
        mods: [
          { stat: 'damage', op: 'mul', value: 0.6 },
          { stat: 'missile.splash', op: 'mul', value: 0 }, { stat: 'missile.blast', op: 'mul', value: 0 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:beam', MB), exclusive: `${MB}/keystone`,
      grants: ['missile+beam.thermalExecution'],
      tradeoff: 'No blast, and 40% less damage on impact: the rest burns in over 3 s, wasted on enemies that die first.',
    },
    {
      id: `${MB}/orbital-strike`, kind: 'hybridKeystone', name: 'Orbital Strike', glyph: 'star', col: 4, row: 2,
      ranks: [{
        text: 'Every 4th impact calls a beam down on the impact point: it stands 2 s and deals 150% of the missile damage per second to every enemy within 1 tile. Fire rate -20%.',
        mods: [{ stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:beam', MB), exclusive: `${MB}/keystone`,
      grants: ['missile+beam.orbitalStrike'],
      tradeoff: 'Fire rate -20%, and the strike stands still: enemies walk out of it.',
    },
  ],
};

/* ---------- missile+arc: Storm Carrier (owner's name) ----------
 * Swarm + Arc: many missiles in the air means many sparks; Forked Sparks makes a swarm a storm over the road.
 * Cruise + Arc: slow, long flights spark the longest; Static Build-Up and Thunderhead suit it best.
 * Seeker + Arc: fly-ons keep a charged missile in the air longer; Relay Warhead turns each kill into a chain. */
const MA = 'x:missile+arc';
const MISSILE_ARC: PairDef = {
  id: 'missile+arc', primary: 'missile', secondary: 'arc',
  name: 'Storm Carrier',
  text: 'Arc mastery charges the missiles: while they fly they throw sparks of chain lightning at the enemies they pass.',
  role: 'Damages the crowd along the missile\'s path; best where enemies bunch along the road.',
  bullets: [
    'Missiles spark at enemies they fly past',
    'Sparks jump on to more enemies',
    'Two exclusive forms: Thunderhead (more sparks) or Relay Warhead (a chain on impact)',
  ],
  gateway: {
    text: 'Every 0.5 s in flight a missile throws a spark at the nearest enemy within 2 tiles for 20% of its damage; the spark jumps to 1 more enemy.',
    grants: ['missile+arc.storm'],
  },
  stats: [
    { id: 'missile+arc.sparkEvery', label: 'Spark every', unit: 's', digits: 2, base: 0.5, lowerIsBetter: true, conditional: true },
    { id: 'missile+arc.sparkDamage', label: 'Spark damage', unit: '%', base: 20, conditional: true },
    { id: 'missile+arc.sparkJumps', label: 'Spark jumps', base: 1, conditional: true },
    { id: 'missile+arc.sparkReach', label: 'Spark reach', unit: 'tiles', digits: 1, base: 2, conditional: true },
    { id: 'missile+arc.relayJumps', label: 'Relay jumps', base: 5, conditional: true },
    { id: 'missile+arc.relayDamage', label: 'Relay damage', unit: '%', base: 70, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+arc.storm', name: 'Storm Carrier',
      text: 'Every {missile+arc.sparkEvery} in flight a missile throws a spark at the nearest enemy within {missile+arc.sparkReach} for {missile+arc.sparkDamage} of its damage; the spark jumps to {missile+arc.sparkJumps} more enemies.',
      stats: ['missile+arc.sparkEvery', 'missile+arc.sparkDamage', 'missile+arc.sparkJumps', 'missile+arc.sparkReach'],
    },
    {
      id: 'missile+arc.relay', name: 'Relay Warhead',
      text: 'On impact the blast jumps as lightning from the target to up to {missile+arc.relayJumps} enemies within 2 tiles, each taking {missile+arc.relayDamage} of the damage.',
      stats: ['missile+arc.relayJumps', 'missile+arc.relayDamage'],
    },
  ],
  nodes: [
    {
      id: `${MA}/charged-fuel`, kind: 'hybrid', name: 'Charged Fuel', glyph: 'charge', col: 1, row: 0,
      ranks: [
        { text: 'Spark damage +10 points (30% of the damage)', mods: [{ stat: 'missile+arc.sparkDamage', op: 'add', value: 10 }] },
        { text: 'Spark damage +20 points (40% of the damage)', mods: [{ stat: 'missile+arc.sparkDamage', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: `${MA}/forked-sparks`, kind: 'hybrid', name: 'Forked Sparks', glyph: 'chain', col: 4, row: 0,
      ranks: [
        { text: 'Sparks jump to 1 more enemy', mods: [{ stat: 'missile+arc.sparkJumps', op: 'add', value: 1 }] },
        { text: 'Sparks jump to 2 more enemies', mods: [{ stat: 'missile+arc.sparkJumps', op: 'add', value: 2 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'swarm', points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: `${MA}/static-build-up`, kind: 'hybrid', name: 'Static Build-Up', glyph: 'shock', col: 2.5, row: 1,
      ranks: [{ text: 'Sparks come 30% more often (every 0.35 s)', mods: [{ stat: 'missile+arc.sparkEvery', op: 'mul', value: 0.7 }] }],
      cost: [3], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:arc', points: 3 }],
    },
    {
      id: `${MA}/thunderhead`, kind: 'hybridKeystone', name: 'Thunderhead', glyph: 'shock', col: 1.5, row: 2,
      ranks: [{
        text: 'Missiles become flying storms: sparks every 0.2 s, jumping to 2 more enemies. Missile speed -40%, damage -30%.',
        mods: [
          { stat: 'missile+arc.sparkEvery', op: 'mul', value: 0.4 }, { stat: 'missile+arc.sparkJumps', op: 'add', value: 2 },
          { stat: 'missile.speed', op: 'mul', value: 0.6 }, { stat: 'damage', op: 'mul', value: 0.7 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:arc', MA), exclusive: `${MA}/keystone`,
      tradeoff: 'Damage -30% on impact and missiles 40% slower: the storm is in the air, not in the warhead.',
    },
    {
      id: `${MA}/relay-warhead`, kind: 'hybridKeystone', name: 'Relay Warhead', glyph: 'chain', col: 3.5, row: 2,
      ranks: [{
        text: 'The blast no longer spreads in a circle: it jumps as lightning from the target to up to 5 enemies within 2 tiles, 70% damage each. No sparks in flight.',
        mods: [
          { stat: 'missile.splash', op: 'mul', value: 0 }, { stat: 'missile.blast', op: 'mul', value: 0 },
          { stat: 'missile+arc.sparkDamage', op: 'mul', value: 0 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:arc', MA), exclusive: `${MA}/keystone`, grants: ['missile+arc.relay'],
      tradeoff: 'No area blast and no sparks in flight: enemies next to the target are hit only if the lightning picks them.',
    },
  ],
};

/* ---------- missile+railgun: Piercing Pursuit (owner's name) ----------
 * Swarm + Railgun: Needle Pods make every small missile a skewer; good against tight queues.
 * Cruise + Railgun: Hardened Nose drives one heavy warhead through a whole column of tough enemies.
 * Seeker + Railgun: pierced enemies are all marked, and Endless Pursuit never lets a seeker stop. */
const MR = 'x:missile+railgun';
const MISSILE_RAILGUN: PairDef = {
  id: 'missile+railgun', primary: 'missile', secondary: 'railgun',
  name: 'Piercing Pursuit',
  text: 'Railgun mastery hardens the missile nose: a missile punches through its target and pursues a second one before it explodes.',
  role: 'Hits two or more enemies per missile; strong against lines of tough enemies.',
  bullets: [
    'Missiles pass through their first target for full damage',
    'They pursue a new enemy and explode there',
    'Two exclusive forms: Endless Pursuit or Rail Launch',
  ],
  gateway: {
    text: 'A missile passes through its first target for full damage without exploding, then pursues a new enemy within 3 tiles and explodes there for 60% of its damage.',
    grants: ['missile+railgun.pursuit'],
  },
  stats: [
    { id: 'missile+railgun.pierces', label: 'Pierces', base: 1, conditional: true },
    { id: 'missile+railgun.pierceDamage', label: 'Damage after piercing', unit: '%', base: 60, conditional: true },
    { id: 'missile+railgun.reach', label: 'Pursuit reach', unit: 'tiles', digits: 1, base: 3, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+railgun.pursuit', name: 'Piercing Pursuit',
      text: 'A missile passes through {missile+railgun.pierces} enemies without exploding, each time pursuing a new enemy within {missile+railgun.reach}. Every enemy after the first takes {missile+railgun.pierceDamage} of the damage; the last one gets the blast.',
      stats: ['missile+railgun.pierces', 'missile+railgun.pierceDamage', 'missile+railgun.reach'],
    },
    {
      id: 'missile+railgun.needlePods', name: 'Needle Pods',
      text: 'Pod missiles and ripple missiles pierce and pursue like the main missile.',
      stats: [],
    },
    {
      id: 'missile+railgun.railLaunch', name: 'Rail Launch',
      text: 'Missiles leave the tube on rails and pierce every enemy on the straight line to their target for full damage, then explode on it. They no longer pursue after the target.',
      stats: [],
    },
  ],
  nodes: [
    {
      id: `${MR}/tungsten-core`, kind: 'hybrid', name: 'Tungsten Core', glyph: 'pierce', col: 1, row: 0,
      ranks: [
        { text: 'Damage after piercing +10 points (70%)', mods: [{ stat: 'missile+railgun.pierceDamage', op: 'add', value: 10 }] },
        { text: 'Damage after piercing +20 points (80%)', mods: [{ stat: 'missile+railgun.pierceDamage', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:railgun', points: 3 }],
    },
    {
      id: `${MR}/hardened-nose`, kind: 'hybrid', name: 'Hardened Nose', glyph: 'armor', col: 4, row: 0,
      ranks: [
        { text: 'Missiles pierce 1 more enemy', mods: [{ stat: 'missile+railgun.pierces', op: 'add', value: 1 }] },
        { text: 'Missiles pierce 2 more enemies', mods: [{ stat: 'missile+railgun.pierces', op: 'add', value: 2 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:railgun', points: 3 }],
    },
    {
      id: `${MR}/needle-pods`, kind: 'hybrid', name: 'Needle Pods', glyph: 'split', col: 2.5, row: 1,
      ranks: [{ text: 'Pod missiles and ripple missiles pierce and pursue like the main missile' }],
      cost: [3], requires: [{ tree: P, path: 'swarm', points: 4 }, { tree: 's:railgun', points: 3 }],
      grants: ['missile+railgun.needlePods'],
    },
    {
      id: `${MR}/endless-pursuit`, kind: 'hybridKeystone', name: 'Endless Pursuit', glyph: 'homing', col: 1.5, row: 2,
      ranks: [{
        text: 'Missiles pierce up to 6 more enemies, pursuing each in turn, with +10 points damage after piercing; the blast comes at the end. Fire rate -35%.',
        mods: [
          { stat: 'missile+railgun.pierces', op: 'add', value: 6 }, { stat: 'missile+railgun.pierceDamage', op: 'add', value: 10 },
          { stat: 'rate', op: 'mul', value: 0.65 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:railgun', MR), exclusive: `${MR}/keystone`,
      tradeoff: 'Fire rate -35%: one missile does the work of several, but the tower answers a sudden rush slowly.',
    },
    {
      id: `${MR}/rail-launch`, kind: 'hybridKeystone', name: 'Rail Launch', glyph: 'railgun', col: 3.5, row: 2,
      ranks: [{
        text: 'Missiles leave on rails at 3x speed and pierce every enemy on the straight line to their target for full damage, then explode on it. No pursuit after the target. Range -15%.',
        mods: [{ stat: 'missile.speed', op: 'mul', value: 3 }, { stat: 'range', op: 'mul', value: 0.85 }, { stat: 'missile+railgun.pierces', op: 'mul', value: 0 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:railgun', MR), exclusive: `${MR}/keystone`, grants: ['missile+railgun.railLaunch'],
      tradeoff: 'Range -15% and no pursuit after the target: it only pierces what stands between the tower and its target.',
    },
  ],
};

/* ---------- missile+gunner: Belt-Fed Launcher (designed here; the catalogue has none) ----------
 * Gunner lends repetition and attack frequency: the launcher reloads faster the longer it keeps firing.
 * Swarm + Gunner: the fastest launcher in the game; Missile Hail on a Swarm Launcher meets the fire rate cap.
 * Cruise + Gunner: Heavy Feed makes each slow launch count twice, so a Cruise Missile ramps up too.
 * Seeker + Gunner: Steady Feed keeps the bonus through fly-ons; Reload Surge answers each kill with a volley. */
const MG = 'x:missile+gunner';
const MISSILE_GUNNER: PairDef = {
  id: 'missile+gunner', primary: 'missile', secondary: 'gunner',
  name: 'Belt-Fed Launcher',
  text: 'Gunner mastery feeds the launcher like a gun: every launch speeds up the next, so the longer it fires, the faster it reloads.',
  role: 'Sustained fire against long waves; slow to get going at the start of each wave.',
  bullets: [
    'Each launch: fire rate +4%, up to +40%',
    'The bonus fades after 1.5 s without a target',
    'Two exclusive forms: Missile Hail or Reload Surge',
  ],
  gateway: {
    text: 'Every launch speeds up the next: fire rate +4% per launch, up to +40%. The bonus fades after 1.5 s without a target.',
    grants: ['missile+gunner.feed'],
  },
  stats: [
    { id: 'missile+gunner.feedPer', label: 'Fire rate per launch', unit: '%', digits: 1, base: 4, conditional: true },
    { id: 'missile+gunner.feedMax', label: 'Belt feed at most', unit: '%', base: 40, conditional: true },
    { id: 'missile+gunner.feedFade', label: 'Feed fades after', unit: 's', digits: 1, base: 1.5, conditional: true },
    { id: 'missile+gunner.surge', label: 'Missiles in a surge', base: 3, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+gunner.feed', name: 'Belt Feed',
      text: 'Every launch gives fire rate +{missile+gunner.feedPer}, up to +{missile+gunner.feedMax}. The bonus fades after {missile+gunner.feedFade} without a target.',
      stats: ['missile+gunner.feedPer', 'missile+gunner.feedMax', 'missile+gunner.feedFade'],
    },
    {
      id: 'missile+gunner.surge', name: 'Reload Surge',
      text: 'When a target dies, the next {missile+gunner.surge} missiles launch at once, with no reload.',
      stats: ['missile+gunner.surge'],
    },
  ],
  nodes: [
    {
      id: `${MG}/long-belt`, kind: 'hybrid', name: 'Long Belt', glyph: 'ammo', col: 1, row: 0,
      ranks: [
        { text: 'Belt feed at most +10 points (+50%)', mods: [{ stat: 'missile+gunner.feedMax', op: 'add', value: 10 }] },
        { text: 'Belt feed at most +20 points (+60%)', mods: [{ stat: 'missile+gunner.feedMax', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:gunner', points: 3 }],
    },
    {
      id: `${MG}/steady-feed`, kind: 'hybrid', name: 'Steady Feed', glyph: 'duration', col: 4, row: 0,
      ranks: [
        { text: 'The feed bonus fades after 3 s without a target, not 1.5 s', mods: [{ stat: 'missile+gunner.feedFade', op: 'add', value: 1.5 }] },
        { text: 'The feed bonus fades after 4.5 s without a target, not 1.5 s', mods: [{ stat: 'missile+gunner.feedFade', op: 'add', value: 3 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'seeker', points: 4 }, { tree: 's:gunner', points: 3 }],
    },
    {
      id: `${MG}/heavy-feed`, kind: 'hybrid', name: 'Heavy Feed', glyph: 'reload', col: 2.5, row: 1,
      ranks: [{ text: 'Each launch feeds twice as much: fire rate +8% per launch', mods: [{ stat: 'missile+gunner.feedPer', op: 'pct', value: 100 }] }],
      cost: [3], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:gunner', points: 3 }],
    },
    {
      id: `${MG}/missile-hail`, kind: 'hybridKeystone', name: 'Missile Hail', glyph: 'rate', col: 1.5, row: 2,
      ranks: [{
        text: 'Fire rate x1.8, damage per missile x0.55, belt feed at most +20 points. Blast radius -30%.',
        mods: [
          { stat: 'rate', op: 'mul', value: 1.8 }, { stat: 'damage', op: 'mul', value: 0.55 },
          { stat: 'missile+gunner.feedMax', op: 'add', value: 20 }, { stat: 'missile.blast', op: 'mul', value: 0.7 },
        ],
      }],
      cost: [5], requires: hybridKeyReqs('s:gunner', MG), exclusive: `${MG}/keystone`,
      tradeoff: 'Each missile deals 45% less damage and its blast is 30% smaller; the power is only there once the belt is running.',
    },
    {
      id: `${MG}/reload-surge`, kind: 'hybridKeystone', name: 'Reload Surge', glyph: 'overload', col: 3.5, row: 2,
      ranks: [{
        text: 'When a target dies, the next 3 missiles launch at once with no reload, and the feed bonus is kept. Fire rate -10%.',
        mods: [{ stat: 'rate', op: 'mul', value: 0.9 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:gunner', MG), exclusive: `${MG}/keystone`, grants: ['missile+gunner.surge'],
      tradeoff: 'Fire rate -10%: against one enemy that does not die, the surge never comes.',
    },
  ],
};

/* ---------- missile+cannon: Impact Warheads (designed here; the catalogue has none) ----------
 * Cannon lends impact and detonation: wider blasts that stop enemies in their tracks, and kills that explode.
 * Swarm + Cannon: Bursting Pods give every pod a full blast; many small staggers keep a crowd in place.
 * Cruise + Cannon: Packed Charge and Airburst make the cruise missile the widest blast in the game.
 * Seeker + Cannon: the Seeker Battery has no blast, so it gains little from the blast nodes; Chain Reaction still
 *   works on its kills (a Seeker that wants Cannon should take Chain Reaction). */
const MC = 'x:missile+cannon';
const MISSILE_CANNON: PairDef = {
  id: 'missile+cannon', primary: 'missile', secondary: 'cannon',
  name: 'Impact Warheads',
  text: 'Cannon mastery packs the missiles like shells: the blast is wider, hits harder and stops enemies in their tracks for a moment.',
  role: 'Crowd damage and control: wide blasts that hold groups in place.',
  bullets: [
    'Blast radius +25%, blast damage +15 points',
    'Enemies in the blast are stopped for 0.2 s',
    'Two exclusive forms: Airburst or Chain Reaction',
  ],
  gateway: {
    text: 'Blast radius +25%, blast damage to others +15 points; enemies in the blast are stopped for 0.2 s.',
    mods: [{ stat: 'missile.blast', op: 'pct', value: 25 }, { stat: 'missile.splash', op: 'add', value: 15 }],
    grants: ['missile+cannon.impact'],
  },
  stats: [
    { id: 'missile+cannon.stagger', label: 'Blast stops enemies for', unit: 's', digits: 1, base: 0.2, conditional: true },
    { id: 'missile+cannon.chainDamage', label: 'Chain blast damage', unit: '%', base: 60, conditional: true },
    { id: 'missile+cannon.chainDepth', label: 'Chain blasts deep', base: 3, conditional: true },
    { id: 'missile+cannon.chainRadius', label: 'Chain blast radius', unit: 'tiles', digits: 1, base: 1, conditional: true },
  ],
  mechanics: [
    {
      id: 'missile+cannon.impact', name: 'Impact Warheads',
      text: 'Enemies in the blast are stopped for {missile+cannon.stagger}.',
      stats: ['missile+cannon.stagger'],
    },
    {
      id: 'missile+cannon.burstingPods', name: 'Bursting Pods',
      text: 'Pod missiles and ripple missiles explode with the full blast of the main missile.',
      stats: [],
    },
    {
      id: 'missile+cannon.airburst', name: 'Airburst',
      text: 'Missiles burst above the target: everyone in the blast takes the same damage as the target.',
      stats: [],
    },
    {
      id: 'missile+cannon.chain', name: 'Chain Reaction',
      text: 'An enemy killed by a blast explodes in turn for {missile+cannon.chainDamage} of the missile damage within {missile+cannon.chainRadius}; these blasts set off more, up to {missile+cannon.chainDepth} deep.',
      stats: ['missile+cannon.chainDamage', 'missile+cannon.chainRadius', 'missile+cannon.chainDepth'],
    },
  ],
  nodes: [
    {
      id: `${MC}/shock-front`, kind: 'hybrid', name: 'Shock Front', glyph: 'stagger', col: 1, row: 0,
      ranks: [
        { text: 'Enemies in the blast are stopped 0.1 s longer (0.3 s)', mods: [{ stat: 'missile+cannon.stagger', op: 'add', value: 0.1 }] },
        { text: 'Enemies in the blast are stopped 0.2 s longer (0.4 s)', mods: [{ stat: 'missile+cannon.stagger', op: 'add', value: 0.2 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: `${MC}/packed-charge`, kind: 'hybrid', name: 'Packed Charge', glyph: 'blast', col: 4, row: 0,
      ranks: [
        { text: 'Blast damage to others +10 points', mods: [{ stat: 'missile.splash', op: 'add', value: 10 }] },
        { text: 'Blast damage to others +20 points', mods: [{ stat: 'missile.splash', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: P, path: 'cruise', points: 4 }, { tree: 's:cannon', points: 3 }],
    },
    {
      id: `${MC}/bursting-pods`, kind: 'hybrid', name: 'Bursting Pods', glyph: 'cannon', col: 2.5, row: 1,
      ranks: [{ text: 'Pod missiles and ripple missiles explode with the full blast of the main missile' }],
      cost: [3], requires: [{ tree: P, path: 'swarm', points: 4 }, { tree: 's:cannon', points: 3 }],
      grants: ['missile+cannon.burstingPods'],
    },
    {
      id: `${MC}/airburst`, kind: 'hybridKeystone', name: 'Airburst', glyph: 'radius', col: 1.5, row: 2,
      ranks: [{
        text: 'Missiles burst above the target: blast radius +80%, and everyone in the blast takes the same damage as the target. Damage -25%.',
        mods: [{ stat: 'missile.blast', op: 'pct', value: 80 }, { stat: 'damage', op: 'mul', value: 0.75 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:cannon', MC), exclusive: `${MC}/keystone`, grants: ['missile+cannon.airburst'],
      tradeoff: 'Damage -25%: the burst spreads the warhead out, so a lone tough enemy takes less.',
    },
    {
      id: `${MC}/chain-reaction`, kind: 'hybridKeystone', name: 'Chain Reaction', glyph: 'blast', col: 3.5, row: 2,
      ranks: [{
        text: 'An enemy killed by a blast explodes in turn for 60% of the missile damage within 1 tile; these set off more, up to 3 deep. Fire rate -20%.',
        mods: [{ stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: hybridKeyReqs('s:cannon', MC), exclusive: `${MC}/keystone`, grants: ['missile+cannon.chain'],
      tradeoff: 'Fire rate -20%: the chain needs kills, so against a few tough enemies it does nothing.',
    },
  ],
};

export const PAIRS: PairDef[] = [MISSILE_GUNNER, MISSILE_CANNON, MISSILE_RAILGUN, MISSILE_ARC, MISSILE_BEAM];
