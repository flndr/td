// Marksman abilities: three paths, 5 tiers each. Owner: the marksman ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const marksman = defineFamily('marksman', {
  // A. Lance: The line itself: longer, split, growing, aimed through the most enemies.
  A: [
    tier('marksman.lance.1', {}), // Horizon: Shots never stop: they fly on to the edge of the map.
    tier('marksman.lance.2', {}), // Trident: At the first enemy it hits, the shot splits into three.
    tier('marksman.lance.3', {}), // Momentum: Each enemy the shot kills makes it 15% stronger for the rest of the way.
    tier('marksman.lance.4', {}), // Line Up: Aims along whichever line will hit the most enemies.
    tier('marksman.lance.5', {}), // Starburst (showpiece): The shot splits into five, and each one bounces once off the map edge.
  ],
  // B. Executioner: Boss killer: slow, enormous hits that push big enemies back.
  B: [
    tier('marksman.executioner.1', {}), // Heavy Draw: Half the shots, each 2.6x as strong and 60% wider.
    tier('marksman.executioner.2', {}), // Heartseeker: Always aims at the biggest enemy in range and tears off 2% of its health.
    tier('marksman.executioner.3', {}), // Pin Down: Hits shove big enemies and bosses back along the lane.
    tier('marksman.executioner.4', {}), // Needle Point: Its shots ignore armour, and the first enemy hit always crits.
    tier('marksman.executioner.5', {}), // Kill Shot (showpiece): With a boss in range it charges 3 s, then hits it for 10x + 6% health.
  ],
  // C. Painter: Support sniper: paints enemies for every tower, from anywhere on the map.
  C: [
    tier('marksman.painter.1', {}), // Paint: Everything the shot hits is Exposed: +15% damage from all for 4 s.
    tier('marksman.painter.2', {}), // Long Watch: Can shoot anywhere on the map; the shot ends 1.5 tiles past its target.
    tier('marksman.painter.3', {}), // Afterglow: Shots leave a glowing line on the lane for 2 s that sets foes Burning.
    tier('marksman.painter.4', {}), // Catalyst: Hits set off poison and burning at once; frozen enemies take 2x.
    tier('marksman.painter.5', {}), // Sweep (showpiece): Each shot is swept 60 degrees across the lane; paint rises to +30%.
  ],
});
