// The enemy ability registry and the core abilities (ENEMIES_BUILD.md, "How to build an enemy"). Owner: ENGINE.
// An ability is a small module: an id, a cadence and hooks (src/rpg/sim/contract.ts EnemyAbilityImpl). Enemies name
// abilities in their data (EnemyDef.abilities: { id, ...params }); the runtime (./runtime.ts) calls the hooks. The core
// abilities below are the reusable ones of the specification; family owners add their own with defineAbility in
// src/rpg/sim/enemies/<archetype>.ts.
import type { AbilitySpec, EnemyId } from '../../../contract';
import type { EnemyAbilityImpl, EnemyCtx, Foe } from '../../contract';

/** Declares one ability. Returns it unchanged (the type check is the point); list it in your file's ABILITIES. */
export function defineAbility<P extends AbilitySpec = AbilitySpec>(impl: EnemyAbilityImpl<P>): EnemyAbilityImpl<P> { return impl; }

/** A number parameter (or its default). */
export const num = (p: AbilitySpec, k: string, d: number): number => (typeof p[k] === 'number' ? p[k] as number : d);
export const str = (p: AbilitySpec, k: string, d: string): string => (typeof p[k] === 'string' ? p[k] as string : d);

const isBoss = (e: Foe): boolean => e.family === 'boss' || e.rank === 'boss';

/** heal { radius 1.5, every 1, share 0.1, targets 4 }: every `every` s repairs the `targets` most hurt enemies within
 *  `radius` tiles by `share` of their health. Never itself, never a boss (the brief); through the repair cap. */
export const heal = defineAbility({
  id: 'heal',
  every: (p) => num(p, 'every', 1),
  pulse(x, e, p) {
    const n = Math.max(0, Math.floor(num(p, 'targets', 4)));
    if (!n) return;
    const pick = PICK;
    pick.length = 0;
    const hurt = (o: Foe) => 1 - o.hp / Math.max(1e-9, o.maxHp);
    for (const o of x.near(e.x, e.y, num(p, 'radius', 1.5))) {
      if (o === e || !o.alive || isBoss(o) || o.hp >= o.maxHp) continue;
      if (pick.length < n) { pick.push(o); continue; }
      // keep the n most hurt: replace the least hurt kept if this one is more hurt (n is small)
      let k = 0;
      for (let j = 1; j < pick.length; j++) if (hurt(pick[j]) < hurt(pick[k])) k = j;
      if (hurt(o) > hurt(pick[k])) pick[k] = o;
    }
    const share = num(p, 'share', 0.1);
    for (const o of pick) x.repair(o, share * o.maxHp, e);
  },
});
const PICK: Foe[] = [];

/** protect { radius 1.5, share 0.3 }: enemies within `radius` (not itself) take `share` less damage. The core keeps
 *  only the strongest protection on an enemy and never more than 50%. Refreshed 4 times a second. */
export const protect = defineAbility({
  id: 'protect',
  passive: true,
  every: () => 0.25,
  first: () => 0,
  pulse(x, e, p) {
    const share = num(p, 'share', 0.3);
    for (const o of x.near(e.x, e.y, num(p, 'radius', 1.5))) if (o !== e) x.protect(e, o, share, 0.3);
  },
  gives: (p) => ({ share: num(p, 'share', 0.3), radius: num(p, 'radius', 1.5) }),
});

/** cloak { visible 3, hidden 2, warn 0.6 }: one rhythm for every enemy of the same wave (counted from the wave's
 *  start): visible `visible` s (the last `warn` s as a warning), then hidden `hidden` s. Never stops (not even when
 *  stunned). Nothing aims at a hidden enemy; geometry still hits it (the core's rule). */
export const cloak = defineAbility({
  id: 'cloak',
  passive: true,
  spawn(x, e, p, s) { cloakPhase(x, e, p, s); },   // a newcomer joins its group's rhythm at once
  tick(x, e, p, s) { cloakPhase(x, e, p, s); },
  cloakIn: (_x, _e, _p, s) => s[1],
});
function cloakPhase(x: EnemyCtx, e: Foe, p: AbilitySpec, s: Float64Array): void {
  {
    const vis = num(p, 'visible', 3), hid = num(p, 'hidden', 2), warn = num(p, 'warn', 0.6);
    const cycle = vis + hid;
    const ph = (((x.time - x.waveStart(e)) % cycle) + cycle) % cycle;
    const hidden = ph >= vis;
    const next = hidden ? cycle - ph : vis - ph;
    if ((s[0] === 1) !== hidden) { s[0] = hidden ? 1 : 0; x.cloak(e, hidden, next); }
    if (!hidden && next <= warn) x.warn(e, next);
    s[1] = next;
  }
}

/** onDeath { of, count, hp, spacing 0.17, back 0 }: releases `count` offspring `of` (health `hp` x a Grunt of the
 *  wave) at and behind the place it died. */
export const onDeath = defineAbility({
  id: 'onDeath',
  death(x, e, p) {
    x.release(e, str(p, 'of', 'splitling') as EnemyId, Math.floor(num(p, 'count', 0)), { hp: num(p, 'hp', 0.1), spacing: num(p, 'spacing', 0.17), back: num(p, 'back', 0) });
  },
  left: (_e, p) => Math.floor(num(p, 'count', 0)),
});

/** lay { of, every, count, max, hp, back 0.3, half }: every `every` s releases `count` offspring behind itself
 *  (`half`, if given: that many instead below half health), `max` in all; stops when it dies. Pauses while stunned. */
export const lay = defineAbility({
  id: 'lay',
  every: (p) => num(p, 'every', 4),
  pulse(x, e, p, s) {
    const max = Math.floor(num(p, 'max', 0));
    let n = Math.floor(e.hp < e.maxHp / 2 && typeof p.half === 'number' ? p.half : num(p, 'count', 1));
    n = Math.min(n, max - s[0]);
    if (n <= 0) return;
    s[0] += x.release(e, str(p, 'of', 'hatchling') as EnemyId, n, { hp: num(p, 'hp', 0.1), spacing: num(p, 'spacing', 0.12), back: num(p, 'back', 0.3) });
  },
  left: (_e, p, s) => Math.max(0, Math.floor(num(p, 'max', 0)) - s[0]),
});

/** The core abilities, registered first. */
export const CORE_ABILITIES: readonly EnemyAbilityImpl<any>[] = [heal, protect, cloak, onDeath, lay];

/** For ability tests: a ctx with no fight (rarely needed; use the testkit's real fights). */
export type { EnemyCtx };
