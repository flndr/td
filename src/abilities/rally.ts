// Rally abilities: three paths, 5 tiers each. Owner: the rally ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const rally = defineFamily('rally', {
  // A. Drums: The beat: free volleys and shock rings on a rhythm.
  A: [
    tier('rally.drums.1', {}), // Volley Call: Every 3 s, every tower it boosts fires one free extra shot at once.
    tier('rally.drums.2', {}), // Shock Ring: Each beat also sends out a ring that hits for half its towers' average.
    tier('rally.drums.3', {}), // Crescendo: While its towers keep firing, boost and beat climb to double over 8 s.
    tier('rally.drums.4', {}), // Rout: The shock ring shoves enemies back and slows them 30% for 1 s.
    tier('rally.drums.5', {}), // Grand Volley (showpiece): Every 4th beat, every tower it boosts fires 5 free shots in 1 s.
  ],
  // B. Banner: One hero: pours everything into a single tower and hunts bosses.
  B: [
    tier('rally.banner.1', {}), // Champion: All its boost goes to one tower: three times as strong there.
    tier('rally.banner.2', {}), // Mentor: Older towers it boosts get +50% more boost for each age they lag.
    tier('rally.banner.3', {}), // Spotter: Every 2 s marks the toughest enemy within 3 tiles: Exposed +30%.
    tier('rally.banner.4', {}), // Hold the Line: While a boss is near, its boost doubles and the boss is marked.
    tier('rally.banner.5', {}), // Ascend (showpiece): Its champion fights one age ahead: double power and a white halo.
  ],
  // C. Signal: Reach and network: wider boosts, longer range, linked Rallies.
  C: [
    tier('rally.signal.1', {}), // Broadcast: Range x2, boost x0.6. Reaches a whole cluster from the back.
    tier('rally.signal.2', {}), // Lookout: Towers it boosts see 0.8 tiles farther.
    tier('rally.signal.3', {}), // Relay: Links to Rallies within 3 tiles; their towers get the best boost.
    tier('rally.signal.4', {}), // Combined Arms: Towers it boosts borrow a trick from each family next to them.
    tier('rally.signal.5', {}), // Call to Arms (showpiece): Every tower on the board gets half its boost, wherever it stands.
  ],
});
