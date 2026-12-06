// Plague abilities: three paths, 4 tiers each. Owner: the plague ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const plague = defineFamily('plague', {
  // A. Carrier: The disease: sick enemies carry the poison into the swarm.
  A: [
    tier('plague.carrier.1', {}), // Patient Zero: The enemy it aims at becomes a carrier, poisoning everyone near it.
    tier('plague.carrier.2', {}), // Long Rot: Poison clings: enemies stay poisoned 8 s after leaving, not 2.
    tier('plague.carrier.3', {}), // Delirium: Poisoned enemies stumble back up the lane now and then.
    tier('plague.carrier.4', {}), // Pandemic (showpiece): Carriers that die pass the disease on; 5 carriers with bigger clouds.
  ],
  // B. Flood: The ground: fewer, huge pools that crawl, grow and never dry.
  B: [
    tier('plague.flood.1', {}), // Flood: Throws 65% slower, but pools are twice as wide and last 3x longer.
    tier('plague.flood.2', {}), // Creeping Slick: Pools crawl up the lane toward the oncoming swarm.
    tier('plague.flood.3', {}), // Corpse Bloom: Each enemy that dies in its pools makes the pool grow and last longer.
    tier('plague.flood.4', {}), // Bog (showpiece): Pools slow 35% and never dry up while an enemy stands in them.
  ],
  // C. Corrosion: The melt: strips armour, grows on bosses, and wraps the tower in fog.
  C: [
    tier('plague.corrosion.1', {}), // Acid Bath: Poisoned enemies lose all armour and their shields stop recharging.
    tier('plague.corrosion.2', {}), // Build-up: Poison grows the longer an enemy stays poisoned: up to 4x after 6 s.
    tier('plague.corrosion.3', {}), // Wither: Poisoned enemies shrivel: max health drops to 60% (bosses 80%).
    tier('plague.corrosion.4', {}), // Miasma (showpiece): It also wraps itself in a permanent toxic cloud that never dries.
  ],
});
