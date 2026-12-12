// The Harvester (today's boss), mini-boss on waves 10, 30, 50, 70, 90. Worked example 5: a boss is an enemy with
// phases (here one), a stagger between phases (none needed with one) and a bar. Its health is a share of its wave's
// (rules.ts bossShare); from wave 50 the waves give it modifiers like any enemy (Enhanced 50, Elite 70, Champion 90).
import type { BossDef } from '../../contract';
import { ARMOUR, defineBoss } from './kit';

export const BOSS: BossDef = defineBoss({
  id: 'harvester', family: 'boss', name: 'Harvester', plural: 'Harvesters',
  line: 'A huge harvesting machine with light plating.',
  rule: "Light armour: every hit loses one standard bullet's worth. Its health is a share of the whole wave's.",
  word: 'BOSS',
  hp: 1, speed: 0.45, armour: ARMOUR.low, shield: 0, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 25, radius: 0.42, art: 'boss',
  phases: [{ at: 1, name: 'Harvester', line: 'Light armour.' }],
  stagger: 0,
});
