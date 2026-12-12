// Fire: its tree e:fire. Specification section 5: hits build up Heat; at enough Heat an enemy is burning (fire damage
// over time); Heat falls off quickly once the fire stops (the meter's decay), so Fire rewards concentrated fire, where
// Poison rewards long exposure (Poison stacks slowly and stays; Fire flares and fades). Branches: Combustion
// (explosions at a Heat threshold, Chain Combustion passes Heat on), Scorched Earth (ground fire where burning enemies
// die), Wildfire (burning spreads to enemies close by, Firestorm lets it spread again).
// Mechanics: src/rpg/sim/elements/fire.ts; tests: tests/rpg_element_fire.test.ts.
//
// The numbers (provisional, measured with the bots: ELEMENTS_BUILD.md, "How to build an element"):
// - Heat builds at {fire.buildup} a second of the tower's fire on its target, at most {fire.max}, and falls by
//   {fire.decay} of its most every second all the time: one tower nets about +30 a second (full in about 3 s), two
//   towers on one enemy about +70 (more than twice as fast); a boss (40% build-up) nets only about +6. Once the fire
//   stops the Heat falls and ends {fire.seconds} after the last build-up (Poison: 25 a second, no fall, 4 s).
// - At {fire.igniteAt} Heat or more the enemy burns: each point of Heat deals {fire.burn} of the tower's direct DPS a
//   second (full Heat, 100, is +25% of the tower's damage on that enemy). Below it, nothing.
// - Every spread of Heat (Flame Transmission, Death Ignition) reaches only enemies that are not burning yet, so spreads
//   cannot feed each other; explosions share what they pass on; ground fire heats only up to {fire.groundHeatMax}.
// - Distances are range units (4 to a tile), as on every sheet.
import type { ElementDef, MechanicDef, StatDef } from '../../contract';
import { branch, ranks, root, statusStats, templates } from './kit';

const STATS: StatDef[] = [
  ...statusStats('fire', 'Heat', { buildup: 40, max: 100, seconds: 2.5 }),
  { id: 'fire.decay', label: 'Heat lost a second, of its most', unit: '%', digits: 1, base: 10, min: 2, max: 100, lowerIsBetter: true, conditional: true },
  { id: 'fire.igniteAt', label: 'Heat to burn', base: 15, min: 1, lowerIsBetter: true, conditional: true },
  { id: 'fire.burn', label: 'Burning damage a second per point of Heat', unit: '%', digits: 2, base: 0.25, min: 0, conditional: true },
  // Combustion
  { id: 'fire.blastAt', label: 'Heat to explode', base: 100, min: 10, lowerIsBetter: true, conditional: true },
  { id: 'fire.blastCost', label: 'Heat an explosion uses', unit: '%', base: 50, min: 0, max: 100, conditional: true },
  { id: 'fire.blastDamage', label: 'Explosion damage', unit: '%', base: 25, min: 0, conditional: true },
  { id: 'fire.blastRadius', label: 'Explosion radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'fire.blastTargets', label: 'Enemies an explosion hits', base: 5, min: 1, integer: true, conditional: true },
  { id: 'fire.blastGuard', label: 'Explosions of one enemy at most every', unit: 's', digits: 1, base: 2, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'fire.chainHeat', label: 'Heat an explosion passes on', unit: '%', base: 60, min: 0, max: 80, conditional: true },
  { id: 'fire.chainDepth', label: 'Explosions set off in a row', base: 3, min: 1, max: 4, integer: true, conditional: true },
  // Scorched Earth
  { id: 'fire.groundRadius', label: 'Ground fire radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'fire.groundTime', label: 'Ground fire lasts', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
  { id: 'fire.groundDamage', label: 'Ground fire damage a second', unit: '%', digits: 1, base: 1, min: 0, conditional: true },
  { id: 'fire.groundHeat', label: 'Heat a second in ground fire', base: 20, min: 0, conditional: true },
  { id: 'fire.groundHeatMax', label: 'Ground fire heats enemies up to', base: 25, min: 0, conditional: true },
  // Wildfire
  { id: 'fire.spreadAt', label: 'Heat to spread', base: 80, min: 1, lowerIsBetter: true, conditional: true },
  { id: 'fire.spreadEvery', label: 'Spreads of one enemy at most every', unit: 's', digits: 1, base: 1, min: 0.25, lowerIsBetter: true, conditional: true },
  { id: 'fire.spreadShare', label: 'Heat passed on by a spread', unit: '%', base: 50, min: 0, max: 80, conditional: true },
  { id: 'fire.spreadTargets', label: 'Enemies a spread reaches', base: 2, min: 0, integer: true, conditional: true },
  { id: 'fire.spreadRadius', label: 'Spread radius', digits: 1, base: 5, min: 0, conditional: true },
  { id: 'fire.deathShare', label: 'Heat passed on at death', unit: '%', base: 40, min: 0, max: 80, conditional: true },
  { id: 'fire.deathTargets', label: 'Enemies a death reaches', base: 2, min: 0, integer: true, conditional: true },
  { id: 'fire.generations', label: 'Generations of spreading', base: 3, min: 1, max: 4, integer: true, conditional: true },
];

/** Step texts print their numbers from the stats (templates: the lint refuses a typed-in number). */
const T = templates(STATS);

const MECHANICS: MechanicDef[] = [
  {
    id: 'fire.burning', name: 'Burning',
    text: 'Attacks build up Heat on the enemies they hit: {fire.buildup} a second of fire on the target, at most {fire.max}. Heat falls by {fire.decay} of its most every second and ends {fire.seconds} after the last build-up. From {fire.igniteAt} Heat the enemy is burning: each point of Heat deals {fire.burn} of the tower\'s direct DPS a second, through armour.',
    stats: ['fire.buildup', 'fire.max', 'fire.decay', 'fire.seconds', 'fire.igniteAt', 'fire.burn'],
  },
  {
    id: 'fire.critical', name: 'Critical Temperature',
    text: 'At {fire.blastAt} Heat an enemy explodes: it loses {fire.blastCost} of its Heat and the {fire.blastTargets} nearest enemies within {fire.blastRadius}, itself included, take {fire.blastDamage} of the tower\'s direct DPS. One enemy explodes at most once every {fire.blastGuard}.',
    stats: ['fire.blastAt', 'fire.blastCost', 'fire.blastDamage', 'fire.blastRadius', 'fire.blastTargets', 'fire.blastGuard'],
  },
  {
    id: 'fire.chain', name: 'Chain Combustion', upgrades: 'fire.critical',
    text: 'An explosion uses all of the enemy\'s Heat and shares {fire.chainHeat} of the Heat used among the other enemies it hits, so hot neighbours explode in turn, at most {fire.chainDepth} explosions in a row.',
    stats: ['fire.chainHeat', 'fire.chainDepth', 'fire.blastAt', 'fire.blastDamage', 'fire.blastRadius'],
  },
  {
    id: 'fire.residue', name: 'Burning Residue',
    text: 'A burning enemy this tower heated leaves fire on the ground of radius {fire.groundRadius} where it dies, for {fire.groundTime}. Enemies in it take {fire.groundDamage} of the tower\'s direct DPS a second; overlapping fires do not all count.',
    stats: ['fire.groundRadius', 'fire.groundTime', 'fire.groundDamage'],
  },
  {
    id: 'fire.scorched', name: 'Scorched Earth', upgrades: 'fire.residue',
    text: 'Ground fire also builds up {fire.groundHeat} Heat a second on the enemies in it, up to {fire.groundHeatMax} Heat: passing enemies catch fire, and their deaths renew the fire.',
    stats: ['fire.groundHeat', 'fire.groundHeatMax', 'fire.groundDamage', 'fire.groundRadius', 'fire.groundTime'],
  },
  {
    id: 'fire.transmission', name: 'Flame Transmission',
    text: 'An enemy with {fire.spreadAt} Heat or more passes {fire.spreadShare} of its Heat to each of the {fire.spreadTargets} nearest enemies within {fire.spreadRadius} that are not burning yet, at most once every {fire.spreadEvery}.',
    stats: ['fire.spreadAt', 'fire.spreadShare', 'fire.spreadTargets', 'fire.spreadRadius', 'fire.spreadEvery'],
  },
  {
    id: 'fire.ignition', name: 'Death Ignition',
    text: 'A burning enemy this tower heated passes {fire.deathShare} of its Heat to each of the {fire.deathTargets} nearest enemies within {fire.spreadRadius} that are not burning yet when it dies.',
    stats: ['fire.deathShare', 'fire.deathTargets', 'fire.spreadRadius'],
  },
  {
    id: 'fire.firestorm', name: 'Firestorm', upgrades: 'fire.transmission',
    text: 'Enemies that caught fire from a spread or a death spread it again, by both ways, up to {fire.generations} generations from the first: in a dense group the fire runs on.',
    stats: ['fire.generations', 'fire.spreadShare', 'fire.spreadTargets', 'fire.deathShare', 'fire.spreadRadius'],
  },
];

const NODES = [
  root('fire', 'Fire', 'Attacks build up Heat; enough Heat sets an enemy burning', ['fire.burning']),
  ...branch('fire', 'combustion', 0, [
    { kind: 'attribute', name: 'Thermal Potency', glyph: 'heat', ranks: ranks(3, (r) => ({ text: `Heat build-up +${15 * r}%`, mods: [{ stat: 'fire.buildup', op: 'pct', value: 15 * r }] })) },
    { kind: 'mechanic', name: 'Critical Temperature', glyph: 'blast', grants: ['fire.critical'], ranks: [{ text: 'Enemies explode at full Heat, hurting those around them' }] },
    { kind: 'enhancement', name: 'Searing Blasts', glyph: 'damage', ranks: ranks(3, (r) => ({ text: `Explosion damage +${15 * r}%`, mods: [{ stat: 'fire.blastDamage', op: 'pct', value: 15 * r }] })) },
    { kind: 'enhancement', name: 'Blast Expansion', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Explosion radius +${r}`, mods: [{ stat: 'fire.blastRadius', op: 'add', value: r }] })) },
    { kind: 'keystone', name: 'Chain Combustion', glyph: 'chain', grants: ['fire.chain'], ranks: [{ text: T('Explosions use all Heat and pass it on, {fire.chainDepth} in a row') }] },
  ]),
  ...branch('fire', 'scorched-earth', 1, [
    { kind: 'attribute', name: 'Persistent Flame', glyph: 'duration', ranks: ranks(3, (r) => ({ text: `Heat fades ${15 * r}% slower and lasts +${0.5 * r} s`, mods: [{ stat: 'fire.decay', op: 'pct', value: -15 * r }, { stat: 'fire.seconds', op: 'add', value: 0.5 * r }] })) },
    { kind: 'mechanic', name: 'Burning Residue', glyph: 'trail', grants: ['fire.residue'], ranks: [{ text: 'A burning enemy that dies leaves fire on the ground' }] },
    { kind: 'enhancement', name: 'Expanding Flames', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Ground fire radius +${0.5 * r}`, mods: [{ stat: 'fire.groundRadius', op: 'add', value: 0.5 * r }] })) },
    { kind: 'enhancement', name: 'Sustained Inferno', glyph: 'burn', ranks: ranks(3, (r) => ({ text: `Ground fire lasts +${r} s, damage +${10 * r}%`, mods: [{ stat: 'fire.groundTime', op: 'add', value: r }, { stat: 'fire.groundDamage', op: 'pct', value: 10 * r }] })) },
    { kind: 'keystone', name: 'Scorched Earth', glyph: 'burn', grants: ['fire.scorched'], ranks: [{ text: 'Ground fire lasts +2 s and heats passing enemies', mods: [{ stat: 'fire.groundTime', op: 'add', value: 2 }] }] },
  ]),
  ...branch('fire', 'wildfire', 2, [
    { kind: 'attribute', name: 'Flame Intensity', glyph: 'burn', ranks: ranks(3, (r) => ({ text: `Burning damage +${10 * r}%`, mods: [{ stat: 'fire.burn', op: 'pct', value: 10 * r }] })) },
    { kind: 'mechanic', name: 'Flame Transmission', glyph: 'split', grants: ['fire.transmission'], ranks: [{ text: 'Very hot enemies pass Heat to the enemies next to them' }] },
    {
      kind: 'mechanic', name: 'Death Ignition', glyph: 'blast', grants: ['fire.ignition'],
      ranks: [
        { text: T('A burning enemy that dies passes {fire.deathShare} of its Heat on') },
        { text: 'A burning enemy that dies passes 50% of its Heat on', mods: [{ stat: 'fire.deathShare', op: 'add', value: 10 }] },
        { text: 'A burning enemy that dies passes 60% of its Heat on', mods: [{ stat: 'fire.deathShare', op: 'add', value: 20 }] },
      ],
    },
    { kind: 'enhancement', name: 'Expanding Wildfire', glyph: 'radius', ranks: ranks(3, (r) => ({ text: `Spread radius +${r}, Heat passed on +${5 * r}%`, mods: [{ stat: 'fire.spreadRadius', op: 'add', value: r }, { stat: 'fire.spreadShare', op: 'add', value: 5 * r }, { stat: 'fire.deathShare', op: 'add', value: 5 * r }] })) },
    { kind: 'keystone', name: 'Firestorm', glyph: 'star', grants: ['fire.firestorm'], ranks: [{ text: 'Caught fire spreads again, 3 generations, +1 enemy', mods: [{ stat: 'fire.spreadTargets', op: 'add', value: 1 }] }] },
  ]),
];

export const ELEMENT: ElementDef = {
  id: 'fire',
  name: 'Fire',
  meter: 'Heat',
  line: 'Attacks build up Heat, which flares fast under concentrated fire and sets enemies burning, then fades.',
  role: 'Burst damage, explosions',
  counters: ['Crowds', 'Tough enemies'],
  colour: '#ff5a2a',
  branches: [
    { id: 'combustion', name: 'Combustion', focus: 'Heat built up until enemies explode' },
    { id: 'scorched-earth', name: 'Scorched Earth', focus: 'Fire that stays on the ground' },
    { id: 'wildfire', name: 'Wildfire', focus: 'Burning that spreads through groups' },
  ],
  status: { buildup: 'fire.buildup', max: 'fire.max', seconds: 'fire.seconds', threshold: 'fire.blastAt', decay: 'fire.decay' },
  stats: STATS,
  mechanics: MECHANICS,
  nodes: NODES,
};
