// Gravity: its tree e:gravity. Specification section 10: positioning and grouping. Hits build Pressure, which slows
// (under the game's shared slow cap); the branches pull enemies together (Attraction, keystone Singularity), turn
// Pressure into implosions (Compression, keystone Gravitational Collapse) and hold enemies back (Displacement,
// keystone Temporal Well). Mechanics: src/rpg/sim/elements/gravity.ts; tests: tests/rpg_element_gravity.test.ts.
//
// Every movement goes through the core's pull orders (decision 8): back along the lane only, never forward, never off
// the lane, within ELEMENT_LIMITS.pull (a share of a tile a tick, a life budget per enemy, class resistance).
// Distances are range units (4 to a tile), pull speeds range units a second, as on every sheet.
//
// The names in the game (ELEMENTS_BUILD.md, the lead's decisions after the owner's answers): Attraction Wave (the
// specification's Attraction Pulse), Compaction (its step Compression; the branch keeps the name), Critical Density
// (its Critical Mass). The meter is Pressure (decision 4).
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const STATS: StatDef[] = [
  ...statusStats('gravity', 'Pressure', { buildup: 25, max: 100, seconds: 3 }),
  { id: 'gravity.slow', label: 'Slow at full Pressure', unit: '%', base: 35, min: 0, max: 60, conditional: true },
  // Attraction
  { id: 'gravity.waveAt', label: 'Pressure for an Attraction Wave', base: 50, min: 1, lowerIsBetter: true, conditional: true },
  { id: 'gravity.pullRadius', label: 'Attraction radius', digits: 1, base: 6, min: 0, max: 12, conditional: true },
  { id: 'gravity.wavePull', label: 'Attraction Wave pull', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'gravity.waveGuard', label: 'Attraction Waves of one enemy at most every', unit: 's', digits: 1, base: 1.5, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'gravity.fieldPull', label: 'Field pull a second', digits: 1, base: 5, min: 0, conditional: true },
  { id: 'gravity.fieldTime', label: 'Field lasts', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
  // Compression
  { id: 'gravity.compactPressure', label: 'Pressure a second per close neighbour', digits: 1, base: 2, min: 0, conditional: true },
  { id: 'gravity.compactRadius', label: 'Close neighbour within', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'gravity.compactNeighbours', label: 'Close neighbours counted at most', base: 3, min: 0, integer: true, conditional: true },
  { id: 'gravity.implodeAt', label: 'Pressure to implode', base: 100, min: 10, lowerIsBetter: true, conditional: true },
  { id: 'gravity.implodeCost', label: 'Pressure an implosion uses', unit: '%', base: 75, min: 0, max: 100, conditional: true },
  { id: 'gravity.implodeDamage', label: 'Implosion damage', unit: '%', base: 8, min: 0, conditional: true },
  { id: 'gravity.implodeRadius', label: 'Implosion radius', digits: 1, base: 5, min: 0, conditional: true },
  { id: 'gravity.implodeTargets', label: 'Enemies an implosion hits', base: 4, min: 1, integer: true, conditional: true },
  { id: 'gravity.implodeGuard', label: 'Implosions of one enemy at most every', unit: 's', digits: 1, base: 4, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'gravity.collapseBonus', label: 'Collapse damage per Pressure used', unit: 'x', digits: 2, base: 1.25, min: 1, conditional: true },
  { id: 'gravity.collapsePull', label: 'Collapse pull', digits: 1, base: 4, min: 0, conditional: true },
  // Displacement
  { id: 'gravity.pushAt', label: 'Pressure for a Reverse Pull', base: 40, min: 1, lowerIsBetter: true, conditional: true },
  { id: 'gravity.pushBack', label: 'Reverse Pull distance', digits: 1, base: 2, min: 0, conditional: true },
  { id: 'gravity.pushGuard', label: 'Reverse Pulls of one enemy at most every', unit: 's', digits: 1, base: 2.5, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'gravity.wellSlow', label: 'Well slow', unit: '%', base: 40, min: 0, max: 60, conditional: true },
  { id: 'gravity.wellPull', label: 'Well pull a second', digits: 1, base: 1, min: 0, conditional: true },
  { id: 'gravity.wellRadius', label: 'Well radius', digits: 1, base: 6, min: 0, max: 12, conditional: true },
  { id: 'gravity.wellTime', label: 'Well lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'gravity.pressure', name: 'Pressure',
    text: 'Attacks build up Pressure on the enemies they hit: {gravity.buildup} a second of fire on the target, at most {gravity.max}. It fades {gravity.seconds} after the last build-up. Pressure slows: up to {gravity.slow} at full Pressure (under the cap of all slows together, less on champions and bosses).',
    stats: ['gravity.buildup', 'gravity.max', 'gravity.seconds', 'gravity.slow'],
  },
  {
    id: 'gravity.wave', name: 'Attraction Wave',
    text: 'A hit that leaves an enemy with {gravity.waveAt} Pressure or more sets off an Attraction Wave there: enemies within {gravity.pullRadius} that are further along the lane are pulled back towards it by up to {gravity.wavePull}; those behind it are slowed. One enemy sets off a wave at most once every {gravity.waveGuard}.',
    stats: ['gravity.waveAt', 'gravity.pullRadius', 'gravity.wavePull', 'gravity.waveGuard'],
  },
  {
    id: 'gravity.singularity', name: 'Singularity', upgrades: 'gravity.wave',
    text: 'Each Attraction Wave also leaves a field of radius {gravity.pullRadius} where the struck enemy stands, for {gravity.fieldTime}: enemies up to {gravity.pullRadius} further along the lane are pulled back to its centre at {gravity.fieldPull} a second, so a stream of enemies gathers in one place.',
    stats: ['gravity.fieldPull', 'gravity.fieldTime', 'gravity.pullRadius'],
  },
  {
    id: 'gravity.compaction', name: 'Compaction',
    text: 'Enemies with Pressure gain {gravity.compactPressure} more Pressure a second for each other enemy within {gravity.compactRadius}, counting at most {gravity.compactNeighbours}: packed groups fill up faster.',
    stats: ['gravity.compactPressure', 'gravity.compactRadius', 'gravity.compactNeighbours'],
  },
  {
    id: 'gravity.implode', name: 'Critical Density',
    text: 'At {gravity.implodeAt} Pressure an enemy implodes: it loses {gravity.implodeCost} of its Pressure and the {gravity.implodeTargets} nearest enemies within {gravity.implodeRadius}, itself included, take {gravity.implodeDamage} of the tower\'s direct DPS. One enemy implodes at most once every {gravity.implodeGuard}.',
    stats: ['gravity.implodeAt', 'gravity.implodeCost', 'gravity.implodeDamage', 'gravity.implodeRadius', 'gravity.implodeTargets', 'gravity.implodeGuard'],
  },
  {
    id: 'gravity.collapse', name: 'Gravitational Collapse', upgrades: 'gravity.implode',
    text: 'An enemy at its maximum Pressure also collapses, using all of it: {gravity.collapseBonus} the implosion damage per {gravity.implodeAt} used, and enemies up to {gravity.implodeRadius} further along the lane are pulled back to it by up to {gravity.collapsePull}. Once per {gravity.implodeGuard}.',
    stats: ['gravity.collapseBonus', 'gravity.collapsePull', 'gravity.implodeAt', 'gravity.implodeDamage', 'gravity.implodeRadius', 'gravity.implodeGuard'],
  },
  {
    id: 'gravity.reverse', name: 'Reverse Pull',
    text: 'A hit that leaves an enemy with {gravity.pushAt} Pressure or more pulls it back along the lane by up to {gravity.pushBack} (less for large enemies, champions and bosses), at most once every {gravity.pushGuard}.',
    stats: ['gravity.pushAt', 'gravity.pushBack', 'gravity.pushGuard'],
  },
  {
    id: 'gravity.well', name: 'Temporal Well', upgrades: 'gravity.reverse',
    text: 'Each Reverse Pull also leaves a well of radius {gravity.wellRadius} for {gravity.wellTime}: enemies in it are slowed by {gravity.wellSlow} (under the slow cap) and those past its centre are pulled back to it at {gravity.wellPull} a second.',
    stats: ['gravity.wellSlow', 'gravity.wellPull', 'gravity.wellRadius', 'gravity.wellTime'],
  },
];

const NODES = [
  root('gravity', 'Gravity', 'Attacks build up Pressure, which slows enemies down', ['gravity.pressure']),
  ...branch('gravity', 'attraction', 0, [
    { kind: 'attribute', name: 'Gravitational Force', glyph: 'charge', ranks: ranks(3, (r) => ({ text: `Pressure build-up +${20 * r}%`, mods: [{ stat: 'gravity.buildup', op: 'pct', value: 20 * r }] })) },
    { kind: 'mechanic', name: 'Attraction Wave', glyph: 'pull', grants: ['gravity.wave'], ranks: [{ text: 'Hits on enemies with Pressure pull those around them in' }] },
    { kind: 'enhancement', name: 'Attraction Radius', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Attraction radius +${2 * r}`, mods: [{ stat: 'gravity.pullRadius', op: 'add', value: 2 * r }] })) },
    { kind: 'enhancement', name: 'Sustained Attraction', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Wave pull +${r}, fields last +${r} s`, mods: [{ stat: 'gravity.wavePull', op: 'add', value: r }, { stat: 'gravity.fieldTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Singularity', glyph: 'star', grants: ['gravity.singularity'], ranks: [{ text: 'Attraction Waves leave fields that keep pulling enemies in' }] },
  ]),
  ...branch('gravity', 'compression', 1, [
    { kind: 'attribute', name: 'Gravitational Pressure', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `Pressure build-up +${10 * r}%, at most +${20 * r}`, mods: [{ stat: 'gravity.buildup', op: 'pct', value: 10 * r }, { stat: 'gravity.max', op: 'add', value: 20 * r }] })) },
    { kind: 'mechanic', name: 'Compaction', glyph: 'multi', grants: ['gravity.compaction'], ranks: ranks(3, (r) => (r > 1 ? { text: `Packed enemies gain ${1 + r} Pressure a second per neighbour`, mods: [{ stat: 'gravity.compactPressure', op: 'add', value: r - 1 }] } : { text: T('Packed enemies gain {gravity.compactPressure} Pressure a second per neighbour') })) },
    { kind: 'mechanic', name: 'Critical Density', glyph: 'blast', grants: ['gravity.implode'], ranks: [{ text: 'Enemies implode at full Pressure, hurting those around them' }] },
    { kind: 'enhancement', name: 'Implosion Expansion', glyph: 'blast', ranks: ranks(3, (r) => ({ text: `Implosion damage +${2 * r}%, radius +${r}`, mods: [{ stat: 'gravity.implodeDamage', op: 'add', value: 2 * r }, { stat: 'gravity.implodeRadius', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Gravitational Collapse', glyph: 'star', grants: ['gravity.collapse'], ranks: [{ text: 'At maximum Pressure an enemy collapses: a stronger implosion that pulls enemies in' }] },
  ]),
  ...branch('gravity', 'displacement', 2, [
    { kind: 'attribute', name: 'Gravitational Resistance', glyph: 'speed', ranks: ranks(3, (r) => ({ text: `Slow at full Pressure +${5 * r}%`, mods: [{ stat: 'gravity.slow', op: 'add', value: 5 * r }] })) },
    { kind: 'mechanic', name: 'Reverse Pull', glyph: 'knockback', grants: ['gravity.reverse'], ranks: [{ text: 'Hits on enemies with Pressure pull them back along the lane' }] },
    { kind: 'enhancement', name: 'Displacement Strength', glyph: 'knockback', ranks: ranks(3, (r) => ({ text: `Reverse Pull distance +${r}`, mods: [{ stat: 'gravity.pushBack', op: 'add', value: r }] })) },
    { kind: 'enhancement', name: 'Persistent Well', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Pressure lasts +${r} s, wells last +${r} s`, mods: [{ stat: 'gravity.seconds', op: 'add', value: r }, { stat: 'gravity.wellTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Temporal Well', glyph: 'star', grants: ['gravity.well'], ranks: [{ text: 'Reverse Pulls leave wells that slow hard and hold enemies back' }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'gravity',
  name: 'Gravity',
  meter: 'Pressure',
  line: 'Attacks build up Pressure, which slows enemies and pulls them together.',
  role: 'Positioning and grouping',
  counters: ['Fast enemies', 'Crowds'],
  colour: '#d27bff',
  branches: [
    { id: 'attraction', name: 'Attraction', focus: 'Pulling enemies together' },
    { id: 'compression', name: 'Compression', focus: 'Pressure turned into implosions' },
    { id: 'displacement', name: 'Displacement', focus: 'Lasting movement control' },
  ],
  status: { buildup: 'gravity.buildup', max: 'gravity.max', seconds: 'gravity.seconds', threshold: 'gravity.implodeAt' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
