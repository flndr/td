// Bombard abilities: three paths, 5 tiers each. Owner: the bombard ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const bombard = defineFamily('bombard', {
  // A. Cluster: More bangs: shells burst, skip and erupt down the lane.
  A: [
    tier('bombard.cluster.1', {}), // Cluster Bomb: Each shell bursts into 3 bomblets that land along the lane.
    tier('bombard.cluster.2', {}), // Skip Shot: Shells bounce once up the lane and blast again where they land.
    tier('bombard.cluster.3', {}), // Aftershock: The ground erupts again where the shell hit, 0.6 s later.
    tier('bombard.cluster.4', {}), // Chain Cluster: Bomblets burst again: each throws 2 small ones further on.
    tier('bombard.cluster.5', {}), // Carpet (showpiece): Every 4th shot is a carpet: 6 full blasts walking down the lane.
  ],
  // B. Heavy: Fewer, bigger shells that shove the swarm back and crack armour.
  B: [
    tier('bombard.heavy.1', {}), // Heavy Payload: Fires 60% slower; each shot hits 3x harder in a 50% bigger blast.
    tier('bombard.heavy.2', {}), // Shockwave: Blasts knock enemies back down the lane.
    tier('bombard.heavy.3', {}), // Sunder: Blasts crack armour: everything hit loses 60% armour for 4 s.
    tier('bombard.heavy.4', {}), // Direct Hit: The enemy it aims at takes 3x damage, ignoring armour; shells home in.
    tier('bombard.heavy.5', {}), // The Big One (showpiece): Every 5th shell is the Big One: 6x damage, double blast, huge shove.
  ],
  // C. Siege: Far reach and fire: long range, burning shells, flares, strikes from the sky.
  C: [
    tier('bombard.siege.1', {}), // Artillery: Range x2, a slightly bigger blast; cannot hit right next to itself.
    tier('bombard.siege.2', {}), // Incendiary: Blasts set enemies Burning; poisoned ones take their poison at once.
    tier('bombard.siege.3', {}), // Twin Salvo: Fires two shells at two different enemies, each at 75%.
    tier('bombard.siege.4', {}), // Flare: Every 3rd shell is a flare: enemies it lights are Exposed +25% for 4 s.
    tier('bombard.siege.5', {}), // Skyfall (showpiece): Every 4th shell falls on the biggest crowd anywhere on the map: 4x.
  ],
});
