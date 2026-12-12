// Corrosion: its tree e:corrosion. Specification section 8: the anti-armour element and an offensive support. Attacks
// build up Corrosion on the enemies they hit; Corrosion takes away a SHARE of the enemy's armour (never a fixed
// amount, so it works on today's light armour and on heavy armour alike), through the game's one shared cap on
// armour shred (CAPS.shred), for every tower that shoots that enemy. Mechanics: src/rpg/sim/elements/corrosion.ts;
// tests: tests/rpg_element_corrosion.test.ts.
//
// The numbers (provisional, measured with the bots: ELEMENTS_BUILD.md, "How to build an element"):
// - Corrosion builds at {corrosion.buildup} a second of the tower's fire on its target, at most {corrosion.max}.
// - Armour removed = {corrosion.strip} per 10 Corrosion, at most {corrosion.most} (50% at 63 Corrosion on the base).
//   Worn armour does not grow back while the Corrosion lasts and for {corrosion.linger} after it ends.
// - Against an enemy without armour the base effect does nothing (the specification): Exposed Structure (extra
//   damage taken, through the shared cap), the acid pools' damage and the structural damage of branch C are what a
//   Corrosion tower does in a wave without armour.
// - Distances are range units (4 to a tile), as on every sheet.
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const STATS: StatDef[] = [
  ...statusStats('corrosion', 'Corrosion', { buildup: 30, max: 100, seconds: 4 }),
  { id: 'corrosion.strip', label: 'Armour removed per 10 Corrosion', unit: '%', base: 8, min: 0, conditional: true },
  { id: 'corrosion.most', label: 'Armour removed at most', unit: '%', base: 50, min: 0, max: 75, conditional: true },
  { id: 'corrosion.linger', label: 'Worn armour stays after Corrosion ends', unit: 's', digits: 1, base: 0.5, min: 0.5, conditional: true },
  // Exposed Structure, Armour Dissolution
  { id: 'corrosion.exposedAt', label: 'Corrosion to expose the structure', base: 40, min: 1, lowerIsBetter: true, conditional: true },
  { id: 'corrosion.exposed', label: 'Extra damage taken when exposed', unit: '%', base: 16, min: 0, conditional: true },
  { id: 'corrosion.dissolveShred', label: 'Armour removed at full Corrosion, extra', unit: '%', base: 15, min: 0, conditional: true },
  { id: 'corrosion.dissolveDamage', label: 'Extra damage taken at full Corrosion', unit: '%', base: 10, min: 0, conditional: true },
  // Corrosive Residue, Acid Wasteland
  { id: 'corrosion.poolRadius', label: 'Acid pool radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'corrosion.poolTime', label: 'Acid pool lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'corrosion.poolCorrosion', label: 'Corrosion a second in an acid pool', base: 20, min: 0, conditional: true },
  { id: 'corrosion.poolDamage', label: 'Acid pool damage a second', unit: '%', base: 4, digits: 1, min: 0, conditional: true },
  // Material Fatigue, Critical Degradation, Structural Collapse
  { id: 'corrosion.fatigue', label: 'Structural damage a second at full Corrosion', unit: '%', base: 6, digits: 1, min: 0, conditional: true },
  { id: 'corrosion.fatigueRate', label: 'Fatigue a second at full Corrosion', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'corrosion.ruptureAt', label: 'Fatigue to rupture', base: 25, min: 1, lowerIsBetter: true, conditional: true },
  { id: 'corrosion.ruptureDamage', label: 'Rupture damage', unit: '%', base: 40, min: 0, conditional: true },
  { id: 'corrosion.ruptureRadius', label: 'Rupture radius', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'corrosion.ruptureTargets', label: 'Enemies a rupture hits', base: 3, min: 1, integer: true, conditional: true },
  { id: 'corrosion.ruptureGuard', label: 'Ruptures of one enemy at most every', unit: 's', digits: 1, base: 2, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'corrosion.collapseBonus', label: 'Collapse damage', unit: 'x', digits: 2, base: 1.5, min: 1, conditional: true },
  { id: 'corrosion.collapseCorrosion', label: 'Corrosion a collapse shares out', base: 40, min: 0, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'corrosion.base', name: 'Corrosion',
    text: 'Attacks build up Corrosion on the enemies they hit: {corrosion.buildup} a second of fire on the target, at most {corrosion.max}. It fades {corrosion.seconds} after the last build-up. Every ten Corrosion take away {corrosion.strip} of the enemy\'s armour for every tower, at most {corrosion.most}; worn armour stays worn for {corrosion.linger} after the Corrosion ends. No effect on enemies without armour.',
    stats: ['corrosion.buildup', 'corrosion.max', 'corrosion.seconds', 'corrosion.strip', 'corrosion.most', 'corrosion.linger'],
  },
  {
    id: 'corrosion.exposed', name: 'Exposed Structure',
    text: 'An enemy with at least {corrosion.exposedAt} Corrosion takes {corrosion.exposed} more damage from every tower, armour or not (under the shared cap on extra damage taken).',
    stats: ['corrosion.exposedAt', 'corrosion.exposed'],
  },
  {
    id: 'corrosion.dissolution', name: 'Armour Dissolution', upgrades: 'corrosion.exposed',
    text: 'At full Corrosion the enemy\'s weak points open: {corrosion.dissolveShred} more of its armour is taken away and it takes {corrosion.dissolveDamage} more damage on top of Exposed Structure, until its Corrosion fades (under the shared caps).',
    stats: ['corrosion.dissolveShred', 'corrosion.dissolveDamage', 'corrosion.exposed'],
  },
  {
    id: 'corrosion.residue', name: 'Corrosive Residue',
    text: 'An enemy this tower corroded leaves an acid pool of radius {corrosion.poolRadius} where it dies, for {corrosion.poolTime}. Enemies in it gain {corrosion.poolCorrosion} Corrosion a second and take {corrosion.poolDamage} of the tower\'s direct DPS a second; overlapping pools do not all count.',
    stats: ['corrosion.poolRadius', 'corrosion.poolTime', 'corrosion.poolCorrosion', 'corrosion.poolDamage'],
  },
  {
    id: 'corrosion.wasteland', name: 'Acid Wasteland', upgrades: 'corrosion.residue',
    text: 'Acid pools eat armour at once: an enemy in a pool loses {corrosion.most} of its armour while it keeps its Corrosion, and pools deal {corrosion.poolDamage} of the tower\'s direct DPS a second, so enemies reach the next towers already weakened.',
    stats: ['corrosion.most', 'corrosion.poolDamage', 'corrosion.poolCorrosion', 'corrosion.poolRadius', 'corrosion.poolTime'],
  },
  {
    id: 'corrosion.fatigue', name: 'Material Fatigue',
    text: 'Corroded enemies build up fatigue, {corrosion.fatigueRate} a second at full Corrosion, and take structural damage: up to {corrosion.fatigue} of the tower\'s direct DPS a second, in proportion to their Corrosion, armour or not.',
    stats: ['corrosion.fatigue', 'corrosion.fatigueRate'],
  },
  {
    id: 'corrosion.rupture', name: 'Critical Degradation',
    text: 'At {corrosion.ruptureAt} fatigue an enemy ruptures: its fatigue is used up and the {corrosion.ruptureTargets} nearest enemies within {corrosion.ruptureRadius}, itself included, take {corrosion.ruptureDamage} of the tower\'s direct DPS. One enemy ruptures at most once every {corrosion.ruptureGuard}.',
    stats: ['corrosion.ruptureAt', 'corrosion.ruptureDamage', 'corrosion.ruptureRadius', 'corrosion.ruptureTargets', 'corrosion.ruptureGuard'],
  },
  {
    id: 'corrosion.collapse', name: 'Structural Collapse', upgrades: 'corrosion.rupture',
    text: 'A rupture becomes a collapse: {corrosion.collapseBonus} its damage, and the enemies it hits share {corrosion.collapseCorrosion} Corrosion.',
    stats: ['corrosion.collapseBonus', 'corrosion.collapseCorrosion', 'corrosion.ruptureDamage', 'corrosion.ruptureRadius'],
  },
];

const NODES = [
  root('corrosion', 'Corrosion', 'Attacks build up Corrosion, which takes away a share of the enemy\'s armour', ['corrosion.base']),
  ...branch('corrosion', 'armour-dissolution', 0, [
    { kind: 'attribute', name: 'Corrosive Potency', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `Armour removed per 10 Corrosion +${r}%`, mods: [{ stat: 'corrosion.strip', op: 'add', value: r }] })) },
    { kind: 'enhancement', name: 'Material Penetration', glyph: 'pierce', ranks: ranks(3, (r) => ({ text: `Armour removed at most +${8 * r}%`, mods: [{ stat: 'corrosion.most', op: 'add', value: 8 * r }] })) },
    { kind: 'enhancement', name: 'Persistent Erosion', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Corrosion lasts +${r} s`, mods: [{ stat: 'corrosion.seconds', op: 'add', value: r }] })) },
    { kind: 'mechanic', name: 'Exposed Structure', glyph: 'mark', grants: ['corrosion.exposed'], ranks: [{ text: T('Enemies at {corrosion.exposedAt} Corrosion take {corrosion.exposed} more damage') }] },
    { kind: 'keystone', name: 'Armour Dissolution', glyph: 'star', grants: ['corrosion.dissolution'], ranks: [{ text: T('At full Corrosion: {corrosion.dissolveShred} more armour removed, {corrosion.dissolveDamage} more damage taken') }] },
  ]),
  ...branch('corrosion', 'acid-pools', 1, [
    { kind: 'attribute', name: 'Acid Potency', glyph: 'armor', ranks: ranks(3, (r) => ({ text: `Armour removed at most +${4 * r}%`, mods: [{ stat: 'corrosion.most', op: 'add', value: 4 * r }] })) },
    { kind: 'mechanic', name: 'Corrosive Residue', glyph: 'trail', grants: ['corrosion.residue'], ranks: [{ text: 'A corroded enemy that dies leaves an acid pool' }] },
    { kind: 'enhancement', name: 'Pool Expansion', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Acid pool radius +${r}`, mods: [{ stat: 'corrosion.poolRadius', op: 'add', value: r }] })) },
    { kind: 'enhancement', name: 'Persistent Acid', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Acid pools last +${r} s`, mods: [{ stat: 'corrosion.poolTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Acid Wasteland', glyph: 'burn', grants: ['corrosion.wasteland'], ranks: [{ text: 'Pools deal +100% damage and strip armour at once', mods: [{ stat: 'corrosion.poolDamage', op: 'pct', value: 100 }] }] },
  ]),
  ...branch('corrosion', 'structural-failure', 2, [
    { kind: 'attribute', name: 'Structural Weakness', glyph: 'charge', ranks: ranks(3, (r) => ({ text: `Corrosion build-up +${20 * r}%`, mods: [{ stat: 'corrosion.buildup', op: 'pct', value: 20 * r }] })) },
    {
      kind: 'mechanic', name: 'Material Fatigue', glyph: 'charge', grants: ['corrosion.fatigue'],
      ranks: ranks(3, (r) => (r === 1
        ? { text: T('Corroded enemies take {corrosion.fatigue} of DPS a second and gain fatigue') }
        : { text: `Structural damage ${6 + 1.5 * (r - 1)}% of DPS a second, fatigue ${4 + r - 1}`, mods: [{ stat: 'corrosion.fatigue', op: 'add', value: 1.5 * (r - 1) }, { stat: 'corrosion.fatigueRate', op: 'add', value: r - 1 }] })),
    },
    { kind: 'mechanic', name: 'Critical Degradation', glyph: 'blast', grants: ['corrosion.rupture'], ranks: [{ text: T('At {corrosion.ruptureAt} fatigue an enemy ruptures, hurting those around it') }] },
    { kind: 'enhancement', name: 'Fragmentation', glyph: 'blast', ranks: ranks(3, (r) => ({ text: `Rupture damage +${10 * r}%, radius +${r}`, mods: [{ stat: 'corrosion.ruptureDamage', op: 'add', value: 10 * r }, { stat: 'corrosion.ruptureRadius', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Structural Collapse', glyph: 'star', grants: ['corrosion.collapse'], ranks: [{ text: T('Ruptures collapse: {corrosion.collapseBonus} damage, and they spread Corrosion') }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'corrosion',
  name: 'Corrosion',
  meter: 'Corrosion',
  line: 'Attacks build up Corrosion, which takes away a share of an enemy\'s armour for every tower that shoots it; on its own it does nothing to enemies without armour.',
  role: 'Anti-armour, support',
  counters: ['Armour', 'Bosses'],
  colour: '#c8e02a',
  branches: [
    { id: 'armour-dissolution', name: 'Armour Dissolution', focus: 'The most armour taken away' },
    { id: 'acid-pools', name: 'Acid Pools', focus: 'Acid on the ground that wears armour down' },
    { id: 'structural-failure', name: 'Structural Failure', focus: 'Corrosion turned into ruptures' },
  ],
  status: { buildup: 'corrosion.buildup', max: 'corrosion.max', seconds: 'corrosion.seconds' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
