// The Arc's per-enemy tags and names that other folders may import. Stable ids: see ./SHARED.md.
// The charge tag is declared exactly like the worked example (src/rpg/sim/mechanics/examples.ts), so both
// declarations give the same handle.
import { defineTag } from '../../registry';

/** Arc charge an enemy holds from one tower (perTower). Its threshold is the adding tower's 'arc.chargeMax';
 *  every add at or above it makes the core call the `full` hooks of that tower. Shown as EnemyView.charge. */
export const CHARGE = defineTag({ id: 'arc.charge', perTower: true, max: 'arc.chargeMax', view: 'charge' });

/** The once-a-second guard: an enemy that discharged cannot discharge again (for the same tower) while it holds
 *  this tag. The data's loop guard (gunner.ts, Thunderstorm): "An enemy discharges at most once per second,
 *  whatever fills its charge." */
export const SPENT = defineTag({ id: 'arc.charge.spent', perTower: true });

/** Seconds of the guard above (the data's comment says once per second; it has no stat). */
export const DISCHARGE_GUARD = 1;

/** ChainSpec.name / Hit.name of the Arc's chains, for chain, jump and chainEnd hooks that filter by name. */
export const CHAIN_BOLT = 'arc.chain';        // the Arc's own bolt jumping on (primary weapon)
export const CHAIN_DISCHARGE = 'arc.charge';  // the jumps of a discharge (also the name of the discharge hit)
export const CHAIN_HIT = 'arc.jump';          // the jumps of Jumping Hits (arc.jump)
