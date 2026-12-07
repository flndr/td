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
//   arc.cascadeDepth  0     how many MORE discharges may follow the first in a row (Runaway Current, Thunderstorm).
//   arc.dischargeGuard 1    seconds before the same enemy can discharge again (per tower).
// On a Beam a hit is a tick (10 a second, each a tenth of its Damage, which is per second): beam+arc scales the
// charge per hit x0.1 so that a discharge (a share of the whole Damage) is worth what it is on a Gunner.
// Mechanics (grant them from your gateway or nodes; the tree's own nodes grant the last four):
//   arc.charge        hits build charge; a full enemy discharges and the discharge jumps. EVERY pairing's gateway
//                     grants it (the data fix), so the Charge path and Conduction work on every primary.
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
  { id: 'arc.ionizeTime', label: 'Ionized duration', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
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
    text: 'When no new enemy is within jump range, the jump returns to an enemy already hit, with {arc.reboundShare}% of its damage; an enemy alone in reach takes the jump itself.',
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
    text: "A bolt's first target takes +{arc.ionize}% damage from this tower for {arc.ionizeTime}.",
    stats: ['arc.ionize', 'arc.ionizeTime'],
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
    id: 'arc.teslaNetwork', name: 'Arc Network',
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
    ranks: steps(3, 12, 'Jump damage', 'arc.chainShare', 'add', ' points'), cost: [1, 1, 1],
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
    ranks: [{ text: 'With no new enemy in reach, a jump returns to an enemy already hit (or strikes an enemy alone again) with 20% of its damage', mods: [{ stat: 'arc.reboundShare', op: 'add', value: 20 }] }],
    cost: [2], requires: [{ node: 'p:arc/sustained-current' }], grants: ['arc.rebound'],
  },
  {
    id: 'p:arc/chain-lightning', kind: 'keystone', name: 'Chain Lightning', glyph: 'chain', path: 'chain', col: 0.5, row: 6,
    ranks: [{
      text: 'Jumps +3 and jump range +25%. Each jump deals 90% of the hit more than the one before. Damage -25%',
      mods: [
        { stat: 'arc.chainJumps', op: 'add', value: 3 },
        { stat: 'arc.chainRange', op: 'pct', value: 25 },
        { stat: 'arc.chainGrowth', op: 'add', value: 90 },
        { stat: 'damage', op: 'mul', value: 0.75 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:arc', path: 'chain', points: 7 }, { level: 12 }], exclusive: SPEC,
    grants: ['arc.chainLightning'],
    tradeoff: 'The first target takes a quarter less damage: the best of the three against crowds, far behind High Voltage against a lone boss.',
  },

  // ---- Voltage: fewer jumps, heavy hits that stun and overload; strong against single tough enemies ----
  {
    id: 'p:arc/step-up-coils', kind: 'attribute', name: 'Step-Up Coils', glyph: 'damage', path: 'voltage', col: 2, row: 1,
    ranks: steps(3, 25, 'Damage', 'damage', 'pct'), cost: [1, 1, 1],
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
    ranks: steps(3, 6, 'Crit chance', 'crit', 'add', ' points'), cost: [1, 1, 1],
    requires: [{ node: 'p:arc/step-up-coils' }],
  },
  {
    id: 'p:arc/overload', kind: 'mechanic', name: 'Overload', glyph: 'overload', path: 'voltage', col: 3, row: 4,
    ranks: [{
      text: 'Every 5th bolt is overloaded: x4 damage and it always stuns',
      mods: [{ stat: 'arc.overloadEvery', op: 'add', value: 5 }, { stat: 'arc.overloadMult', op: 'add', value: 4 }],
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
      text: 'Damage x4, jump damage +30 points, hits have +20% stun chance (0.3 s at least), +100% damage to stunned enemies. Fire rate -30%, half the jumps (rounded down)',
      mods: [
        { stat: 'damage', op: 'mul', value: 4 },
        { stat: 'arc.chainShare', op: 'add', value: 30 },
        { stat: 'arc.stunChance', op: 'add', value: 20 },
        { stat: 'arc.stunTime', op: 'add', value: 0.3 },
        { stat: 'arc.hvStunned', op: 'add', value: 100 },
        { stat: 'rate', op: 'mul', value: 0.7 },
        { stat: 'arc.chainJumps', op: 'mul', value: 0.5 },
      ],
    }],
    cost: [5], requires: [{ tree: 'p:arc', path: 'voltage', points: 7 }, { level: 12 }], exclusive: SPEC,
    grants: ['arc.stun', 'arc.highVoltage'],
    tradeoff: 'Fires 30% slower and loses half its jumps: the weakest of the three against swarms, the strongest against armoured enemies and bosses.',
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
      text: "Enemies joined by a jump stay linked for 2 s; each link deals 120% of the tower's damage per second to both ends; at most 4 links",
      mods: [
        { stat: 'arc.linkTime', op: 'add', value: 2 },
        { stat: 'arc.linkDamage', op: 'add', value: 120 },
        { stat: 'arc.linkMax', op: 'add', value: 4 },
      ],
    }],
    cost: [2], requires: [{ node: 'p:arc/long-arc' }], grants: ['arc.link'],
  },
  {
    id: 'p:arc/quick-recharge', kind: 'attribute', name: 'Quick Recharge', glyph: 'rate', path: 'network', col: 4, row: 3,
    ranks: steps(3, 15, 'Fire rate', 'rate', 'pct'), cost: [1, 1, 1],
    requires: [{ node: 'p:arc/long-arc' }],
  },
  {
    id: 'p:arc/lingering-charge', kind: 'attribute', name: 'Lingering Charge', glyph: 'duration', path: 'network', col: 5, row: 4,
    ranks: [1, 2, 3].map((r) => ({
      text: `Link duration +${r} s, link damage +${20 * r} points`,
      mods: [{ stat: 'arc.linkTime', op: 'add' as const, value: r }, { stat: 'arc.linkDamage', op: 'add' as const, value: 20 * r }],
    })),
    cost: [1, 1, 1], requires: [{ node: 'p:arc/static-link' }],
  },
  {
    id: 'p:arc/death-spark', kind: 'mechanic', name: 'Death Spark', glyph: 'shock', path: 'network', col: 4, row: 5,
    ranks: [
      { text: "When a linked enemy dies, its links pass on to the nearest enemy and a spark of 150% damage strikes it", mods: [{ stat: 'arc.sparkShare', op: 'add', value: 150 }] },
      { text: "When a linked enemy dies, its links pass on to the nearest enemy and a spark of 300% damage strikes it", mods: [{ stat: 'arc.sparkShare', op: 'add', value: 300 }] },
    ],
    cost: [2, 2], requires: [{ node: 'p:arc/lingering-charge' }], grants: ['arc.deathSpark'],
  },
  {
    id: 'p:arc/tesla-network', kind: 'keystone', name: 'Arc Network', glyph: 'chain', path: 'network', col: 4.5, row: 6,
    ranks: [{
      text: 'Links last while both ends are in range; links at once +4, link damage +400 points. Fire rate -25%, damage -15%',
      mods: [
        { stat: 'arc.linkMax', op: 'add', value: 4 },
        { stat: 'arc.linkDamage', op: 'add', value: 400 },
        { stat: 'rate', op: 'mul', value: 0.75 },
        { stat: 'damage', op: 'mul', value: 0.85 },
      ],
    }],
    cost: [5],
    requires: [{ tree: 'p:arc', path: 'network', points: 7 }, { node: 'p:arc/static-link' }, { level: 12 }],
    exclusive: SPEC, grants: ['arc.teslaNetwork'],
    tradeoff: 'Its bolts are 25% slower and 15% weaker: the network does the killing, best of the three against swarms, but fast enemies that leave range escape it and a lone boss barely feels it.',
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
  { id: 'arc.cascadeDepth', label: 'Discharges in a row after the first', base: 0, integer: true, min: 0, max: 5, conditional: true },
  // Loop guard of every discharge, whoever sets it off (the Arc implementer's DISCHARGE_GUARD).
  { id: 'arc.dischargeGuard', label: 'Discharge guard per enemy', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
  // Round 2, ruling 5: charge from a blast or a pierce reaches only the first few enemies, or it multiplies with crowds.
  { id: 'arc.areaCharge', label: 'Enemies one blast or pierce charges', base: 3, integer: true, min: 1, conditional: true },
];

const SECONDARY_MECHANICS = [
  {
    id: 'arc.charge', name: 'Charge and Discharge',
    text: "Each hit adds {arc.chargePerHit} charge to the enemy. At {arc.chargeMax} it discharges: {arc.discharge}% of the tower's damage to it, then {arc.jumps} jumps to enemies within {arc.jumpRange}, each with {arc.jumpShare}% of the discharge. An enemy discharges at most once every {arc.dischargeGuard}. One blast or one piercing shot charges at most {arc.areaCharge} enemies.",
    stats: ['arc.chargePerHit', 'arc.chargeMax', 'arc.discharge', 'arc.jumps', 'arc.jumpRange', 'arc.jumpShare', 'arc.dischargeGuard', 'arc.areaCharge'],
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
    text: 'An enemy whose charge a jump fills discharges at once: after the first discharge, up to {arc.cascadeDepth} more can follow in a row.',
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
      text: 'Jumps leave +50% of a hit\'s charge; an enemy a jump fills discharges at once, up to 3 discharges in a row after the first. Discharge damage -30%',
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
  noun: 'Bolts',
  line: 'Lightning that jumps from enemy to enemy. Less on one target, much more on a crowd.',
  delivery: 'chain',
  directDps: {
    formula: 'shots',
    note: "Damage x fire rate on the bolt's first target only. Jumps, links and explosions strike other enemies and are shown apart (Jumps, Jump damage, Growth per jump, Link damage): on a crowd they are most of the damage.",
  },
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
    adds: 'Charged',
    signature: 'Chaining: hits charge enemies, and charged enemies discharge into nearby ones',
    paths: [{ id: 'charge', name: 'Charge' }, { id: 'conduction', name: 'Conduction' }],
    stats: SECONDARY_STATS,
    mechanics: SECONDARY_MECHANICS,
    nodes: SECONDARY_NODES,
  },
};

/* ================================ pairings: arc + <secondary> ================================ */

// Every pairing tree has the game's shape: three hybrid nodes in row 0, one per Arc path, each needing 4 points
// in that path and 3 in the secondary tree; the exclusive keystones side by side in row 2, each needing level 20,
// 8 points in p:arc, 4 in the secondary tree and 3 in the pairing tree (the data fix: a level 20 tower can own one). Every pairing reads or changes the
// secondary tree's shared numbers (cannon.payload, beam.lockTime, gunner.nth, missile.seekReach, railgun.passes ...).
type ArcOther = 'gunner' | 'cannon' | 'missile' | 'railgun' | 'beam';
const pairReqs = (other: ArcOther, path: string): NodeDef['requires'] => [{ tree: 'p:arc', path, points: 4 }, { tree: `s:${other}`, points: 3 }];
const hkReqs = (other: ArcOther): NodeDef['requires'] => [
  { level: 20 }, { tree: 'p:arc', points: 8 }, { tree: `s:${other}`, points: 4 }, { tree: `x:arc+${other}`, points: 3 },
]; // level 20 = RULES.hybridKeystoneLevel

// Arc + Cannon, the owner's Cascade Detonation. The final explosion is a Cannon mastery explosion: its damage is
// cannon.payload (raised to 40% by the gateway) plus a share per jump, its radius cannon.radius, its stun
// cannon.concussion, its targets the cannon.targets nearest (the Cannon mastery's cap, ruling 5 of round 2: one
// explosion per bolt, on the nearest few, so the pairing no longer multiplies with crowd size); Volatile and Chain
// Reaction work on it. Round 2 keystones: Detonation Loop is the crowd keystone, Chain Demolition the one for
// packs of tough enemies, Final Charge the one for thin, spread-out waves (measured, see the round 2 report).
// Chain Lightning: long chains bank the most energy (Volatile Charge), so the final explosion lands far and hard.
// High Voltage: one or two jumps; a small explosion, but Stunning Cascade holds the crowd in it.
// Tesla Network: explosions land in the middle of the links; Wide Cascade covers the linked crowd.
const ARC_CANNON: PairDef = {
  id: 'arc+cannon', primary: 'arc', secondary: 'cannon',
  name: 'Cascade Detonation',
  text: 'Each jump of a bolt stores explosive energy. The last enemy of the chain explodes, and the explosion hits the enemies nearest to it.',
  role: 'Crowd clearing that hits hardest at the far end of the chain.',
  bullets: ['The last enemy of every chain explodes', 'Longer chains, bigger explosions', 'One explosion per bolt, on the nearest few'],
  gateway: {
    text: "The last enemy of each chain explodes: 40% of the hit's damage plus 6% per jump made, on the 4 nearest enemies within 4",
    mods: [{ stat: 'cannon.payload', op: 'add', value: 10 }],
    grants: ['arc+cannon.cascade'],
  },
  stats: [
    { id: 'arc+cannon.perJump', label: 'Explosion damage per jump', unit: '%', base: 6, min: 0, conditional: true },
    { id: 'arc+cannon.loops', label: 'Restarts per bolt', base: 0, integer: true, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+cannon.cascade', name: 'Cascade Detonation',
      text: "The last enemy of a chain explodes for {cannon.payload} of the hit's damage plus {arc+cannon.perJump} per jump made, on the {cannon.targets} nearest enemies within {cannon.radius}. One explosion per bolt.",
      stats: ['cannon.payload', 'arc+cannon.perJump', 'cannon.radius', 'cannon.targets'],
    },
    {
      id: 'arc+cannon.demolition', name: 'Chain Demolition',
      text: 'Every enemy on the chain explodes as the bolt leaves it, not only the last one.',
      stats: ['cannon.payload', 'arc+cannon.perJump', 'cannon.radius'],
    },
    {
      id: 'arc+cannon.finalCharge', name: 'Final Charge',
      text: 'Jumps deal {arc.chainShare} of the hit; the final explosion carries {arc+cannon.perJump} per jump.',
      stats: ['arc.chainShare', 'arc+cannon.perJump', 'cannon.radius'],
    },
    {
      id: 'arc+cannon.loop', name: 'Detonation Loop',
      text: 'When the final explosion kills an enemy, a new chain starts from it, up to {arc+cannon.loops} times per bolt.',
      stats: ['arc+cannon.loops'],
    },
  ],
  nodes: [
    {
      id: 'x:arc+cannon/volatile-charge', kind: 'hybrid', name: 'Volatile Charge', glyph: 'blast', col: 0.5, row: 0,
      ranks: [
        { text: 'Explosion damage per jump +10 points', mods: [{ stat: 'arc+cannon.perJump', op: 'add', value: 10 }] },
        { text: 'Explosion damage per jump +20 points', mods: [{ stat: 'arc+cannon.perJump', op: 'add', value: 20 }] },
      ],
      cost: [2, 2], requires: pairReqs('cannon', 'chain'),
    },
    {
      id: 'x:arc+cannon/stunning-cascade', kind: 'hybrid', name: 'Stunning Cascade', glyph: 'stagger', col: 2.5, row: 0,
      ranks: [{ text: 'Explosions stun the enemies they hit for 0.5 s', mods: [{ stat: 'cannon.concussion', op: 'add', value: 0.5 }] }],
      cost: [3], requires: pairReqs('cannon', 'voltage'), grants: ['cannon.concussion'],
    },
    {
      id: 'x:arc+cannon/wide-cascade', kind: 'hybrid', name: 'Wide Cascade', glyph: 'radius', col: 4.5, row: 0,
      ranks: steps(2, 25, 'Explosion radius', 'cannon.radius', 'pct'),
      cost: [2, 2], requires: pairReqs('cannon', 'network'),
    },
    {
      id: 'x:arc+cannon/chain-demolition', kind: 'hybridKeystone', name: 'Chain Demolition', glyph: 'blast', col: 0.5, row: 2,
      ranks: [{
        text: 'Every enemy on the chain explodes, not only the last. Explosion damage x0.75 and damage per jump x0.75',
        mods: [{ stat: 'cannon.payload', op: 'mul', value: 0.75 }, { stat: 'arc+cannon.perJump', op: 'mul', value: 0.75 }],
      }],
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:arc+cannon/keystone',
      grants: ['arc+cannon.demolition'],
      tradeoff: 'Each explosion is a quarter weaker: a carpet of explosions along the chain instead of one at its end; a lone enemy takes about 12% less.',
    },
    {
      id: 'x:arc+cannon/final-charge', kind: 'hybridKeystone', name: 'Final Charge', glyph: 'overload', col: 2.5, row: 2,
      ranks: [{
        text: 'Explosion damage per jump x3, explosion radius +50%. Jump damage x0.5',
        mods: [
          { stat: 'arc+cannon.perJump', op: 'mul', value: 3 },
          { stat: 'cannon.radius', op: 'pct', value: 50 },
          { stat: 'arc.chainShare', op: 'mul', value: 0.5 },
        ],
      }],
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:arc+cannon/keystone',
      grants: ['arc+cannon.finalCharge'],
      tradeoff: 'Jumps deal half damage to the enemies they pass: everything rides on the one explosion at the end.',
    },
    {
      id: 'x:arc+cannon/detonation-loop', kind: 'hybridKeystone', name: 'Detonation Loop', glyph: 'chain', col: 4.5, row: 2,
      ranks: [{
        text: 'When the final explosion kills, a new chain starts from that enemy, up to 2 times per bolt. Explosion radius -30%',
        mods: [{ stat: 'arc+cannon.loops', op: 'add', value: 2 }, { stat: 'cannon.radius', op: 'mul', value: 0.7 }],
      }],
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:arc+cannon/keystone',
      grants: ['arc+cannon.loop'],
      tradeoff: 'Smaller explosions; it needs kills to keep going, so it is weak against tough enemies.',
    },
  ],
};

// Arc + Beam, the owner's Lightning Tether: links that stay after the strike and grow stronger the longer they
// hold. The growth is the Beam mastery's Lock: a tether fills Lock in half the mastery's Lock time (it lives only
// 2 s), and a full Lock adds its bonus scaled by Lock strength, so Quick Lock and Concentrate work on tethers.
// Chain Lightning: many jumps make many tethers at once; Steady Current keeps the thin web alive.
// High Voltage: one or two tethers, but on heavy hits: Accumulator and Focal Tether make it a boss killer.
// Tesla Network: the natural partner; Focused Links lets its links fill Lock like tethers.
const ARC_BEAM: PairDef = {
  id: 'arc+beam', primary: 'arc', secondary: 'beam',
  name: 'Lightning Tether',
  text: 'After a bolt strikes, the enemies it joined stay tethered by electricity. A tether keeps damaging both ends and grows stronger the longer it holds.',
  role: 'Damage that keeps working between shots, best against dense and slow waves.',
  bullets: ['Tethers stay between enemies after the strike', 'Tethers fill Lock and grow stronger while they hold', 'Damage keeps flowing between bolts'],
  gateway: {
    text: "Enemies joined by a jump stay tethered for 2 s. A tether deals 20% of the tower's damage per second to both ends; it fills Lock in 2 s and at full Lock deals +100%",
    mods: [{ stat: 'beam.lockTime', op: 'mul', value: 0.5 }],
    grants: ['arc+beam.tether'],
  },
  stats: [
    { id: 'arc+beam.tetherTime', label: 'Tether duration', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'arc+beam.tetherDamage', label: 'Tether damage per second', unit: '%', base: 20, min: 0, conditional: true },
    { id: 'arc+beam.lockDamage', label: 'Tether bonus at full Lock', unit: '%', base: 100, min: 0, conditional: true },
    { id: 'arc+beam.snap', label: 'Snap damage', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'arc+beam.snapStun', label: 'Snap stun', unit: 's', digits: 1, base: 0.5, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+beam.tether', name: 'Lightning Tether',
      text: "Enemies joined by a jump stay tethered for {arc+beam.tetherTime}. A tether deals {arc+beam.tetherDamage} of the tower's damage per second to both ends; it fills Lock over {beam.lockTime} and at full Lock deals +{arc+beam.lockDamage} more, scaled by Lock strength ({beam.lockPower}).",
      stats: ['arc+beam.tetherTime', 'arc+beam.tetherDamage', 'arc+beam.lockDamage', 'beam.lockTime', 'beam.lockPower'],
    },
    {
      id: 'arc+beam.focusedLinks', name: 'Focused Links',
      text: 'Static links fill Lock as tethers do (over {beam.lockTime}) and gain the same bonus at full Lock.',
      stats: ['arc+beam.lockDamage', 'beam.lockTime'],
    },
    {
      id: 'arc+beam.web', name: 'Tether Web',
      text: 'Tethers no longer fade while both ends are in the tower\'s range.',
      stats: ['arc+beam.tetherDamage'],
    },
    {
      id: 'arc+beam.focal', name: 'Focal Tether',
      text: "Every tether pours its damage into the bolt's first target instead of its two ends, full-Lock bonus ({beam.lockPower} strength) included.",
      stats: ['arc+beam.tetherDamage', 'arc+beam.lockDamage', 'beam.lockPower'],
    },
    {
      id: 'arc+beam.snapLine', name: 'Snap Line',
      text: 'A tether at full Lock (after {beam.lockTime}) snaps: {arc+beam.snap} of the tower\'s damage to both ends at once, and both are stunned for {arc+beam.snapStun}.',
      stats: ['arc+beam.snap', 'arc+beam.snapStun', 'beam.lockTime'],
    },
  ],
  nodes: [
    {
      id: 'x:arc+beam/steady-current', kind: 'hybrid', name: 'Steady Current', glyph: 'duration', col: 0.5, row: 0,
      ranks: steps(2, 1, 'Tether duration', 'arc+beam.tetherTime', 'add', ' s'),
      cost: [2, 2], requires: pairReqs('beam', 'chain'),
    },
    {
      id: 'x:arc+beam/accumulator', kind: 'hybrid', name: 'Accumulator', glyph: 'focus', col: 2.5, row: 0,
      ranks: [1, 2].map((r) => ({
        text: `Time to full Lock -${15 * r}%, tether bonus at full Lock +${50 * r} points`,
        mods: [{ stat: 'beam.lockTime', op: 'pct' as const, value: -15 * r }, { stat: 'arc+beam.lockDamage', op: 'add' as const, value: 50 * r }],
      })),
      cost: [2, 2], requires: pairReqs('beam', 'voltage'),
    },
    {
      id: 'x:arc+beam/focused-links', kind: 'hybrid', name: 'Focused Links', glyph: 'lock', col: 4.5, row: 0,
      ranks: [{ text: 'Static links fill Lock as tethers do and gain the same bonus at full Lock' }],
      cost: [3], requires: pairReqs('beam', 'network'),
      grants: ['arc+beam.focusedLinks'],
    },
    {
      id: 'x:arc+beam/tether-web', kind: 'hybridKeystone', name: 'Tether Web', glyph: 'chain', col: 0.5, row: 2,
      ranks: [{
        text: 'Tethers last while both ends are in range; tether damage +200 points. Fire rate -15%',
        mods: [{ stat: 'arc+beam.tetherDamage', op: 'add', value: 200 }, { stat: 'rate', op: 'mul', value: 0.85 }],
      }],
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:arc+beam/keystone',
      grants: ['arc+beam.web'],
      tradeoff: '15% fewer bolts: new enemies join the web slowly, fast ones run out of range, and a lone boss (no tether) takes 15% less.',
    },
    {
      id: 'x:arc+beam/focal-tether', kind: 'hybridKeystone', name: 'Focal Tether', glyph: 'focus', col: 2.5, row: 2,
      ranks: [{
        text: "All tethers pour their damage into the bolt's first target; tether bonus at full Lock +100 points. Tethers no longer hurt their other ends",
        mods: [{ stat: 'arc+beam.lockDamage', op: 'add', value: 100 }],
      }],
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:arc+beam/keystone',
      grants: ['arc+beam.focal'],
      tradeoff: 'The crowd is no longer hurt by tethers: all their damage goes to one enemy.',
    },
    {
      id: 'x:arc+beam/snap-line', kind: 'hybridKeystone', name: 'Snap Line', glyph: 'shock', col: 4.5, row: 2,
      ranks: [{
        text: "A tether at full Lock snaps for 250% of the tower's damage to both ends and stuns them for 0.5 s. Tether duration -50%",
        mods: [{ stat: 'arc+beam.snap', op: 'add', value: 250 }, { stat: 'arc+beam.tetherTime', op: 'mul', value: 0.5 }],
      }],
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:arc+beam/keystone',
      grants: ['arc+beam.snapLine'],
      tradeoff: 'Tethers last half as long, so only a fast Lock reaches the snap.',
    },
  ],
};

// Arc + Gunner: the Gunner's repetition turns the bolt into a rapid volley. Every bolt counts for the Gunner
// mastery's hit counter (gunner.nth, gunner.countPower): Spark Spray and Hammer Bolt fire on that count; Storm
// Gatling is the mastery's wind-up (gunner.windUp).
// Chain Lightning: many small bolts each start a long chain; Spark Spray forks them over the crowd.
// High Voltage: the volley gives back the fire rate High Voltage takes; Rolling Thunder and Hammer Bolt fit its heavy hits.
// Tesla Network: many bolts refresh links often; Held Charge keeps the build-up through switches.
const ARC_GUNNER: PairDef = {
  id: 'arc+gunner', primary: 'arc', secondary: 'gunner',
  name: 'Storm Volley',
  text: 'The Arc fires its bolts in rapid volleys of smaller bolts. Every bolt in a row on the same enemy makes the jumps from it stronger.',
  role: 'Steady pressure on the lead enemy, with chains that grow while it holds its aim.',
  bullets: ['Twice the bolts at a little over half the damage', 'Bolts on the same enemy build up jump damage', 'Every bolt counts for the hit counter'],
  gateway: {
    text: 'Fire rate x2, damage x0.55. Each bolt on the same enemy as the last adds +4 points of jump damage, up to 5 times; lost on a new target. Every bolt counts as a hit',
    mods: [{ stat: 'rate', op: 'mul', value: 2 }, { stat: 'damage', op: 'mul', value: 0.55 }],
    grants: ['arc+gunner.volley'],
  },
  stats: [
    { id: 'arc+gunner.stackShare', label: 'Jump damage per stack', unit: '%', base: 4, min: 0, conditional: true },
    { id: 'arc+gunner.stackMax', label: 'Most stacks', base: 5, integer: true, min: 0, conditional: true },
    { id: 'arc+gunner.stackHold', label: 'Stacks kept after switching', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'arc+gunner.hammerMult', label: 'Hammer bolt damage', unit: 'x', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'arc+gunner.hammerJumps', label: 'Hammer bolt extra jumps', base: 1, integer: true, min: 0, conditional: true },
    { id: 'arc+gunner.scatter', label: 'Extra bolts per shot', base: 0, integer: true, min: 0, conditional: true },
    { id: 'arc+gunner.scatterShare', label: 'Extra bolt damage', unit: '%', base: 50, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+gunner.volley', name: 'Storm Volley',
      text: 'Each bolt on the same enemy as the last adds +{arc+gunner.stackShare} points of jump damage, up to {arc+gunner.stackMax} times; stacks are kept {arc+gunner.stackHold} after a switch. Every bolt counts as a hit for the Gunner mastery (every {gunner.nth} hits).',
      stats: ['arc+gunner.stackShare', 'arc+gunner.stackMax', 'arc+gunner.stackHold', 'gunner.nth'],
    },
    {
      id: 'arc+gunner.spray', name: 'Spark Spray',
      text: 'Every {gunner.nth}th bolt forks at every jump; when that bolt is a hammer (Hammer Bolt), the next one does.',
      stats: ['gunner.nth'],
    },
    {
      id: 'arc+gunner.hammer', name: 'Hammer Bolt',
      text: 'Every {gunner.nth}th bolt is a hammer: {arc+gunner.hammerMult} damage, scaled by the repeat damage ({gunner.countPower}), and {arc+gunner.hammerJumps} more jumps.',
      stats: ['gunner.nth', 'arc+gunner.hammerMult', 'arc+gunner.hammerJumps', 'gunner.countPower'],
    },
    {
      id: 'arc+gunner.scatter', name: 'Scatter Volley',
      text: 'Each shot is a volley: besides the bolt at the target, {arc+gunner.scatter} more bolts strike other enemies in range, each with {arc+gunner.scatterShare}% of the damage and its own chain. Stacks count every bolt, whatever it hits.',
      stats: ['arc+gunner.scatter', 'arc+gunner.scatterShare', 'arc+gunner.stackShare', 'arc+gunner.stackMax'],
    },
  ],
  nodes: [
    {
      id: 'x:arc+gunner/spark-spray', kind: 'hybrid', name: 'Spark Spray', glyph: 'split', col: 0.5, row: 0,
      ranks: [{ text: 'Every 8th bolt (the hit counter) forks at every jump' }],
      cost: [3], requires: pairReqs('gunner', 'chain'),
      grants: ['arc+gunner.spray'],
    },
    {
      id: 'x:arc+gunner/rolling-thunder', kind: 'hybrid', name: 'Rolling Thunder', glyph: 'multi', col: 2.5, row: 0,
      ranks: [1, 2].map((r) => ({
        text: `Jump damage per stack +${2 * r} points, most stacks +${2 * r}`,
        mods: [{ stat: 'arc+gunner.stackShare', op: 'add' as const, value: 2 * r }, { stat: 'arc+gunner.stackMax', op: 'add' as const, value: 2 * r }],
      })),
      cost: [2, 2], requires: pairReqs('gunner', 'voltage'),
    },
    {
      id: 'x:arc+gunner/held-charge', kind: 'hybrid', name: 'Held Charge', glyph: 'duration', col: 4.5, row: 0,
      ranks: steps(2, 1, 'Stacks kept after switching target', 'arc+gunner.stackHold', 'add', ' s'),
      cost: [2, 2], requires: pairReqs('gunner', 'network'),
    },
    {
      id: 'x:arc+gunner/storm-gatling', kind: 'hybridKeystone', name: 'Storm Gatling', glyph: 'spin', col: 0.5, row: 2,
      ranks: [{
        text: 'Wind-up: while it keeps firing, fire rate climbs over 4 s to +60%. Jump damage -15 points',
        mods: [{ stat: 'gunner.windUp', op: 'add', value: 35 }, { stat: 'arc.chainShare', op: 'add', value: -15 }],
      }],
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:arc+gunner/keystone',
      grants: ['gunner.windUp'],
      tradeoff: 'Each jump is weaker, and the speed is lost whenever the tower pauses.',
    },
    {
      id: 'x:arc+gunner/hammer-bolt', kind: 'hybridKeystone', name: 'Hammer Bolt', glyph: 'overload', col: 2.5, row: 2,
      ranks: [{
        text: 'Every 6th bolt (hit counter -2) is a hammer: x4 damage and 2 more jumps. Fire rate -20%',
        mods: [{ stat: 'gunner.nth', op: 'add', value: -2 }, { stat: 'rate', op: 'mul', value: 0.8 }],
      }],
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:arc+gunner/keystone',
      grants: ['arc+gunner.hammer'],
      tradeoff: 'Fewer bolts per second; the damage comes in heavy beats.',
    },
    {
      id: 'x:arc+gunner/scatter-volley', kind: 'hybridKeystone', name: 'Scatter Volley', glyph: 'target', col: 4.5, row: 2,
      ranks: [{
        text: 'Each shot also fires 2 bolts at other enemies in range, each with 50% damage and its own chain; stacks count every bolt. Fire rate -25%',
        mods: [{ stat: 'arc+gunner.scatter', op: 'add', value: 2 }, { stat: 'rate', op: 'mul', value: 0.75 }],
      }],
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:arc+gunner/keystone',
      grants: ['arc+gunner.scatter'],
      tradeoff: 'A quarter fewer shots: an enemy alone in range takes 25% less, the volley pays only when there are others to strike.',
    },
  ],
};

// Arc + Missile: the Missile's pursuit frees the chain from its short reach: jumps that find nothing nearby fly
// on as homing sparks. Their reach is the Missile mastery's re-target reach (missile.seekReach, doubled by the
// gateway) and their damage its fly-on damage (missile.carryDamage), so Long Pursuit and the Pursuit path work.
// Chain Lightning: many jumps on a thin wave become many sparks; Warhead Sparks and Hunter Swarm suit it best.
// High Voltage: few, heavy jumps; Target Priority and Pursuit Lock send them into the one tough target.
// Tesla Network: sparks reach far enemies and link them into the network; Far Sparks widens that reach.
const ARC_MISSILE: PairDef = {
  id: 'arc+missile', primary: 'arc', secondary: 'missile',
  name: 'Seeker Sparks',
  text: 'Jumps no longer die when no enemy is close: they fly on as homing sparks that hunt down enemies further away.',
  role: 'Chains that still pay off on thin, spread-out waves.',
  bullets: ['Unused jumps become homing sparks', 'Sparks hunt enemies far from the chain', 'Good against spread-out waves'],
  gateway: {
    text: "When no enemy is within jump range, the remaining jumps fly on as homing sparks that reach up to 16, each with 60% of a jump's damage",
    mods: [{ stat: 'missile.seekReach', op: 'mul', value: 2 }],
    grants: ['arc+missile.seek'],
  },
  stats: [
    { id: 'arc+missile.sparkBlast', label: 'Spark explosion', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'arc+missile.swarm', label: 'Sparks per bolt', base: 0, integer: true, min: 0, conditional: true },
    { id: 'arc+missile.sparkRadius', label: 'Spark explosion radius', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'arc+missile.swarmJumps', label: 'Jumps per swarm spark', base: 1, integer: true, min: 0, conditional: true },
    { id: 'arc+missile.huntDelay', label: 'Hunt time per jump', unit: 's', digits: 2, base: 0.12, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+missile.seek', name: 'Seeker Sparks',
      text: "Jumps that find no enemy within jump range become homing sparks that reach {missile.seekReach}, each with {missile.carryDamage} of a jump's damage.",
      stats: ['missile.seekReach', 'missile.carryDamage'],
    },
    {
      id: 'arc+missile.priority', name: 'Target Priority',
      text: 'Jumps and sparks pick the enemy with the most health in reach instead of the nearest.',
      stats: [],
    },
    {
      id: 'arc+missile.warhead', name: 'Warhead Sparks',
      text: 'A spark explodes where it lands: {arc+missile.sparkBlast} of its damage to enemies within {arc+missile.sparkRadius}.',
      stats: ['arc+missile.sparkBlast', 'arc+missile.sparkRadius'],
    },
    {
      id: 'arc+missile.hunterSwarm', name: 'Hunter Swarm',
      text: 'Every bolt also launches {arc+missile.swarm} homing sparks at other enemies within {missile.seekReach}, each with {missile.carryDamage} of the hit; each starts its own chain of {arc+missile.swarmJumps} jump(s).',
      stats: ['arc+missile.swarm', 'arc+missile.swarmJumps', 'missile.seekReach', 'missile.carryDamage'],
    },
    {
      id: 'arc+missile.relentless', name: 'Relentless Bolt',
      text: 'The chain ignores jump range: every jump hunts the nearest enemy not yet hit, anywhere within {missile.seekReach}; the jumps follow one another every {arc+missile.huntDelay}.',
      stats: ['missile.seekReach', 'arc+missile.huntDelay'],
    },
    {
      id: 'arc+missile.lock', name: 'Pursuit Lock',
      text: "Jumps with no new enemy to reach turn back and strike the bolt's first target, at full jump damage.",
      stats: [],
    },
  ],
  nodes: [
    {
      id: 'x:arc+missile/warhead-sparks', kind: 'hybrid', name: 'Warhead Sparks', glyph: 'blast', col: 0.5, row: 0,
      ranks: [
        { text: 'Sparks explode on landing for 40% of their damage within 2', mods: [{ stat: 'arc+missile.sparkBlast', op: 'add', value: 40 }] },
        { text: 'Sparks explode on landing for 80% of their damage within 2', mods: [{ stat: 'arc+missile.sparkBlast', op: 'add', value: 80 }] },
      ],
      cost: [3, 3], requires: pairReqs('missile', 'chain'),
      grants: ['arc+missile.warhead'],
    },
    {
      id: 'x:arc+missile/target-priority', kind: 'hybrid', name: 'Target Priority', glyph: 'target', col: 2.5, row: 0,
      ranks: [{ text: 'Jumps and sparks pick the enemy with the most health in reach' }],
      cost: [2], requires: pairReqs('missile', 'voltage'),
      grants: ['arc+missile.priority'],
    },
    {
      id: 'x:arc+missile/far-sparks', kind: 'hybrid', name: 'Far Sparks', glyph: 'homing', col: 4.5, row: 0,
      ranks: steps(2, 25, 'Re-target reach (spark reach)', 'missile.seekReach', 'pct'),
      cost: [2, 2], requires: pairReqs('missile', 'network'),
    },
    {
      id: 'x:arc+missile/hunter-swarm', kind: 'hybridKeystone', name: 'Hunter Swarm', glyph: 'multi', col: 0.5, row: 2,
      ranks: [{
        text: 'Every bolt also launches 3 homing sparks at other enemies, each starting a chain of 1 jump. Damage -35%',
        mods: [{ stat: 'arc+missile.swarm', op: 'add', value: 3 }, { stat: 'damage', op: 'mul', value: 0.65 }],
      }],
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:arc+missile/keystone',
      grants: ['arc+missile.hunterSwarm'],
      tradeoff: 'The main bolt is a third weaker: power spread across the board instead of on the lead enemy.',
    },
    {
      id: 'x:arc+missile/relentless-bolt', kind: 'hybridKeystone', name: 'Relentless Bolt', glyph: 'homing', col: 2.5, row: 2,
      ranks: [{
        text: 'Every jump hunts the nearest new enemy anywhere within spark reach, one jump every 0.12 s; re-target reach +25%. Fire rate -15%',
        mods: [{ stat: 'missile.seekReach', op: 'pct', value: 25 }, { stat: 'rate', op: 'mul', value: 0.85 }],
      }],
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:arc+missile/keystone',
      grants: ['arc+missile.relentless'],
      tradeoff: '15% fewer bolts, and the jumps hunt one after another, 0.12 s apart: a chain of 7 jumps needs 0.72 s, fast enemies are hit late.',
    },
    {
      id: 'x:arc+missile/pursuit-lock', kind: 'hybridKeystone', name: 'Pursuit Lock', glyph: 'lock', col: 4.5, row: 2,
      ranks: [{
        text: "Leftover jumps turn back into the bolt's first target at full jump damage (Rebound does nothing with it). Jump damage -20 points",
        mods: [{ stat: 'arc.chainShare', op: 'add', value: -20 }],
      }],
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:arc+missile/keystone',
      grants: ['arc+missile.lock'], revokes: ['arc.rebound'],
      tradeoff: 'Every jump is weaker; it pays off only when the first target is alone or very tough. Rebound (Chaining path) does nothing with it: leftover jumps all turn back here.',
    },
  ],
};

// Arc + Railgun: the Railgun's piercing makes each jump a straight lance that strikes every enemy between its two
// ends. The lance pierces like the Railgun mastery says: up to railgun.passes enemies (2 from the gateway), losing
// railgun.passLoss each; Breaching Current is the mastery's Exit Wound (railgun.exposed).
// Chain Lightning: long jumps through a packed lane hit many enemies twice; Focused Lance and Lance Chain multiply that.
// High Voltage: one heavy jump, but Overshoot and Breach Bolt drive the first hit through the whole line first.
// Tesla Network: links lie along the lances; Breaching Current weakens everything walking into them.
const ARC_RAILGUN: PairDef = {
  id: 'arc+railgun', primary: 'arc', secondary: 'railgun',
  name: 'Lancing Arc',
  text: 'Each jump becomes a straight lance of lightning. It pierces the enemies on the line between its two ends, not only the one it jumps to.',
  role: 'Chains that rake a packed lane, hitting enemies between the jumps.',
  bullets: ['Jumps strike the enemies on their line', 'Best on narrow, crowded lanes', 'Lances weaken what they pierce'],
  gateway: {
    text: "Every jump is a lance: it also strikes up to 2 enemies standing on the line between its two ends, each taking 40% of the jump's damage (60% lost)",
    mods: [{ stat: 'railgun.passes', op: 'add', value: 1 }, { stat: 'railgun.passLoss', op: 'add', value: 30 }],
    grants: ['arc+railgun.lance'],
  },
  stats: [],
  mechanics: [
    {
      id: 'arc+railgun.lance', name: 'Lancing Arc',
      text: "Every jump is a lance: it also strikes up to {railgun.passes} enemies standing on the line between its two ends, each taking the jump's damage less {railgun.passLoss}.",
      stats: ['railgun.passes', 'railgun.passLoss'],
    },
    {
      id: 'arc+railgun.overshoot', name: 'Overshoot',
      text: "The bolt pierces its first target and up to {railgun.passes} more enemies on that line, losing {railgun.passLoss} per enemy, before the chain starts.",
      stats: ['railgun.passes', 'railgun.passLoss'],
    },
    {
      id: 'arc+railgun.lanceChain', name: 'Lance Chain',
      text: 'Jumps reach twice as far, and lances lose no damage.',
      stats: ['arc.chainRange', 'railgun.passLoss'],
    },
    {
      id: 'arc+railgun.breachBolt', name: 'Breach Bolt',
      text: 'The bolt pierces every enemy in a line up to the tower\'s range; the chain starts from the last enemy pierced.',
      stats: [],
    },
  ],
  nodes: [
    {
      id: 'x:arc+railgun/focused-lance', kind: 'hybrid', name: 'Focused Lance', glyph: 'pierce', col: 0.5, row: 0,
      ranks: [
        { text: 'Lances lose 15 points less damage per enemy', mods: [{ stat: 'railgun.passLoss', op: 'add', value: -15 }] },
        { text: 'Lances lose 30 points less damage per enemy', mods: [{ stat: 'railgun.passLoss', op: 'add', value: -30 }] },
      ],
      cost: [2, 2], requires: pairReqs('railgun', 'chain'),
    },
    {
      id: 'x:arc+railgun/overshoot', kind: 'hybrid', name: 'Overshoot', glyph: 'speed', col: 2.5, row: 0,
      ranks: [{ text: 'The bolt pierces its first target and the enemies behind it on that line before the chain starts' }],
      cost: [3], requires: pairReqs('railgun', 'voltage'),
      grants: ['arc+railgun.overshoot'],
    },
    {
      id: 'x:arc+railgun/breaching-current', kind: 'hybrid', name: 'Breaching Current', glyph: 'armor', col: 4.5, row: 0,
      ranks: [
        { text: 'Enemies an attack pierces take 8% more damage from this tower for 2 s', mods: [{ stat: 'railgun.exposed', op: 'add', value: 8 }] },
        { text: 'Enemies an attack pierces take 16% more damage from this tower for 2 s', mods: [{ stat: 'railgun.exposed', op: 'add', value: 16 }] },
      ],
      cost: [2, 2], requires: pairReqs('railgun', 'network'),
      grants: ['railgun.exitWound'],
    },
    {
      id: 'x:arc+railgun/lance-chain', kind: 'hybridKeystone', name: 'Lance Chain', glyph: 'chain', col: 1.5, row: 2,
      ranks: [{
        text: 'Jump range x2 and lances lose no damage. Jumps -1',
        mods: [
          { stat: 'arc.chainRange', op: 'mul', value: 2 },
          { stat: 'railgun.passLoss', op: 'mul', value: 0 },
          { stat: 'arc.chainJumps', op: 'add', value: -1 },
        ],
      }],
      cost: [5], requires: hkReqs('railgun'), exclusive: 'x:arc+railgun/keystone',
      grants: ['arc+railgun.lanceChain'],
      tradeoff: 'One jump fewer: a few long lances instead of a busy chain.',
    },
    {
      id: 'x:arc+railgun/breach-bolt', kind: 'hybridKeystone', name: 'Breach Bolt', glyph: 'pierce', col: 3.5, row: 2,
      ranks: [{
        text: 'The bolt pierces every enemy in a line up to its range; the chain starts from the last one. Jump damage -25 points',
        mods: [{ stat: 'arc.chainShare', op: 'add', value: -25 }],
      }],
      cost: [5], requires: hkReqs('railgun'), exclusive: 'x:arc+railgun/keystone',
      grants: ['arc+railgun.breachBolt'],
      tradeoff: 'Jumps are weaker; enemies off the line get much less.',
    },
  ],
};

export const PAIRS: PairDef[] = [ARC_CANNON, ARC_BEAM, ARC_GUNNER, ARC_MISSILE, ARC_RAILGUN];
