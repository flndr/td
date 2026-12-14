// The real late fight for the phone page (src/rpg/live/crowd/): the game's own simulation, set up as the comparison
// page's stutter test sets it up (buildLateBoard of ../page/late.ts: 24 towers of mixed guns, wave 92, speed 2),
// stepped every animation frame with fight.frame(dt). The page only reads it: the enemies, the towers with their
// aim and target, the events of each step (fire) and the beams. Nothing here changes the rules.
import { buildLateBoard, LATE_WAVE } from '../../dev/late';
import type { FightEvent, FightTest } from '../../sim/contract';

export interface LateFight {
  readonly fight: FightTest;
  /** Living enemies after the last step. */
  readonly alive: number;
  /** Waves the page sent early to keep the board full (with the fight's own command, callWave). */
  readonly called: number;
  /** Steps the fight by real seconds dt and returns the events of that step (valid until the next call). */
  step(dt: number): readonly FightEvent[];
  /** Problems while setting the board up (a pad or a form that could not be had). */
  readonly problems: readonly string[];
}

export function createLateFight(): LateFight {
  const lb = buildLateBoard();
  const fight = lb.fight;
  let called = 0, alive = 0;
  const count = (): void => { alive = 0; for (const e of fight.enemies) if (e.alive) alive++; };
  count();
  return {
    fight, problems: lb.problems,
    get alive() { return alive; },
    get called() { return called; },
    step(dt) {
      fight.frame(dt);
      const evs = fight.drainEvents();
      count();
      // keep the board as full as a late fight is: the next wave as soon as the fight takes a call
      if (alive < 150 && fight.canCall && fight.wave >= LATE_WAVE) { if (fight.callWave().ok) called++; }
      return evs;
    },
  };
}

/** The height of an enemy's body above the ground, where a gun aims, from the top of the model as drawn. */
export function bodyHeight(top: number): number { return Math.min(0.6, Math.max(0.1, top * 0.5)); }
