// The Leviathan, the boss of wave 20 (ENEMIES_BUILD.md "Bosses"; WAVES.md section D; plan-overrides.json bosses).
// A hull under three armour plates. Each plate is its own share of the health (12% each, the bare hull 64%), and
// while plates stand the hull takes their armour: three plates High (8 reference hits), two Medium (4), one Low
// (1), the bare hull none. A plate that breaks falls off with a 1 s stagger; the boss is never invulnerable. The
// fight goes from "hit hard" to "hit often". Phases are by health and never come back (the core's rule).
// Its health in a real wave is WAVES' (WaveBoss.hp, wave 20: about 155k); `hp` here is for test spawns only.
import type { BossDef } from '../../contract';
import { ARMOUR, defineBoss } from './kit';

/** The plates: how much of its health each one is, and the armour while 3, 2, 1 or 0 of them stand. */
export const LEVIATHAN = {
  plate: 0.12,
  plates: 3,
  armour: [ARMOUR.high, ARMOUR.medium, ARMOUR.low, ARMOUR.none] as const,
  stagger: 1,
} as const;

/** Health shares at which each plate breaks: 0.88, 0.76, 0.64 (rounded so the bar's marks are clean numbers). */
const at = (k: number): number => Math.round((1 - k * LEVIATHAN.plate) * 1e6) / 1e6;

export const BOSS: BossDef = defineBoss({
  id: 'leviathan', family: 'boss', name: 'Leviathan', plural: 'Leviathans',
  line: 'A slow land-ship under three armour plates; every plate shot off leaves a smaller, softer ship.',
  rule: 'Three plates, each 12% of its health: heavy armour while all three stand, then medium, then light, then a bare hull with none. Each plate that falls stalls it for 1 s.',
  word: 'ARMOUR',
  hp: 1, speed: 0.45, armour: ARMOUR.high, shield: 0, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 25, radius: 0.42, art: 'boss',
  phases: [
    { at: 1, name: 'Three plates', line: 'Heavy armour: every hit loses 8 standard bullets\' worth, keeps at least a quarter. Hit hard.', armour: LEVIATHAN.armour[0] },
    { at: at(1), name: 'Two plates', line: 'Medium armour: every hit loses 4 standard bullets\' worth.', armour: LEVIATHAN.armour[1] },
    { at: at(2), name: 'One plate', line: 'Light armour: every hit loses 1 standard bullet\'s worth.', armour: LEVIATHAN.armour[2] },
    { at: at(3), name: 'Bare hull', line: 'No armour left on the last 64% of its health. Hit often.', armour: LEVIATHAN.armour[3] },
  ],
  stagger: LEVIATHAN.stagger,
  staggerSpeed: 0,   // a plate falling stalls it: it stands still, and takes damage as ever
});
