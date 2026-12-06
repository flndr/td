// Shooter abilities: three paths, 5 tiers each. Owner: the shooter ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const shooter = defineFamily('shooter', {
  // A. Volley: More bullets: every shot hits several enemies.
  A: [
    tier('shooter.volley.1', {}), // Double Shot: Every shot also hits a second enemy.
    tier('shooter.volley.2', {}), // Triple Shot: Hits a third enemy. Spare shots hit the main target instead.
    tier('shooter.volley.3', {}), // Ricochet: Critical hits bounce to a nearby enemy and can crit again.
    tier('shooter.volley.4', {}), // Shrapnel: Enemies it kills burst into 3 fragments that hit enemies nearby.
    tier('shooter.volley.5', {}), // Barrage (showpiece): Every 8th shot fires at every enemy in range at once.
  ],
  // B. Hailstorm: Close and furious: short range, extreme fire rate, shreds armour.
  B: [
    tier('shooter.hailstorm.1', {}), // Hailstorm: Range x0.6, fire rate x2.5. Put it right at a bend.
    tier('shooter.hailstorm.2', {}), // Wind-Up: The longer it keeps firing, the faster it fires: up to double.
    tier('shooter.hailstorm.3', {}), // Shred: Each hit cracks armour a little more: up to half of it gone.
    tier('shooter.hailstorm.4', {}), // Focus Fire: Each hit in a row on the same enemy deals 4% more, up to triple.
    tier('shooter.hailstorm.5', {}), // Firestorm (showpiece): At full spin it fires at triple speed and sets enemies Burning.
  ],
  // C. Longshot: Far and piercing: covers a long stretch, shots go through.
  C: [
    tier('shooter.longshot.1', {}), // Eagle Eye: Range x1.8, fire rate x0.8. Covers a long stretch of lane.
    tier('shooter.longshot.2', {}), // Piercing: Shots go through their target and hit the 2 enemies behind it.
    tier('shooter.longshot.3', {}), // Pinning Fire: Hits slow enemies 20%; slowed enemies are crit 40% more often.
    tier('shooter.longshot.4', {}), // Deep Pierce: Shots ignore armour and go through 4 enemies, 2.5 tiles deep.
    tier('shooter.longshot.5', {}), // Golden Shot (showpiece): Every 12th shot is golden: 15x damage, always crits, hits all in line.
  ],
});
