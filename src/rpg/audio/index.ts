// The game's sound: the interface the game shell uses. Sounds are made in the browser (Web Audio), there are no
// sound files. The lead wrote this interface; the sound agent owns everything behind it.
//
// Behind it: ./recipes.ts (every sound, synthesised into buffers once, normalised to a measured loudness),
// ./director.ts (the fight's events to sounds: gathering per frame, rate limits, voice budget, beds),
// ./engine.ts (the AudioContext, the mixing graph and the master chain), ./prefs.ts (mute and volume kept).
import type { EventReader, FightApi } from '../sim/contract';
import { Director, type Backend } from './director';
import { Engine } from './engine';
import { loadPrefs, savePrefs } from './prefs';
import type { SoundName } from './recipes';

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

/** Extra controls for the dev page and the tests (not needed by the game). */
export interface SoundDev extends Sound {
  /** Plays any sound once (x in tiles, -1 = centre). */
  play(name: SoundName, x?: number): void;
  /** Whether a reader of the attached fight is open now. */
  reading(): boolean;
  readonly director: Director;
  /** Time spent in frame(): count of frames, total and worst, ms. */
  readonly timing: { frames: number; total: number; worst: number; events: number };
  /** The realtime engine (null with an injected backend). */
  readonly engine: Engine | null;
}

export interface SoundOptions {
  /** Plays into this instead of Web Audio (tests): it counts as unlocked and running at once. */
  backend?: Backend;
}

export type { SoundName } from './recipes';
export type { DirectorStats } from './director';

export function createSound(opts: SoundOptions = {}): SoundDev {
  const prefs = loadPrefs();
  let muted = prefs.muted;
  let vol = prefs.volume;
  const engine = opts.backend ? null : new Engine(vol);
  const quiet: Backend = { now: () => 0, ready: () => false, play: () => 0, bed: () => {}, duck: () => {} };
  // the director talks to the graph once it exists (the context is made in the first touch)
  const be: Backend = opts.backend ?? {
    now: () => (engine!.graph ? engine!.graph.now() : 0),
    ready: (id) => (engine!.graph ? engine!.graph.ready(id) : false),
    play: (...a) => (engine!.graph ? engine!.graph.play(...a) : 0),
    bed: (...a) => (engine!.graph ? engine!.graph.bed(...a) : quiet.bed(...a)),
    duck: (d, h) => { if (engine!.graph) engine!.graph.duck(d, h); },
  };
  const director = new Director(be);
  let unlockedTest = !!opts.backend;
  let fight: FightApi | null = null;
  let reader: EventReader | null = null;
  const timing = { frames: 0, total: 0, worst: 0, events: 0 };
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();

  const live = (): boolean => !muted && (engine ? engine.running() : unlockedTest);
  /** A reader is open only while sound can be heard: muted or hidden costs nothing, and no backlog piles up. */
  function sync(): void {
    const want = !!fight && live();
    if (want && !reader) reader = fight!.subscribe();
    else if (!want && reader) { reader.close(); reader = null; }
  }
  if (engine) engine.onChange = sync;

  const api: SoundDev = {
    unlock() {
      if (muted) return;
      if (engine) engine.unlock(); else unlockedTest = true;
      sync();
    },
    attach(f) {
      if (f === fight) return;
      if (reader) { reader.close(); reader = null; }
      fight = f;
      director.reset();
      sync();
    },
    frame() {
      if (!reader) return;
      const t0 = now();
      const evs = reader.drain();
      director.frame(evs, fight);
      const dt = now() - t0;
      timing.frames++; timing.total += dt; timing.events += evs.length;
      if (dt > timing.worst) timing.worst = dt;
    },
    ui(s) {
      if (!live()) return;
      director.ui(s);
    },
    setMuted(m) {
      if (m === muted) return;
      muted = m;
      savePrefs({ muted, volume: vol });
      if (engine) { if (m) engine.sleep(); else engine.wake(); }
      if (m) director.reset();
      sync();
    },
    isMuted: () => muted,
    setVolume(v) {
      vol = Math.max(0, Math.min(1, Number.isFinite(v) ? v : vol));
      savePrefs({ muted, volume: vol });
      if (engine) engine.setVolume(vol);
    },
    volume: () => vol,
    destroy() {
      if (reader) { reader.close(); reader = null; }
      fight = null;
      if (engine) engine.destroy();
    },
    play(name, x = -1) { if (live()) director.play(name, x); },
    reading: () => reader !== null,
    director,
    timing,
    engine,
  };
  return api;
}
