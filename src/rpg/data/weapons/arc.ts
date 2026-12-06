// Arc: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Owner: the Arc's designer. Rules: src/rpg/data/README.md. Numbers are provisional.
//
// The Arc fires electrical bolts: a bolt strikes its target, then jumps on to nearby enemies. On one target it
// has about two thirds of the Gunner's direct DPS (110 x 3/s = 330 against 480); it pays that back in jumps.
//
// ---- For the other designers: what `s:arc` gives your pairings (all ids have the prefix `arc.`) ----
// Stats (every one is conditional; the base value applies from the gateway on):
//   arc.chargePerHit  10    charge one hit adds to the enemy it hits. Scale it to your hit rate in your gateway
//                           (a slow, heavy primary wants `mul` 3 to 5; the Gunner at 10 hits/s is the yardstick).
//   arc.chargeMax     100   charge an enemy holds before it discharges (lower is better).
//   arc.discharge     150   damage of a discharge, in % of the tower's Damage, dealt to the charged enemy.
//   arc.jumps         2     enemies a discharge (or a jumping hit) jumps on to, one after another.
//   arc.jumpRange     8     how far one jump reaches (range units, 4 per tile: 2 tiles).
//   arc.jumpShare     50    damage each jump carries, in % of the discharge or hit it comes from.
//   arc.shockTime     0     stun a discharge puts on the charged enemy, in seconds (from the Shock node).
//   arc.conductShare  0     % of a hit's charge that each jump also leaves on the enemy it reaches.
//   arc.cascadeDepth  0     how many discharges may set one another off in a row (Runaway Current keystone).
// Mechanics (grant them from your gateway or nodes; the tree's own nodes grant the last four):
//   arc.charge        hits build charge; a full enemy discharges and the discharge jumps (the usual gateway).
//   arc.jump          every hit jumps on directly (for primaries that hit rarely and hard).
//   arc.shock         discharges stun.
//   arc.conduction    jumps spread charge, so charge propagates through a crowd.
//   arc.chainReaction a jump that fills an enemy's charge makes it discharge too.
//   arc.capacitor     twice the charge needed, far bigger discharges with more jumps.
import type { NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';

/** Ranks of a plain attribute node: `n` ranks of `step` each, totals in text and mods. */
function steps(n: number, step: number, label: string, stat: string, op: 'add' | 'pct', unit = '%'): RankDef[] {
  return Array.from({ length: n }, (_, i) => {
    const v = Math.round(step * (i + 1) * 100) / 100;
    const sign = v >= 0 ? '+' : '';
    return { text: `${label} ${sign}${v}${unit}`, mods: [{ stat, op, value: v }] };
  });
}

/* ================================ primary: p:arc ================================ */

const PRIMARY_STATS: StatDef[] = [
  { id: 'arc.chainJumps', label: 'Jumps', integer: true, min: 0, conditional: true },
  { id: 'arc.chainRange', label: 'Jump range', digits: 1, conditional: true },
  { id: 'arc.chainShare', label: 'Jump damage', unit: '%', min: 0, conditional: true },
  { id: 'arc.chainGrowth', label: 'Growth per jump', unit: '%', conditional: true },
  { id: 'arc.forkChance', label: 'Fork chance', unit: '%', min: 0, max: 100, conditional: true },
  { id: 'arc.reboundShare', label: 'Rebound damage', unit: '%', conditional: true },
  // Stun chance is capped at 100%. Bosses will need a stun rule from the lead (shorter stuns or immunity after a stun).
  { id: 'arc.stunChance', label: 'Stun chance', unit: '%', min: 0, max: 100, conditional: true },
  { id: 'arc.stunTime', label: 'Stun', unit: 's', digits: 1, conditional: true },
  { id: 'arc.overloadEvery', label: 'Bolts per overload', lowerIsBetter: true, integer: true, min: 0, conditional: true },
  { id: 'arc.overloadMult', label: 'Overload damage', unit: 'x', digits: 1, conditional: true },
  { id: 'arc.ionize', label: 'Ionized: damage taken', unit: '%', conditional: true },
  { id: 'arc.hvStunned', label: 'Damage to stunned', unit: '%', conditional: true },
  { id: 'arc.linkTime', label: 'Link duration', unit: 's', digits: 1, conditional: true },
  { id: 'arc.linkDamage', label: 'Link damage per second', unit: '%', conditional: true },
  { id: 'arc.linkMax', label: 'Links at once', integer: true, min: 0, conditional: true },
  { id: 'arc.sparkShare', label: 'Death spark damage', unit: '%', conditional: true },
];

const PRIMARY_MECHANICS = [
  {
    id: 'arc.chain', name: 'Jumping Bolt',
    text: 'Each bolt strikes its target, then jumps up to {arc.chainJumps} times to the nearest enemy not yet hit within {arc.chainRange}. Each jump deals {arc.chainShare}% of the hit.',
    stats: ['arc.chainJumps', 'arc.chainRange', 'arc.chainShare'],
  },
  {
    id: 'arc.fork', name: 'Forking',
    text: 'At each jump the bolt has a {arc.forkChance}% chance to fork: a second jump leaves the same enemy for another one. Forks do not fork again.',
    stats: ['arc.forkChance'],
  },
  {
    id: 'arc.rebound', name: 'Rebound',
    text: 'When no new enemy is within jump range, the jump returns to an enemy already hit, with {arc.reboundShare}% of its damage.',
    stats: ['arc.reboundShare'],
  },
  {
    id: 'arc.chainLightning', name: 'Chain Lightning',
    text: 'Jumps grow along the chain: each jump deals {arc.chainGrowth}% of the hit more than the jump before it.',
    stats: ['arc.chainGrowth', 'arc.chainJumps', 'arc.chainShare'],
  },
  {
    id: 'arc.stun', name: 'Stunning Shock',
    text: 'A hit has a {arc.stunChance}% chance to stun its enemy for {arc.stunTime}s.',
    stats: ['arc.stunChance', 'arc.stunTime'],
  },
  {
    id: 'arc.overload', name: 'Overload',
    text: 'Every {arc.overloadEvery}th bolt is overloaded: x{arc.overloadMult} damage on its target and its jumps, and it always stuns.',
    stats: ['arc.overloadEvery', 'arc.overloadMult'],
  },
  {
    id: 'arc.ionizeMark', name: 'Ionized',
    text: "A bolt's first target takes +{arc.ionize}% damage from this tower for 3 s.",
    stats: ['arc.ionize'],
  },
  {
    id: 'arc.highVoltage', name: 'High Voltage',
    text: 'Fewer, heavier bolts. Hits on a stunned enemy deal +{arc.hvStunned}% damage.',
    stats: ['arc.hvStunned', 'arc.stunChance', 'arc.stunTime'],
  },
  {
    id: 'arc.link', name: 'Static Link',
    text: 'Enemies joined by a jump stay linked for {arc.linkTime}s. A link deals {arc.linkDamage}% of the tower\'s damage per second to the enemy at each end. At most {arc.linkMax} links at once.',
    stats: ['arc.linkTime', 'arc.linkDamage', 'arc.linkMax'],
  },
  {
    id: 'arc.deathSpark', name: 'Death Spark',
    text: 'When a linked enemy dies, its links pass to the nearest enemy within jump range, and a spark of {arc.sparkShare}% of the tower\'s damage strikes it.',
    stats: ['arc.sparkShare'],
  },
  {
    id: 'arc.teslaNetwork', name: 'Tesla Network',
    text: 'Links no longer fade while both ends are in the tower\'s range. Each bolt joins its targets to the network, up to {arc.linkMax} links.',
    stats: ['arc.linkMax', 'arc.linkDamage'],
  },
];

const ROOT = 'p:arc/root';
const SPEC = 'p:arc/spec';

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'mechanic', name: 'Arc Emitter', glyph: 'arc', col: 2.5, row: 0,
    ranks: [{ text: 'Bolts strike their target and jump to 2 more enemies, each jump with 70% of the hit' }],
    cost: [1], grants: ['arc.chain'],
  },

  // ---- Chaining: more and longer jumps; strong against crowds, weak against a lone enemy ----
  {
    id: 'p:arc/conductive-air', kind: 'attribute', name: 'Conductive Air', glyph: 'range', path: 'chain', col: 0, row: 1,
    ranks: steps(3, 15, 'Jump range', 'arc.chainRange', 'pct'), cost: [1, 1, 1],
    requires: [{ node: ROOT }],
  },
  {
    id: 'p:arc/extra-jump', kind: 'mechanic', name: 'Extra Jump', glyph: 'chain', path: 'chain', col: 1, row: 2,
    ranks: [
      { text: 'Jumps +1', mods: [{ stat: 'arc.chainJumps', op: 'add', value: 1 }] },
      { text: 'Jumps +2', mods: [{ stat: 'arc.chainJumps', op: 'add', value: 2 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:arc/conductive-air' }],
  },
  {
    id: 'p:arc/sustained-current', kind: 'attribute', name: 'Sustained Current', glyph: 'charge', path: 'chain', col: 0, row: 3,
    ranks: steps(3, 6, 'Jump damage', 'arc.chainShare', 'add', ' points'), cost: [1, 1, 1],
    requires: [{ node: 'p:arc/conductive-air' }],
  },
  {
    id: 'p:arc/forking-bolt', kind: 'mechanic', name: 'Forking Bolt', glyph: 'split', path: 'chain', col: 1, row: 4,
    ranks: [
      { text: 'At each jump, 15% chance that the bolt forks into a second jump', mods: [{ stat: 'arc.forkChance', op: 'add', value: 15 }] },
      { text: 'At each jump, 30% chance that the bolt forks into a second jump', mods: [{ stat: 'arc.forkChance', op: 'add', value: 30 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:arc/extra-jump' }], grants: ['arc.fork'],
  },
  {
    id: 'p:arc/rebound', kind: 'mechanic', name: 'Rebound', glyph: 'multi', path: 'chain', col: 0, row: 5,
    ranks: [{ text: 'With no new enemy in reach, a jump returns to an enemy already hit with 50% of its damage', mods: [{ stat: 'arc.reboundShare', op: 'add', value: 50 }] }],
    cost: [2], requires: [{ node: 'p:arc/sustained-current' }], grants: ['arc.rebound'],
  },
  {
    id: 'p:arc/chain-lightning', kind: 'keystone', name: 'Chain Lightning', glyph: 'chain', path: 'chain', col: 0.5, row: 6,
    ranks: [{
      text: 'Jumps +3 and jump range +25%. Each jump deals 10% of the hit more than the one before. Damage -25%',
      mods: [
        { stat: 'arc.chainJumps', op: 'add', value: 3 },
        { stat: 'arc.chainRange', op: 'pct', value: 25 },
        { stat: 'arc.chainGrowth', op: 'add', value: 10 },
        { stat: 'damage', op: 'mul', value: 0.75 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:arc', path: 'chain', points: 8 }, { level: 12 }], exclusive: SPEC,
    grants: ['arc.chainLightning'],
    tradeoff: 'The first target takes a quarter less damage: weaker against a lone strong enemy.',
  },

  // ---- Voltage: fewer jumps, heavy hits that stun and overload; strong against single tough enemies ----
  {
    id: 'p:arc/step-up-coils', kind: 'attribute', name: 'Step-Up Coils', glyph: 'damage', path: 'voltage', col: 2, row: 1,
    ranks: steps(3, 12, 'Damage', 'damage', 'pct'), cost: [1, 1, 1],
    requires: [{ node: ROOT }],
  },
  {
    id: 'p:arc/stunning-shock', kind: 'mechanic', name: 'Stunning Shock', glyph: 'shock', path: 'voltage', col: 3, row: 2,
    ranks: [
      { text: 'Hits have a 15% chance to stun for 0.4 s', mods: [{ stat: 'arc.stunChance', op: 'add', value: 15 }, { stat: 'arc.stunTime', op: 'add', value: 0.4 }] },
      { text: 'Hits have a 25% chance to stun for 0.5 s', mods: [{ stat: 'arc.stunChance', op: 'add', value: 25 }, { stat: 'arc.stunTime', op: 'add', value: 0.5 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:arc/step-up-coils' }], grants: ['arc.stun'],
  },
  {
    id: 'p:arc/spark-gap', kind: 'attribute', name: 'Spark Gap', glyph: 'crit', path: 'voltage', col: 2, row: 3,
    ranks: steps(3, 4, 'Crit chance', 'crit', 'add', ' points'), cost: [1, 1, 1],
    requires: [{ node: 'p:arc/step-up-coils' }],
  },
  {
    id: 'p:arc/overload', kind: 'mechanic', name: 'Overload', glyph: 'overload', path: 'voltage', col: 3, row: 4,
    ranks: [{
      text: 'Every 5th bolt is overloaded: x2.5 damage and it always stuns',
      mods: [{ stat: 'arc.overloadEvery', op: 'add', value: 5 }, { stat: 'arc.overloadMult', op: 'add', value: 2.5 }],
    }],
    cost: [3], requires: [{ node: 'p:arc/stunning-shock' }], grants: ['arc.overload'],
  },
  {
    id: 'p:arc/ionize', kind: 'mechanic', name: 'Ionize', glyph: 'mark', path: 'voltage', col: 2, row: 5,
    ranks: [
      { text: "A bolt's first target takes +10% damage from this tower for 3 s", mods: [{ stat: 'arc.ionize', op: 'add', value: 10 }] },
      { text: "A bolt's first target takes +20% damage from this tower for 3 s", mods: [{ stat: 'arc.ionize', op: 'add', value: 20 }] },
    ],
    cost: [1, 1], requires: [{ node: 'p:arc/spark-gap' }], grants: ['arc.ionizeMark'],
  },
  {
    id: 'p:arc/high-voltage', kind: 'keystone', name: 'High Voltage', glyph: 'overload', path: 'voltage', col: 2.5, row: 6,
    ranks: [{
      text: 'Damage x1.7, jump damage +30 points, hits have +20% stun chance (0.3 s at least), +50% damage to stunned enemies. Fire rate -30%, half the jumps (rounded down)',
      mods: [
        { stat: 'damage', op: 'mul', value: 1.7 },
        { stat: 'arc.chainShare', op: 'add', value: 30 },
        { stat: 'arc.stunChance', op: 'add', value: 20 },
        { stat: 'arc.stunTime', op: 'add', value: 0.3 },
        { stat: 'arc.hvStunned', op: 'add', value: 50 },
        { stat: 'rate', op: 'mul', value: 0.7 },
        { stat: 'arc.chainJumps', op: 'mul', value: 0.5 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:arc', path: 'voltage', points: 8 }, { level: 12 }], exclusive: SPEC,
    grants: ['arc.stun', 'arc.highVoltage'],
    tradeoff: 'Fires 30% slower and loses half its jumps: it no longer clears crowds and breaks single tough enemies.',
  },

  // ---- Network: standing links between enemies that keep damaging; strong against slow, dense waves ----
  {
    id: 'p:arc/long-arc', kind: 'attribute', name: 'Long Arc', glyph: 'range', path: 'network', col: 4, row: 1,
    ranks: steps(3, 8, 'Range', 'range', 'pct'), cost: [1, 1, 1],
    requires: [{ node: ROOT }],
  },
  {
    id: 'p:arc/static-link', kind: 'mechanic', name: 'Static Link', glyph: 'lock', path: 'network', col: 5, row: 2,
    ranks: [{
      text: "Enemies joined by a jump stay linked for 2 s; each link deals 40% of the tower's damage per second to both ends; at most 4 links",
      mods: [
        { stat: 'arc.linkTime', op: 'add', value: 2 },
        { stat: 'arc.linkDamage', op: 'add', value: 40 },
        { stat: 'arc.linkMax', op: 'add', value: 4 },
      ],
    }],
    cost: [2], requires: [{ node: 'p:arc/long-arc' }], grants: ['arc.link'],
  },
  {
    id: 'p:arc/quick-recharge', kind: 'attribute', name: 'Quick Recharge', glyph: 'rate', path: 'network', col: 4, row: 3,
    ranks: steps(3, 10, 'Fire rate', 'rate', 'pct'), cost: [1, 1, 1],
    requires: [{ node: 'p:arc/long-arc' }],
  },
  {
    id: 'p:arc/lingering-charge', kind: 'attribute', name: 'Lingering Charge', glyph: 'duration', path: 'network', col: 5, row: 4,
    ranks: [1, 2, 3].map((r) => ({
      text: `Link duration +${r} s, link damage +${10 * r} points`,
      mods: [{ stat: 'arc.linkTime', op: 'add' as const, value: r }, { stat: 'arc.linkDamage', op: 'add' as const, value: 10 * r }],
    })),
    cost: [1, 1, 1], requires: [{ node: 'p:arc/static-link' }],
  },
  {
    id: 'p:arc/death-spark', kind: 'mechanic', name: 'Death Spark', glyph: 'shock', path: 'network', col: 4, row: 5,
    ranks: [
      { text: "When a linked enemy dies, its links pass on to the nearest enemy and a spark of 60% damage strikes it", mods: [{ stat: 'arc.sparkShare', op: 'add', value: 60 }] },
      { text: "When a linked enemy dies, its links pass on to the nearest enemy and a spark of 120% damage strikes it", mods: [{ stat: 'arc.sparkShare', op: 'add', value: 120 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:arc/lingering-charge' }], grants: ['arc.deathSpark'],
  },
  {
    id: 'p:arc/tesla-network', kind: 'keystone', name: 'Tesla Network', glyph: 'chain', path: 'network', col: 4.5, row: 6,
    ranks: [{
      text: 'Links last while both ends are in range; links at once +4, link damage +30 points. Fire rate -25%, damage -15%',
      mods: [
        { stat: 'arc.linkMax', op: 'add', value: 4 },
        { stat: 'arc.linkDamage', op: 'add', value: 30 },
        { stat: 'rate', op: 'mul', value: 0.75 },
        { stat: 'damage', op: 'mul', value: 0.85 },
      ],
    }],
    cost: [5],
    requires: [{ tree: 'p:arc', path: 'network', points: 8 }, { node: 'p:arc/static-link' }, { level: 12 }],
    exclusive: SPEC, grants: ['arc.teslaNetwork'],
    tradeoff: 'Its bolts are slower and weaker: the network does the killing, so fast enemies that leave range escape it.',
  },
];

/* ================================ secondary: s:arc ================================ */

const SECONDARY_STATS: StatDef[] = [
  { id: 'arc.chargePerHit', label: 'Charge per hit', base: 10, min: 0, conditional: true },
  { id: 'arc.chargeMax', label: 'Charge to discharge', base: 100, lowerIsBetter: true, min: 1, conditional: true },
  { id: 'arc.discharge', label: 'Discharge damage', unit: '%', base: 150, conditional: true },
  { id: 'arc.jumps', label: 'Jumps', base: 2, integer: true, min: 0, conditional: true },
  { id: 'arc.jumpRange', label: 'Jump range', digits: 1, base: 8, conditional: true },
  { id: 'arc.jumpShare', label: 'Jump damage', unit: '%', base: 50, min: 0, conditional: true },
  { id: 'arc.shockTime', label: 'Discharge stun', unit: 's', digits: 1, base: 0, conditional: true },
  { id: 'arc.conductShare', label: 'Charge passed by jumps', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  // Capped at 5, or one discharge could clear a screen by itself.
  { id: 'arc.cascadeDepth', label: 'Discharges in a row', base: 0, integer: true, min: 0, max: 5, conditional: true },
];

const SECONDARY_MECHANICS = [
  {
    id: 'arc.charge', name: 'Charge and Discharge',
    text: "Each hit adds {arc.chargePerHit} charge to the enemy. At {arc.chargeMax} it discharges: {arc.discharge}% of the tower's damage to it, then {arc.jumps} jumps to enemies within {arc.jumpRange}, each with {arc.jumpShare}% of the discharge.",
    stats: ['arc.chargePerHit', 'arc.chargeMax', 'arc.discharge', 'arc.jumps', 'arc.jumpRange', 'arc.jumpShare'],
  },
  {
    id: 'arc.jump', name: 'Jumping Hits',
    text: "Every hit jumps on to {arc.jumps} enemies within {arc.jumpRange}, one after another, each jump with {arc.jumpShare}% of the hit's damage.",
    stats: ['arc.jumps', 'arc.jumpRange', 'arc.jumpShare'],
  },
  {
    id: 'arc.shock', name: 'Shock',
    text: 'A discharge stuns the charged enemy for {arc.shockTime}s.',
    stats: ['arc.shockTime'],
  },
  {
    id: 'arc.conduction', name: 'Conduction',
    text: 'Each jump also leaves {arc.conductShare}% of a hit\'s charge on the enemy it reaches, so charge spreads through the crowd.',
    stats: ['arc.conductShare', 'arc.chargePerHit'],
  },
  {
    id: 'arc.chainReaction', name: 'Runaway Current',
    text: 'An enemy whose charge a jump fills discharges at once. Up to {arc.cascadeDepth} discharges can set one another off.',
    stats: ['arc.cascadeDepth', 'arc.conductShare'],
  },
  {
    id: 'arc.capacitor', name: 'Capacitor Burst',
    text: 'Discharges are rare and violent: {arc.chargeMax} charge, {arc.discharge}% damage, {arc.jumps} jumps, and a stun of {arc.shockTime}s.',
    stats: ['arc.chargeMax', 'arc.discharge', 'arc.jumps', 'arc.shockTime'],
  },
];

const GATE = 's:arc/gateway';

const SECONDARY_NODES: NodeDef[] = [
  {
    id: GATE, kind: 'gateway', name: 'Arc Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Unlocks Arc mastery: charge builds on enemies and discharges as jumping lightning. What it does at once depends on the primary weapon' }],
    cost: [2], requires: [{ level: 8 }],
  },
  // ---- Charge: build charge faster, bigger discharges ----
  {
    id: 's:arc/static-build-up', kind: 'attribute', name: 'Static Build-Up', glyph: 'charge', path: 'charge', col: 1, row: 1,
    ranks: steps(3, 15, 'Charge per hit', 'arc.chargePerHit', 'pct'), cost: [1, 1, 1],
    requires: [{ node: GATE }],
  },
  {
    id: 's:arc/heavy-discharge', kind: 'attribute', name: 'Heavy Discharge', glyph: 'damage', path: 'charge', col: 0.5, row: 2,
    ranks: steps(2, 30, 'Discharge damage', 'arc.discharge', 'add', ' points'), cost: [1, 1],
    requires: [{ node: 's:arc/static-build-up' }],
  },
  {
    id: 's:arc/shock', kind: 'mechanic', name: 'Shock', glyph: 'shock', path: 'charge', col: 1.5, row: 3,
    ranks: [{ text: 'Discharges stun the charged enemy for 0.4 s', mods: [{ stat: 'arc.shockTime', op: 'add', value: 0.4 }] }],
    cost: [1], requires: [{ node: 's:arc/static-build-up' }], grants: ['arc.shock'],
  },
  // ---- Conduction: more, longer, stronger jumps; charge that spreads ----
  {
    id: 's:arc/strong-current', kind: 'attribute', name: 'Strong Current', glyph: 'chain', path: 'conduction', col: 4, row: 1,
    ranks: steps(2, 10, 'Jump damage', 'arc.jumpShare', 'add', ' points'), cost: [1, 1],
    requires: [{ node: GATE }],
  },
  {
    id: 's:arc/long-jump', kind: 'mechanic', name: 'Long Jump', glyph: 'range', path: 'conduction', col: 4.5, row: 2,
    ranks: [
      { text: 'Jumps +1, jump range +15%', mods: [{ stat: 'arc.jumps', op: 'add', value: 1 }, { stat: 'arc.jumpRange', op: 'pct', value: 15 }] },
      { text: 'Jumps +2, jump range +30%', mods: [{ stat: 'arc.jumps', op: 'add', value: 2 }, { stat: 'arc.jumpRange', op: 'pct', value: 30 }] },
    ],
    cost: [1, 1], requires: [{ node: 's:arc/strong-current' }],
  },
  {
    id: 's:arc/conduction', kind: 'mechanic', name: 'Conduction', glyph: 'split', path: 'conduction', col: 3.5, row: 3,
    ranks: [{ text: "Each jump leaves 50% of a hit's charge on the enemy it reaches", mods: [{ stat: 'arc.conductShare', op: 'add', value: 50 }] }],
    cost: [2], requires: [{ node: 's:arc/strong-current' }], grants: ['arc.conduction'],
  },
  // ---- keystones: two ways to specialise the lent mechanic ----
  {
    id: 's:arc/runaway-current', kind: 'keystone', name: 'Runaway Current', glyph: 'chain', path: 'conduction', col: 4, row: 4,
    ranks: [{
      text: 'Jumps leave +50% of a hit\'s charge; an enemy a jump fills discharges at once, up to 3 in a row. Discharge damage -30%',
      mods: [
        { stat: 'arc.conductShare', op: 'add', value: 50 },
        { stat: 'arc.cascadeDepth', op: 'add', value: 3 },
        { stat: 'arc.discharge', op: 'mul', value: 0.7 },
      ],
    }],
    cost: [4], requires: [{ tree: 's:arc', path: 'conduction', points: 4 }, { level: 12 }], exclusive: 's:arc/spec',
    grants: ['arc.conduction', 'arc.chainReaction'],
    tradeoff: 'Each discharge hits 30% softer; it pays off only in crowds where discharges set one another off.',
  },
  {
    id: 's:arc/capacitor-burst', kind: 'keystone', name: 'Capacitor Burst', glyph: 'overload', path: 'charge', col: 1, row: 4,
    ranks: [{
      text: 'Charge to discharge x2, discharge damage x2.2, jumps +2, discharges stun for +0.6 s',
      mods: [
        { stat: 'arc.chargeMax', op: 'mul', value: 2 },
        { stat: 'arc.discharge', op: 'mul', value: 2.2 },
        { stat: 'arc.jumps', op: 'add', value: 2 },
        { stat: 'arc.shockTime', op: 'add', value: 0.6 },
      ],
    }],
    cost: [4], requires: [{ tree: 's:arc', path: 'charge', points: 4 }, { level: 12 }], exclusive: 's:arc/spec',
    grants: ['arc.shock', 'arc.capacitor'],
    tradeoff: 'Enemies need twice the charge: discharges come half as often, and weak enemies die before they discharge.',
  },
];

/* ================================ the weapon ================================ */

export const WEAPON: WeaponDef = {
  id: 'arc',
  name: 'Arc',
  line: 'Electrical bolts that jump from enemy to enemy. Less on one target, much more on a crowd.',
  delivery: 'chain',
  base: {
    damage: 110, rate: 3, range: 12, crit: 5, critMult: 2,
    'arc.chainJumps': 2, 'arc.chainRange': 8, 'arc.chainShare': 70, 'arc.chainGrowth': 0,
    'arc.forkChance': 0, 'arc.reboundShare': 0, 'arc.stunChance': 0, 'arc.stunTime': 0,
    'arc.overloadEvery': 0, 'arc.overloadMult': 0, 'arc.ionize': 0, 'arc.hvStunned': 0,
    'arc.linkTime': 0, 'arc.linkDamage': 0, 'arc.linkMax': 0, 'arc.sparkShare': 0,
  },
  stats: PRIMARY_STATS,
  mechanics: PRIMARY_MECHANICS,
  primary: PRIMARY,
  secondary: {
    signature: 'Chaining: hits charge enemies, and charged enemies discharge into nearby ones',
    paths: [{ id: 'charge', name: 'Charge' }, { id: 'conduction', name: 'Conduction' }],
    stats: SECONDARY_STATS,
    mechanics: SECONDARY_MECHANICS,
    nodes: SECONDARY_NODES,
  },
};

/* ================================ pairings: arc + <secondary> ================================ */

const HK = 20; // RULES.hybridKeystoneLevel

// Arc + Cannon, the owner's Cascade Detonation.
// Chain Lightning: long chains bank the most energy, so the final blast is huge and lands far from the tower.
// High Voltage: one or two jumps; a small blast, but a stunned final target cannot walk out of it.
// Tesla Network: blasts land in the middle of the links; Chain Demolition turns every linked enemy into a bomb.
const ARC_CANNON: PairDef = {
  id: 'arc+cannon', primary: 'arc', secondary: 'cannon',
  name: 'Cascade Detonation',
  text: 'Each jump of a bolt stores explosive energy. The last enemy of the chain detonates and the blast hits everything around it.',
  role: 'Crowd clearing that hits hardest at the far end of the chain.',
  bullets: ['The last enemy of every chain explodes', 'Longer chains, bigger explosions', 'Blasts hit enemies the jumps missed'],
  gateway: {
    text: "The last enemy of each chain detonates: 40% of the hit's damage plus 20% per jump made, in a radius of 1 tile",
    grants: ['arc+cannon.cascade'],
  },
  stats: [
    { id: 'arc+cannon.blast', label: 'Final blast', unit: '%', base: 40, conditional: true },
    { id: 'arc+cannon.perJump', label: 'Blast per jump', unit: '%', base: 20, conditional: true },
    { id: 'arc+cannon.radius', label: 'Blast radius', digits: 1, base: 4, conditional: true },
    { id: 'arc+cannon.blastStun', label: 'Blast stun', unit: 's', digits: 1, base: 0, conditional: true },
    { id: 'arc+cannon.loops', label: 'Restarts per bolt', base: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+cannon.cascade', name: 'Cascade Detonation',
      text: "The last enemy of a chain explodes for {arc+cannon.blast}% of the hit's damage plus {arc+cannon.perJump}% per jump, in radius {arc+cannon.radius}.",
      stats: ['arc+cannon.blast', 'arc+cannon.perJump', 'arc+cannon.radius'],
    },
    {
      id: 'arc+cannon.stagger', name: 'Concussive blast',
      text: 'The final blast stuns the enemies it hits for {arc+cannon.blastStun}s.',
      stats: ['arc+cannon.blastStun'],
    },
    {
      id: 'arc+cannon.demolition', name: 'Chain Demolition',
      text: 'Every enemy on the chain explodes as the bolt leaves it, not only the last one.',
      stats: ['arc+cannon.blast', 'arc+cannon.perJump', 'arc+cannon.radius'],
    },
    {
      id: 'arc+cannon.finalCharge', name: 'Final Charge',
      text: 'Jumps deal little damage and store it all: the final blast carries {arc+cannon.perJump}% per jump.',
      stats: ['arc+cannon.perJump', 'arc+cannon.radius'],
    },
    {
      id: 'arc+cannon.loop', name: 'Detonation Loop',
      text: 'When the final blast kills an enemy, a new chain starts from it, up to {arc+cannon.loops} times per bolt.',
      stats: ['arc+cannon.loops'],
    },
  ],
  nodes: [
    {
      id: 'x:arc+cannon/volatile-charge', kind: 'hybrid', name: 'Volatile Charge', glyph: 'blast', col: 1, row: 0,
      ranks: [
        { text: 'Blast per jump +10 points', mods: [{ stat: 'arc+cannon.perJump', op: 'add', value: 10 }] },
        { text: 'Blast per jump +20 points', mods: [{ stat: 'arc+cannon.perJump', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: [{ tree: 'p:arc', path: 'chain', points: 3 }, { tree: 's:cannon', points: 4 }],
    },
    {
      id: 'x:arc+cannon/wide-blast', kind: 'hybrid', name: 'Wide Blast', glyph: 'radius', col: 2.5, row: 0,
      ranks: steps(2, 25, 'Blast radius', 'arc+cannon.radius', 'pct'),
      cost: [2, 2], requires: [{ tree: 'p:arc', points: 6 }, { tree: 's:cannon', points: 5 }],
    },
    {
      id: 'x:arc+cannon/concussive-blast', kind: 'hybrid', name: 'Concussive Blast', glyph: 'stagger', col: 4, row: 0,
      ranks: [{ text: 'The final blast stuns the enemies it hits for 0.5 s', mods: [{ stat: 'arc+cannon.blastStun', op: 'add', value: 0.5 }] }],
      cost: [3], requires: [{ tree: 'p:arc', path: 'voltage', points: 4 }, { tree: 's:cannon', points: 4 }],
      grants: ['arc+cannon.stagger'],
    },
    {
      id: 'x:arc+cannon/chain-demolition', kind: 'hybridKeystone', name: 'Chain Demolition', glyph: 'blast', col: 1, row: 2,
      ranks: [{
        text: 'Every enemy on the chain explodes, not only the last. Final blast and blast per jump -50%',
        mods: [{ stat: 'arc+cannon.blast', op: 'mul', value: 0.5 }, { stat: 'arc+cannon.perJump', op: 'mul', value: 0.5 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+cannon', points: 4 }], exclusive: 'x:arc+cannon/keystone',
      grants: ['arc+cannon.demolition'],
      tradeoff: 'Each explosion is half as strong: a carpet of small blasts instead of one big one.',
    },
    {
      id: 'x:arc+cannon/final-charge', kind: 'hybridKeystone', name: 'Final Charge', glyph: 'overload', col: 2.5, row: 2,
      ranks: [{
        text: 'Blast per jump x3, blast radius +50%. Jump damage x0.3',
        mods: [
          { stat: 'arc+cannon.perJump', op: 'mul', value: 3 },
          { stat: 'arc+cannon.radius', op: 'pct', value: 50 },
          { stat: 'arc.chainShare', op: 'mul', value: 0.3 },
        ],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+cannon', points: 4 }], exclusive: 'x:arc+cannon/keystone',
      grants: ['arc+cannon.finalCharge'],
      tradeoff: 'Jumps barely hurt the enemies they pass: everything rides on the one explosion at the end.',
    },
    {
      id: 'x:arc+cannon/detonation-loop', kind: 'hybridKeystone', name: 'Detonation Loop', glyph: 'chain', col: 4, row: 2,
      ranks: [{
        text: 'When the final blast kills, a new chain starts from that enemy, up to 2 times per bolt. Blast radius -30%',
        mods: [{ stat: 'arc+cannon.loops', op: 'add', value: 2 }, { stat: 'arc+cannon.radius', op: 'mul', value: 0.7 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+cannon', points: 4 }], exclusive: 'x:arc+cannon/keystone',
      grants: ['arc+cannon.loop'],
      tradeoff: 'Smaller blasts; it needs kills to keep going, so it is weak against tough enemies.',
    },
  ],
};

// Arc + Beam, the owner's Lightning Tether: links that stay after the strike, and (the Beam's focusing) grow
// stronger the longer they hold.
// Chain Lightning: many jumps make many tethers at once, spread thin across the crowd.
// High Voltage: one or two tethers, but on heavy hits: Focal Tether makes it a boss killer.
// Tesla Network: the natural partner; Focused Links lets its links ramp like tethers.
const ARC_BEAM: PairDef = {
  id: 'arc+beam', primary: 'arc', secondary: 'beam',
  name: 'Lightning Tether',
  text: 'After a bolt strikes, the enemies it joined stay tethered by electricity. A tether keeps damaging both ends and grows stronger the longer it holds.',
  role: 'Damage that keeps working between shots, best against dense and slow waves.',
  bullets: ['Tethers stay between enemies after the strike', 'Tethers grow stronger while they hold', 'Damage keeps flowing between bolts'],
  gateway: {
    text: "Enemies joined by a jump stay tethered for 2 s. A tether deals 20% of the tower's damage per second to both ends, +25% for every second it holds (at most +100%)",
    grants: ['arc+beam.tether'],
  },
  stats: [
    { id: 'arc+beam.tetherTime', label: 'Tether duration', unit: 's', digits: 1, base: 2, conditional: true },
    { id: 'arc+beam.tetherDamage', label: 'Tether damage per second', unit: '%', base: 20, conditional: true },
    { id: 'arc+beam.ramp', label: 'Growth per second', unit: '%', base: 25, conditional: true },
    { id: 'arc+beam.rampMax', label: 'Most growth', unit: '%', base: 100, conditional: true },
    { id: 'arc+beam.snap', label: 'Snap damage', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+beam.tether', name: 'Lightning Tether',
      text: "Enemies joined by a jump stay tethered for {arc+beam.tetherTime}s. A tether deals {arc+beam.tetherDamage}% of the tower's damage per second to both ends, growing {arc+beam.ramp}% per second up to +{arc+beam.rampMax}%.",
      stats: ['arc+beam.tetherTime', 'arc+beam.tetherDamage', 'arc+beam.ramp', 'arc+beam.rampMax'],
    },
    {
      id: 'arc+beam.focusedLinks', name: 'Focused Links',
      text: 'Static links grow stronger the longer they hold, as tethers do.',
      stats: ['arc+beam.ramp', 'arc+beam.rampMax'],
    },
    {
      id: 'arc+beam.web', name: 'Tether Web',
      text: 'Tethers no longer fade while both ends are in the tower\'s range.',
      stats: ['arc+beam.tetherDamage'],
    },
    {
      id: 'arc+beam.focal', name: 'Focal Tether',
      text: "Every tether pours its damage into the bolt's first target instead of its two ends.",
      stats: ['arc+beam.tetherDamage', 'arc+beam.rampMax'],
    },
    {
      id: 'arc+beam.snapLine', name: 'Snap Line',
      text: 'A tether at full strength snaps: {arc+beam.snap}% of the tower\'s damage to both ends at once, and both are stunned for 0.5 s.',
      stats: ['arc+beam.snap'],
    },
  ],
  nodes: [
    {
      id: 'x:arc+beam/steady-current', kind: 'hybrid', name: 'Steady Current', glyph: 'duration', col: 1, row: 0,
      ranks: steps(2, 1, 'Tether duration', 'arc+beam.tetherTime', 'add', ' s'),
      cost: [2, 2], requires: [{ tree: 'p:arc', points: 4 }, { tree: 's:beam', points: 3 }],
    },
    {
      id: 'x:arc+beam/accumulator', kind: 'hybrid', name: 'Accumulator', glyph: 'focus', col: 2.5, row: 0,
      ranks: [1, 2].map((r) => ({
        text: `Growth per second +${15 * r} points, most growth +${50 * r} points`,
        mods: [{ stat: 'arc+beam.ramp', op: 'add' as const, value: 15 * r }, { stat: 'arc+beam.rampMax', op: 'add' as const, value: 50 * r }],
      })),
      cost: [2, 2], requires: [{ tree: 'p:arc', points: 4 }, { tree: 's:beam', points: 5 }],
    },
    {
      id: 'x:arc+beam/focused-links', kind: 'hybrid', name: 'Focused Links', glyph: 'lock', col: 4, row: 0,
      ranks: [{ text: 'Static links grow stronger the longer they hold, as tethers do' }],
      cost: [3], requires: [{ tree: 'p:arc', path: 'network', points: 4 }, { tree: 's:beam', points: 4 }],
      grants: ['arc+beam.focusedLinks'],
    },
    {
      id: 'x:arc+beam/tether-web', kind: 'hybridKeystone', name: 'Tether Web', glyph: 'chain', col: 1, row: 2,
      ranks: [{
        text: 'Tethers last while both ends are in range; tether damage +10 points. Fire rate -30%',
        mods: [{ stat: 'arc+beam.tetherDamage', op: 'add', value: 10 }, { stat: 'rate', op: 'mul', value: 0.7 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+beam', points: 4 }], exclusive: 'x:arc+beam/keystone',
      grants: ['arc+beam.web'],
      tradeoff: 'Fewer bolts: new enemies join the web slowly, and fast ones run out of range.',
    },
    {
      id: 'x:arc+beam/focal-tether', kind: 'hybridKeystone', name: 'Focal Tether', glyph: 'focus', col: 2.5, row: 2,
      ranks: [{
        text: "All tethers pour their damage into the bolt's first target; most growth +100 points. Tethers no longer hurt their other ends",
        mods: [{ stat: 'arc+beam.rampMax', op: 'add', value: 100 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+beam', points: 4 }], exclusive: 'x:arc+beam/keystone',
      grants: ['arc+beam.focal'],
      tradeoff: 'The crowd is no longer hurt by tethers: all their damage goes to one enemy.',
    },
    {
      id: 'x:arc+beam/snap-line', kind: 'hybridKeystone', name: 'Snap Line', glyph: 'shock', col: 4, row: 2,
      ranks: [{
        text: "A tether at full strength snaps for 250% of the tower's damage to both ends and stuns them 0.5 s. Tether duration -50%",
        mods: [{ stat: 'arc+beam.snap', op: 'add', value: 250 }, { stat: 'arc+beam.tetherTime', op: 'mul', value: 0.5 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+beam', points: 4 }], exclusive: 'x:arc+beam/keystone',
      grants: ['arc+beam.snapLine'],
      tradeoff: 'Tethers last half as long, so only fast growth reaches the snap.',
    },
  ],
};

// Arc + Gunner: the Gunner's repetition turns the bolt into a rapid volley, and repeated strikes on one enemy
// make the chains from it stronger.
// Chain Lightning: many small bolts each start a long chain; Scatter Volley spreads them over the crowd.
// High Voltage: the volley gives back the fire rate High Voltage takes; Hammer Bolt fits its heavy hits.
// Tesla Network: many bolts refresh links often; Storm Gatling keeps the network fed.
const ARC_GUNNER: PairDef = {
  id: 'arc+gunner', primary: 'arc', secondary: 'gunner',
  name: 'Storm Volley',
  text: 'The Arc fires its bolts in rapid volleys of smaller bolts. Every bolt in a row on the same enemy makes the jumps from it stronger.',
  role: 'Steady pressure on the lead enemy, with chains that grow while it holds its aim.',
  bullets: ['Twice the bolts at a little over half the damage', 'Bolts on the same enemy build up jump damage', 'Switching target loses the build-up'],
  gateway: {
    text: 'Fire rate x2, damage x0.55. Each bolt on the same enemy as the last adds +4 points of jump damage, up to 5 times; lost on a new target',
    mods: [{ stat: 'rate', op: 'mul', value: 2 }, { stat: 'damage', op: 'mul', value: 0.55 }],
    grants: ['arc+gunner.volley'],
  },
  stats: [
    { id: 'arc+gunner.stackShare', label: 'Jump damage per stack', unit: '%', base: 4, conditional: true },
    { id: 'arc+gunner.stackMax', label: 'Most stacks', base: 5, conditional: true },
    { id: 'arc+gunner.stackHold', label: 'Stacks kept after switching', unit: 's', digits: 1, base: 0, conditional: true },
    { id: 'arc+gunner.sprayEvery', label: 'Spray: every Nth bolt', base: 0, lowerIsBetter: true, conditional: true },
    // Spin-up: with Gunner rate nodes on top, fire rate can reach about 20/s; keep the cap of 40/s in the model.
    { id: 'arc+gunner.spinMax', label: 'Spin-up at most', unit: '%', base: 0, conditional: true },
    { id: 'arc+gunner.hammerEvery', label: 'Hammer: every Nth bolt', base: 0, lowerIsBetter: true, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+gunner.volley', name: 'Storm Volley',
      text: 'Each bolt on the same enemy as the last adds +{arc+gunner.stackShare} points of jump damage, up to {arc+gunner.stackMax} times. Stacks are lost on a new target after {arc+gunner.stackHold}s.',
      stats: ['arc+gunner.stackShare', 'arc+gunner.stackMax', 'arc+gunner.stackHold'],
    },
    {
      id: 'arc+gunner.spray', name: 'Spark Spray',
      text: 'Every {arc+gunner.sprayEvery}th bolt forks at every jump.',
      stats: ['arc+gunner.sprayEvery'],
    },
    {
      id: 'arc+gunner.spin', name: 'Storm Gatling',
      text: 'While it keeps firing, fire rate climbs to +{arc+gunner.spinMax}% over 3 s; it falls back when the tower has no target.',
      stats: ['arc+gunner.spinMax'],
    },
    {
      id: 'arc+gunner.hammer', name: 'Hammer Bolt',
      text: 'Every {arc+gunner.hammerEvery}th bolt is a hammer: x4 damage and 2 more jumps.',
      stats: ['arc+gunner.hammerEvery'],
    },
    {
      id: 'arc+gunner.scatter', name: 'Scatter Volley',
      text: 'Bolts in a row start at different enemies in range, so the chains cover the whole crowd. Stacks count every bolt, whatever it hits.',
      stats: ['arc+gunner.stackShare', 'arc+gunner.stackMax'],
    },
  ],
  nodes: [
    {
      id: 'x:arc+gunner/rolling-thunder', kind: 'hybrid', name: 'Rolling Thunder', glyph: 'multi', col: 1, row: 0,
      ranks: [1, 2].map((r) => ({
        text: `Jump damage per stack +${2 * r} points, most stacks +${2 * r}`,
        mods: [{ stat: 'arc+gunner.stackShare', op: 'add' as const, value: 2 * r }, { stat: 'arc+gunner.stackMax', op: 'add' as const, value: 2 * r }],
      })),
      cost: [2, 2], requires: [{ tree: 'p:arc', path: 'chain', points: 3 }, { tree: 's:gunner', points: 4 }],
    },
    {
      id: 'x:arc+gunner/held-charge', kind: 'hybrid', name: 'Held Charge', glyph: 'duration', col: 2.5, row: 0,
      ranks: steps(2, 1, 'Stacks kept after switching target', 'arc+gunner.stackHold', 'add', ' s'),
      cost: [2, 2], requires: [{ tree: 'p:arc', points: 4 }, { tree: 's:gunner', points: 3 }],
    },
    {
      id: 'x:arc+gunner/spark-spray', kind: 'hybrid', name: 'Spark Spray', glyph: 'split', col: 4, row: 0,
      ranks: [{ text: 'Every 8th bolt forks at every jump', mods: [{ stat: 'arc+gunner.sprayEvery', op: 'add', value: 8 }] }],
      cost: [3], requires: [{ tree: 'p:arc', points: 6 }, { tree: 's:gunner', points: 5 }],
      grants: ['arc+gunner.spray'],
    },
    {
      id: 'x:arc+gunner/storm-gatling', kind: 'hybridKeystone', name: 'Storm Gatling', glyph: 'spin', col: 1, row: 2,
      ranks: [{
        text: 'Fire rate climbs to +60% over 3 s of firing. Jump damage -15 points',
        mods: [{ stat: 'arc+gunner.spinMax', op: 'add', value: 60 }, { stat: 'arc.chainShare', op: 'add', value: -15 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+gunner', points: 4 }], exclusive: 'x:arc+gunner/keystone',
      grants: ['arc+gunner.spin'],
      tradeoff: 'Each jump is weaker, and the speed is lost whenever the tower has nothing to shoot.',
    },
    {
      id: 'x:arc+gunner/hammer-bolt', kind: 'hybridKeystone', name: 'Hammer Bolt', glyph: 'overload', col: 2.5, row: 2,
      ranks: [{
        text: 'Every 6th bolt is a hammer: x4 damage and 2 more jumps. Fire rate -20%',
        mods: [{ stat: 'arc+gunner.hammerEvery', op: 'add', value: 6 }, { stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+gunner', points: 4 }], exclusive: 'x:arc+gunner/keystone',
      grants: ['arc+gunner.hammer'],
      tradeoff: 'Fewer bolts per second; the damage comes in heavy beats.',
    },
    {
      id: 'x:arc+gunner/scatter-volley', kind: 'hybridKeystone', name: 'Scatter Volley', glyph: 'target', col: 4, row: 2,
      ranks: [{
        text: 'Bolts in a row start at different enemies; stacks count every bolt. Damage -15%',
        mods: [{ stat: 'damage', op: 'mul', value: 0.85 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+gunner', points: 4 }], exclusive: 'x:arc+gunner/keystone',
      grants: ['arc+gunner.scatter'],
      tradeoff: 'No focus: the lead enemy no longer takes every bolt, and each bolt hits 15% softer.',
    },
  ],
};

// Arc + Missile: the Missile's pursuit frees the chain from its short reach: jumps that find nothing nearby
// fly on as homing sparks.
// Chain Lightning: many jumps on a thin wave become many sparks; Hunter Swarm suits it best.
// High Voltage: few, heavy jumps; Pursuit Lock sends the leftovers back into the one tough target.
// Tesla Network: sparks reach far enemies and link them into the network across the whole range.
const ARC_MISSILE: PairDef = {
  id: 'arc+missile', primary: 'arc', secondary: 'missile',
  name: 'Seeker Sparks',
  text: 'Jumps no longer die when no enemy is close: they fly on as homing sparks that hunt down enemies further away.',
  role: 'Chains that still pay off on thin, spread-out waves.',
  bullets: ['Unused jumps become homing sparks', 'Sparks hunt enemies far from the chain', 'Good against spread-out waves'],
  gateway: {
    text: 'When no enemy is within jump range, the remaining jumps fly on as homing sparks that reach up to 4 tiles, each with 60% of a jump\'s damage',
    grants: ['arc+missile.seek'],
  },
  stats: [
    { id: 'arc+missile.seekRange', label: 'Spark reach', digits: 1, base: 16, conditional: true },
    { id: 'arc+missile.sparkShare', label: 'Spark damage', unit: '%', base: 60, conditional: true },
    { id: 'arc+missile.sparkBlast', label: 'Spark blast', unit: '%', base: 0, conditional: true },
    { id: 'arc+missile.swarm', label: 'Sparks per bolt', base: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+missile.seek', name: 'Seeker Sparks',
      text: "Jumps that find no enemy within jump range become homing sparks that reach {arc+missile.seekRange}, each with {arc+missile.sparkShare}% of a jump's damage.",
      stats: ['arc+missile.seekRange', 'arc+missile.sparkShare'],
    },
    {
      id: 'arc+missile.priority', name: 'Target Priority',
      text: 'Jumps and sparks pick the enemy with the most health in reach instead of the nearest.',
      stats: [],
    },
    {
      id: 'arc+missile.warhead', name: 'Warhead Sparks',
      text: 'A spark bursts where it lands: {arc+missile.sparkBlast}% of its damage to enemies within half a tile.',
      stats: ['arc+missile.sparkBlast'],
    },
    {
      id: 'arc+missile.hunterSwarm', name: 'Hunter Swarm',
      text: 'Every bolt also launches {arc+missile.swarm} homing sparks at other enemies in range; each starts its own chain of 1 jump.',
      stats: ['arc+missile.swarm', 'arc+missile.sparkShare'],
    },
    {
      id: 'arc+missile.relentless', name: 'Relentless Bolt',
      text: 'The chain ignores jump range: every jump hunts the nearest enemy not yet hit, anywhere within the spark reach.',
      stats: ['arc+missile.seekRange'],
    },
    {
      id: 'arc+missile.lock', name: 'Pursuit Lock',
      text: "Jumps with no new enemy to reach turn back and strike the bolt's first target, at full jump damage.",
      stats: [],
    },
  ],
  nodes: [
    {
      id: 'x:arc+missile/long-pursuit', kind: 'hybrid', name: 'Long Pursuit', glyph: 'homing', col: 1, row: 0,
      ranks: steps(2, 25, 'Spark reach', 'arc+missile.seekRange', 'pct'),
      cost: [2, 2], requires: [{ tree: 'p:arc', points: 4 }, { tree: 's:missile', points: 3 }],
    },
    {
      id: 'x:arc+missile/target-priority', kind: 'hybrid', name: 'Target Priority', glyph: 'target', col: 2.5, row: 0,
      ranks: [{ text: 'Jumps and sparks pick the enemy with the most health in reach' }],
      cost: [2], requires: [{ tree: 'p:arc', points: 4 }, { tree: 's:missile', points: 4 }],
      grants: ['arc+missile.priority'],
    },
    {
      id: 'x:arc+missile/warhead-sparks', kind: 'hybrid', name: 'Warhead Sparks', glyph: 'blast', col: 4, row: 0,
      ranks: [
        { text: 'Sparks burst on landing for 40% of their damage around them', mods: [{ stat: 'arc+missile.sparkBlast', op: 'add', value: 40 }] },
        { text: 'Sparks burst on landing for 80% of their damage around them', mods: [{ stat: 'arc+missile.sparkBlast', op: 'add', value: 80 }] },
      ],
      cost: [3, 3], requires: [{ tree: 'p:arc', path: 'chain', points: 4 }, { tree: 's:missile', points: 5 }],
      grants: ['arc+missile.warhead'],
    },
    {
      id: 'x:arc+missile/hunter-swarm', kind: 'hybridKeystone', name: 'Hunter Swarm', glyph: 'multi', col: 1, row: 2,
      ranks: [{
        text: 'Every bolt also launches 3 homing sparks at other enemies, each starting a chain of 1 jump. Damage -35%',
        mods: [{ stat: 'arc+missile.swarm', op: 'add', value: 3 }, { stat: 'damage', op: 'mul', value: 0.65 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+missile', points: 4 }], exclusive: 'x:arc+missile/keystone',
      grants: ['arc+missile.hunterSwarm'],
      tradeoff: 'The main bolt is a third weaker: power spread across the board instead of on the lead enemy.',
    },
    {
      id: 'x:arc+missile/relentless-bolt', kind: 'hybridKeystone', name: 'Relentless Bolt', glyph: 'homing', col: 2.5, row: 2,
      ranks: [{
        text: 'Every jump hunts the nearest new enemy anywhere within spark reach; spark reach +25%. Fire rate -25%',
        mods: [{ stat: 'arc+missile.seekRange', op: 'pct', value: 25 }, { stat: 'rate', op: 'mul', value: 0.75 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+missile', points: 4 }], exclusive: 'x:arc+missile/keystone',
      grants: ['arc+missile.relentless'],
      tradeoff: 'A quarter fewer bolts; each one travels far but slowly from enemy to enemy.',
    },
    {
      id: 'x:arc+missile/pursuit-lock', kind: 'hybridKeystone', name: 'Pursuit Lock', glyph: 'lock', col: 4, row: 2,
      ranks: [{
        text: "Leftover jumps turn back into the bolt's first target at full jump damage. Jump damage -20 points",
        mods: [{ stat: 'arc.chainShare', op: 'add', value: -20 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+missile', points: 4 }], exclusive: 'x:arc+missile/keystone',
      grants: ['arc+missile.lock'],
      tradeoff: 'Every jump is weaker; it pays off only when the first target is alone or very tough.',
    },
  ],
};

// Arc + Railgun: the Railgun's penetration makes each jump a straight lance that strikes every enemy between
// its two ends.
// Chain Lightning: long jumps through a packed lane hit many enemies twice; Lance Chain multiplies that.
// High Voltage: one heavy jump, but Breach Bolt drives the first hit through the whole line first.
// Tesla Network: links lie along the lances, so enemies walking the lane cross them.
const ARC_RAILGUN: PairDef = {
  id: 'arc+railgun', primary: 'arc', secondary: 'railgun',
  name: 'Lancing Arc',
  text: 'Each jump becomes a straight lance of lightning. It strikes every enemy on the line between its two ends, not only the one it jumps to.',
  role: 'Chains that rake a packed lane, hitting enemies between the jumps.',
  bullets: ['Jumps strike everything on their line', 'Best on narrow, crowded lanes', 'Lances weaken the armour of what they cross'],
  gateway: {
    text: "Every jump also strikes each enemy on the line between its two ends, with 40% of the jump's damage",
    grants: ['arc+railgun.lance'],
  },
  stats: [
    { id: 'arc+railgun.lineShare', label: 'Line damage', unit: '%', base: 40, conditional: true },
    { id: 'arc+railgun.overpen', label: 'Bolt pierces on', digits: 1, base: 0, conditional: true },
    { id: 'arc+railgun.breach', label: 'Breached: damage taken', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+railgun.lance', name: 'Lancing Arc',
      text: "Every jump strikes each enemy on its line with {arc+railgun.lineShare}% of the jump's damage.",
      stats: ['arc+railgun.lineShare'],
    },
    {
      id: 'arc+railgun.overpenetration', name: 'Overpenetration',
      text: "The bolt goes on past its first target for {arc+railgun.overpen}, striking each enemy on that line with the hit's full damage.",
      stats: ['arc+railgun.overpen'],
    },
    {
      id: 'arc+railgun.breaching', name: 'Breaching Current',
      text: 'Enemies struck by a lance take +{arc+railgun.breach}% damage from this tower for 3 s.',
      stats: ['arc+railgun.breach'],
    },
    {
      id: 'arc+railgun.lanceChain', name: 'Lance Chain',
      text: 'Jumps reach twice as far, and lances strike with {arc+railgun.lineShare}% of the jump.',
      stats: ['arc+railgun.lineShare', 'arc.chainRange'],
    },
    {
      id: 'arc+railgun.breachBolt', name: 'Breach Bolt',
      text: 'The bolt pierces every enemy in a line up to the tower\'s range; the chain starts from the last enemy pierced.',
      stats: [],
    },
  ],
  nodes: [
    {
      id: 'x:arc+railgun/focused-lance', kind: 'hybrid', name: 'Focused Lance', glyph: 'pierce', col: 1, row: 0,
      ranks: steps(2, 15, 'Line damage', 'arc+railgun.lineShare', 'add', ' points'),
      cost: [2, 2], requires: [{ tree: 'p:arc', path: 'chain', points: 3 }, { tree: 's:railgun', points: 4 }],
    },
    {
      id: 'x:arc+railgun/overpenetration', kind: 'hybrid', name: 'Overpenetration', glyph: 'speed', col: 2.5, row: 0,
      ranks: [{ text: 'The bolt goes on 1 tile past its first target at full damage', mods: [{ stat: 'arc+railgun.overpen', op: 'add', value: 4 }] }],
      cost: [3], requires: [{ tree: 'p:arc', path: 'voltage', points: 3 }, { tree: 's:railgun', points: 4 }],
      grants: ['arc+railgun.overpenetration'],
    },
    {
      id: 'x:arc+railgun/breaching-current', kind: 'hybrid', name: 'Breaching Current', glyph: 'armor', col: 4, row: 0,
      ranks: [
        { text: 'Enemies a lance strikes take +8% damage from this tower for 3 s', mods: [{ stat: 'arc+railgun.breach', op: 'add', value: 8 }] },
        { text: 'Enemies a lance strikes take +16% damage from this tower for 3 s', mods: [{ stat: 'arc+railgun.breach', op: 'add', value: 16 }] },
      ],
      cost: [2, 2], requires: [{ tree: 'p:arc', points: 6 }, { tree: 's:railgun', points: 5 }],
      grants: ['arc+railgun.breaching'],
    },
    {
      id: 'x:arc+railgun/lance-chain', kind: 'hybridKeystone', name: 'Lance Chain', glyph: 'chain', col: 1.5, row: 2,
      ranks: [{
        text: 'Jump range x2, line damage +60 points. Jumps -1',
        mods: [
          { stat: 'arc.chainRange', op: 'mul', value: 2 },
          { stat: 'arc+railgun.lineShare', op: 'add', value: 60 },
          { stat: 'arc.chainJumps', op: 'add', value: -1 },
        ],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+railgun', points: 4 }], exclusive: 'x:arc+railgun/keystone',
      grants: ['arc+railgun.lanceChain'],
      tradeoff: 'One jump fewer: a few long lances instead of a busy chain.',
    },
    {
      id: 'x:arc+railgun/breach-bolt', kind: 'hybridKeystone', name: 'Breach Bolt', glyph: 'pierce', col: 3.5, row: 2,
      ranks: [{
        text: 'The bolt pierces every enemy in a line up to its range; the chain starts from the last one. Jump damage -25 points',
        mods: [{ stat: 'arc.chainShare', op: 'add', value: -25 }],
      }],
      cost: [5], requires: [{ level: HK }, { tree: 'x:arc+railgun', points: 4 }], exclusive: 'x:arc+railgun/keystone',
      grants: ['arc+railgun.breachBolt'],
      tradeoff: 'Jumps are weaker; enemies off the line get much less.',
    },
  ],
};

export const PAIRS: PairDef[] = [ARC_CANNON, ARC_BEAM, ARC_GUNNER, ARC_MISSILE, ARC_RAILGUN];
