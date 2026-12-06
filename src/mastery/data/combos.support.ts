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

  // ---------------------------------------------------------------- Salvage + Command (treasury + rally)
  { a: 'treasury', b: 'rally', name: 'The Depot',
    line: 'It carries no weapon: it pays, it leads, and its cluster\'s kills end up in its press.',
    fantasy: 'Gold threads run from every kill its cluster makes back to the rig, one enemy at a time wears its claim tag, and every twenty seconds a gold ring opens over the cluster and everything fires double. It is fun because your best weapons become your earners without giving up a single shot.',
    ideas: [
      'Requisition: every payout orders one free shot from every weapon it boosts.',
      'Prize Machine: the machine in its reach with the most kills this wave is boosted twice over next wave.',
      'Supply Crate: every 5th payout drops a crate on a machine it boosts: its next level costs 10% less.',
      'Wreck Rights: a boss killed inside its reach leaves a wreck; the rig strips it for 5 payouts over 10 s.',
      'Piece Rate: every 25 kills made by the weapons it boosts, the rig pays out at once.',
      'Last Lot: the last enemy of every wave goes to auction: it pays triple to whoever kills it.',
      'Standing Contract: each wave it names one enemy kind; kills of that kind by its cluster pay +50%.',
    ] },

  // ---------------------------------------------------------------- Salvage + Gun (treasury + shooter)
  { a: 'treasury', b: 'shooter', name: 'Brass Mill',
    line: 'A gun that keeps count: every kill in a row pays more, and payouts come back as bullets.',
    fantasy: 'A tally wheel on its flank clicks up with every kill and the coins get bigger with it; when the press pays, the belt runs gold for a few seconds. It is fun because you watch a number climb and you know it is money: let the gun rest for two seconds and the count is gone.',
    ideas: [
      'Spent Brass: every 40 shots the press turns the casings into a quarter payout.',
      'Bullion Round: every 10th payout casts one round from the payout itself: 20x damage, a kill pays triple.',
      'Field Raise: every 100 kills of its gun give this machine one free level until the wave ends, up to 5.',
      'Chip Shots: crits of its gun knock scrap off big enemies: 1% of their kill gold a crit, up to 25% each.',
      'Hot Hand: while the tally is above 10, every shot of its gun hits one more enemy.',
      'Contract Kill: its gun always shoots the enemy worth the most gold in range; that kill pays +50%.',
      'Brass Rain: at a full tally every kill showers casings: enemies within 1 tile are Gilded +30% for 3 s.',
    ] },

  // ---------------------------------------------------------------- Salvage + Arc (treasury + storm)
  { a: 'treasury', b: 'storm', name: 'Arc Furnace',
    line: 'Lightning that plates what it strikes in gold, and then comes back for the gold.',
    fantasy: 'Every enemy its bolt touches walks on sparkling gold, a gilded enemy that dies throws a spark into its neighbour, and every so often one bolt forks to every gilded enemy on the board at once. It is fun because the gold shows you where the lightning will go next.',
    ideas: [
      'Tap the Furnace: each payout overcharges the next strike: it starts on two enemies at once.',
      'Chain Yield: the further down the chain an enemy dies, the more it pays: +15% per jump before it.',
      'Slag Puddles: enemies its lightning kills melt into a hot puddle for 3 s that burns what walks through.',
      'Scrap Rods: wrecks of its kills stand as lightning rods for 3 s: chains jump through them for free.',
      'Flash Smelt: a strike that kills 3 or more enemies at once makes the rig pay out on the spot.',
      'Hot Furnace: each kill stokes it: +2% lightning damage a kill, up to +50%, cooling 5% a second.',
      'Magnet Crane: its strikes magnetise wrecks: each kill within 3 tiles brings the next payout 0.2 s closer.',
    ] },

  // ---------------------------------------------------------------- Salvage + Cryo (treasury + snare)
  { a: 'treasury', b: 'snare', name: 'Cold Storage', favourite: true,
    line: 'It puts the richest enemy on ice, takes a toll at the door and liquidates the field.',
    fantasy: 'With every payout one enemy snaps into a block of gold ice and bursts into coins if your weapons break it in time; everything else pays a toll just for walking in. It is fun because the rig points at the best target on the lane and dares you to kill it before it thaws.',
    ideas: [
      'Deep Shelf: wrecks that fall in its field keep: each raises the next payout by 2%, up to double.',
      'Ice Block: a Frozen Asset that outlives its freeze drops its plating: Cracked 50% for 4 s.',
      'Brine Tap: each pulse that catches 5 or more enemies brings the next payout 0.3 s closer.',
      'Shard Dividend: an enemy that dies frozen shatters into coin shards that hit and gild 2 neighbours.',
      'Impound: every 3rd Frozen Asset is lifted by the claw and set down 1 tile back up the lane.',
      'Second Lot: the weapon that breaks a Frozen Asset gets a free shot at the next richest enemy.',
      'Winter Stock: every enemy frozen during a wave adds 1% to that wave\'s Harvest, up to +50%.',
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
    rule: 'Kills of its mortar that fall within half a second of each other are one heap. The second kill of a heap pays +15% gold, the third +30%, and so on up to +90% from the seventh kill on. Bomblets, skips and aftershocks of the same shell join the heap. It is a salvage bonus: strongest wins against Gilded, and the cap of x4 kill gold on one enemy holds. A boss that dies in a heap pays half of the bonus.',
    numbers: { window: 0.5, per_kill: 0.15, max: 0.9, boss_share: 0.5 },
    impl: 'kill and death (free): kill hook on the Mortar module with two slots (time of the last kill, kills in the heap); extra gold through the Gilded cap' },
  { id: 'syn:treasury+bombard:3', a: 'treasury', b: 'bombard', rank: 3, column: 5, name: 'Slag Pour',
    line: 'Scrap shells land molten: a slag pool that burns, and what dies in it pays double.',
    rule: 'Every scrap shell (Pressed Scrap) leaves a slag pool where it lands, as wide as its blast, for 4 s. Enemies in it are Burning at 50% of the mortar\'s hit per second (shared Burning) and are Gilded +100% while they stand in it and for 1 s after (bosses +50%; inside the x4 cap). At most 3 slag pools per machine at once; they are outside the pool cap. Slag is not poison: nothing sets it off.',
    numbers: { duration: 4, burn_share: 0.5, gilded: 1, boss_gilded: 0.5, linger: 1, max_pools: 3 },
    impl: 'zone and landing (free): land hook on the Mortar module for the tagged scrap shell adds an ability zone (ctx.zone); its zoneTick sets Burning and Gilded' },

  // ---------------------------------------------------------------- Salvage + Command (treasury + rally)
  // First design's three nodes, kept. Changed: Salvage Orders reads the boost (it was a flat 15%) and has a
  // ceiling; its sentence about the machine's own weapons is gone (a Depot has none since the two-mastery rule).
  { id: 'syn:treasury+rally:1', a: 'treasury', b: 'rally', rank: 1, column: 1, name: 'Salvage Orders',
    line: 'Kills by weapons it boosts pay more gold: half the boost they carry, at least 15%.',
    rule: 'Every weapon that carries this machine\'s Command boost claims its kills for the rig: the enemy counts as Gilded when it dies. The value is half of the damage boost that weapon carries from this machine, never less than 15% and never more than 60%: 15% up to Command grade III, 20% at grade IV, 30% at grade VI, and twice that on its Prime Unit. Strongest gild wins and the cap on salvage bonuses holds (x4 kill gold on one enemy).',
    numbers: { gilded: 0.15, boost_share: 0.5, max: 0.6 },
    impl: 'kill and death (free): onDeath with listensDeaths on the Command module; the killer carries this module\'s boost; Gilded with value clamp(boost_share x the killer\'s received damage boost, gilded, max)' },
  { id: 'syn:treasury+rally:2', a: 'treasury', b: 'rally', rank: 2, column: 3, name: 'Claim Tag',
    line: 'Tags the toughest enemy in reach. If it dies tagged, the rig pays out at once.',
    rule: 'Every 3 s it tags the enemy with the most health and shield within its Command reach + 1 tile (bosses included) for 4 s: Exposed +15% and Gilded +50%. If that enemy dies while tagged, the Salvage rig makes one full payout at once, with everything its payouts do, at most one such payout every 3 s. With the Spotter tier the tag rides on the Spotter\'s mark and the stronger Exposed counts.',
    numbers: { every: 3, duration: 4, exposed: 0.15, gilded: 0.5, extra_reach: 1, payout_gap: 3 },
    impl: 'counter or timer + economy (free): step timer on the Command module, Exposed and Gilded statuses, onDeath -> payout() of the sibling Salvage module' },
  { id: 'syn:treasury+rally:3', a: 'treasury', b: 'rally', rank: 3, column: 5, name: 'Windfall',
    line: 'Every 20 s, a 5 s Windfall: weapons it boosts fire twice as fast, kills pay double.',
    rule: 'A 20 s timer that only runs while enemies are on the board. Then, for 5 s, every weapon that carries its Command boost fires x2 as fast (inside the usual +200% cap on boosted fire rate) and every enemy such a weapon kills is Gilded +100% (inside the x4 cap). A gold ring over the cluster shows it.',
    numbers: { every: 20, duration: 5, rate_mul: 2, gilded: 1 },
    impl: 'counter or timer + economy (free): step timer, boost/aura rate part, onDeath Gilded' },

  // ---------------------------------------------------------------- Salvage + Gun (treasury + shooter)
  { id: 'syn:treasury+shooter:1', a: 'treasury', b: 'shooter', rank: 1, column: 1, name: 'Running Tally',
    line: 'Each kill within 2 s of the last adds to its tally: +5% gold a step, up to +100%.',
    rule: 'Its gun keeps a tally. A kill by the gun within 2 s of its last kill raises the tally by 1, up to 20. Two seconds without a kill and the tally is back at 0. Every kill of the gun pays +5% gold for each step the tally shows at that moment, so from the 21st kill in a row every kill pays double. It is a salvage bonus: strongest wins against Gilded, inside the cap of x4 kill gold on one enemy; a boss pays half of it. The tally is a wheel of 20 pips on the machine.',
    numbers: { window: 2, per_step: 0.05, max_steps: 20, boss_share: 0.5 },
    impl: 'kill and death (free): kill hook on the Gun module with two slots (time of the last kill, tally); a step hook lets it lapse; extra gold through the Gilded cap' },
  { id: 'syn:treasury+shooter:2', a: 'treasury', b: 'shooter', rank: 2, column: 3, name: 'Scrap Belt',
    line: 'Each payout loads 3 s of scrap rounds: +60% damage, and their kills count double.',
    rule: 'On every payout the rig links scrap rounds into the gun\'s belt: enough for 3 seconds of firing, at most 18 seconds loaded. The belt only runs while the gun fires, so nothing is lost between waves. While it runs, every hit of the gun deals +60% damage and every kill of the gun raises the tally by 2 instead of 1. Free shots use the belt too.',
    numbers: { seconds: 3, max_loaded: 18, damage_bonus: 0.6, tally_steps: 2 },
    impl: 'economy + counter (free): payout hook on the Salvage module adds to a slot of the sibling Gun module; the Gun\'s shot hook spends 1 / fire rate; preHit multiplies; kill hook adds the tally' },
  { id: 'syn:treasury+shooter:3', a: 'treasury', b: 'shooter', rank: 3, column: 5, name: 'Full Tally',
    line: 'A full tally cashes in: an instant payout and 4 s of double fire rate. It restarts at 10.',
    rule: 'When the tally reaches 20 the machine cashes in: its rig makes one full payout at once, with everything its payouts do (so the Scrap Belt is loaded again), and its gun fires twice as fast for 4 s (inside the +200% cap on boosted fire rate). The tally then starts again from 10. At most one cash-in every 8 s; until then a full tally simply stays full.',
    numbers: { at: 20, restart: 10, rate_mul: 2, duration: 4, min_gap: 8 },
    impl: 'counter + economy (free): the kill hook on the Gun module, at a full tally, calls payout() of the sibling Salvage module and sets a timed dynRate on the Gun' },
  // <<SYNERGIES>>
];
