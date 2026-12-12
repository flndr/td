// The Overlord's guard rule (ENEMIES_BUILD.md, "How to build a boss": "Guards (the Overlord)"): while `least` (3) or
// more of its guard live it takes `share` (half) less damage; with fewer it takes full damage. Its aura (30% within
// 2.5 tiles) is the core 'protect' and needs no code here.
// How: the fight ties each guard to its boss (`guardOf` = the boss's id; the wave generator sends the guard). Four
// times a second the ability lists the boss's guard (one query over the whole board: they may walk ahead of it); every
// tick it counts the living ones in that list (no query) and, while there are enough, gives the boss its half through
// the core's protection from a living guard (x.protect: never more than 50%, the strongest counts, never from itself)
// for half a tick, so the half ends in the tick the third-last guard dies. It keeps running while the boss is stunned
// (passive). It never touches a tower and never heals.
import type { EnemyAbilityImpl, Foe } from '../contract';
import { defineAbility, num } from './core/abilities';

/** The boss an enemy guards (its id), -1 for none. The fight's enemy carries `guardOf`; read it through this. */
export const guardOf = (o: Foe): number => (o as { guardOf?: number }).guardOf ?? -1;

/** A board's reach for the guard list (tiles): far more than any board. */
const ALL = 64;

interface Guard { boss: number; list: Foe[]; ids: number[]; alive: number }
const GUARDS = new WeakMap<object, Guard>();

function guard(e: Foe): Guard {
  let g = GUARDS.get(e);
  if (!g || g.boss !== e.id) { g = { boss: e.id, list: [], ids: [], alive: 0 }; GUARDS.set(e, g); }
  return g;
}

/** Living guards of a boss as the ability last counted them (the bar's own count is FightView.bossBar.guards). */
export function guardsAlive(e: Foe): number { const g = GUARDS.get(e); return g && g.boss === e.id ? g.alive : 0; }

export const overlordGuard = defineAbility({
  id: 'overlord.guard',
  passive: true,
  every: () => 0.25,
  first: () => 0,
  pulse(x, e) {
    const g = guard(e);
    g.list.length = 0; g.ids.length = 0;
    for (const o of x.near(e.x, e.y, ALL)) if (o !== e && o.alive && guardOf(o) === e.id) { g.list.push(o); g.ids.push(o.id); }
  },
  tick(x, e, p, s) {
    const g = guard(e);
    let n = 0, giver: Foe | null = null;
    for (let k = 0; k < g.list.length; k++) {
      const o = g.list[k];
      if (o.alive && o.id === g.ids[k]) { n++; giver ??= o; }
    }
    g.alive = n;
    s[0] = n;
    if (giver && n >= num(p, 'least', 3)) x.protect(giver, e, num(p, 'share', 0.5), x.dt * 0.5);
  },
});

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [overlordGuard];
