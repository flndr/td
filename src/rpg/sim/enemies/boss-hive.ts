// The Hive's laying (ENEMIES_BUILD.md, "How to build a boss": "Spawner boss (the Hive)"). The core 'lay' with two
// changes:
// - the count follows the boss's phase (phase 0: `count`, from phase 1 on: `half`), so the bar's phase line and what it
//   lays change at the same hit; phases never heal back, so neither does the count;
// - its count and its clock live for the boss's whole life. The runtime zeroes an ability's 4 numbers whenever it sets
//   a boss's abilities again (at every phase change), which would restart the 80 and the 3 s rhythm at half health;
//   so they are kept here, per Hive (keyed by the enemy object and checked against its id, as the fight reuses
//   objects), and the ability's numbers are only a mirror.
// Everything else is the core's: x.release refuses an offspring parent and a non-offspring id, places them at or behind
// the Hive, eases them in from its speed, keeps 30 places of the alive limit for them and drops one that waited 2 s.
// It pauses while stunned (the tick does not run, so the clock waits), as the core 'lay' does.
import type { AbilitySpec, EnemyId } from '../../contract';
import type { EnemyAbilityImpl, EnemyCtx, Foe } from '../contract';
import { defineAbility, num, str } from './core/abilities';

interface Nest { id: number; laid: number; clock: number }
const NESTS = new WeakMap<object, Nest>();

function nest(x: EnemyCtx | null, e: Foe, p: AbilitySpec): Nest {
  let n = NESTS.get(e);
  if (!n || n.id !== e.id) {
    // the first laying at a random point of the first period (like every pulse of the core): 1.5 to 3 s after it appears
    const every = num(p, 'every', 3);
    n = { id: e.id, laid: 0, clock: x ? every * 0.5 * (1 - x.random()) : 0 };
    NESTS.set(e, n);
  }
  return n;
}

/** Hatchlings a Hive has laid so far (0 for anything else). */
export function hiveLaid(e: Foe): number { const n = NESTS.get(e); return n && n.id === e.id ? n.laid : 0; }

export const hiveLay = defineAbility({
  id: 'hive.lay',
  spawn(x, e, p) { nest(x, e, p); },
  tick(x, e, p, s) {
    const n = nest(x, e, p);
    const every = num(p, 'every', 3);
    n.clock += x.dt;
    if (n.clock + 1e-9 < every) return;
    n.clock -= every;
    const max = Math.floor(num(p, 'max', 0));
    const below = (e.phase ?? 0) >= 1;
    const want = Math.min(Math.floor(below ? num(p, 'half', num(p, 'count', 0)) : num(p, 'count', 0)), max - n.laid);
    if (want <= 0) return;
    const laid = x.release(e, str(p, 'of', 'hatchling') as EnemyId, want, { hp: num(p, 'hp', 0.1), spacing: num(p, 'spacing', 0.12), back: num(p, 'back', 0.3) });
    n.laid += laid;
    s[0] = n.laid;
    if (laid > 0) x.show(e, e.x, e.y, e.r);   // one 'effect' named 'hive' per laying: the bay's flash ('offspring' events follow)
  },
  left: (e, p) => (e.child ? 0 : Math.max(0, Math.floor(num(p, 'max', 0)) - hiveLaid(e))),
});

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [hiveLay];
