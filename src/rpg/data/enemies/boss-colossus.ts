// The Colossus: the campaign's last boss (wave 100) and every fifth boss of endless play. A giant with three health
// phases, each a different defence the player already knows from ordinary enemies, made huge (the brief's "Bosses"
// row, plan-overrides.json `bosses.colossus`, WAVES.md section D):
//   100 to 66%  Plated        High armour (8 reference hits; a hit keeps at least a quarter of itself).
//    66 to 33%  Shielded      a shield of 30% of its health, refilled at the change; it regrows 2 s after the last
//                             hit at 20% of the shield a second (WAVES D; a boss keeps its own shield numbers).
//    33 to  0%  Regenerating  2% of its health a second, never above the 33% line (the core stops every repair at
//                             the line passed) and through the repair cap of 10% a second.
// Each change is announced by a 2 s stagger in which it stands still; it is never invulnerable. No single build
// answers every phase: penetration for the plates, shield pressure for the screen, burst for the repair.
// Health, tier and modifiers come from WAVES' generator (WaveBoss); `hp` here is for test spawns only.
import type { BossDef, BossPhase } from '../../contract';
import { ARMOUR, defineBoss } from './kit';

/** The Colossus's written numbers, in one place (tests read them). */
export const COLOSSUS = {
  /** Phase lines as health shares. */
  lines: [1, 0.66, 0.33],
  /** Plated: armour in reference hits. */
  plated: ARMOUR.high,
  /** Shielded: shield as a share of its health; regrowth after `delay` s without a hit at `regen` of the shield a second. */
  shield: 0.3, shieldDelay: 2, shieldRegen: 0.2,
  /** Regenerating: a share of its health a second. */
  repair: 0.02,
  /** Seconds of stagger at each change, and its speed then (0: it stands still). */
  stagger: 2, staggerSpeed: 0,
  /** Speed against a Grunt (waves.json `bosses.colossus.numbers.100.speed`, the generator's `speed`). */
  speed: 0.4,
} as const;

const phases: BossPhase[] = [
  {
    at: COLOSSUS.lines[0], name: 'Plated',
    line: "High armour: every hit loses 8 standard bullets' worth, but keeps at least a quarter. Bring penetration and heavy hits.",
    armour: COLOSSUS.plated, shield: 0, repair: 0,
  },
  {
    at: COLOSSUS.lines[1], name: 'Shielded',
    line: 'A shield of 30% of its health that regrows 2 s after the last hit. Keep it under fire: Arc and Beam break it fastest.',
    armour: ARMOUR.none, shield: COLOSSUS.shield, repair: 0,
    shieldDelay: COLOSSUS.shieldDelay, shieldRegen: COLOSSUS.shieldRegen,
  },
  {
    at: COLOSSUS.lines[2], name: 'Regenerating',
    line: 'Repairs 2% of its health a second, never above the 33% line. Finish it with burst.',
    armour: ARMOUR.none, shield: 0, repair: COLOSSUS.repair,
  },
];

export const BOSS: BossDef = defineBoss({
  id: 'colossus', family: 'boss', name: 'Colossus', plural: 'Colossi',
  line: 'A walking giant that changes its defence twice: plates, then a shield, then repair.',
  rule: 'Three phases at 66% and 33% of its health: high armour, then a regrowing shield, then repair of 2% a second. Each change stops it for 2 s; it never heals back above a line it passed.',
  word: 'BOSS',
  hp: 1, speed: COLOSSUS.speed, armour: COLOSSUS.plated, shield: 0, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 25, radius: 0.42, art: 'boss',
  phases,
  stagger: COLOSSUS.stagger,
  staggerSpeed: COLOSSUS.staggerSpeed,
});
