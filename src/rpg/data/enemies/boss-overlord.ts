// The Overlord, the boss of wave 80 (ENEMIES_BUILD.md, "Protection", "Bosses"; WAVES.md D; plan-overrides.json
// `overlord`). A commander inside an honour guard of 4 Elite Guardians and 4 Elite Medics (the wave generator sends
// them with it; the fight ties each to it: `guardOf`, and the bar counts the living ones).
// - Its aura: enemies within 2.5 tiles take 30% less damage. The core 'protect' ability: never on itself, never added
//   to a Guardian's (the strongest protection on an enemy counts), at most 50%.
// - Its guard: while 3 or more of its guard live it takes half damage; with 2 or fewer it takes full damage. The
//   module 'overlord.guard' (src/rpg/sim/enemies/boss-overlord.ts) gives that half from a living guard each tick.
// - No heal of its own (the review cut it), no repair; Medics never heal a boss (the core's 'heal').
// It never touches a tower. Health: the wave generator sizes it.
import type { BossDef } from '../../contract';
import { ARMOUR, defineBoss } from './kit';

/** Its aura (the brief: "Overlord 30% within 2.5 tiles"). */
export const OVERLORD_AURA = { radius: 2.5, share: 0.3 } as const;
/** Its guard: half damage while at least `least` of its guard live. */
export const OVERLORD_GUARD = { least: 3, share: 0.5 } as const;

/** What the guard count means, for the boss bar and the card (FightView.bossBar.guards gives the count). The bar's
 *  phase is one (the fight's phases go by health; this state goes by the guard), so the screens show this with it. */
export const OVERLORD_STATES = {
  guarded: { name: 'Guarded', line: 'Takes half damage while 3 or more of its guard live.' },
  exposed: { name: 'Exposed', line: 'Takes full damage: 2 or fewer of its guard live.' },
} as const;
export function overlordState(guards: number): (typeof OVERLORD_STATES)['guarded' | 'exposed'] {
  return guards >= OVERLORD_GUARD.least ? OVERLORD_STATES.guarded : OVERLORD_STATES.exposed;
}

export const BOSS: BossDef = defineBoss({
  id: 'overlord', family: 'boss', name: 'Overlord', plural: 'Overlords',
  line: 'A commander inside an honour guard of Guardians and Medics.',
  rule: 'Enemies within 2.5 tiles take 30% less damage. It takes half damage while 3 or more of its guard live.',
  word: 'SUPPORT',
  hp: 1, speed: 0.45, armour: ARMOUR.none, shield: 0, repair: 0,
  abilities: [{ id: 'protect', ...OVERLORD_AURA }, { id: 'overlord.guard', ...OVERLORD_GUARD }],
  threat: 0, gold: 0, gate: 25, radius: 0.36, art: 'boss',
  phases: [{
    at: 1, name: 'Commander',
    line: 'Half damage while 3 or more of its guard live, full damage with 2 or fewer. Enemies within 2.5 tiles take 30% less.',
  }],
  stagger: 0,
});
