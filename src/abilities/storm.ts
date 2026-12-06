// Storm abilities: three paths, 3 tiers each. Owner: the storm ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const storm = defineFamily('storm', {
  // A. Fork: The tree: lightning splits and leaps across the board.
  A: [
    tier('storm.fork.1', {}), // Fork: Lightning branches: every jump splits in two.
    tier('storm.fork.2', {}), // Leaping Arc: Jumps reach 3 tiles and cross to other lane rows; kills throw sparks.
    tier('storm.fork.3', {}), // Storm Tree (showpiece): The first strike splits in three, every jump in two, with no falloff.
  ],
  // B. Thunder: The beat: giant slow strikes, bosses hammered, bolts from the sky.
  B: [
    tier('storm.thunder.1', {}), // Thunderclap: One giant strike every 2.5 s: 4x damage, +4 jumps, no falloff.
    tier('storm.thunder.2', {}), // Rebound: Spare jumps strike the main target again; each strike on it adds 10%.
    tier('storm.thunder.3', {}), // Thunderhead (showpiece): Every 5 s a bolt from the sky strikes the biggest crowd anywhere, 3x.
  ],
  // C. Static: The hum: a constant arc that charges enemies for the whole team.
  C: [
    tier('storm.static.1', {}), // Arc Welder: Range x0.6, fire rate x4, damage x0.3; half of armour ignored.
    tier('storm.static.2', {}), // Static Charge: Its hits Charge enemies: other towers' hits on them spark arcs.
    tier('storm.static.3', {}), // Overload (showpiece): Four times a second, arcs strike every enemy in range at once.
  ],
});
