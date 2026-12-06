import { Game } from '../src/game';
import type { Enemy, FxSink, GameOptions, Tower, TowerEvent } from '../src/types';
import type { SoundName } from '../src/audio';

export interface Rec {
  fx: FxSink;
  sfx: (name: SoundName) => void;
  calls: Record<string, number>;
  texts: { str: string; kind: string }[];
  sounds: SoundName[];
  events: { t: Tower; kind: TowerEvent }[];
  bolts: number[][];
  deaths: Enemy[];
}

export function recorder(): Rec {
  const calls: Record<string, number> = {};
  const r: Rec = {
    calls, texts: [], sounds: [], events: [], bolts: [], deaths: [],
    fx: null as unknown as FxSink,
    sfx: (name) => { r.sounds.push(name); },
  };
  const inc = (k: string) => { calls[k] = (calls[k] ?? 0) + 1; };
  r.fx = {
    tracer() { inc('tracer'); }, beam() { inc('beam'); },
    bolt(points) { inc('bolt'); r.bolts.push(points.slice()); },
    ring() { inc('ring'); }, blast() { inc('blast'); }, hit() { inc('hit'); },
    death(e) { inc('death'); r.deaths.push(e); }, spawn() { inc('spawn'); }, leak() { inc('leak'); },
    text(_x, _y, str, kind) { inc('text'); r.texts.push({ str, kind }); },
    shake() { inc('shake'); }, towerEvent(t, kind) { inc('ev_' + kind); r.events.push({ t, kind }); },
    worldAge() { inc('worldAge'); }, ability(tier) { inc('ability'); inc('ability_' + tier); },
  };
  return r;
}

/** A game with lots of gold (internals poked through a cast; tests only). */
export function rich(opts: GameOptions = {}, gold = 1e9): Game {
  const g = new Game({ seed: 42, ...opts });
  (g as unknown as { gold: number }).gold = gold;
  return g;
}

export function setGold(g: Game, v: number): void { (g as unknown as { gold: number }).gold = v; }

/** Lane distance whose centre-line point is nearest to (x, y). */
export function dAt(g: Game, x: number, y: number): number {
  const p = g.path;
  let best = 0, bd = Infinity;
  for (let i = 0; i < p.n; i++) {
    const d = (p.px[i] - x) ** 2 + (p.py[i] - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best * 0.05;
}

/** Spawns a stationary enemy at the lane point nearest (x, y). */
export function dummy(g: Game, type: Parameters<Game['spawnAt']>[0], x: number, y: number, off = 0, wave = 1): Enemy {
  const e = g.spawnAt(type, dAt(g, x, y), off, wave);
  e.speed = 0;
  return e;
}

export function run(g: Game, seconds: number): void {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) g.step(1 / 60);
}

/** Sets a perk's stack count directly and recomputes (tests only). */
export function givePerk(g: Game, id: string, n: number): void {
  const x = g as unknown as { perks: Map<string, number>; recompute(): void };
  x.perks.set(id, n);
  x.recompute();
}
