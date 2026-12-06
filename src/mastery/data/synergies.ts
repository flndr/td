// Combination nodes of the mastery tree. Since the player's ruling of 2026-12-06 EVERY pair of masteries has
// them (28 pairs), and a machine runs at most two masteries. The catalogue is written in two files:
//   combos.weapons.ts  the 15 pairs among Gun, Arc, Cryo, Chem, Mortar, Lance
//   combos.support.ts  the 13 pairs that involve Salvage or Command
// This file is the index (owner: the lead). It merges them: a pair that one of the two files covers uses that
// file's nodes; a pair not covered yet falls back to the first design's node list below (seven neighbouring
// pairs, three ranks each), so the tree stays whole while the catalogue is being written.
// Rank 1 sits in grade column 1 (II), rank 2 in column 3 (IV), rank 3 in column 5 (VI) unless a pair says otherwise.
import type { PairDef, SynergyDef } from '../contract';
import { PAIRS_WEAPONS, SYNERGIES_WEAPONS } from './combos.weapons';
import { PAIRS_SUPPORT, SYNERGIES_SUPPORT } from './combos.support';

/** The first design's nodes (neighbouring pairs only): used for a pair until the catalogue covers it. */
const FIRST_DESIGN: readonly SynergyDef[] = [
  // ---------------------------------------------------------------- Salvage + Command (treasury + rally)
  { id: 'syn:treasury+rally:1', a: 'treasury', b: 'rally', rank: 1, column: 1, name: 'Salvage Orders',
    line: 'Enemies killed by a weapon it boosts pay 15% more gold.',
    rule: 'Every weapon that carries this machine\'s Command boost claims its kills for the rig: the enemy counts as Gilded +15% when it dies. Strongest gild wins and the cap on salvage bonuses holds (x4 kill gold on one enemy). Its own weapons count, because its Command boosts them too.',
    numbers: { gilded: 0.15 },
    impl: 'kill and death (free): onDeath with listensDeaths on the Command module; the killer carries this module\'s boost; Gilded status' },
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

  // ---------------------------------------------------------------- Command + Gun (rally + shooter)
  { id: 'syn:rally+shooter:1', a: 'rally', b: 'shooter', rank: 1, column: 1, name: 'Tracer Rounds',
    line: 'Its gun lights up what it shoots at: that enemy is Exposed +10% for 2 s.',
    rule: 'Every hit of its gun on its main target sets Exposed +10% for 2 s (shared Exposed: strongest wins, cap 50%). Extra targets, bounces and fragments do not carry it.',
    numbers: { exposed: 0.1, duration: 2 },
    impl: 'on-hit status (free): hit hook on the Gun module (main target only), Exposed' },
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

  // ---------------------------------------------------------------- Gun + Arc (shooter + storm)
  { id: 'syn:shooter+storm:1', a: 'shooter', b: 'storm', rank: 1, column: 1, name: 'Live Rounds',
    line: 'Its gun\'s hits Charge enemies: lightning jumps to them from 1.5x as far.',
    rule: 'Every hit of its gun (extra targets included) sets Charged for 2 s (shared Charged: the timer refreshes). Lightning jumps reach a Charged enemy from 1.5x the jump range, at most 3.5 tiles.',
    numbers: { charged: 2 },
    impl: 'on-hit status (free): hit hook on the Gun module, Charged' },
  { id: 'syn:shooter+storm:2', a: 'shooter', b: 'storm', rank: 2, column: 3, name: 'Charge Feed',
    line: 'Each gun hit on a Charged enemy adds 4% to its next lightning strike, up to +120%.',
    rule: 'The machine keeps a charge store. Every hit of its gun on a Charged enemy adds +4% (bounces and fragments +2%), up to +120%. The next shot of its Arc deals that much more with every jump, then the store is empty. A fast gun fills it between two strikes; Thunderclap spends it in one giant one.',
    numbers: { per_hit: 0.04, per_secondary_hit: 0.02, max: 1.2 },
    impl: 'on-hit status (free): hit hook on the Gun module (enemy Charged) fills a store on the machine; preHit on the Arc module spends it (ctx.sibling)' },
  { id: 'syn:shooter+storm:3', a: 'shooter', b: 'storm', rank: 3, column: 5, name: 'Dynamo Barrel',
    line: 'Every 12th shot of its gun throws a free lightning chain from the enemy it hits.',
    rule: 'A counter on its gun (free shots count). On the 12th shot its Arc fires one free chain that starts on the enemy that shot hit, with the Arc\'s jumps and abilities, without touching the Arc\'s cooldown, at most 2 per second. A free chain deals the Arc\'s normal damage: Thunderclap\'s x4 does not apply to it (the same rule as for the later strikes of a Fork tree), and it neither fills nor spends the Charge Feed store.',
    numbers: { every: 12, max_per_s: 2 },
    impl: 'cross-module trigger (new hook siblingShot): shot counter on the Gun module -> the Arc module fires a free chain at the Gun\'s target' },

  // ---------------------------------------------------------------- Arc + Cryo (storm + snare)
  { id: 'syn:storm+snare:1', a: 'storm', b: 'snare', rank: 1, column: 1, name: 'Rime Charge',
    line: 'Its cold pulses also Charge the enemies they slow, so lightning finds them.',
    rule: 'Every enemy slowed by a pulse of its Cryo is Charged for 2 s (shared Charged). Lightning jumps reach a Charged enemy from 1.5x the jump range, at most 3.5 tiles, so chains hold together across its cold field.',
    numbers: { charged: 2 },
    impl: 'on-hit status (free): hit hook on the Cryo module, Charged' },
  { id: 'syn:storm+snare:2', a: 'storm', b: 'snare', rank: 2, column: 3, name: 'Cold Snap',
    line: 'Its lightning freezes the first enemy it strikes if that enemy is Slowed.',
    rule: 'The first enemy struck by each shot of its Arc is Frozen if it is Slowed at that moment (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). Jumps do not freeze. A Frozen enemy counts as Slowed, so Static Charge and Shatter work on it.',
    numbers: { freeze_time: 1.5 },
    impl: 'on-hit status (free): hit hook on the Arc module (first hit of a shot, enemy Slowed) -> freeze(e)' },
  { id: 'syn:storm+snare:3', a: 'storm', b: 'snare', rank: 3, column: 5, name: 'Superconductor',
    line: 'Lightning jumps to Slowed enemies for free: one bolt runs through the whole cold field.',
    rule: 'A jump of its Arc that lands on a Slowed or Frozen enemy does not use up one of its jumps and loses no damage. One shot hits at most 24 enemies this way (the 48 hit cap holds). Enemies that are not Slowed use up jumps as usual.',
    numbers: { max_hits: 24 },
    impl: 'inside fire code (small, storm.ts): new TowerStats fields freeJumpSlowed and maxHits read by the chain loop, set by the synergy\'s stats hook' },

  // ---------------------------------------------------------------- Cryo + Chem (snare + plague)
  { id: 'syn:snare+plague:1', a: 'snare', b: 'plague', rank: 1, column: 1, name: 'Slush',
    line: 'Its pools are cold: enemies in them are Slowed by half its Cryo\'s slow.',
    rule: 'Enemies inside a pool or cloud of its Chem are Slowed by 50% of its Cryo\'s current slow value for as long as they stand in it (shared Slowed: strongest wins; bosses take half). With Bog the stronger of the two slows counts.',
    numbers: { slow_share: 0.5 },
    impl: 'zone and landing (free): zoneTick on the Chem module, Slowed with the slow value of the sibling Cryo module' },
  { id: 'syn:snare+plague:2', a: 'snare', b: 'plague', rank: 2, column: 3, name: 'Shock Dose',
    line: 'Each cold pulse makes Poisoned enemies in it take 1 s of their poison at once.',
    rule: 'Every Poisoned enemy hit by a pulse of its Cryo takes its poison per second x 1 s at once, through armour; the poison stays on. At most 2 such doses per second on one enemy. Thermal Shock pulses do it too.',
    numbers: { seconds: 1, max_per_s: 2 },
    impl: 'on-hit status (free): hit hook on the Cryo module (enemy Poisoned) -> poison burst, the way Catalyst does it' },
  { id: 'syn:snare+plague:3', a: 'snare', b: 'plague', rank: 3, column: 5, name: 'Black Ice',
    line: 'Every 6 s its pools flash-freeze everything standing in them.',
    rule: 'A 6 s timer. Then every pool and cloud of its Chem (Miasma and carrier clouds included) Freezes every enemy inside it (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). Bosses in them take the Cryo\'s full slow for 1.5 s instead. Frozen enemies keep taking the poison.',
    numbers: { every: 6, freeze_time: 1.5 },
    impl: 'counter or timer + zone (free): step timer, ctx.zone lookup of the Chem module\'s pools, freeze(e)' },

  // ---------------------------------------------------------------- Chem + Mortar (plague + bombard)
  { id: 'syn:plague+bombard:1', a: 'plague', b: 'bombard', rank: 1, column: 1, name: 'Dirty Shells',
    line: 'Its shells splash chem: enemies they hit are Poisoned at 30% strength for 3 s.',
    rule: 'Every enemy hit by a blast of its Mortar (bomblets included) is Poisoned at 30% of its Chem\'s poison per second for 3 s (shared Poisoned: strongest wins, so its pools overwrite it).',
    numbers: { poison_share: 0.3, duration: 3 },
    impl: 'on-hit status (free): hit hook on the Mortar module, Poisoned with the poison value of the sibling Chem module' },
  { id: 'syn:plague+bombard:2', a: 'plague', b: 'bombard', rank: 2, column: 3, name: 'Flashpoint',
    line: 'A shell landing in one of its pools sets it off: 2 s of poison at once, then fire.',
    rule: 'When a shell of its Mortar (not a bomblet) lands inside a pool or cloud of its Chem, every enemy in that pool takes its poison per second x 2 s at once and is Burning at 40% of the blast per second for 2 s (shared Burning). The pool stays. At most once per pool every 1.5 s.',
    numbers: { seconds: 2, burn_share: 0.4, burn_time: 2, pool_gap: 1.5 },
    impl: 'zone and landing (free): land hook on the Mortar module, ctx.zone lookup of the Chem module\'s pools, poison burst, Burning' },
  { id: 'syn:plague+bombard:3', a: 'plague', b: 'bombard', rank: 3, column: 5, name: 'Toxic Cascade',
    line: 'Poisoned enemies killed by its shells burst, hurting and poisoning all around them.',
    rule: 'When its Mortar kills a Poisoned enemy, the enemy bursts: every enemy within 1 tile takes 10% of the victim\'s max health (at most 3x the Mortar\'s hit) and is Poisoned at the Chem\'s full strength for 4 s. Enemies killed by a burst burst too, at most 12 bursts per shell (death queue).',
    numbers: { radius: 1, max_hp_share: 0.1, poison_time: 4, max_bursts: 12 },
    impl: 'kill and death (free): kill hook on the Mortar module (victim Poisoned), death queue, Poisoned' },

  // ---------------------------------------------------------------- Mortar + Lance (bombard + marksman)
  { id: 'syn:bombard+marksman:1', a: 'bombard', b: 'marksman', rank: 1, column: 1, name: 'Ranging Shot',
    line: 'Enemies its lance hits take 25% more from its shells for 4 s.',
    rule: 'Every enemy hit by its Lance is ranged for 4 s: blasts of its Mortar (bomblets included) deal +25% to it. This is the machine\'s own mark, not Exposed, so it multiplies with Exposed.',
    numbers: { damage_bonus: 0.25, duration: 4 },
    impl: 'on-hit status (free) with one private mark: hit hook on the Lance module marks the enemy, preHit on the Mortar module reads the mark' },
  { id: 'syn:bombard+marksman:2', a: 'bombard', b: 'marksman', rank: 2, column: 3, name: 'Fire Mission',
    line: 'Its mortar can fire as far as its lance can aim.',
    rule: 'The Mortar\'s range becomes the Lance\'s range whenever that is longer (5 tiles at grade I of the Lance, against 3 for the Mortar). Long Watch does not count: the limit is the Lance\'s own range. Artillery\'s minimum range still holds.',
    numbers: { range_from_lance: 1 },
    impl: 'stats (free): range of the Mortar module = max(own range, range of the sibling Lance module without Long Watch)' },
  { id: 'syn:bombard+marksman:3', a: 'bombard', b: 'marksman', rank: 3, column: 5, name: 'Line Barrage',
    line: 'Every 3rd lance shot calls a shell onto each of the first 4 enemies it hit.',
    rule: 'A counter on its Lance. After every 3rd shot, one shell of its Mortar lands on each of the first 4 enemies that shot hit, 0.5 s later, at 75% damage, with every on-hit ability of the Mortar. These shells do not count for the Mortar\'s own counters. If the shot hit fewer than 4 enemies, the spare shells land on the first one.',
    numbers: { every: 3, shells: 4, damage: 0.75, delay: 0.5 },
    impl: 'cross-module trigger (new hook siblingShot, or shot + ctx.lob with the stats of the sibling Mortar module): shot counter on the Lance module -> Mortar shells on its targets' },
];

const pairKey = (d: { a: string; b: string }): string => `${d.a}+${d.b}`;
const CATALOGUE: readonly SynergyDef[] = [...SYNERGIES_SUPPORT, ...SYNERGIES_WEAPONS];
const covered = new Set(CATALOGUE.map(pairKey));

/** Every combination node of the tree. */
export const SYNERGIES: readonly SynergyDef[] = [...FIRST_DESIGN.filter(d => !covered.has(pairKey(d))), ...CATALOGUE];
/** The pairs that have a name so far (all 28 when the catalogue is complete). */
export const PAIRS: readonly PairDef[] = [...PAIRS_SUPPORT, ...PAIRS_WEAPONS];
