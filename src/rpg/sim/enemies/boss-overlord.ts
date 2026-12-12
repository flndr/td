// The Overlord's guard rule (ENEMIES_BUILD.md, "How to build a boss": "Guards (the Overlord)"): while `least` (3) or
// more of its guard live it takes `takes` (x0.5) of every hit; with fewer it takes full damage. Its aura (30% within
// 2.5 tiles) is the core 'protect' and needs no code here.
// How: the fight ties each guard to its boss (`guardOf` = the boss's id; the wave generator sends the guard) and
// counts the living ones (x.guards, the same count as the bar's `guards`). Every tick, before the towers act, this
// sets the boss's damage-taken multiplier (x.takes: kept by the core between 0.5 and 2; below 1 it counts as
// protection, so a Guardian's aura on it is never added: the strongest counts). So the half ends in the first tick
// after the third-last guard died. It keeps running while the boss is stunned (passive). It never touches a tower and
// never heals.
import type { EnemyAbilityImpl, Foe } from '../contract';
import { defineAbility, num } from './core/abilities';

/** The boss an enemy guards (its id), -1 for none. The fight's enemy carries `guardOf` (not yet on EnemyView's type). */
export const guardOf = (o: Foe): number => (o as { guardOf?: number }).guardOf ?? -1;

export const overlordGuard = defineAbility({
  id: 'overlord.guard',
  passive: true,
  tick(x, e, p, s) {
    const n = x.guards(e);
    s[0] = n;
    x.takes(e, n >= num(p, 'least', 3) ? num(p, 'takes', 0.5) : 1);
  },
});

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [overlordGuard];
