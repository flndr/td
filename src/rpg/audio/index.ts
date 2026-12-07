// The game's sound: the interface the game shell uses. Sounds are made in the browser (Web Audio), there are no
// sound files. The lead wrote this interface; the sound agent owns everything behind it.
import type { FightApi } from '../sim/contract';

/** Short sounds of the interface (not of the fight: those come from the fight's events). */
export type UiSound =
  | 'tap'        // any button
  | 'open'       // a screen or sheet opens
  | 'close'
  | 'place'      // a tower was placed
  | 'sell'
  | 'buy'        // a node was bought
  | 'keystone'   // a specialization or hybrid keystone was bought
  | 'secondary'  // a secondary mastery was chosen
  | 'deny';      // a refused action

export interface Sound {
  /** Call from the first touch (iOS only starts audio inside a user gesture). Safe to call every time. */
  unlock(): void;
  /** Listen to this fight (its own event reader) and stop listening to the one before. null: no fight. */
  attach(fight: FightApi | null): void;
  /** Once per drawn frame while a fight is attached: reads the fight's events and plays them. */
  frame(): void;
  ui(sound: UiSound): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  /** 0..1, kept between visits like the mute switch. */
  setVolume(volume: number): void;
  volume(): number;
  destroy(): void;
}

/** Stand-in until the sound agent's work lands: silent. */
export function createSound(): Sound {
  let muted = false;
  let vol = 0.7;
  return {
    unlock() {},
    attach() {},
    frame() {},
    ui() {},
    setMuted(m) { muted = m; },
    isMuted: () => muted,
    setVolume(v) { vol = Math.max(0, Math.min(1, v)); },
    volume: () => vol,
    destroy() {},
  };
}
