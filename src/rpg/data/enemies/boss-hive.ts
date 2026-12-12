// The Hive, the boss of wave 60 (ENEMIES_BUILD.md, "Bosses", "Offspring"; WAVES.md D; plan-overrides.json `hive`).
// A slow living nest that lays Hatchlings behind itself: 4 every 3 s above half health, 6 every 3 s below half, 80 at
// most in its life. It stops the moment it dies (what it did not lay is never laid). Every spawning rule of the
// specification (section 8) is the core's: Hatchlings appear at or behind it, ease in from its speed over 1 s, can be
// hit at once, never spawn, wait for a reserved place in the alive limit, pay no gold (the Hive pays for all).
// Its laying is the module 'hive.lay' (src/rpg/sim/enemies/boss-hive.ts): the core 'lay' with the count read from
// the phase, so the bar's phase and the laying change at the same hit. Health: the wave generator sizes it.
import type { BossDef } from '../../contract';
import { ARMOUR, defineBoss } from './kit';

/** The Hive's laying, the brief's numbers: every 3 s, 4 Hatchlings (6 below half health), 80 at most, each with 10%
 *  of a Grunt's health; laid 0.35 tiles behind its centre (its back) and 0.12 tiles apart. */
export const HIVE_LAY = { of: 'hatchling', every: 3, count: 4, half: 6, max: 80, hp: 0.1, back: 0.35, spacing: 0.12 } as const;

export const BOSS: BossDef = defineBoss({
  id: 'hive', family: 'boss', name: 'Hive', plural: 'Hives',
  line: 'A slow living nest that lays Hatchlings behind itself.',
  rule: 'Lays 4 Hatchlings behind itself every 3 s, 6 below half health, 80 at most; it stops the moment it dies.',
  word: 'SPAWN',
  hp: 1, speed: 0.4, armour: ARMOUR.none, shield: 0, repair: 0,
  abilities: [{ id: 'hive.lay', ...HIVE_LAY }],
  threat: 0, gold: 0, gate: 25, radius: 0.36, art: 'boss',
  phases: [
    { at: 1, name: 'Laying', line: 'Lays 4 Hatchlings behind itself every 3 s, 80 at most.' },
    { at: 0.5, name: 'Swarming', line: 'Below half health: lays 6 Hatchlings every 3 s, the same 80 at most.' },
  ],
  stagger: 0,
});
