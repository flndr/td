// Frost: its tree e:frost. Specification section 6: Chill that slows in proportion to the meter and, when full,
// freezes an enemy for a moment (the core's freeze: a stun under the boss rule, then an immunity); Shatter (frozen
// enemies are brittle and break into shards when they die), Permafrost (frozen ground left by deaths), Deep Freeze
// (the most movement control, a frost nova on every freeze). Mechanics: src/rpg/sim/elements/frost.ts; tests:
// tests/rpg_element_frost.test.ts.
//
// Frost is a control element: it buys every other tower time in range. Its own damage is small outside Shatter.
// - Chill builds at {frost.buildup} a second of the tower's fire on its target (the core's application resolver
//   makes every weapon fill a meter at the same pace), at most {frost.max}.
// - The slow is {frost.slow} at full Chill, in proportion below it (30 Chill of 100: 30% of it), under the game's
//   shared slow cap (60%) and the boss rule (a boss feels 35% of a slow).
// - At {frost.freezeAt} Chill the enemy freezes for {frost.freezeTime} (a boss for a quarter of it), uses
//   {frost.freezeCost} of its Chill, and cannot freeze again for at least 3 s after it thaws (4 s for a boss).
// - Distances are range units (4 to a tile), as on every sheet.
// The specification's "Fragment Expansion" is "Shard Expansion" here: "fragments" is an old Gunner synergy word.
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const STATS: StatDef[] = [
  ...statusStats('frost', 'Chill', { buildup: 30, max: 100, seconds: 4 }),
  { id: 'frost.slow', label: 'Slow at full Chill', unit: '%', base: 35, min: 0, max: 60, conditional: true },
  { id: 'frost.freezeAt', label: 'Chill to freeze', base: 100, min: 10, lowerIsBetter: true, conditional: true },
  { id: 'frost.freezeTime', label: 'Freeze lasts', unit: 's', digits: 1, base: 1, min: 0.1, max: 3, conditional: true },
  { id: 'frost.freezeCost', label: 'Chill a freeze uses', unit: '%', base: 30, min: 0, max: 100, conditional: true },
  { id: 'frost.brittle', label: 'Extra damage of this tower\'s hits on frozen enemies', unit: '%', base: 20, min: 0, conditional: true },
  // Shatter
  { id: 'frost.fracture', label: 'Extra damage taken while frozen', unit: '%', base: 10, min: 0, max: 100, conditional: true },
  { id: 'frost.shatterDamage', label: 'Shard damage', unit: '%', base: 80, min: 0, conditional: true },
  { id: 'frost.shatterRadius', label: 'Shard radius', digits: 1, base: 5, min: 0, conditional: true },
  { id: 'frost.shatterTargets', label: 'Enemies the shards hit', base: 4, min: 1, integer: true, conditional: true },
  { id: 'frost.shardChill', label: 'Chill each shard gives', base: 35, min: 0, conditional: true },
  // Permafrost
  { id: 'frost.groundRadius', label: 'Frozen ground radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'frost.groundTime', label: 'Frozen ground lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'frost.groundSlow', label: 'Slow on frozen ground', unit: '%', base: 25, min: 0, max: 60, conditional: true },
  { id: 'frost.groundChill', label: 'Chill a second on frozen ground', base: 25, min: 0, conditional: true },
  // Deep Freeze
  { id: 'frost.novaChill', label: 'Chill a frost nova gives', base: 40, min: 0, conditional: true },
  { id: 'frost.novaRadius', label: 'Frost nova radius', digits: 1, base: 6, min: 0, conditional: true },
  { id: 'frost.novaTargets', label: 'Enemies a frost nova reaches', base: 6, min: 1, max: 8, integer: true, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'frost.chill', name: 'Chill',
    text: 'Attacks build up Chill on the enemies they hit: {frost.buildup} a second of fire on the target, at most {frost.max}. It fades {frost.seconds} after the last build-up. Chill slows an enemy in proportion, up to {frost.slow} at full Chill.',
    stats: ['frost.buildup', 'frost.max', 'frost.seconds', 'frost.slow'],
  },
  {
    id: 'frost.freeze', name: 'Freeze',
    text: 'At {frost.freezeAt} Chill an enemy freezes for {frost.freezeTime} (bosses and champions for less) and loses {frost.freezeCost} of its Chill; it cannot freeze again for a few seconds after it thaws. While it is frozen, this tower\'s hits on it deal {frost.brittle} extra damage, the hit that freezes it included.',
    stats: ['frost.freezeAt', 'frost.freezeTime', 'frost.freezeCost', 'frost.brittle'],
  },
  {
    id: 'frost.fracture', name: 'Ice Fracture',
    text: 'Frozen enemies take {frost.fracture} more damage from every tower while they stay frozen (with all other extra damage taken, under the shared cap).',
    stats: ['frost.fracture'],
  },
  {
    id: 'frost.shatter', name: 'Death Shatter',
    text: 'An enemy that dies frozen breaks into ice shards: the {frost.shatterTargets} nearest enemies within {frost.shatterRadius} take {frost.shatterDamage} of the tower\'s direct DPS.',
    stats: ['frost.shatterDamage', 'frost.shatterRadius', 'frost.shatterTargets'],
  },
  {
    id: 'frost.rupture', name: 'Crystalline Rupture', upgrades: 'frost.shatter',
    text: 'The shards also chill: each enemy they hit gains {frost.shardChill} Chill, so a frozen group can break apart one after another.',
    stats: ['frost.shardChill', 'frost.shatterDamage', 'frost.shatterRadius', 'frost.shatterTargets'],
  },
  {
    id: 'frost.residue', name: 'Frozen Residue',
    text: 'An enemy this tower chilled leaves frozen ground of radius {frost.groundRadius} where it dies, for {frost.groundTime}. Enemies on it are slowed by {frost.groundSlow}.',
    stats: ['frost.groundRadius', 'frost.groundTime', 'frost.groundSlow'],
  },
  {
    id: 'frost.permafrost', name: 'Permafrost', upgrades: 'frost.residue',
    text: 'Frozen ground also chills: enemies on it gain {frost.groundChill} Chill a second, so the ground can freeze the enemies that walk in.',
    stats: ['frost.groundChill', 'frost.groundSlow', 'frost.groundRadius', 'frost.groundTime'],
  },
  {
    id: 'frost.nova', name: 'Absolute Zero',
    text: 'Every freeze releases a frost nova: the {frost.novaTargets} nearest enemies within {frost.novaRadius} gain {frost.novaChill} Chill.',
    stats: ['frost.novaChill', 'frost.novaRadius', 'frost.novaTargets'],
  },
];

const NODES = [
  root('frost', 'Frost', 'Attacks build up Chill, which slows and then freezes', ['frost.chill', 'frost.freeze']),
  ...branch('frost', 'shatter', 0, [
    { kind: 'attribute', name: 'Brittle Ice', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `This tower's hits on frozen enemies deal +${20 + 10 * r}%`, mods: [{ stat: 'frost.brittle', op: 'add', value: 10 * r }] })) },
    { kind: 'mechanic', name: 'Ice Fracture', glyph: 'mark', grants: ['frost.fracture'], ranks: ranks(3, (r) => (r === 1 ? { text: T('Frozen enemies take +{frost.fracture} damage from every tower') } : { text: `Frozen enemies take +${10 + 5 * (r - 1)}% damage from every tower`, mods: [{ stat: 'frost.fracture', op: 'add', value: 5 * (r - 1) }] })) },
    { kind: 'mechanic', name: 'Death Shatter', glyph: 'split', grants: ['frost.shatter'], ranks: [{ text: 'An enemy that dies frozen hurts those around it with shards' }] },
    { kind: 'enhancement', name: 'Shard Expansion', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Shard damage +${20 * r}%, radius +${r}`, mods: [{ stat: 'frost.shatterDamage', op: 'add', value: 20 * r }, { stat: 'frost.shatterRadius', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Crystalline Rupture', glyph: 'star', grants: ['frost.rupture'], ranks: [{ text: T('Shards also give {frost.shardChill} Chill to each enemy they hit') }] },
  ]),
  ...branch('frost', 'permafrost', 1, [
    { kind: 'attribute', name: 'Persistent Chill', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Chill lasts +${r} s`, mods: [{ stat: 'frost.seconds', op: 'add', value: r }] })) },
    { kind: 'mechanic', name: 'Frozen Residue', glyph: 'trail', grants: ['frost.residue'], ranks: [{ text: 'A chilled enemy that dies leaves frozen ground that slows' }] },
    { kind: 'enhancement', name: 'Frost Coverage', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Frozen ground radius +${r}`, mods: [{ stat: 'frost.groundRadius', op: 'add', value: r }] })) },
    { kind: 'enhancement', name: 'Glacial Persistence', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Frozen ground lasts +${r} s`, mods: [{ stat: 'frost.groundTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Permafrost', glyph: 'star', grants: ['frost.permafrost'], ranks: [{ text: 'Frozen ground lasts +3 s and chills the enemies on it', mods: [{ stat: 'frost.groundTime', op: 'add', value: 3 }] }] },
  ]),
  ...branch('frost', 'deep-freeze', 2, [
    { kind: 'attribute', name: 'Cooling Efficiency', glyph: 'charge', ranks: ranks(3, (r) => ({ text: `Chill build-up +${15 * r}%`, mods: [{ stat: 'frost.buildup', op: 'pct', value: 15 * r }] })) },
    { kind: 'enhancement', name: 'Deep Chill', glyph: 'speed', ranks: ranks(3, (r) => ({ text: `Slow at full Chill +${5 * r}%`, mods: [{ stat: 'frost.slow', op: 'add', value: 5 * r }] })) },
    { kind: 'enhancement', name: 'Cryogenic Threshold', glyph: 'cooldown', ranks: [{ text: 'Chill to freeze -25 (from 100 to 75)', mods: [{ stat: 'frost.freezeAt', op: 'add', value: -25 }] }] },
    { kind: 'enhancement', name: 'Frozen Duration', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Freeze lasts +${(0.2 * r).toFixed(1)} s`, mods: [{ stat: 'frost.freezeTime', op: 'add', value: Math.round(2 * r) / 10 }] })) },
    { kind: 'keystone', name: 'Absolute Zero', glyph: 'star', grants: ['frost.nova'], ranks: [{ text: T('Every freeze gives {frost.novaChill} Chill to up to {frost.novaTargets} enemies around it') }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'frost',
  name: 'Frost',
  meter: 'Chill',
  line: 'Attacks build up Chill, which slows; full Chill freezes an enemy for a moment, giving every tower more time.',
  role: 'Movement control',
  counters: ['Fast enemies', 'Crowds'],
  colour: '#5fd8ff',
  branches: [
    { id: 'shatter', name: 'Shatter', focus: 'Frozen enemies made brittle, breaking into shards' },
    { id: 'permafrost', name: 'Permafrost', focus: 'Frozen ground that stays' },
    { id: 'deep-freeze', name: 'Deep Freeze', focus: 'The most movement control' },
  ],
  status: { buildup: 'frost.buildup', max: 'frost.max', seconds: 'frost.seconds', threshold: 'frost.freezeAt' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
