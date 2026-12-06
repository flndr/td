// Snare abilities: three paths, 5 tiers each. Owner: the snare ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const snare = defineFamily('snare', {
  // A. Frost: Freeze and shatter: stops crowds dead, then breaks them.
  A: [
    tier('snare.frost.1', {}), // Flash Freeze: Every 6 s its pulse freezes everything it touches.
    tier('snare.frost.2', {}), // Rapid Pulse: Range x0.6, pulse rate x3: a small, frantic field.
    tier('snare.frost.3', {}), // Shatter: Frozen enemies in its field take double damage and burst on death.
    tier('snare.frost.4', {}), // Thermal Shock: Every 4th pulse is a heat flash: 5x damage to slowed and frozen foes.
    tier('snare.frost.5', {}), // Standstill (showpiece): Every 12 s a huge pulse freezes everything within 2.5x its range.
  ],
  // B. Brittle: Support: enemies take more damage, neighbours fire faster.
  B: [
    tier('snare.brittle.1', {}), // Brittle: Enemies it slows are Exposed: +20% damage from everything.
    tier('snare.brittle.2', {}), // Wide Field: Range x1.7, pulse damage x0.5. Slows and marks a whole bend.
    tier('snare.brittle.3', {}), // Cool Heads: Towers next to it fire 20% faster. Adds on top of Rally boosts.
    tier('snare.brittle.4', {}), // Anchor: Big enemies and bosses feel its slow and take 3x pulse damage.
    tier('snare.brittle.5', {}), // Shared Chill (showpiece): Towers within 2.5 tiles carry its cold: their hits slow and expose.
  ],
  // C. Tide: Reach and shove: drags the swarm back and throws its field far away.
  C: [
    tier('snare.tide.1', {}), // Undertow: Pulses shove enemies back along the lane a little.
    tier('snare.tide.2', {}), // Long Throw: Throws its field onto the lane up to twice its range away.
    tier('snare.tide.3', {}), // Gather: Pulses pull enemies ahead of the field back into one tight knot.
    tier('snare.tide.4', {}), // Spreading Chill: Slowed enemies that die pass their slow to everyone around them.
    tier('snare.tide.5', {}), // Riptide (showpiece): Every 10 s a wave rolls up the lane, dragging everyone back 1 tile.
  ],
});
