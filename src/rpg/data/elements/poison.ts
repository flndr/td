// Poison: its tree e:poison (the pilot element, built by CORE). Specification section 7: stacking Toxicity that
// deals damage over time, spreading on death (Infection), rupturing at a threshold (Toxic Rupture), pools on the
// ground (Toxic Wasteland). Mechanics: src/rpg/sim/elements/poison.ts; tests: tests/rpg_element_poison.test.ts.
//
// The numbers (provisional, measured with the bots: ELEMENTS_BUILD.md, "How to build an element"):
// - Toxicity builds at {poison.buildup} a second of the tower's fire on its target (whatever the weapon: the core's
//   application resolver makes a Gatling and a Railgun fill a meter at the same pace), at most {poison.max}.
// - Each point of Toxicity deals {poison.damage} of the tower's direct DPS a second: full Toxicity (100) is +25% of
//   the tower's damage on that enemy, through armour (elemental damage over time ignores armour, as burns do).
// - Distances are range units (4 to a tile), as on every sheet.
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const STATS: StatDef[] = [
  ...statusStats('poison', 'Toxicity', { buildup: 25, max: 100, seconds: 4 }),
  { id: 'poison.damage', label: 'Poison damage a second per point of Toxicity', unit: '%', digits: 2, base: 0.25, min: 0, conditional: true },
  // Infection
  { id: 'poison.spreadShare', label: 'Toxicity passed on', unit: '%', base: 40, min: 0, max: 80, conditional: true },
  { id: 'poison.spreadTargets', label: 'Enemies infected', base: 3, min: 0, integer: true, conditional: true },
  { id: 'poison.spreadRadius', label: 'Spread radius', digits: 1, base: 6, min: 0, conditional: true },
  { id: 'poison.generations', label: 'Generations of spreading', base: 3, min: 1, max: 4, integer: true, conditional: true },
  // Toxic Rupture
  { id: 'poison.ruptureAt', label: 'Toxicity to rupture', base: 100, min: 10, lowerIsBetter: true, conditional: true },
  { id: 'poison.ruptureCost', label: 'Toxicity a rupture uses', unit: '%', base: 50, min: 0, max: 100, conditional: true },
  { id: 'poison.ruptureDamage', label: 'Rupture damage', unit: '%', base: 30, min: 0, conditional: true },
  { id: 'poison.ruptureRadius', label: 'Rupture radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'poison.ruptureTargets', label: 'Enemies a rupture hits', base: 4, min: 1, integer: true, conditional: true },
  { id: 'poison.ruptureGuard', label: 'Ruptures of one enemy at most every', unit: 's', digits: 1, base: 2, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'poison.ruptureBonus', label: 'Rupture damage per Toxicity used', unit: 'x', digits: 2, base: 1.25, min: 1, conditional: true },
  { id: 'poison.ruptureSpread', label: 'Toxicity a rupture passes on', unit: '%', base: 25, min: 0, max: 80, conditional: true },
  // Toxic Wasteland
  { id: 'poison.poolRadius', label: 'Pool radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'poison.poolTime', label: 'Pool lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'poison.poolDamage', label: 'Pool damage a second', unit: '%', digits: 1, base: 2.5, min: 0, conditional: true },
  { id: 'poison.poolToxicity', label: 'Toxicity a second in a pool', base: 5, min: 0, conditional: true },
  { id: 'poison.poolToxicityMax', label: 'Pools poison enemies up to', base: 30, min: 0, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'poison.toxicity', name: 'Toxicity',
    text: 'Attacks build up Toxicity on the enemies they hit: {poison.buildup} a second of fire on the target, at most {poison.max}. It fades {poison.seconds} after the last build-up. Each point of Toxicity deals {poison.damage} of the tower\'s direct DPS a second, through armour.',
    stats: ['poison.buildup', 'poison.max', 'poison.seconds', 'poison.damage'],
  },
  {
    id: 'poison.transmission', name: 'Death Transmission',
    text: 'When an enemy this tower poisoned dies, {poison.spreadShare} of its Toxicity passes to each of the {poison.spreadTargets} nearest enemies within {poison.spreadRadius}.',
    stats: ['poison.spreadShare', 'poison.spreadTargets', 'poison.spreadRadius'],
  },
  {
    id: 'poison.pandemic', name: 'Pandemic', upgrades: 'poison.transmission',
    text: 'Enemies infected by a spread spread it again when they die, up to {poison.generations} generations from the first, each passing on {poison.spreadShare} of what it carries.',
    stats: ['poison.generations', 'poison.spreadShare', 'poison.spreadTargets', 'poison.spreadRadius'],
  },
  {
    id: 'poison.rupture', name: 'Chemical Instability',
    text: 'At {poison.ruptureAt} Toxicity an enemy ruptures: it loses {poison.ruptureCost} of its Toxicity and the {poison.ruptureTargets} nearest enemies within {poison.ruptureRadius}, itself included, take {poison.ruptureDamage} of the tower\'s direct DPS. One enemy ruptures at most once every {poison.ruptureGuard}.',
    stats: ['poison.ruptureAt', 'poison.ruptureCost', 'poison.ruptureDamage', 'poison.ruptureRadius', 'poison.ruptureTargets', 'poison.ruptureGuard'],
  },
  {
    id: 'poison.toxicRupture', name: 'Toxic Rupture', upgrades: 'poison.rupture',
    text: 'A rupture uses all of the enemy\'s Toxicity and deals {poison.ruptureBonus} its damage for each {poison.ruptureAt} Toxicity used; the enemies it hits share {poison.ruptureSpread} of the Toxicity used.',
    stats: ['poison.ruptureBonus', 'poison.ruptureSpread', 'poison.ruptureAt', 'poison.ruptureDamage', 'poison.ruptureRadius'],
  },
  {
    id: 'poison.residue', name: 'Death Residue',
    text: 'An enemy this tower poisoned leaves a toxic pool of radius {poison.poolRadius} where it dies, for {poison.poolTime}. Enemies in it take {poison.poolDamage} of the tower\'s direct DPS a second; overlapping pools do not all count.',
    stats: ['poison.poolRadius', 'poison.poolTime', 'poison.poolDamage'],
  },
  {
    id: 'poison.wasteland', name: 'Toxic Wasteland', upgrades: 'poison.residue',
    text: 'Pools also poison: enemies in a pool gain {poison.poolToxicity} Toxicity a second, up to {poison.poolToxicityMax} Toxicity, so a pool keeps a stream of enemies poisoned and their deaths make new pools.',
    stats: ['poison.poolToxicity', 'poison.poolToxicityMax', 'poison.poolDamage', 'poison.poolRadius', 'poison.poolTime'],
  },
];

const NODES = [
  root('poison', 'Poison', 'Attacks build up Toxicity, which deals damage over time', ['poison.toxicity']),
  ...branch('poison', 'infection', 0, [
    { kind: 'attribute', name: 'Infectious Toxicity', glyph: 'charge', ranks: ranks(3, (r) => ({ text: `Toxicity build-up +${20 * r}%`, mods: [{ stat: 'poison.buildup', op: 'pct', value: 20 * r }] })) },
    { kind: 'mechanic', name: 'Death Transmission', glyph: 'split', grants: ['poison.transmission'], ranks: [{ text: T('A poisoned enemy that dies passes on {poison.spreadShare} of its Toxicity') }] },
    { kind: 'enhancement', name: 'Transmission Radius', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Spread radius +${2 * r}`, mods: [{ stat: 'poison.spreadRadius', op: 'add', value: 2 * r }] })) },
    { kind: 'enhancement', name: 'Potent Infection', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `Toxicity passed on +${5 * r}%`, mods: [{ stat: 'poison.spreadShare', op: 'add', value: 5 * r }] })) },
    { kind: 'keystone', name: 'Pandemic', glyph: 'chain', grants: ['poison.pandemic'], ranks: [{ text: T('Infected enemies spread it again when they die, {poison.generations} generations deep') }] },
  ]),
  ...branch('poison', 'toxic-rupture', 1, [
    { kind: 'attribute', name: 'Toxic Potency', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `Poison damage +${20 * r}%`, mods: [{ stat: 'poison.damage', op: 'pct', value: 20 * r }] })) },
    { kind: 'enhancement', name: 'Toxic Capacity', glyph: 'ammo', ranks: ranks(3, (r) => ({ text: `Toxicity at most +${25 * r}`, mods: [{ stat: 'poison.max', op: 'add', value: 25 * r }] })) },
    { kind: 'mechanic', name: 'Chemical Instability', glyph: 'blast', grants: ['poison.rupture'], ranks: [{ text: 'Enemies rupture at full Toxicity, hurting those around them' }] },
    { kind: 'enhancement', name: 'Rupture Damage', glyph: 'blast', ranks: ranks(3, (r) => ({ text: `Rupture damage +${10 * r}%, radius +${r}`, mods: [{ stat: 'poison.ruptureDamage', op: 'add', value: 10 * r }, { stat: 'poison.ruptureRadius', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Toxic Rupture', glyph: 'star', grants: ['poison.toxicRupture'], ranks: [{ text: 'Ruptures use all Toxicity, hit harder for it and poison those hit' }] },
  ]),
  ...branch('poison', 'toxic-wasteland', 2, [
    { kind: 'attribute', name: 'Toxic Persistence', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Toxicity lasts +${r} s`, mods: [{ stat: 'poison.seconds', op: 'add', value: r }] })) },
    { kind: 'mechanic', name: 'Death Residue', glyph: 'trail', grants: ['poison.residue'], ranks: [{ text: 'A poisoned enemy that dies leaves a toxic pool' }] },
    { kind: 'enhancement', name: 'Wider Pools', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Pool radius +${r}`, mods: [{ stat: 'poison.poolRadius', op: 'add', value: r }] })) },
    { kind: 'enhancement', name: 'Persistent Contamination', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Pools last +${r} s`, mods: [{ stat: 'poison.poolTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Toxic Wasteland', glyph: 'burn', grants: ['poison.wasteland'], ranks: [{ text: 'Pools deal +50% damage and poison the enemies in them', mods: [{ stat: 'poison.poolDamage', op: 'pct', value: 50 }] }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'poison',
  name: 'Poison',
  meter: 'Toxicity',
  line: 'Attacks build up Toxicity, which deals damage over time and spreads when enemies die.',
  role: 'Sustained damage, spreading',
  counters: ['Tough enemies', 'Crowds'],
  colour: '#5fe05a',
  branches: [
    { id: 'infection', name: 'Infection', focus: 'Poison that spreads through deaths' },
    { id: 'toxic-rupture', name: 'Toxic Rupture', focus: 'Toxicity built up until enemies burst' },
    { id: 'toxic-wasteland', name: 'Toxic Wasteland', focus: 'Toxic pools that stay on the ground' },
  ],
  status: { buildup: 'poison.buildup', max: 'poison.max', seconds: 'poison.seconds', threshold: 'poison.ruptureAt' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
