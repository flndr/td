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
// abilities and cannot trigger themselves) unless the rule says otherwise, and stay inside the 48 hits of one
// shot; every share of max health is capped at 3x the weapon's own hit; every number is a starting value.
// `impl` names the row of section 4 of concept/docs/MASTERY_BUILD_PLAN.md. "(free)" = existing hooks only;
// "cross-module trigger" = needs the new hook siblingShot; "inside fire code" = a small change in one family file.
// Five pairs were in the first design (Gun + Arc, Arc + Cryo, Cryo + Chem, Chem + Mortar, Mortar + Lance): their
// ids are kept, and a comment at each says what changed.
import { synergyId } from '../contract';
import type { Grade, MasteryId, PairDef, SynergyDef } from '../contract';

const COLUMN: Record<1 | 2 | 3, Grade> = { 1: 1, 2: 3, 3: 5 };
/** One rank of a pair, without what follows from the pair and the rank (id, a, b, rank, column). */
interface Rank { name: string; line: string; rule: string; numbers: Readonly<Record<string, number>>; impl: string }
interface Combo { pair: PairDef; nodes: readonly SynergyDef[] }
/** A pair with its three ranks, in one piece, so that a pair is always in the tree complete. */
function combo(a: MasteryId, b: MasteryId, pair: Omit<PairDef, 'a' | 'b'>, ranks: readonly [Rank, Rank, Rank]): Combo {
  return {
    pair: { a, b, ...pair },
    nodes: ranks.map((r, i) => {
      const rank = (i + 1) as 1 | 2 | 3;
      return { id: synergyId(a, b, rank), a, b, rank, column: COLUMN[rank], ...r };
    }),
  };
}

const COMBOS: readonly Combo[] = [
  // ================================================================ Gun + Arc (shooter + storm)
  // Rank 1 CHANGED from the first design (it only set Charged): the gun's hits now jump, as the owner asked.
  // The Charged part is kept, so the first design's hook stays. Ranks 2 and 3 are the first design's.
  combo('shooter', 'storm', {
    name: 'Spark Repeater',
    line: 'Every bullet is live: hits jump to the next enemy and feed the lightning.',
    fantasy: 'A stream of bullets with a violet thread running off every impact, so one target is never just one target; every few seconds the stored charge leaves as one thick bolt. It is fun because the fastest weapon and the widest one stop taking turns: the gun aims the lightning.',
    ideas: [
      'Capacitor Belt: after each lightning strike, the next 6 bullets each carry a full lightning jump.',
      'Ground Fault: a critical hit of the gun makes its target a lightning rod: the next strike starts there and loses no jump.',
      'Tracer Arc: the lightning always starts on the gun\'s main target and hits it 50% harder.',
      'Overcrank: the gun fires 30% faster while the Arc recharges; every strike resets it.',
      'Split Feed: when lightning kills its target, the jumps it had left are fired by the gun as free shots.',
      'Welded Barrels: lightning can crit, with the gun\'s crit chance.',
    ],
  }, [
    { name: 'Live Rounds',
      line: 'Its gun\'s hits jump: each bullet arcs to the nearest enemy for 40%. Both are Charged.',
      rule: 'Every direct hit of its gun (extra targets and pierced enemies included; bounces and fragments not) throws one arc to the nearest other enemy within its Arc\'s jump range (1.6 tiles, 3 with Leaping Arc) for 40% of that hit. The arc is secondary damage: it cannot crit, bounce or arc again and carries no on-hit abilities. At most 24 arcs a second per machine, and the cap of 48 hits per shot holds. The enemy hit and the enemy the arc lands on are both Charged for 2 s (shared Charged: the timer refreshes; lightning jumps reach a Charged enemy from 1.5x the jump range, at most 3.5 tiles). Static Charge arcs come on top: those are the Arc\'s, these are the gun\'s.',
      numbers: { arc_share: 0.4, charged: 2, max_per_s: 24 },
      impl: 'on-hit status + extra hit (free): hit hook on the Gun module: Charged on the enemy hit (the first design\'s part), then one ctx.query for the nearest other enemy within the jump range of the sibling Arc module, ctx.hurt with F_NOHOOK, Charged on it; a token bucket of 24 a second' },
    { name: 'Charge Feed',
      line: 'Each gun hit on a Charged enemy adds 4% to its next lightning strike, up to +120%.',
      rule: 'The machine keeps a charge store. Every hit of its gun on a Charged enemy adds +4% (bounces, fragments and Live Rounds arcs +2%), up to +120%. The next shot of its Arc deals that much more with every jump, then the store is empty. A fast gun fills it between two strikes; Thunderclap spends it in one giant one.',
      numbers: { per_hit: 0.04, per_secondary_hit: 0.02, max: 1.2 },
      impl: 'on-hit status (free): hit hook on the Gun module (enemy Charged) fills a store on the machine; preHit on the Arc module spends it (ctx.sibling)' },
    { name: 'Dynamo Barrel',
      line: 'Every 12th shot of its gun throws a free lightning chain from the enemy it hits.',
      rule: 'A counter on its gun (free shots count). On the 12th shot its Arc fires one free chain that starts on the enemy that shot hit, with the Arc\'s jumps and abilities, without touching the Arc\'s cooldown, at most 2 per second. A free chain deals the Arc\'s normal damage: Thunderclap\'s x4 does not apply to it (the same rule as for the later strikes of a Split Bolt tree), and it neither fills nor spends the Charge Feed store.',
      numbers: { every: 12, max_per_s: 2 },
      impl: 'cross-module trigger (new hook siblingShot): shot counter on the Gun module -> the Arc module fires a free chain at the Gun\'s target' },
  ]),

  // ================================================================ Gun + Cryo (shooter + snare)

  // ================================================================ Gun + Chem (shooter + plague)

  // ================================================================ Gun + Mortar (shooter + bombard)

  // ================================================================ Gun + Lance (shooter + marksman)

  // ================================================================ Arc + Cryo (storm + snare)
  // Rank 1 CHANGED from the first design (cold pulses Charge): that part is kept and the fusion is added: the
  // lightning itself now carries the cold. Ranks 2 and 3 are the first design's, unchanged: with rank 1 they
  // now also work outside the cold field, because a chain chills its own next targets.
  combo('storm', 'snare', {
    name: 'Aurora',
    line: 'Cold lightning: bolts chill what they strike, and the cold field carries the bolt on.',
    fantasy: 'Blue-white bolts leave a trail of enemies crawling under frost, the first one struck stands frozen, and inside the cold field one strike runs from enemy to enemy until the whole bend lights up. It is fun because each weapon makes the other\'s targets: the cold feeds the chain and the chain spreads the cold.',
    ideas: [
      'Thundersnow: every 4th cold pulse crackles: everything it touches takes 30% of a lightning strike.',
      'Ice Rod: a Frozen enemy struck by lightning forks the bolt: three jumps leave it instead of one.',
      'Black Frost: lightning that kills a Frozen enemy bursts it into shards that hit and Slow its neighbours.',
      'Cold Circuit: every Frozen enemy in range gives its lightning one more jump, up to 4.',
      'Ground Frost: the first enemy of every strike leaves a small patch of the cold field for 3 s.',
      'Polar Arc: bosses cannot freeze, so lightning on a Slowed boss strikes it a second time at 60%.',
    ],
  }, [
    { name: 'Rime Charge',
      line: 'Its lightning is cold: enemies it strikes are Slowed. Its cold pulses Charge enemies.',
      rule: 'Every enemy struck by its Arc (jumps included) is Slowed by its Cryo\'s current slow for 1.6 s, at any distance from the machine (shared Slowed: strongest wins, bosses take half). Every enemy slowed by a pulse of its Cryo is Charged for 2 s (shared Charged: lightning jumps reach a Charged enemy from 1.5x the jump range, at most 3.5 tiles), so chains hold together across its cold field.',
      numbers: { slow_share: 1, slow_time: 1.6, charged: 2 },
      impl: 'on-hit status (free): hit hook on the Cryo module: Charged (the first design\'s part); hit hook on the Arc module: Slowed with the slow value of the sibling Cryo module' },
    { name: 'Cold Snap',
      line: 'Its lightning freezes the first enemy it strikes if that enemy is Slowed.',
      rule: 'The first enemy struck by each shot of its Arc is Frozen if it is Slowed at that moment (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). Jumps do not freeze. A Frozen enemy counts as Slowed, so Static Charge and Shatter work on it. With Rime Charge a target outside the cold field is chilled by one strike and frozen by the next.',
      numbers: { freeze_time: 1.5 },
      impl: 'on-hit status (free): hit hook on the Arc module (first hit of a shot, enemy Slowed) -> freeze(e)' },
    { name: 'Superconductor',
      line: 'Lightning jumps to Slowed enemies for free: one bolt runs through the whole cold field.',
      rule: 'A jump of its Arc that lands on a Slowed or Frozen enemy does not use up one of its jumps and loses no damage. One shot hits at most 24 enemies this way (the 48 hit cap holds). Enemies that are not Slowed use up jumps as usual.',
      numbers: { max_hits: 24 },
      impl: 'inside fire code (small, storm.ts): new TowerStats fields freeJumpSlowed and maxHits read by the chain loop, set by the synergy\'s stats hook' },
  ]),

  // ================================================================ Arc + Chem (storm + plague)

  // ================================================================ Arc + Mortar (storm + bombard)

  // ================================================================ Arc + Lance (storm + marksman)

  // ================================================================ Cryo + Chem (snare + plague)
  // The first design's three nodes. Rank 1 was already a fusion in the owner's sense (pools that slow); only
  // its NUMBER changed: pools carry the Cryo's full slow instead of half (clouds stay at half). Ranks 2 and 3
  // are unchanged.
  combo('snare', 'plague', {
    name: 'Antifreeze',
    line: 'Cold pools: the poison slows, the cold pumps the poison, the pools freeze over.',
    fantasy: 'Every pool is a patch of the cold field, so the swarm wades through green slush at a crawl; each cold pulse squeezes another dose out of the poison, and every few seconds the pools flash white and everything in them stands still. It is fun because it turns the lane itself into the weapon: nothing walks over this machine\'s ground at its own speed.',
    ideas: [
      'Cold Burn: enemies that leave a pool keep its slow for as long as they stay Poisoned.',
      'Brine: every pool a cold pulse touches lasts 1 s longer, up to twice its life.',
      'Thaw Shock: an enemy that thaws while Poisoned takes 2 s of its poison at once.',
      'Sleet Mist: every cold pulse leaves the cold field hanging as a toxic mist for 2 s at 40% of the poison.',
      'Hard Winter: Poisoned enemies that die inside the cold field leave a small frozen puddle that poisons and slows.',
      'Cold Rot: while an enemy is Frozen its poison deals double.',
    ],
  }, [
    { name: 'Slush',
      line: 'Its pools are cold: enemies in them are Slowed as if they stood in its cold field.',
      rule: 'Enemies inside a pool of its Chem are Slowed by its Cryo\'s current slow value for as long as they stand in it (shared Slowed: strongest wins; bosses take half). Enemies inside one of its clouds (carrier clouds, Miasma) are Slowed by half that value. With Bog the stronger of the two slows counts.',
      numbers: { slow_share: 1, cloud_share: 0.5 },
      impl: 'zone and landing (free): zoneTick on the Chem module, Slowed with the slow value of the sibling Cryo module' },
    { name: 'Shock Dose',
      line: 'Each cold pulse makes Poisoned enemies in it take 1 s of their poison at once.',
      rule: 'Every Poisoned enemy hit by a pulse of its Cryo takes its poison per second x 1 s at once, through armour; the poison stays on. At most 2 such doses per second on one enemy. Thermal Shock pulses do it too.',
      numbers: { seconds: 1, max_per_s: 2 },
      impl: 'on-hit status (free): hit hook on the Cryo module (enemy Poisoned) -> poison burst, the way Catalyst does it' },
    { name: 'Black Ice',
      line: 'Every 6 s its pools flash-freeze everything standing in them.',
      rule: 'A 6 s timer. Then every pool and cloud of its Chem (Miasma and carrier clouds included) Freezes every enemy inside it (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). Bosses in them take the Cryo\'s full slow for 1.5 s instead. Frozen enemies keep taking the poison.',
      numbers: { every: 6, freeze_time: 1.5 },
      impl: 'counter or timer + zone (free): step timer, ctx.zone lookup of the Chem module\'s pools, freeze(e)' },
  ]),

  // ================================================================ Cryo + Mortar (snare + bombard)
  combo('snare', 'bombard', {
    name: 'Avalanche', favourite: true,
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
    ],
  }, [
    { name: 'Frost Shells',
      line: 'Its shells burst cold: blasts Slow what they hit, and every 3rd shell Freezes it.',
      rule: 'Every blast of its Mortar (bomblets included) Slows the enemies it hits by its Cryo\'s current slow for 1.6 s (shared Slowed: strongest wins, bosses take half). Every 3rd shot of the Mortar fires frost shells (a counter; free shots count; with Twin Salvo both shells of that shot). Each blast of a frost shell (Skip Shot, Aftershock and Carpet blasts included, bomblets not) Freezes the enemies it hits before it deals its damage (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). Bosses in a frost shell\'s blast take the Cryo\'s full slow instead of half.',
      numbers: { slow_share: 1, slow_time: 1.6, every: 3, freeze_time: 1.5 },
      impl: 'on-hit status + counter (free): shot counter on the Mortar module tags the shell; land hook on the Mortar module: Slowed with the slow value of the sibling Cryo module, freeze(e) for a tagged shell' },
    { name: 'Icebreaker',
      line: 'Its blasts hit Slowed enemies 40% harder and Frozen ones twice as hard.',
      rule: 'Blasts of its Mortar (bomblets included) deal +40% to Slowed enemies and x2 to Frozen ones (a Frozen enemy gets the x2 only). The enemies a frost shell freezes count as Frozen for that shell\'s own blast, so every 3rd shell freezes and breaks in one landing. It multiplies with Shatter and with Exposed.',
      numbers: { slowed_mul: 1.4, frozen_mul: 2 },
      impl: 'on-hit, conditioned on a status (free): preHit on the Mortar module (enemy Slowed or Frozen, or the landing shell is a frost shell and the enemy is not a boss)' },
    { name: 'Icefall',
      line: 'Frozen enemies its shells hit burst into ice: each one is a small blast of its own.',
      rule: 'Every Frozen enemy hit by a blast of its Mortar (not by a bomblet) bursts: every other enemy within 0.7 tiles of it takes 50% of that shell\'s damage as ice shards. At most 6 bursts per shell, and the cap of 48 hits per shot holds. Shards are secondary damage: they do not freeze, do not burst other enemies and carry no on-hit abilities or bonuses. A frost shell bursts the enemies it has just frozen. Bosses are never Frozen, so they never burst, but shards hurt them.',
      numbers: { burst_share: 0.5, burst_radius: 0.7, max_bursts: 6 },
      impl: 'extra hits in the blast (free): land hook on the Mortar module: for up to 6 Frozen enemies of the blast one ctx.query each and ctx.hurt with F_NOHOOK' },
  ]),

  // ================================================================ Cryo + Lance (snare + marksman)

  // ================================================================ Chem + Mortar (plague + bombard)
  // The first design's three nodes, UNCHANGED: rank 1 is already the owner's kind of fusion (the blast poisons
  // in an area), rank 2 a set-up and pay-off, rank 3 a chain reaction.
  combo('plague', 'bombard', {
    name: 'Blight Battery',
    line: 'Dirty shells: every blast poisons, pools go off under shellfire, the dead burst.',
    fantasy: 'Green-trailed shells land in its own pools and the pools go up in a flash of poison and fire; what dies there bursts and poisons the next rank. It is fun because the ground it has soaked is primed: every shell into a pool is a second, bigger explosion.',
    ideas: [
      'Slop Shell: every 4th shell carries a full pool and leaves it where it lands.',
      'Splash Back: a shell landing in a pool throws the pool outward: it is 30% wider from then on.',
      'Crater Sump: a pool that lands where a shell has just hit lasts twice as long.',
      'Fume Trail: shells leave a thin toxic cloud under their flight path for 2 s.',
      'Deep Dose: enemies standing in one of its pools take 50% more from its blasts.',
      'Second Helping: every enemy that bursts in a Toxic Cascade makes the next shell come 10% sooner.',
    ],
  }, [
    { name: 'Dirty Shells',
      line: 'Its shells splash chem: enemies they hit are Poisoned at 30% strength for 3 s.',
      rule: 'Every enemy hit by a blast of its Mortar (bomblets included) is Poisoned at 30% of its Chem\'s poison per second for 3 s (shared Poisoned: strongest wins, so its pools overwrite it).',
      numbers: { poison_share: 0.3, duration: 3 },
      impl: 'on-hit status (free): hit hook on the Mortar module, Poisoned with the poison value of the sibling Chem module' },
    { name: 'Flashpoint',
      line: 'A shell landing in one of its pools sets it off: 2 s of poison at once, then fire.',
      rule: 'When a shell of its Mortar (not a bomblet) lands inside a pool or cloud of its Chem, every enemy in that pool takes its poison per second x 2 s at once and is Burning at 40% of the blast per second for 2 s (shared Burning). The pool stays. At most once per pool every 1.5 s.',
      numbers: { seconds: 2, burn_share: 0.4, burn_time: 2, pool_gap: 1.5 },
      impl: 'zone and landing (free): land hook on the Mortar module, ctx.zone lookup of the Chem module\'s pools, poison burst, Burning' },
    { name: 'Toxic Cascade',
      line: 'Poisoned enemies killed by its shells burst, hurting and poisoning all around them.',
      rule: 'When its Mortar kills a Poisoned enemy, the enemy bursts: every enemy within 1 tile takes 10% of the victim\'s max health (at most 3x the Mortar\'s hit) and is Poisoned at the Chem\'s full strength for 4 s. Enemies killed by a burst burst too, at most 12 bursts per shell (death queue).',
      numbers: { radius: 1, max_hp_share: 0.1, poison_time: 4, max_bursts: 12 },
      impl: 'kill and death (free): kill hook on the Mortar module (victim Poisoned), death queue, Poisoned' },
  ]),

  // ================================================================ Chem + Lance (plague + marksman)

  // ================================================================ Mortar + Lance (bombard + marksman)
  // Rank 1 CHANGED from the first design (a mark: +25% from shells): the mark is kept and the fusion is added:
  // the lance shot itself bursts like a shell. Ranks 2 and 3 are the first design's, unchanged.
  combo('bombard', 'marksman', {
    name: 'Bracket',
    line: 'The lance ranges, the mortar follows: shots burst, shells fall along the line.',
    fantasy: 'The lance cracks once and its shot bursts on the first thing it hits; a breath later shells land all along the line it drew, from as far away as the lance can see. It is fun because the two slowest, heaviest weapons become one fire plan: point the lance at something and the whole battery agrees.',
    ideas: [
      'Fire for Effect: when the lance kills its target, the mortar fires 3 shells at that spot within one second.',
      'Flat Shell: every 4th shell is fired flat along the lance\'s last line and blasts at each of the first 3 enemies on it.',
      'Time on Target: every 10 s both hold fire for 1 s, then land a shot and a shell on the same enemy for triple damage.',
      'Walking Line: the mortar\'s shells land one after another along the lance\'s last line, 1 tile apart.',
      'Quick Correction: a shell that kills 3 or more enemies reloads the lance at once.',
      'Bunker Round: shells that land on an enemy the lance has just hit ignore its armour.',
    ],
  }, [
    { name: 'Ranging Shot',
      line: 'Its lance shots burst like shells. Enemies they hit take 25% more from its shells.',
      rule: 'Every shot of its Lance bursts on the first enemy it hits: a blast of its Mortar there, with the Mortar\'s blast radius, at 75% of a shell\'s damage, with the Mortar\'s on-hit abilities (no bomblets, and it counts for none of the Mortar\'s counters). With Trident or Starburst only the centre line bursts. Every enemy hit by its Lance is also ranged for 4 s: blasts of its Mortar (this burst and bomblets included) deal +25% to it. This is the machine\'s own mark, not Exposed, so it multiplies with Exposed.',
      numbers: { burst_damage: 0.75, damage_bonus: 0.25, duration: 4 },
      impl: 'on-hit status with one private mark (the first design\'s part) + landing (free): hit hook on the Lance module marks the enemy and, on the first hit of a shot, lands one secondary shell of the sibling Mortar module there (ctx.lob with its stats, no flight time, tagged like a bomblet); preHit on the Mortar module reads the mark' },
    { name: 'Fire Mission',
      line: 'Its mortar can fire as far as its lance can aim.',
      rule: 'The Mortar\'s range becomes the Lance\'s range whenever that is longer (5 tiles at grade I of the Lance, against 3 for the Mortar). Long Watch does not count: the limit is the Lance\'s own range. Artillery\'s minimum range still holds.',
      numbers: { range_from_lance: 1 },
      impl: 'stats (free): range of the Mortar module = max(own range, range of the sibling Lance module without Long Watch)' },
    { name: 'Line Barrage',
      line: 'Every 3rd lance shot calls a shell onto each of the first 4 enemies it hit.',
      rule: 'A counter on its Lance. After every 3rd shot, one shell of its Mortar lands on each of the first 4 enemies that shot hit, 0.5 s later, at 75% damage, with every on-hit ability of the Mortar. These shells do not count for the Mortar\'s own counters. If the shot hit fewer than 4 enemies, the spare shells land on the first one.',
      numbers: { every: 3, shells: 4, damage: 0.75, delay: 0.5 },
      impl: 'cross-module trigger (new hook siblingShot, or shot + ctx.lob with the stats of the sibling Mortar module): shot counter on the Lance module -> Mortar shells on its targets' },
  ]),
];

export const PAIRS_WEAPONS: readonly PairDef[] = COMBOS.map((c) => c.pair);

export const SYNERGIES_WEAPONS: readonly SynergyDef[] = COMBOS.flatMap((c) => c.nodes);
