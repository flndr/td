// Radiation: its tree e:radiation. Specification section 11: an offensive support element. Contamination makes an
// enemy take more damage from EVERY tower and cuts its healing and regeneration; it spreads to enemies close by and
// at death (Contagion), detonates at a threshold (Critical Mass) and leaves radioactive ground (Fallout).
// Mechanics: src/rpg/sim/elements/radiation.ts; tests: tests/rpg_element_radiation.test.ts.
//
// The numbers (measured with the bots: ELEMENTS_BUILD.md, "How to build an element", and the lead's last section):
// - Contamination builds at {radiation.buildup} a second of the tower's fire on its target, at most {radiation.max}.
// - Each point makes the enemy take {radiation.vulnerability} % more damage from every tower (full Contamination:
//   +8%; with Critical Mass's attributes 160 points at 0.104, about +17%). This is the game's "exposed": it shares ONE cap with the
//   weapons' marks and every other extra damage taken (CAPS.damageTaken, +100% in all).
// - Each point cuts healing and regeneration by {radiation.cut} % (full: 50%); the core's cut is 75% at most.
// - Radiation deals no damage over time of its own: its own damage is the blasts of Critical Mass.
// - Distances are range units (4 to a tile), as on every sheet.
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const STATS: StatDef[] = [
  ...statusStats('radiation', 'Contamination', { buildup: 25, max: 100, seconds: 4 }),
  { id: 'radiation.vulnerability', label: 'Extra damage taken per point of Contamination', unit: '%', digits: 2, base: 0.08, min: 0, conditional: true },
  { id: 'radiation.cut', label: 'Healing and regeneration cut per point of Contamination', unit: '%', digits: 2, base: 0.5, min: 0, conditional: true },
  // Contagion
  { id: 'radiation.transferAt', label: 'Contamination before it passes to others', base: 50, min: 1, lowerIsBetter: true, conditional: true },
  { id: 'radiation.transferShare', label: 'Contamination passed to clean enemies', unit: '%', base: 25, min: 0, max: 80, conditional: true },
  { id: 'radiation.transferTargets', label: 'Clean enemies a transfer reaches', base: 2, min: 0, max: 8, integer: true, conditional: true },
  { id: 'radiation.transferEvery', label: 'Transfers from one enemy at most every', unit: 's', digits: 1, base: 1, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'radiation.spreadRadius', label: 'Spread radius', digits: 1, base: 6, min: 0, conditional: true },
  { id: 'radiation.deathShare', label: 'Contamination passed on at death', unit: '%', base: 40, min: 0, max: 80, conditional: true },
  { id: 'radiation.deathTargets', label: 'Enemies contaminated at death', base: 4, min: 0, max: 8, integer: true, conditional: true },
  { id: 'radiation.generations', label: 'Generations of spreading', base: 3, min: 1, max: 4, integer: true, conditional: true },
  // Critical Mass
  { id: 'radiation.criticalAt', label: 'Contamination to detonate', base: 100, min: 10, lowerIsBetter: true, conditional: true },
  { id: 'radiation.criticalCost', label: 'Contamination a blast uses', unit: '%', base: 50, min: 0, max: 100, conditional: true },
  { id: 'radiation.blastDamage', label: 'Radioactive blast damage', unit: '%', base: 25, min: 0, conditional: true },
  { id: 'radiation.blastRadius', label: 'Radioactive blast radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'radiation.blastTargets', label: 'Enemies a blast hits', base: 4, min: 1, max: 24, integer: true, conditional: true },
  { id: 'radiation.blastGuard', label: 'Blasts of one enemy at most every', unit: 's', digits: 1, base: 3, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'radiation.massBonus', label: 'Critical Mass blast damage', unit: 'x', digits: 2, base: 1.5, min: 1, conditional: true },
  { id: 'radiation.massShare', label: 'Contamination a Critical Mass blast passes on', unit: '%', base: 60, min: 0, max: 80, conditional: true },
  // Fallout
  { id: 'radiation.zoneRadius', label: 'Fallout radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'radiation.zoneTime', label: 'Fallout lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'radiation.zoneApply', label: 'Contamination a second in fallout', base: 20, min: 0, conditional: true },
  { id: 'radiation.falloutVuln', label: 'Extra damage taken in Nuclear Fallout', unit: '%', base: 12, min: 0, conditional: true },
  { id: 'radiation.falloutCut', label: 'Healing and regeneration cut in Nuclear Fallout', unit: '%', base: 50, min: 0, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'radiation.contamination', name: 'Contamination',
    text: 'Attacks build up Contamination on the enemies they hit: {radiation.buildup} a second of fire on the target, at most {radiation.max}. It fades {radiation.seconds} after the last build-up. Each point makes the enemy take {radiation.vulnerability} more damage from every tower and cuts its healing and regeneration by {radiation.cut}; while it stays contaminated, its highest Contamination counts. Extra damage taken shares the game\'s cap with marks; some healing always gets through.',
    stats: ['radiation.buildup', 'radiation.max', 'radiation.seconds', 'radiation.vulnerability', 'radiation.cut'],
  },
  {
    id: 'radiation.transfer', name: 'Contamination Transfer',
    text: 'An enemy this tower contaminated with at least {radiation.transferAt} Contamination passes {radiation.transferShare} of it to the {radiation.transferTargets} nearest clean enemies within {radiation.spreadRadius}, at most once every {radiation.transferEvery}.',
    stats: ['radiation.transferAt', 'radiation.transferShare', 'radiation.transferTargets', 'radiation.transferEvery', 'radiation.spreadRadius'],
  },
  {
    id: 'radiation.deathContamination', name: 'Death Contamination',
    text: 'When an enemy this tower contaminated dies, {radiation.deathShare} of its Contamination passes to each of the {radiation.deathTargets} nearest enemies within {radiation.spreadRadius}.',
    stats: ['radiation.deathShare', 'radiation.deathTargets', 'radiation.spreadRadius'],
  },
  {
    id: 'radiation.contagion', name: 'Contagion', upgrades: 'radiation.transfer',
    text: 'Enemies contaminated by a transfer or a death pass it on in turn, up to {radiation.generations} generations from the first, each passing on only a share of what it carries, so it fades out through a group.',
    stats: ['radiation.generations', 'radiation.transferShare', 'radiation.transferTargets', 'radiation.deathShare', 'radiation.spreadRadius'],
  },
  {
    id: 'radiation.critical', name: 'Critical Exposure',
    text: 'At {radiation.criticalAt} Contamination an enemy detonates: it loses {radiation.criticalCost} of its Contamination and the {radiation.blastTargets} nearest enemies within {radiation.blastRadius}, itself included, take {radiation.blastDamage} of the tower\'s direct DPS. One enemy detonates at most once every {radiation.blastGuard}.',
    stats: ['radiation.criticalAt', 'radiation.criticalCost', 'radiation.blastDamage', 'radiation.blastRadius', 'radiation.blastTargets', 'radiation.blastGuard'],
  },
  {
    id: 'radiation.criticalMass', name: 'Critical Mass', upgrades: 'radiation.critical',
    text: 'Detonations deal {radiation.massBonus} their damage, and the enemies hit share {radiation.massShare} of the Contamination used: a blast contaminates the group around it, and a chain of blasts fades out.',
    stats: ['radiation.massBonus', 'radiation.massShare', 'radiation.blastDamage', 'radiation.blastRadius'],
  },
  {
    id: 'radiation.residue', name: 'Radioactive Residue',
    text: 'An enemy this tower contaminated leaves fallout of radius {radiation.zoneRadius} where it dies, for {radiation.zoneTime}. Enemies in it gain {radiation.zoneApply} Contamination a second; overlapping fallout does not all count.',
    stats: ['radiation.zoneRadius', 'radiation.zoneTime', 'radiation.zoneApply'],
  },
  {
    id: 'radiation.nuclearFallout', name: 'Nuclear Fallout', upgrades: 'radiation.residue',
    text: 'Enemies in fallout take at least {radiation.falloutVuln} more damage from every tower and have their healing and regeneration cut by {radiation.falloutCut}, however little Contamination they carry.',
    stats: ['radiation.falloutVuln', 'radiation.falloutCut', 'radiation.zoneApply', 'radiation.zoneRadius', 'radiation.zoneTime'],
  },
];

const NODES = [
  root('radiation', 'Radiation', 'Contaminated enemies take more damage from every tower and heal less', ['radiation.contamination']),
  ...branch('radiation', 'contagion', 0, [
    { kind: 'attribute', name: 'Radiation Exposure', glyph: 'charge', ranks: ranks(3, (r) => ({ text: `Contamination build-up +${20 * r}%`, mods: [{ stat: 'radiation.buildup', op: 'pct', value: 20 * r }] })) },
    { kind: 'mechanic', name: 'Contamination Transfer', glyph: 'split', grants: ['radiation.transfer'], ranks: [{ text: 'Contaminated enemies pass a quarter of it to clean ones nearby' }] },
    {
      kind: 'mechanic', name: 'Death Contamination', glyph: 'chain', grants: ['radiation.deathContamination'],
      ranks: [
        { text: T('A contaminated enemy that dies passes on {radiation.deathShare} of it') },
        { text: 'A contaminated enemy that dies passes on 50% of it', mods: [{ stat: 'radiation.deathShare', op: 'add', value: 10 }] },
        { text: 'A contaminated enemy that dies passes on 60% of it', mods: [{ stat: 'radiation.deathShare', op: 'add', value: 20 }] },
      ],
    },
    { kind: 'enhancement', name: 'Exposure Radius', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Spread radius +${2 * r}, Contamination passed on +${5 * r}%`, mods: [{ stat: 'radiation.spreadRadius', op: 'add', value: 2 * r }, { stat: 'radiation.transferShare', op: 'add', value: 5 * r }, { stat: 'radiation.deathShare', op: 'add', value: 5 * r }] })) },
    { kind: 'keystone', name: 'Contagion', glyph: 'star', grants: ['radiation.contagion'], ranks: [{ text: T('Spreads go on {radiation.generations} generations deep; transfers reach 2 more enemies'), mods: [{ stat: 'radiation.transferTargets', op: 'add', value: 2 }] }] },
  ]),
  ...branch('radiation', 'critical-mass', 1, [
    { kind: 'attribute', name: 'Radiation Intensity', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `Extra damage taken per point +${10 * r}%`, mods: [{ stat: 'radiation.vulnerability', op: 'pct', value: 10 * r }] })) },
    { kind: 'enhancement', name: 'Exposure Capacity', glyph: 'ammo', ranks: ranks(3, (r) => ({ text: `Contamination at most +${20 * r}, detonates at +${20 * r} too`, mods: [{ stat: 'radiation.max', op: 'add', value: 20 * r }, { stat: 'radiation.criticalAt', op: 'add', value: 20 * r }] })) },
    { kind: 'mechanic', name: 'Critical Exposure', glyph: 'blast', grants: ['radiation.critical'], ranks: [{ text: 'Enemies detonate at full Contamination, hurting those around' }] },
    { kind: 'enhancement', name: 'Radioactive Blast', glyph: 'blast', ranks: ranks(3, (r) => ({ text: `Blast damage +${10 * r}%, radius +${r}`, mods: [{ stat: 'radiation.blastDamage', op: 'add', value: 10 * r }, { stat: 'radiation.blastRadius', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Critical Mass', glyph: 'star', grants: ['radiation.criticalMass'], ranks: [{ text: T('Blasts deal {radiation.massBonus} damage, hit 2 more enemies and contaminate them'), mods: [{ stat: 'radiation.blastTargets', op: 'add', value: 2 }] }] },
  ]),
  ...branch('radiation', 'fallout', 2, [
    { kind: 'attribute', name: 'Persistent Radiation', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Contamination lasts +${r} s`, mods: [{ stat: 'radiation.seconds', op: 'add', value: r }] })) },
    { kind: 'mechanic', name: 'Radioactive Residue', glyph: 'trail', grants: ['radiation.residue'], ranks: [{ text: 'A contaminated enemy that dies leaves fallout that contaminates' }] },
    { kind: 'enhancement', name: 'Fallout Expansion', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Fallout radius +${r}`, mods: [{ stat: 'radiation.zoneRadius', op: 'add', value: r }] })) },
    { kind: 'enhancement', name: 'Persistent Fallout', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Fallout lasts +${r} s`, mods: [{ stat: 'radiation.zoneTime', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Nuclear Fallout', glyph: 'star', grants: ['radiation.nuclearFallout'], ranks: [{ text: T('Fallout: +{radiation.falloutVuln} damage taken, heals cut {radiation.falloutCut}, +50% Contamination'), mods: [{ stat: 'radiation.zoneApply', op: 'pct', value: 50 }] }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'radiation',
  name: 'Radiation',
  meter: 'Contamination',
  line: 'Attacks contaminate enemies: they take more damage from every tower and heal less.',
  role: 'Vulnerability, healing cut',
  counters: ['Healing', 'Shields', 'Bosses'],
  colour: '#ffa12a',
  branches: [
    { id: 'contagion', name: 'Contagion', focus: 'Vulnerability that spreads through a group' },
    { id: 'critical-mass', name: 'Critical Mass', focus: 'Contamination built up until enemies detonate' },
    { id: 'fallout', name: 'Fallout', focus: 'Radioactive ground that stays' },
  ],
  status: { buildup: 'radiation.buildup', max: 'radiation.max', seconds: 'radiation.seconds', threshold: 'radiation.criticalAt' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
