// Combination catalogue, part "weapons": the 15 pairs among Gun, Arc, Cryo, Chem, Mortar and Lance.
// Owner: the combination designer for this part. Three ranks per pair to start with; ids are
// `syn:<a>+<b>:<rank>` with a before b in MASTERY_RULES.laneOrder (treasury, rally, shooter, storm, snare,
// plague, bombard, marksman = Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance).
// The catalogue for the owner, with what each machine looks like in a fight, the abuse checks and what the
// character sheet shows for every node, is concept/docs/COMBINATIONS_WEAPONS.md.
//
// What the three ranks are for:
//   rank 1 (column II)  THE fusion: the two weapons become one idea, felt from the first shot.
//   rank 2 (column IV)  changes how the pair plays: a loop, a payoff, a second way the two feed each other.
//   rank 3 (column VI)  the showpiece: the reason to name a machine after the pair.
// Rules every node here keeps: it needs its two masteries and nothing else, and works with the two base
// weapons alone; every freeze goes through the one freeze gate (1.5 s, then 1.5 s immune, never bosses, off at
// the live cap); nothing moves an enemy toward the exit; extra hits are secondary damage (they run no on-hit
// abilities and cannot trigger themselves) and stay inside the 48 hits of one shot; every share of max health
// is capped at 3x the weapon's own hit; every number is a starting value.
// `impl` names the row of section 4 of concept/docs/MASTERY_BUILD_PLAN.md. "(free)" = existing hooks only;
// "cross-module trigger" = needs the new hook siblingShot or the sibling's fire code called from outside.
import { synergyId } from '../contract';
import type { Grade, MasteryId, PairDef, SynergyDef } from '../contract';

const COLUMN: Record<1 | 2 | 3, Grade> = { 1: 1, 2: 3, 3: 5 };
/** One combination node: the id and the column follow from the pair and the rank. */
function node(a: MasteryId, b: MasteryId, rank: 1 | 2 | 3, name: string, line: string, rule: string,
  numbers: Readonly<Record<string, number>>, impl: string): SynergyDef {
  return { id: synergyId(a, b, rank), a, b, rank, column: COLUMN[rank], name, line, rule, numbers, impl };
}

export const PAIRS_WEAPONS: readonly PairDef[] = [
  // ---------------------------------------------------------------- Gun + Arc (shooter + storm)
  { a: 'shooter', b: 'storm', name: 'Spark Repeater',
    line: 'Every bullet is live: hits jump to the next enemy and feed the lightning.',
    fantasy: 'A stream of bullets with a violet thread running off every impact, so one target is never just one target; every few seconds the stored charge leaves as one thick bolt. It is fun because the fastest weapon and the widest one stop taking turns: the gun aims the lightning.',
    ideas: [
      'Capacitor Belt: after each lightning strike, the next 6 bullets each carry a full lightning jump.',
      'Ground Fault: a critical hit of the gun makes its target a lightning rod: the next strike starts there and loses no jump.',
      'Tracer Arc: the lightning always starts on the gun\'s main target and hits it 50% harder.',
      'Overcrank: the gun fires 30% faster while the Arc recharges; every strike resets it.',
      'Split Feed: when lightning kills its target, the jumps it had left are fired by the gun as free shots.',
      'Welded Barrels: lightning can crit, with the gun\'s crit chance.',
    ] },

  // ---------------------------------------------------------------- Cryo + Mortar (snare + bombard)
  { a: 'snare', b: 'bombard', name: 'Avalanche', favourite: true,
    line: 'Shells that burst cold: blasts slow the swarm, frost shells freeze it, then break it.',
    fantasy: 'White shells arc out, and where each one lands a knot of the swarm is left crawling or frozen solid; the next shell lands on statues and they burst into ice. It is fun because the cold stops being a ring round the machine: you throw it wherever the mortar reaches, and frozen things break.',
    ideas: [
      'Cold Front: the Cryo pulses once where each shell lands, with every pulse ability it owns.',
      'Cold Crater: every frost shell leaves a patch of the cold field where it landed for 4 s.',
      'Glacier Shell: every 6th shell has a double blast, freezes all in it and stays as a cold field for 5 s.',
      'Snowplough: frost shells shove what they freeze back up the lane, so the knot thaws farther from the gate.',
      'Cold Storage: every enemy its shells freeze adds 5% to the next shell, up to double.',
      'Hailstones: bomblets freeze too, but only the first enemy each one touches.',
      'Whiteout Drill: while 5 or more enemies stand in its cold field, the mortar fires 30% faster.',
    ] },
];

export const SYNERGIES_WEAPONS: readonly SynergyDef[] = [
  // ---------------------------------------------------------------- Gun + Arc (shooter + storm)
  // Rank 1 CHANGED from the first design (it only set Charged): the gun's hits now jump, as the owner asked.
  // The Charged part is kept, so the first design's hook stays; ranks 2 and 3 are the first design's, unchanged.
  node('shooter', 'storm', 1, 'Live Rounds',
    'Its gun\'s hits jump: each bullet arcs to the nearest enemy for 40%. Both are Charged.',
    'Every direct hit of its gun (extra targets and pierced enemies included; bounces and fragments not) throws one arc to the nearest other enemy within its Arc\'s jump range (1.6 tiles, 3 with Leaping Arc) for 40% of that hit. The arc is secondary damage: it cannot crit, bounce or arc again and carries no on-hit abilities. At most 24 arcs a second per machine, and the cap of 48 hits per shot holds. The enemy hit and the enemy the arc lands on are both Charged for 2 s (shared Charged: the timer refreshes; lightning jumps reach a Charged enemy from 1.5x the jump range, at most 3.5 tiles). Static Charge arcs come on top: those are the Arc\'s, these are the gun\'s.',
    { arc_share: 0.4, charged: 2, max_per_s: 24 },
    'on-hit status + extra hit (free): hit hook on the Gun module: Charged on the enemy hit (the first design\'s part), then one ctx.query for the nearest other enemy within the jump range of the sibling Arc module, ctx.hurt with F_NOHOOK, Charged on it; a token bucket of 24 a second'),
  node('shooter', 'storm', 2, 'Charge Feed',
    'Each gun hit on a Charged enemy adds 4% to its next lightning strike, up to +120%.',
    'The machine keeps a charge store. Every hit of its gun on a Charged enemy adds +4% (bounces, fragments and Live Rounds arcs +2%), up to +120%. The next shot of its Arc deals that much more with every jump, then the store is empty. A fast gun fills it between two strikes; Thunderclap spends it in one giant one.',
    { per_hit: 0.04, per_secondary_hit: 0.02, max: 1.2 },
    'on-hit status (free): hit hook on the Gun module (enemy Charged) fills a store on the machine; preHit on the Arc module spends it (ctx.sibling)'),
  node('shooter', 'storm', 3, 'Dynamo Barrel',
    'Every 12th shot of its gun throws a free lightning chain from the enemy it hits.',
    'A counter on its gun (free shots count). On the 12th shot its Arc fires one free chain that starts on the enemy that shot hit, with the Arc\'s jumps and abilities, without touching the Arc\'s cooldown, at most 2 per second. A free chain deals the Arc\'s normal damage: Thunderclap\'s x4 does not apply to it (the same rule as for the later strikes of a Split Bolt tree), and it neither fills nor spends the Charge Feed store.',
    { every: 12, max_per_s: 2 },
    'cross-module trigger (new hook siblingShot): shot counter on the Gun module -> the Arc module fires a free chain at the Gun\'s target'),

  // ---------------------------------------------------------------- Cryo + Mortar (snare + bombard)
  node('snare', 'bombard', 1, 'Frost Shells',
    'Its shells burst cold: blasts Slow what they hit, and every 3rd shell Freezes it.',
    'Every blast of its Mortar (bomblets included) Slows the enemies it hits by its Cryo\'s current slow for 1.6 s (shared Slowed: strongest wins, bosses take half). Every 3rd shot of the Mortar fires frost shells (a counter; free shots count; with Twin Salvo both shells of that shot). Each blast of a frost shell (Skip Shot, Aftershock and Carpet blasts included, bomblets not) Freezes the enemies it hits before it deals its damage (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). Bosses in a frost shell\'s blast take the Cryo\'s full slow instead of half.',
    { slow_share: 1, slow_time: 1.6, every: 3, freeze_time: 1.5 },
    'on-hit status + counter (free): shot counter on the Mortar module tags the shell; land hook on the Mortar module: Slowed with the slow value of the sibling Cryo module, freeze(e) for a tagged shell'),
  node('snare', 'bombard', 2, 'Icebreaker',
    'Its blasts hit Slowed enemies 40% harder and Frozen ones twice as hard.',
    'Blasts of its Mortar (bomblets included) deal +40% to Slowed enemies and x2 to Frozen ones (a Frozen enemy gets the x2 only). The enemies a frost shell freezes count as Frozen for that shell\'s own blast, so every 3rd shell freezes and breaks in one landing. It multiplies with Shatter and with Exposed.',
    { slowed_mul: 1.4, frozen_mul: 2 },
    'on-hit, conditioned on a status (free): preHit on the Mortar module (enemy Slowed or Frozen, or the landing shell is a frost shell and the enemy is not a boss)'),
  node('snare', 'bombard', 3, 'Icefall',
    'Frozen enemies its shells hit burst into ice: each one is a small blast of its own.',
    'Every Frozen enemy hit by a blast of its Mortar (not by a bomblet) bursts: every other enemy within 0.7 tiles of it takes 50% of that shell\'s damage as ice shards. At most 6 bursts per shell, and the cap of 48 hits per shot holds. Shards are secondary damage: they do not freeze, do not burst other enemies and carry no on-hit abilities or bonuses. A frost shell bursts the enemies it has just frozen. Bosses are never Frozen, so they never burst, but shards hurt them.',
    { burst_share: 0.5, burst_radius: 0.7, max_bursts: 6 },
    'extra hits in the blast (free): land hook on the Mortar module: for up to 6 Frozen enemies of the blast one ctx.query each and ctx.hurt with F_NOHOOK'),
];
