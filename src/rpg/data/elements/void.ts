// Void: its tree e:void. Specification section 12: Decay, damage over time of which a stated part is a share of the
// enemy's MAXIMUM health, always through the core's capped health damage (a cap per call, the class resistance of
// elites, champions and bosses, a ceiling tied to the wave's reference hit) and under a cap of Void's own tied to the
// tower's direct DPS, so that a boss never melts and ever bigger enemies never mean ever more damage. Against small
// enemies the health share is worth little: that is intended (Void is for heavy enemies, not for everything).
// Mechanics: src/rpg/sim/elements/void.ts; tests: tests/rpg_element_void.test.ts.
//
// The numbers (provisional, measured with the bots: ELEMENTS_BUILD.md, "How to build an element"):
// - Decay builds at {void.buildup} a second of the tower's fire on its target, at most {void.max}.
// - Each point of Decay deals {void.damage} of the tower's direct DPS a second (full Decay: +15%), and full Decay
//   also takes {void.health} of the enemy's maximum health a second, at most {void.healthCap} of the tower's direct
//   DPS (both before the class resistance: a boss takes 15% of it).
// - Instability (the status's stacks) is a second count on enemies carrying Decay: Accelerated Consumption and
//   Destabilization build it, each point makes the enemy's Decay deal {void.unstable} more, and Critical Instability
//   makes it implode at {void.instabilityMax}.
// - Distances are range units (4 to a tile), as on every sheet.
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const STATS: StatDef[] = [
  ...statusStats('void', 'Decay', { buildup: 25, max: 100, seconds: 4 }),
  { id: 'void.damage', label: 'Decay damage a second per point of Decay', unit: '%', digits: 2, base: 0.15, min: 0, conditional: true },
  { id: 'void.health', label: 'Maximum health decayed a second at full Decay', unit: '%', digits: 2, base: 0.75, min: 0, conditional: true },
  { id: 'void.healthCap', label: 'Health decay a second at most, of direct DPS', unit: '%', base: 30, min: 0, conditional: true },
  // Instability (Accelerated Consumption, Destabilization)
  { id: 'void.unstable', label: 'More Decay damage per point of Instability', unit: '%', base: 3, min: 0, conditional: true },
  { id: 'void.exposure', label: 'Instability a second under Decay', digits: 1, base: 1, min: 0, conditional: true },
  { id: 'void.exposureMax', label: 'Instability from lasting Decay at most', base: 10, min: 0, max: 50, integer: true, conditional: true },
  { id: 'void.instability', label: 'Instability a second at full Decay', digits: 1, base: 1.5, min: 0, conditional: true },
  { id: 'void.instabilityMax', label: 'Instability at most', base: 15, min: 1, max: 50, integer: true, conditional: true },
  // Oblivion
  { id: 'void.oblivionAt', label: 'Decay for an Oblivion strike', base: 100, min: 10, lowerIsBetter: true, conditional: true },
  { id: 'void.oblivionCost', label: 'Decay an Oblivion strike uses', unit: '%', base: 30, min: 0, max: 100, conditional: true },
  { id: 'void.oblivionShare', label: 'Oblivion strike, of maximum health', unit: '%', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'void.oblivionCap', label: 'Oblivion strike at most, of direct DPS', unit: '%', base: 200, min: 0, conditional: true },
  { id: 'void.oblivionGuard', label: 'Oblivion strikes one enemy at most every', unit: 's', digits: 1, base: 3, min: 0.5, lowerIsBetter: true, conditional: true },
  // Critical Instability, Void Collapse
  { id: 'void.implodeDamage', label: 'Implosion damage, of direct DPS, shared', unit: '%', base: 40, min: 0, conditional: true },
  { id: 'void.implodeRadius', label: 'Implosion radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'void.implodeTargets', label: 'Enemies an implosion hits', base: 5, min: 1, integer: true, conditional: true },
  { id: 'void.implodeHealth', label: 'Implosion, of the enemy\'s maximum health', unit: '%', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'void.implodeCap', label: 'Implosion health damage at most, of direct DPS', unit: '%', base: 100, min: 0, conditional: true },
  { id: 'void.implodeGuard', label: 'Implosions of one enemy at most every', unit: 's', digits: 1, base: 3, min: 0.5, lowerIsBetter: true, conditional: true },
  { id: 'void.collapseShare', label: 'Decay a collapse releases', unit: '%', base: 60, min: 0, max: 100, conditional: true },
  { id: 'void.collapseBonus', label: 'Implosion damage per full Decay released', unit: 'x', digits: 2, base: 0.5, min: 0, conditional: true },
  { id: 'void.collapseSpread', label: 'Released Decay passed on', unit: '%', base: 50, min: 0, max: 80, conditional: true },
  // Death Rift, Endless Rift
  { id: 'void.riftRadius', label: 'Rift radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'void.riftTime', label: 'Rift lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'void.riftDamage', label: 'Rift damage a second, of the dead enemy\'s maximum health', unit: '%', digits: 1, base: 1, min: 0, conditional: true },
  { id: 'void.riftCap', label: 'Rift damage a second at most, of direct DPS', unit: '%', base: 3, min: 0, conditional: true },
  { id: 'void.riftDecay', label: 'Decay a second in a rift', base: 2.5, min: 0, conditional: true },
  { id: 'void.riftHealth', label: 'Maximum health a rift decays a second', unit: '%', digits: 2, base: 0.25, min: 0, conditional: true },
  { id: 'void.riftHealthCap', label: 'Rift health decay a second at most, of direct DPS', unit: '%', base: 10, min: 0, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'void.decay', name: 'Decay',
    text: 'Attacks build up Decay on the enemies they hit: {void.buildup} a second of fire on the target, at most {void.max}, fading {void.seconds} after the last build-up. Each point deals {void.damage} of the tower\'s direct DPS a second, and full Decay also takes {void.health} of the enemy\'s maximum health a second, at most {void.healthCap} of the tower\'s direct DPS. Elites, champions and bosses resist the health part.',
    stats: ['void.buildup', 'void.max', 'void.seconds', 'void.damage', 'void.health', 'void.healthCap'],
  },
  {
    id: 'void.accelerated', name: 'Accelerated Consumption',
    text: 'The longer an enemy carries Decay, the faster it decays: it gains {void.exposure} Instability a second, up to {void.exposureMax}, and each point of Instability makes its Decay deal {void.unstable} more, the health part and its cap included.',
    stats: ['void.exposure', 'void.exposureMax', 'void.unstable'],
  },
  {
    id: 'void.oblivion', name: 'Oblivion',
    text: 'At {void.oblivionAt} Decay an enemy is struck by Oblivion: it loses {void.oblivionCost} of its Decay and {void.oblivionShare} of its maximum health, at most {void.oblivionCap} of the tower\'s direct DPS, more with Instability. One enemy is struck at most once every {void.oblivionGuard}; refilling its Decay strikes it again.',
    stats: ['void.oblivionAt', 'void.oblivionCost', 'void.oblivionShare', 'void.oblivionCap', 'void.oblivionGuard'],
  },
  {
    id: 'void.destabilization', name: 'Destabilization',
    text: 'Enemies carrying Decay gain Instability: {void.instability} a second at full Decay, up to {void.instabilityMax}. Each point of Instability makes their Decay deal {void.unstable} more.',
    stats: ['void.instability', 'void.instabilityMax', 'void.unstable'],
  },
  {
    id: 'void.implosion', name: 'Critical Instability',
    text: 'At {void.instabilityMax} Instability an enemy implodes and loses its Instability: it takes {void.implodeHealth} of its maximum health (at most {void.implodeCap} of the tower\'s direct DPS), and the {void.implodeTargets} nearest enemies within {void.implodeRadius}, itself included, share {void.implodeDamage} of the tower\'s direct DPS. One enemy implodes at most once every {void.implodeGuard}.',
    stats: ['void.instabilityMax', 'void.implodeHealth', 'void.implodeCap', 'void.implodeDamage', 'void.implodeRadius', 'void.implodeTargets', 'void.implodeGuard'],
  },
  {
    id: 'void.collapse', name: 'Void Collapse', upgrades: 'void.implosion',
    text: 'An implosion also releases {void.collapseShare} of the enemy\'s Decay: its damage grows by {void.collapseBonus} for each full Decay released, and the enemies it hits share {void.collapseSpread} of the Decay released.',
    stats: ['void.collapseShare', 'void.collapseBonus', 'void.collapseSpread', 'void.implodeDamage', 'void.implodeRadius'],
  },
  {
    id: 'void.rift', name: 'Death Rift',
    text: 'An enemy carrying this tower\'s Decay leaves a void rift of radius {void.riftRadius} where it dies, for {void.riftTime}. Enemies in it take {void.riftDamage} of the dead enemy\'s maximum health a second (at most {void.riftCap} of the tower\'s direct DPS) and gain {void.riftDecay} Decay a second; overlapping rifts do not all count, and a death next to a rift of this tower renews it instead of making another.',
    stats: ['void.riftRadius', 'void.riftTime', 'void.riftDamage', 'void.riftCap', 'void.riftDecay'],
  },
  {
    id: 'void.endless', name: 'Endless Rift', upgrades: 'void.rift',
    text: 'Rifts also take {void.riftHealth} of the maximum health a second of the enemies in them, at most {void.riftHealthCap} of the tower\'s direct DPS each.',
    stats: ['void.riftHealth', 'void.riftHealthCap', 'void.riftDamage', 'void.riftRadius', 'void.riftTime'],
  },
];

const NODES = [
  root('void', 'Void', 'Attacks build up Decay, which eats a share of maximum health', ['void.decay']),
  ...branch('void', 'consumption', 0, [
    { kind: 'attribute', name: 'Decay Potency', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `Decay damage +${15 * r}%`, mods: [{ stat: 'void.damage', op: 'pct', value: 15 * r }, { stat: 'void.health', op: 'pct', value: 15 * r }] })) },
    { kind: 'enhancement', name: 'Persistent Decay', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Decay lasts +${r} s`, mods: [{ stat: 'void.seconds', op: 'add', value: r }] })) },
    { kind: 'mechanic', name: 'Accelerated Consumption', glyph: 'charge', grants: ['void.accelerated'], ranks: [{ text: 'Lasting Decay builds Instability, which deepens it' }] },
    { kind: 'enhancement', name: 'Deep Consumption', glyph: 'focus', ranks: ranks(3, (r) => ({ text: `Health decay +${20 * r}%, its cap +${5 * r}% of DPS`, mods: [{ stat: 'void.health', op: 'pct', value: 20 * r }, { stat: 'void.healthCap', op: 'add', value: 5 * r }] })) },
    { kind: 'keystone', name: 'Oblivion', glyph: 'star', grants: ['void.oblivion'], ranks: [{ text: 'Full Decay strikes for a share of maximum health' }] },
  ]),
  ...branch('void', 'collapse', 1, [
    { kind: 'attribute', name: 'Void Accumulation', glyph: 'charge', ranks: ranks(3, (r) => ({ text: `Decay build-up +${20 * r}%`, mods: [{ stat: 'void.buildup', op: 'pct', value: 20 * r }] })) },
    {
      kind: 'mechanic', name: 'Destabilization', glyph: 'mark', grants: ['void.destabilization'],
      ranks: ranks(3, (r) => (r === 1 ? { text: T('Decaying enemies gain {void.instability} Instability a second') } : { text: `Decaying enemies gain ${1.5 + 0.5 * (r - 1)} Instability a second`, mods: [{ stat: 'void.instability', op: 'add', value: 0.5 * (r - 1) }] })),
    },
    { kind: 'mechanic', name: 'Critical Instability', glyph: 'blast', grants: ['void.implosion'], ranks: [{ text: 'Enemies implode at full Instability' }] },
    { kind: 'enhancement', name: 'Collapse Expansion', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Implosion damage +${15 * r}%, radius +${r}`, mods: [{ stat: 'void.implodeDamage', op: 'add', value: 15 * r }, { stat: 'void.implodeRadius', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Void Collapse', glyph: 'star', grants: ['void.collapse'], ranks: [{ text: 'Implosions release Decay into the enemies around' }] },
  ]),
  ...branch('void', 'rift', 2, [
    { kind: 'attribute', name: 'Void Persistence', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Decay lasts +${r} s`, mods: [{ stat: 'void.seconds', op: 'add', value: r }] })) },
    { kind: 'mechanic', name: 'Death Rift', glyph: 'trail', grants: ['void.rift'], ranks: [{ text: 'A decaying enemy that dies leaves a void rift' }] },
    { kind: 'enhancement', name: 'Rift Expansion', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Rift radius +${0.5 * r}`, mods: [{ stat: 'void.riftRadius', op: 'add', value: 0.5 * r }] })) },
    { kind: 'enhancement', name: 'Rift Stability', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Rifts last +${r} s`, mods: [{ stat: 'void.riftTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Endless Rift', glyph: 'star', grants: ['void.endless'], ranks: [{ text: 'Rifts deal +50%, last +3 s and eat maximum health', mods: [{ stat: 'void.riftDamage', op: 'pct', value: 50 }, { stat: 'void.riftCap', op: 'pct', value: 50 }, { stat: 'void.riftTime', op: 'add', value: 3 }] }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'void',
  name: 'Void',
  meter: 'Decay',
  line: 'Attacks build up Decay, which deals damage over time partly by the enemy\'s maximum health.',
  role: 'Heavy enemies and bosses',
  counters: ['Tough enemies', 'Bosses'],
  colour: '#8c90ff',
  branches: [
    { id: 'consumption', name: 'Consumption', focus: 'Lasting health decay' },
    { id: 'collapse', name: 'Collapse', focus: 'Void implosions' },
    { id: 'rift', name: 'Rift', focus: 'Decay zones that stay' },
  ],
  status: { buildup: 'void.buildup', max: 'void.max', seconds: 'void.seconds', threshold: 'void.oblivionAt' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
