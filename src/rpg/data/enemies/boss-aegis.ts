// The Aegis, the boss of wave 40 (ENEMIES_BUILD.md "Bosses"; WAVES.md section D; waves.json bosses.aegis).
// A walking shield generator on a 20 s cycle the player can see coming: 14 s shielded (a shield of 60% of its health
// that regrows at 15% of the shield a second after 2 s without a hit: a boss keeps its own shield numbers), then 6 s
// exposed (no shield, damage taken +25%). The cycle runs by time from its spawn, never by health (BossDef.cycle, run
// by the core); the warning bit is set 2 s before each change and the views carry the seconds to it (changeIn).
// Its health in a real wave is WAVES' (WaveBoss.hp, wave 40: about 1.98M); `hp` here is for test spawns only.
import type { BossDef } from '../../contract';
import { ARMOUR, defineBoss } from './kit';

/** The written numbers of the cycle. */
export const AEGIS = {
  /** Seconds shielded, then seconds exposed; the cycle repeats from its spawn. */
  shielded: 14,
  exposed: 6,
  /** Shield while shielded: a share of its health; regrowth a share of the full shield a second, after `delay` s
   *  without a hit. */
  shield: 0.6,
  regen: 0.15,
  delay: 2,
  /** Extra damage taken while exposed. */
  takes: 0.25,
  /** Seconds of warning before each change (ST_WARN; the ring runs out). */
  warn: 2,
} as const;

export const BOSS: BossDef = defineBoss({
  id: 'aegis', family: 'boss', name: 'Aegis', plural: 'Aegises',
  line: 'A walking shield generator that opens and closes on a fixed clock.',
  rule: 'Shielded 14 s (a shield of 60% of its health that regrows after 2 s without a hit), then exposed 6 s (no shield, 25% more damage taken), over and over. A ring shows when it changes.',
  word: 'SHIELD',
  // spawns with its shield full (the first step is the shielded one)
  hp: 1, speed: 0.45, armour: ARMOUR.none, shield: AEGIS.shield, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 25, radius: 0.42, art: 'boss',
  phases: [{ at: 1, name: 'Aegis', line: 'Shielded 14 s, exposed 6 s, by the clock.' }],
  stagger: 0,
  cycle: {
    warn: AEGIS.warn,
    steps: [
      {
        name: 'Shielded', seconds: AEGIS.shielded,
        line: 'Shield up for 14 s: 60% of its health, regrows after 2 s without a hit. Keep the pressure on, or save your burst.',
        shield: AEGIS.shield, shieldDelay: AEGIS.delay, shieldRegen: AEGIS.regen,
      },
      {
        name: 'Exposed', seconds: AEGIS.exposed,
        line: 'Exposed for 6 s: no shield, and it takes 25% more damage. Fire everything.',
        shield: 0, takes: AEGIS.takes,
      },
    ],
  },
});
