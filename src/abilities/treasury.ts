// Treasury abilities: three paths, 5 tiers each. Owner: the treasury ability agent.
// Every tier is a typed stub with no behaviour yet. Fill in hooks (see src/abilities/api.ts for signatures and
// cost rules, concept/docs/BUILD_PLAN.md for semantics) and test with tests/harness.ts.
// Read numbers with num('<tier id>', '<key>') from the generated data, never as literals.
import { defineFamily, tier } from './define';

export const treasury = defineFamily('treasury', {
  // A. Toll: The lane pays: kills, bosses and gold dust near it pay more.
  A: [
    tier('treasury.toll.1', {}), // Toll Booth: Enemies killed within 2 tiles of it pay double gold.
    tier('treasury.toll.2', {}), // Gold Dust: Each payout dusts the nearest lane: enemies there slow 25%, pay +50%.
    tier('treasury.toll.3', {}), // Shakedown: Big enemies and bosses near it drop gold as they lose health.
    tier('treasury.toll.4', {}), // Lucky Strike: One kill in 8 in its zone pays 4x and gilds the enemies around it.
    tier('treasury.toll.5', {}), // Golden Road (showpiece): Its dust becomes a permanent gold road 3 tiles long.
  ],
  // B. Mercenaries: Gold that fights: payouts hire volleys that strike the swarm.
  B: [
    tier('treasury.mercenaries.1', {}), // Mercenaries: Half of each payout hires a volley that strikes the front of the swarm.
    tier('treasury.mercenaries.2', {}), // Bounty Hunters: Half the volley hunts the toughest enemies; its kills pay double.
    tier('treasury.mercenaries.3', {}), // Siege Crew: Volley shots explode, hitting everything within half a tile.
    tier('treasury.mercenaries.4', {}), // Paymaster: Each payout pays the troops: towers around it fire 20% faster.
    tier('treasury.mercenaries.5', {}), // Private Army (showpiece): The whole payout hires troops: triple the volley, no gold kept.
  ],
  // C. Patron: The long game: cheaper ages, wave harvests, XP and Wonders.
  C: [
    tier('treasury.patron.1', {}), // Patron: Age steps for the towers around it cost 25% less.
    tier('treasury.patron.2', {}), // Harvest: No timer: each cleared wave pays 6 payouts; an early call pays 1 more.
    tier('treasury.patron.3', {}), // Tuition: Half of each payout becomes XP instead, at double value.
    tier('treasury.patron.4', {}), // Jackpot: Most payouts are smaller, but one in ten pays eight times as much.
    tier('treasury.patron.5', {}), // Wonder (showpiece): Stops paying gold to build a Wonder; each one gives a free epic perk.
  ],
});
