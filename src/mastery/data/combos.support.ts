// Combination catalogue, part "support": the 13 pairs that involve Salvage or Command.
// Owner: the combination designer for this part. Three ranks per pair to start with; ids are
// `syn:<a>+<b>:<rank>` with a before b in MASTERY_RULES.laneOrder (treasury, rally, shooter, storm, snare,
// plague, bombard, marksman = Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance).
// The catalogue for the owner, with the reasons, the abuse checks and what each node shows on the character
// sheet, is concept/docs/COMBINATIONS_SUPPORT.md. Every number is a starting value for the balancer.
//
// Words used in every rule of this file:
// - "weapons it boosts" = every weapon that carries this machine's Command boost, its own weapon included.
// - "machines it boosts" = the machines those weapons stand on, its own included unless the rule says "other".
// - "on every payout" = each time its rig pays, whatever the payout is turned into (gold, volleys, XP, a
//   Prototype). A payout-triggered effect never reads the amount paid.
// - "kept" = a payout-triggered effect with no enemy to use it on waits (up to the number given) and is released
//   one per second when enemies are in range, so Harvest's payouts at the end of a wave are not lost.
// - Gold bonuses are salvage bonuses: they count as Gilded (strongest wins) and stay inside the cap of x4 kill
//   gold on one enemy. Freezes go through the one freeze gate (1.5 s, then 1.5 s immune, never bosses, off at
//   the live cap). Extra hits respect the 48 hits per shot. Nothing an effect causes can trigger that effect again.
import type { PairDef, SynergyDef } from '../contract';

export const PAIRS_SUPPORT: readonly PairDef[] = [
  // ---------------------------------------------------------------- Command + Gun (rally + shooter)
  { a: 'rally', b: 'shooter', name: 'Signal Gun',
    line: 'A gun that leads: it lights the target, widens the net and calls the volleys.',
    fantasy: 'White tracers pick out one enemy and every weapon near it hits that enemy harder; every few seconds the gun\'s count runs out and the whole cluster fires in the same frame. It is fun because the gun you wanted in the middle of the cluster anyway now runs the cluster.',
    ideas: [
      'Walk the Fire: weapons it boosts turn to the gun\'s target whenever they can reach it.',
      'Covering Fire: while a slow weapon it boosts is reloading, its gun fires 30% faster.',
      'Roll Call: every 2 s its gun puts one shot into the target of each weapon it boosts.',
      'Hot Barrels: each crit of its gun gives every weapon it boosts +10% crit chance for 2 s.',
      'Ammo Runner: every 10th shot of each weapon it boosts is fired twice.',
      'Last Round: when its gun kills, the slowest weapon it boosts reloads at once.',
    ] },

  // ---------------------------------------------------------------- Salvage + Mortar (treasury + bombard)
  { a: 'treasury', b: 'bombard', name: 'Compactor', favourite: true,
    line: 'It presses the wrecks it makes into shells and fires them back.',
    fantasy: 'Every few seconds the press slams, a cube of scrap drops into the tube and a glowing shell flies out; the more it has just killed, the bigger the cube. It is fun because the mortar feeds itself: a good blast loads the next shell, a heap of kills pays by the heap, and in the end the shells land molten.',
    ideas: [
      'Vault Shell: every 10th payout is fired as one shell: 5x damage, and its kills pay triple.',
      'Crater Claim: the claw works each crater: a blast that kills 3 or more pays a quarter payout.',
      'Wrecking Ball: scrap shells roll on 2 tiles up the lane after landing, crushing what they pass.',
      'Coin Shrapnel: enemies killed by a blast burst into scrap that hits 3 neighbours and gilds them.',
      'Hopper Dump: every 5th payout empties the hopper: six scrap shells in two seconds.',
      'Magnet Shell: gold from kills within 3 tiles of a blast flies to this machine and counts 10% more.',
      'Buyback: 2% of the kill gold its shells earn is paid into this machine\'s own next level.',
    ] },
  // <<PAIRS>>
];

export const SYNERGIES_SUPPORT: readonly SynergyDef[] = [
  // ---------------------------------------------------------------- Command + Gun (rally + shooter)
  // First design's three nodes, kept. Changed: Tracer Rounds reads the Command's boost (it was a flat 10%).
  { id: 'syn:rally+shooter:1', a: 'rally', b: 'shooter', rank: 1, column: 1, name: 'Tracer Rounds',
    line: 'Its gun lights up its target: Exposed by half its Command boost, at least 10%, for 2 s.',
    rule: 'Every hit of its gun on its main target sets Exposed for 2 s. The value is half of its Command\'s damage boost and never less than 10%: 10% at Command grade II, 20% at grade IV, 30% at grade VI. Shared Exposed: strongest wins, cap 50%. Extra targets, bounces and fragments do not carry it. So the gun carries the boost onto the enemy: every weapon on the board that hits the lit enemy gains, also one the uplink cannot reach.',
    numbers: { exposed: 0.1, duration: 2, boost_share: 0.5 },
    impl: 'on-hit status (free): hit hook on the Gun module (main target only), Exposed with value max(exposed, boost_share x buffDmg of the sibling Command module)' },
  { id: 'syn:rally+shooter:2', a: 'rally', b: 'shooter', rank: 2, column: 3, name: 'Line of Sight',
    line: 'Its Command reaches every machine its gun can reach.',
    rule: 'The Command\'s reach becomes the gun\'s range whenever that is longer; it is never shorter than its own reach. Both count with their own tiers: a Long Barrel gun (range x1.8) carries the full boost 4.3 tiles out, a Spray gun changes nothing. Boost strength is unchanged.',
    numbers: { reach_from_gun: 1 },
    impl: 'stats (free): range of the Command module = max(own range, range of the sibling Gun module)' },
  { id: 'syn:rally+shooter:3', a: 'rally', b: 'shooter', rank: 3, column: 5, name: 'Fire Order',
    line: 'Every 20th shot of its gun calls a volley: every weapon it boosts fires a free shot.',
    rule: 'A counter on its gun (free shots count). On the 20th shot, at most once every 3 s: the enemy that shot hits is Exposed +30% for 3 s, and every weapon that carries its Command boost fires one free shot at its own target without touching its cooldown (the Sync Fire rule; at most 20 free shots per frame). With Sync Fire owned it is a second beat that runs as fast as the gun fires.',
    numbers: { every: 20, min_gap: 3, exposed: 0.3, duration: 3, free_shots: 1 },
    impl: 'counter or timer (free): shot hook on the Gun module; calls the beat (free shots) of the sibling Command module; Exposed' },

  // ---------------------------------------------------------------- Salvage + Mortar (treasury + bombard)
  { id: 'syn:treasury+bombard:1', a: 'treasury', b: 'bombard', rank: 1, column: 1, name: 'Pressed Scrap',
    line: 'Each payout fires a free scrap shell: +10% damage for every kill since the last one.',
    rule: 'On every payout its mortar fires one free scrap shell at its own target, without touching its cooldown. The scrap shell deals +10% damage for each enemy its mortar has killed since the last scrap shell, up to +150% (15 kills), and carries every ability of the mortar. Kills made by a scrap shell count for the next one. With no enemy in range the shell is kept, up to 6 kept shells. It counts for the mortar\'s shot counters like any free shot.',
    numbers: { per_kill: 0.1, max_bonus: 1.5, kept: 6, release_gap: 1 },
    impl: 'economy + counter (free): payout hook on the Salvage module launches a tagged shell with the stats of the sibling Mortar module (ctx.lob / free shot); kill hook on the Mortar module counts kills; preHit on the Mortar module multiplies the tagged shell\'s hits' },
  { id: 'syn:treasury+bombard:2', a: 'treasury', b: 'bombard', rank: 2, column: 3, name: 'By the Heap',
    line: 'Kills that fall together pay more: +15% gold for each kill already in the heap.',
    rule: 'Kills of its mortar that fall within half a second of each other are one heap. The second kill of a heap pays +15% gold, the third +30%, and so on up to +90% from the seventh kill on. Bomblets, skips and aftershocks of the same shell join the heap. It is a salvage bonus: strongest wins against Gilded, and the cap of x4 kill gold on one enemy holds. A boss pays it once, when it dies, like any other enemy.',
    numbers: { window: 0.5, per_kill: 0.15, max: 0.9 },
    impl: 'kill and death (free): kill hook on the Mortar module with two slots (time of the last kill, kills in the heap); extra gold through the Gilded cap' },
  { id: 'syn:treasury+bombard:3', a: 'treasury', b: 'bombard', rank: 3, column: 5, name: 'Slag Pour',
    line: 'Scrap shells land molten: a slag pool that burns, and what dies in it pays double.',
    rule: 'Every scrap shell (Pressed Scrap) leaves a slag pool where it lands, as wide as its blast, for 4 s. Enemies in it are Burning at 50% of the mortar\'s hit per second (shared Burning) and are Gilded +100% while they stand in it and for 1 s after (inside the x4 cap). At most 3 slag pools per machine at once; they are outside the pool cap. Slag is not poison: nothing sets it off.',
    numbers: { duration: 4, burn_share: 0.5, gilded: 1, linger: 1, max_pools: 3 },
    impl: 'zone and landing (free): land hook on the Mortar module for the tagged scrap shell adds an ability zone (ctx.zone); its zoneTick sets Burning and Gilded' },
  // <<SYNERGIES>>
];
