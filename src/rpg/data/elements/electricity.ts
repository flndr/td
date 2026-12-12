// Electricity: its tree e:electricity. Specification section 9: the anti-shield element and chain damage. Hits build
// Voltage; every hit on an energy shield jolts the shield; the tower's elemental damage does more to shields, more
// still on an enemy full of Voltage. Branches: Chain Reaction (jolts that jump between enemies, cascading with
// Supercharge), Overload (a blast at full Voltage, a blast when a shield collapses), Static Field (electrical fields
// where enemies with Voltage die, striking lightning with Lightning Field). Mechanics: src/rpg/sim/elements/electricity.ts;
// tests: tests/rpg_element_electricity.test.ts.
//
// Words: the Arc keeps "charge" and "discharge"; Electricity says Voltage and jolt. An explosion of the element is a
// blast. Distances are range units (4 to a tile), as on every sheet. Damage is sized from the tower's direct DPS (or,
// for the jolts of a hit, from that hit), so the numbers scale with the game.
//
// The numbers (measured with the bots, ELEMENTS_BUILD.md "How to build an element", step 4; see the hand-back report):
// - Voltage builds at {electricity.buildup} a second of fire on the target, at most {electricity.max}; Critical
//   Voltage's threshold is the meter's most (status.threshold = electricity.max), so Voltage Capacity makes blasts
//   rarer and bigger.
// - Against shields: the tower's elemental damage x{electricity.shieldMult}, and up to {electricity.voltageShield}
//   more by the enemy's Voltage (all under the core's clamp, ELEMENT_LIMITS.shieldMult); every weapon hit on a shield
//   jolts it for {electricity.shieldJolt} of the hit (to the shield only, never into health).
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const round2 = (v: number): number => Math.round(v * 100) / 100;

const STATS: StatDef[] = [
  ...statusStats('electricity', 'Voltage', { buildup: 25, max: 100, seconds: 3 }),
  // the base effect: shields
  { id: 'electricity.shieldMult', label: 'Elemental damage against shields', unit: 'x', digits: 2, base: 1.4, min: 1, conditional: true },
  { id: 'electricity.voltageShield', label: 'More against shields at full Voltage', unit: '%', base: 25, min: 0, conditional: true },
  { id: 'electricity.shieldJolt', label: 'Shield jolt of each hit', unit: '%', base: 20, min: 0, conditional: true },
  // Chain Reaction
  { id: 'electricity.range', label: 'Jolt range', digits: 1, base: 6, min: 1, conditional: true },
  { id: 'electricity.falloff', label: 'Jolt damage kept at each jump', unit: '%', base: 60, min: 0, max: 100, conditional: true },
  { id: 'electricity.transmitDamage', label: 'Transmission damage of the hit', unit: '%', base: 12, min: 0, conditional: true },
  { id: 'electricity.transmitShare', label: 'Voltage a transmission passes on', unit: '%', base: 40, min: 0, max: 80, conditional: true },
  { id: 'electricity.transmitEvery', label: 'Transmissions of one enemy at most every', unit: 's', digits: 2, base: 0.25, min: 0.1, lowerIsBetter: true, conditional: true },
  { id: 'electricity.transmitJumps', label: 'Enemies a transmission reaches', base: 2, min: 1, integer: true, conditional: true },
  { id: 'electricity.deathDamage', label: 'Death Jolt damage per point of Voltage', unit: '%', digits: 2, base: 0.2, min: 0, conditional: true },
  { id: 'electricity.deathJumps', label: 'Enemies a Death Jolt reaches', base: 3, min: 1, integer: true, conditional: true },
  { id: 'electricity.deathShare', label: 'Voltage a Death Jolt passes on', unit: '%', base: 50, min: 0, max: 80, conditional: true },
  { id: 'electricity.cascades', label: 'Generations of cascading jolts', base: 3, min: 1, max: 4, integer: true, conditional: true },
  { id: 'electricity.cascadeJumps', label: 'More enemies a cascading jolt reaches', base: 1, min: 0, integer: true, conditional: true },
  // Overload
  { id: 'electricity.blastDamage', label: 'Blast damage per point of Voltage used, shared', unit: '%', digits: 2, base: 0.6, min: 0, conditional: true },
  { id: 'electricity.blastRadius', label: 'Blast radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'electricity.blastTargets', label: 'Enemies a blast hits', base: 3, min: 1, integer: true, conditional: true },
  { id: 'electricity.blastGuard', label: 'Blasts of one enemy at most every', unit: 's', digits: 1, base: 1.5, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'electricity.overloadBonus', label: 'Blast damage with Critical Overload', unit: 'x', digits: 2, base: 1.3, min: 1, conditional: true },
  { id: 'electricity.collapseDamage', label: 'Shield collapse blast, of the shield that collapsed', unit: '%', base: 5, min: 0, conditional: true },
  { id: 'electricity.collapseCap', label: 'Shield collapse blast at most', unit: '%', base: 50, min: 0, conditional: true },
  { id: 'electricity.collapseVoltage', label: 'Voltage a shield collapse blast gives', base: 25, min: 0, conditional: true },
  { id: 'electricity.collapseGuard', label: 'Shield collapse blasts of one enemy at most every', unit: 's', digits: 1, base: 4, min: 0.5, lowerIsBetter: true, conditional: true },
  // Static Field
  { id: 'electricity.fieldRadius', label: 'Field radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'electricity.fieldTime', label: 'Field lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'electricity.fieldDamage', label: 'Field damage a second', unit: '%', digits: 1, base: 2, min: 0, conditional: true },
  { id: 'electricity.fieldVoltage', label: 'Voltage a second in a field', base: 10, min: 0, conditional: true },
  { id: 'electricity.boltEvery', label: 'Lightning strikes in a field every', unit: 's', digits: 1, base: 1, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'electricity.boltDamage', label: 'Lightning strike damage', unit: '%', digits: 1, base: 4, min: 0, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'electricity.voltage', name: 'Voltage',
    text: 'Attacks build up Voltage on the enemies they hit: {electricity.buildup} a second of fire on the target, at most {electricity.max}. It fades {electricity.seconds} after the last build-up. Every hit on an energy shield also jolts the shield for {electricity.shieldJolt} of the hit\'s damage. The tower\'s elemental damage does {electricity.shieldMult} to shields, and up to {electricity.voltageShield} more on an enemy full of Voltage.',
    stats: ['electricity.buildup', 'electricity.max', 'electricity.seconds', 'electricity.shieldJolt', 'electricity.shieldMult', 'electricity.voltageShield'],
  },
  {
    id: 'electricity.transmission', name: 'Electrical Transmission',
    text: 'Hits jolt the {electricity.transmitJumps} nearest enemies within {electricity.range} of the enemy hit, one after the other: the first takes {electricity.transmitDamage} of the hits\' damage, each next one {electricity.falloff} of that, and each gains {electricity.transmitShare} of the Voltage the hits built up. An enemy passes on a jolt at most every {electricity.transmitEvery}; the hits in between add up.',
    stats: ['electricity.transmitEvery', 'electricity.transmitJumps', 'electricity.range', 'electricity.transmitDamage', 'electricity.falloff', 'electricity.transmitShare'],
  },
  {
    id: 'electricity.deathJolt', name: 'Death Jolt',
    text: 'An enemy this tower gave Voltage jolts the {electricity.deathJumps} nearest enemies within {electricity.range} when it dies: the first takes {electricity.deathDamage} of the tower\'s direct DPS for each point of Voltage it held, each next one {electricity.falloff} of that, and they share {electricity.deathShare} of its Voltage.',
    stats: ['electricity.deathJumps', 'electricity.range', 'electricity.deathDamage', 'electricity.falloff', 'electricity.deathShare'],
  },
  {
    id: 'electricity.supercharge', name: 'Supercharge', upgrades: 'electricity.deathJolt',
    text: 'Jolts cascade: an enemy that got its Voltage from a jolt jolts on when it dies, up to {electricity.cascades} generations from the first, and every jolt reaches {electricity.cascadeJumps} more enemies. Each generation passes on only {electricity.deathShare} of what it carries, so a cascade dies out.',
    stats: ['electricity.cascades', 'electricity.cascadeJumps', 'electricity.deathShare', 'electricity.deathDamage'],
  },
  {
    id: 'electricity.critical', name: 'Critical Voltage',
    text: 'At full Voltage an enemy blasts: it loses all its Voltage and the {electricity.blastTargets} nearest enemies within {electricity.blastRadius}, itself included, share {electricity.blastDamage} of the tower\'s direct DPS for each point of Voltage used. One enemy blasts at most once every {electricity.blastGuard}.',
    stats: ['electricity.blastDamage', 'electricity.blastRadius', 'electricity.blastTargets', 'electricity.blastGuard'],
  },
  {
    id: 'electricity.criticalOverload', name: 'Critical Overload', upgrades: 'electricity.critical',
    text: 'Blasts deal {electricity.overloadBonus} their damage. When an energy shield collapses on an enemy with Voltage, it blasts too: the {electricity.blastTargets} nearest enemies within {electricity.blastRadius} take {electricity.collapseDamage} of the shield that collapsed (at most {electricity.collapseCap} of the tower\'s direct DPS), each gaining {electricity.collapseVoltage} Voltage, at most once every {electricity.collapseGuard} for one enemy.',
    stats: ['electricity.overloadBonus', 'electricity.collapseDamage', 'electricity.collapseCap', 'electricity.collapseVoltage', 'electricity.collapseGuard', 'electricity.blastRadius', 'electricity.blastTargets'],
  },
  {
    id: 'electricity.groundJolt', name: 'Ground Jolt',
    text: 'An enemy this tower gave Voltage leaves an electrical field of radius {electricity.fieldRadius} where it dies, for {electricity.fieldTime}. Enemies in it take {electricity.fieldDamage} of the tower\'s direct DPS a second; overlapping fields do not all count.',
    stats: ['electricity.fieldRadius', 'electricity.fieldTime', 'electricity.fieldDamage'],
  },
  {
    id: 'electricity.lightningField', name: 'Lightning Field', upgrades: 'electricity.groundJolt',
    text: 'Fields strike lightning every {electricity.boltEvery}: each enemy in a field takes {electricity.boltDamage} of the tower\'s direct DPS a strike and gains {electricity.fieldVoltage} Voltage a second, so a field keeps passing enemies full of Voltage.',
    stats: ['electricity.boltEvery', 'electricity.boltDamage', 'electricity.fieldVoltage', 'electricity.fieldRadius', 'electricity.fieldTime'],
  },
];

const NODES = [
  root('electricity', 'Electricity', 'Hits build up Voltage and jolt energy shields', ['electricity.voltage']),
  ...branch('electricity', 'chain-reaction', 0, [
    { kind: 'attribute', name: 'Conductivity', glyph: 'charge', ranks: ranks(3, (r) => ({ text: `Voltage build-up +${20 * r}%`, mods: [{ stat: 'electricity.buildup', op: 'pct', value: 20 * r }] })) },
    { kind: 'mechanic', name: 'Electrical Transmission', glyph: 'chain', grants: ['electricity.transmission'], ranks: [{ text: T('Hits jolt the {electricity.transmitJumps} nearest enemies close by') }] },
    { kind: 'enhancement', name: 'Extended Conductivity', glyph: 'range', ranks: ranks(3, (r) => ({ text: `Jolt range +${2 * r}`, mods: [{ stat: 'electricity.range', op: 'add', value: 2 * r }] })) },
    {
      kind: 'mechanic', name: 'Death Jolt', glyph: 'split', grants: ['electricity.deathJolt'],
      ranks: [
        { text: T('Enemies with Voltage jolt {electricity.deathJumps} others when they die') },
        { text: 'Death Jolt damage +30%, reaches 4 enemies', mods: [{ stat: 'electricity.deathDamage', op: 'pct', value: 30 }, { stat: 'electricity.deathJumps', op: 'add', value: 1 }] },
        { text: 'Death Jolt damage +60%, reaches 5 enemies', mods: [{ stat: 'electricity.deathDamage', op: 'pct', value: 60 }, { stat: 'electricity.deathJumps', op: 'add', value: 2 }] },
      ],
    },
    { kind: 'keystone', name: 'Supercharge', glyph: 'star', grants: ['electricity.supercharge'], ranks: [{ text: T('Jolts cascade {electricity.cascades} generations deep and reach {electricity.cascadeJumps} more enemy') }] },
  ]),
  ...branch('electricity', 'overload', 1, [
    { kind: 'attribute', name: 'Voltage Capacity', glyph: 'ammo', ranks: ranks(3, (r) => ({ text: `Voltage at most +${25 * r}, build-up +${10 * r}%`, mods: [{ stat: 'electricity.max', op: 'add', value: 25 * r }, { stat: 'electricity.buildup', op: 'pct', value: 10 * r }] })) },
    { kind: 'mechanic', name: 'Critical Voltage', glyph: 'blast', grants: ['electricity.critical'], ranks: [{ text: 'Enemies blast at full Voltage, hurting those around them' }] },
    { kind: 'enhancement', name: 'Shield Overload', glyph: 'shield', ranks: ranks(3, (r) => ({ text: `Against shields +${round2(0.15 * r)}x, shield jolts +${5 * r}%`, mods: [{ stat: 'electricity.shieldMult', op: 'add', value: round2(0.15 * r) }, { stat: 'electricity.shieldJolt', op: 'add', value: 5 * r }] })) },
    { kind: 'enhancement', name: 'Wider Jolts', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Blast radius +${r}, blast damage +${15 * r}%`, mods: [{ stat: 'electricity.blastRadius', op: 'add', value: r }, { stat: 'electricity.blastDamage', op: 'pct', value: 15 * r }] })) },
    { kind: 'keystone', name: 'Critical Overload', glyph: 'star', grants: ['electricity.criticalOverload'], ranks: [{ text: T('Blasts deal {electricity.overloadBonus} and collapsing shields blast too') }] },
  ]),
  ...branch('electricity', 'static-field', 2, [
    { kind: 'attribute', name: 'Residual Voltage', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Voltage lasts +${r} s`, mods: [{ stat: 'electricity.seconds', op: 'add', value: r }] })) },
    { kind: 'mechanic', name: 'Ground Jolt', glyph: 'trail', grants: ['electricity.groundJolt'], ranks: [{ text: 'An enemy with Voltage leaves an electrical field when it dies' }] },
    { kind: 'enhancement', name: 'Field Expansion', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Field radius +${r}`, mods: [{ stat: 'electricity.fieldRadius', op: 'add', value: r }] })) },
    { kind: 'enhancement', name: 'Persistent Voltage', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Fields last +${r} s`, mods: [{ stat: 'electricity.fieldTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Lightning Field', glyph: 'star', grants: ['electricity.lightningField'], ranks: [{ text: 'Fields strike lightning every second and build up Voltage' }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'electricity',
  name: 'Electricity',
  meter: 'Voltage',
  line: 'Attacks build up Voltage and do more damage to energy shields; jolts jump between enemies.',
  role: 'Anti-shield, chain damage',
  counters: ['Shields', 'Crowds'],
  colour: '#fff07a',
  branches: [
    { id: 'chain-reaction', name: 'Chain Reaction', focus: 'Jolts that jump from enemy to enemy' },
    { id: 'overload', name: 'Overload', focus: 'Voltage stored until it blasts' },
    { id: 'static-field', name: 'Static Field', focus: 'Electrical fields that stay on the ground' },
  ],
  status: { buildup: 'electricity.buildup', max: 'electricity.max', seconds: 'electricity.seconds', threshold: 'electricity.max' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
