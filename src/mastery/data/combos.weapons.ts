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
// One more, taken from the first design's Dynamo Barrel: a shell, strike or shot that a weapon fires on its
// partner's clock deals that weapon's NORMAL damage. Abilities that trade fire rate for damage or size (Heavy
// Payload, Thunderclap, Arc Welder, Heavy Slug, Deluge) do not multiply it, or the pair would be the way to
// get them without their price.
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
      'Rod Round: a critical hit of the gun makes its target a lightning rod: the next strike starts there and loses no jump.',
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
      rule: 'The machine keeps a charge store. Every hit of its gun on a Charged enemy adds +4% (bounces and fragments +2%), up to +120%. The next shot of its Arc deals that much more with every jump, then the store is empty. A fast gun fills it between two strikes; Thunderclap spends it in one giant one.',
      numbers: { per_hit: 0.04, per_secondary_hit: 0.02, max: 1.2 },
      impl: 'on-hit status (free): hit hook on the Gun module (enemy Charged) fills a store on the machine; preHit on the Arc module spends it (ctx.sibling)' },
    { name: 'Dynamo Barrel',
      line: 'Every 12th shot of its gun throws a free lightning chain from the enemy it hits.',
      rule: 'A counter on its gun (free shots count). On the 12th shot its Arc fires one free chain that starts on the enemy that shot hit, with the Arc\'s jumps and abilities, without touching the Arc\'s cooldown, at most 2 per second. A free chain deals the Arc\'s normal damage: Thunderclap\'s x4 does not apply to it (the same rule as for the later strikes of a Fork tree), and it neither fills nor spends the Charge Feed store.',
      numbers: { every: 12, max_per_s: 2 },
      impl: 'cross-module trigger (new hook siblingShot): shot counter on the Gun module -> the Arc module fires a free chain at the Gun\'s target' },
  ]),

  // ================================================================ Gun + Cryo (shooter + snare)
  combo('shooter', 'snare', {
    name: 'Rimefire',
    line: 'Ice in the belt: the gun freezes what it shoots, breaks it, and the frost spreads.',
    fantasy: 'Every few rounds a white tracer turns its target into a statue in a puff of frost, the gun chews through the statue at double strength, and the freeze creeps outward to whatever stood next to it. It is fun because the gun finally gets to stop something: pick a target, freeze it, break it, and watch the ice walk through the pack.',
    ideas: [
      'Sleet: every cold pulse rakes its field: each enemy in it takes 60% of a gun hit.',
      'Stopping Power: every hit on the gun\'s main target slows it 4 points more, up to the 85% cap.',
      'Cold Barrels: each cold pulse cools the gun: its next 2 shots cost no time.',
      'Icicles: bullets pass through Slowed enemies and hit the next enemy behind them.',
      'Snow Blind: an enemy that thaws is Exposed +25% for 2 s.',
      'Hard Frost: with a boss in range ice rounds come every 3rd shot, and the boss takes the Cryo\'s full slow.',
    ],
  }, [
    { name: 'Ice Rounds',
      line: 'Every 6th shot of its gun is an ice round: it Freezes its target and chills around it.',
      rule: 'A counter on its gun (free shots count). Every 6th shot fires ice rounds: every enemy that shot hits directly (extra targets and pierced enemies included; bounces and fragments not) is Frozen (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap), and every enemy within 0.8 tiles of it is Slowed by its Cryo\'s current slow for 1.6 s (shared Slowed: strongest wins, bosses take half). A boss hit by an ice round is Slowed the same way. With Barrage every 24th shot is both: an ice round at every enemy in range.',
      numbers: { every: 6, chill_radius: 0.8, slow_time: 1.6, freeze_time: 1.5 },
      impl: 'counter + on-hit status (free): shot counter on the Gun module; hit hook on the Gun module: freeze(e) and one ctx.query for the ring of Slowed, with the slow value of the sibling Cryo module' },
    { name: 'Glass Targets',
      line: 'Its gun hits Frozen enemies twice as hard; killing one loads an ice round at once.',
      rule: 'Direct hits of its gun deal x2 to Frozen enemies and +30% to Slowed ones (a Frozen enemy gets the x2 only). When its gun kills a Frozen enemy, its next shot fires ice rounds whatever the counter says, at most once a second. It multiplies with Shatter and with Exposed.',
      numbers: { frozen_mul: 2, slowed_mul: 1.3, reload_gap: 1 },
      impl: 'on-hit, conditioned on a status + kill (free): preHit and kill hooks on the Gun module' },
    { name: 'Creeping Frost',
      line: 'Its gun\'s hits on a Frozen enemy pass the freeze on to the nearest enemy that is not.',
      rule: 'Every direct hit of its gun on a Frozen enemy Freezes the nearest enemy within 1.2 tiles that is not Frozen and can be (shared Frozen rules; never bosses), at most 6 times a second per machine. The gun does not have to aim at the new one: the ice walks outward from whatever it keeps shooting, and everything it reaches is a Glass Target.',
      numbers: { reach: 1.2, max_per_s: 6 },
      impl: 'on-hit status (free): hit hook on the Gun module (enemy Frozen): one ctx.query, freeze(e) on the nearest enemy that passes the freeze gate; a token bucket of 6 a second' },
  ]),

  // ================================================================ Gun + Chem (shooter + plague)
  combo('shooter', 'plague', {
    name: 'Fever Gun',
    line: 'Dosed rounds: every bullet adds poison, kills spill it, a sick swarm speeds the gun.',
    fantasy: 'Green tracers stitch the swarm and every enemy they touch walks on dripping; where one drops, a puddle spreads, and the more of the crowd is sick, the faster the barrels spin. It is fun because the gun stops caring whether its target dies now: everything it has touched is already dying, and it only gets faster.',
    ideas: [
      'Overflow: once an enemy\'s dose is full, every further hit squirts full poison onto 2 enemies next to it.',
      'Gas Round: every 10th shot bursts into a toxic cloud that follows its target for 4 s.',
      'Pressure Feed: every 20th shot, the Chem throws a pool at whatever the gun is shooting, however far.',
      'Corrosive Tips: bullets ignore the armour of Poisoned enemies and crit them 20% more often.',
      'Bad Batch: a critical hit on a Poisoned enemy makes it take 1 s of its poison at once.',
      'Stirring Fire: every hit on an enemy standing in a pool makes that pool last 0.2 s longer.',
    ],
  }, [
    { name: 'Dosed Rounds',
      line: 'Its gun fires dosed rounds: each hit adds 20% of its Chem\'s poison, up to full strength.',
      rule: 'Every direct hit of its gun (extra targets and pierced enemies included; bounces and fragments not) Poisons the enemy with its Chem\'s poison: the first hit at 20% of the poison per second its pools deal, every further hit while the enemy is still Poisoned 20% more, up to 100%. The poison lasts 3 s after the last hit (or the Chem\'s own linger if that is longer). It is the Chem\'s poison in every way (shared Poisoned: strongest wins), so the Chem\'s abilities ride on it: Acid Bath strips armour, Build-up grows it, Wither shrinks the enemy.',
      numbers: { dose: 0.2, max: 1, duration: 3 },
      impl: 'on-hit status (free): hit hook on the Gun module: Poisoned with the poison value of the sibling Chem module; the dose is read from the enemy\'s own poison value, no new field' },
    { name: 'Spill',
      line: 'Poisoned enemies its gun kills spill: a small pool of its Chem is left where they fell.',
      rule: 'When its gun kills a Poisoned enemy, a pool of its Chem is left where it died: 60% of the radius of the Chem\'s pools without Deluge, 2 s, full poison, with every other pool ability of the Chem. At most 2 spills a second and 5 spill pools at a time per machine (the oldest is replaced); they are kept in a list of their own, outside the board\'s pool cap.',
      numbers: { radius: 0.6, life: 2, max_per_s: 2, max_pools: 5 },
      impl: 'kill and death + zone (free): kill hook on the Gun module (victim Poisoned), death queue, ctx.zone with the stats of the sibling Chem module' },
    { name: 'Feeding Frenzy',
      line: 'Its gun fires 3% faster for every Poisoned enemy in its range, up to 90% faster.',
      rule: 'Four times a second the machine counts the Poisoned enemies within its gun\'s range (any poison counts). Its gun fires +3% faster for each, up to +90% at 30 enemies; a Poisoned boss counts as 10. The bonus multiplies with Wind-Up and stays inside the usual cap on boosted fire rate. Every faster shot is another dose, so the frenzy feeds itself up to its cap.',
      numbers: { per_enemy: 0.03, max: 0.9, boss_counts: 10 },
      impl: 'stats, dynamic (free): step hook on the Gun module at 4 Hz: ctx.inRange and a count, written to its dynRate' },
  ]),

  // ================================================================ Gun + Mortar (shooter + bombard)
  combo('shooter', 'bombard', {
    name: 'Drumfire', favourite: true,
    line: 'A gun that fires shells and shells that fire bullets: one long roll of explosions.',
    fantasy: 'Every fifth round out of the gun is a grenade, so its stream walks a line of small blasts through the swarm, and every shell the mortar drops bursts into a spray of the gun\'s own bullets. It is fun because it is the loudest machine on the board: nothing it fires is only a bullet or only a shell, and every twelve seconds it stops pretending and everything is a grenade.',
    ideas: [
      'Airburst: shells burst above the swarm: the blast is 30% wider and its canister hits always crit.',
      'Walking Fire: the mortar aims where the gun is shooting, and a shell that lands on the gun\'s target hits it for double.',
      'Beehive: every 4th shell fires one gun shot at every enemy within 2 tiles of where it lands.',
      'Hot Brass: every enemy a grenade kills makes the next grenade come one shot sooner.',
      'Shell Shock: enemies hit by a blast are dazed for 1 s: the gun crits them 30% more often.',
      'Drum Magazine: the mortar borrows half of the gun\'s fire-rate bonuses.',
    ],
  }, [
    { name: 'Grenade Belt',
      line: 'Every 5th shot of its gun is a grenade: a small shell of its Mortar bursts on the target.',
      rule: 'A counter on its gun (free shots count). Every 5th shot also lands a grenade on its main target: a small shell of its Mortar with 60% of a shell\'s damage and 60% of its blast radius, with the Mortar\'s on-hit abilities (no bomblets, and it counts for none of the Mortar\'s counters). At most 4 grenades a second per machine. A grenade deals the Mortar\'s normal damage: Heavy Payload\'s x1.8 does not apply to it (its bigger blast does). The Mortar\'s grade, blast size and on-hit abilities make every grenade better; the gun\'s fire rate makes them come faster.',
      numbers: { every: 5, damage: 0.6, radius: 0.6, max_per_s: 4 },
      impl: 'counter + landing (free): shot counter on the Gun module, ctx.lob with the stats of the sibling Mortar module (a secondary shell, no flight time, tagged like a bomblet)' },
    { name: 'Canister Shells',
      line: 'Its shells are packed with bullets: every enemy in a blast also takes a hit of its gun.',
      rule: 'Every enemy hit by a blast of its Mortar (grenades included, bomblets not) also takes one hit of its gun at 60% damage, at most 12 per blast. It is a gun hit in every way but one: it can crit and carries the gun\'s on-hit abilities (Shred cracks, Pinning Fire slows, Firestorm burns, Ricochet bounces), but it is not a shot, so it moves no counter, no Wind-Up and no Grenade Belt. The cap of 48 hits holds for each blast.',
      numbers: { damage: 0.6, max_hits: 12 },
      impl: 'extra hits in the blast (free): land hook on the Mortar module, ctx.hurt with the sibling Gun module as the source (its preHit and hit hooks run; its shot hooks do not)' },
    { name: 'Mad Minute',
      line: 'Every 12 s, for 3 s: each shot of its gun is a grenade and its Mortar fires twice as fast.',
      rule: 'A 12 s timer that only runs while enemies are on the board. Then, for 3 s, every shot of its gun lands a grenade (the limit of 4 grenades a second rises to 10) and its Mortar fires x2 as fast (inside the usual cap on boosted fire rate). The Mortar\'s counters run on, so Carpets and Big Ones come sooner, and every blast still throws its canister hits.',
      numbers: { every: 12, duration: 3, rate_mul: 2, max_per_s: 10 },
      impl: 'counter or timer + stats (free): step timer on the Gun module, which also switches its Grenade Belt counter to every shot; a step hook on the Mortar module reads the timer (ctx.sibling) and sets its own dynRate' },
  ]),

  // ================================================================ Gun + Lance (shooter + marksman)
  combo('shooter', 'marksman', {
    name: 'Enfilade',
    line: 'The lance draws a line and the gun pours down it; the gun\'s crits reload the lance.',
    fantasy: 'A beam cracks across the lane and for a second the gun\'s tracers follow it, every round going through everything on that line; then the lance fires again, sooner than it should, and now and then it does not stop firing at all. It is fun because it makes a firing lane: put it at the end of a straight and the whole straight is inside one stream.',
    ideas: [
      'Needle Belt: every 4th shot of the gun is a needle: 40% of a lance shot through everything on its line.',
      'Long Sight: the gun shoots as far as the lance can aim.',
      'Pinned Target: the lance aims at the gun\'s main target and hits it 10% harder for every bullet it took since the last lance shot.',
      'Open Lane: every kill inside the slipstream holds it open 0.2 s longer, up to 3 s.',
      'Finishing Burst: enemies the lance leaves under 15% health are finished by the gun at once (never bosses).',
      'Through and Through: slipstream rounds that reach the end of the line fly back along it at half damage.',
    ],
  }, [
    { name: 'Slipstream',
      line: 'For 1 s after its lance fires, the gun\'s shots also fly down the beam, through everything.',
      rule: 'Each shot of its Lance opens a slipstream along that beam for 1 s. While it is open, every shot of its gun also sends one round down the beam: every enemy on that line, to the end of the beam, takes 60% of a gun hit (it can crit and carries the gun\'s on-hit abilities; crowd falloff past 8 enemies per lane crossing; the cap of 48 hits per shot holds). The gun still fires at its own target as well. With Trident or Starburst the slipstream follows the centre line only. A new lance shot moves it to the new beam.',
      numbers: { duration: 1, damage: 0.6 },
      impl: 'extra hits through existing hooks (free): shot hook on the Lance module stores the beam (two points and a time) in its own state; shot hook on the Gun module reads it (ctx.sibling) and runs one ctx.line with ctx.hurt per enemy' },
    { name: 'Hot Reload',
      line: 'Every critical hit of its gun cuts 0.2 s off its lance\'s reload: up to twice as fast.',
      rule: 'Each critical hit of its gun (slipstream rounds included) takes 0.2 s off the time until its Lance fires again. At most 5 crits a second count, so the Lance fires at most twice as fast as it would alone. A faster Lance opens more slipstreams, and more rounds down the line are more crits.',
      numbers: { per_crit: 0.2, max_per_s: 5 },
      impl: 'on-hit (free): hit hook on the Gun module (crit) lowers the cooldown of the sibling Lance module; a token bucket of 5 a second' },
    { name: 'Belt-Fed Lance',
      line: 'Every 5th lance shot goes full auto: 1 s of lance shots at the gun\'s fire rate, 40% each.',
      rule: 'A counter on its Lance. After every 5th shot the Lance fires on for 1 s at the fire rate of its gun (6 shots in that second for a gun without tiers, at most 12), each of these shots at 40% damage along a freshly aimed line, with every ability of the Lance; Heavy Slug\'s x2.2 does not apply to burst shots. Burst shots do not count toward the next burst. The slipstream stays open on the newest line for the whole burst.',
      numbers: { every: 5, duration: 1, damage: 0.4, max_shots: 12 },
      impl: 'counter or timer (free): shot counter and step hook on the Lance module: ctx.freeShot at the rate of the sibling Gun module, its own dynDmg at 0.4 for that second' },
  ]),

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
      rule: 'The first enemy struck by each shot of its Arc is Frozen if it is Slowed at that moment (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). Jumps do not freeze. A Frozen enemy counts as Slowed, so Static Charge and Shatter work on it.',
      numbers: { freeze_time: 1.5 },
      impl: 'on-hit status (free): hit hook on the Arc module (first hit of a shot, enemy Slowed) -> freeze(e)' },
    { name: 'Superconductor',
      line: 'Lightning jumps to Slowed enemies for free: one bolt runs through the whole cold field.',
      rule: 'A jump of its Arc that lands on a Slowed or Frozen enemy does not use up one of its jumps and loses no damage. One shot hits at most 24 enemies this way (the 48 hit cap holds). Enemies that are not Slowed use up jumps as usual.',
      numbers: { max_hits: 24 },
      impl: 'inside fire code (small, storm.ts): new TowerStats fields freeJumpSlowed and maxHits read by the chain loop, set by the synergy\'s stats hook' },
  ]),

  // ================================================================ Arc + Chem (storm + plague)
  combo('storm', 'plague', {
    name: 'Acid Storm', favourite: true,
    line: 'Live pools: lightning runs through its poison, boils it into clouds, the clouds strike.',
    fantasy: 'A bolt touches one enemy in a pool and the whole pool flashes; the pool boils up into a wide green cloud, and the cloud starts throwing lightning of its own. It is fun because its ground fights back: every pool is a trap wired to the Arc, and with carriers the storm clouds walk down the lane inside the swarm.',
    ideas: [
      'Fuse Wire: a Poisoned enemy killed by lightning passes the bolt on: one free jump at full damage from where it died.',
      'Galvanic Etch: lightning strips 40% of the armour of Poisoned enemies for 3 s.',
      'Vapour Trail: every lightning jump leaves a thin strip of poison under its path for 2 s.',
      'Sour Rain: every 8 s a bolt from the sky hits the fullest pool and bursts 2 s of its poison at once.',
      'Grounded: lightning deals 5% more for every Poisoned enemy in range, up to double.',
      'Ion Bloom: every enemy that dies inside a live pool makes that pool 5% wider.',
    ],
  }, [
    { name: 'Live Pools',
      line: 'Its pools conduct: lightning that strikes one enemy in a pool strikes everyone in it.',
      rule: 'Enemies standing in a pool or cloud of its Chem are Charged (shared Charged: lightning jumps reach them from 1.5x the jump range, at most 3.5 tiles), so bolts are drawn to the pools. When a strike or a jump of its Arc hits an enemy standing in one, every other enemy in that pool or cloud takes 50% of that hit, once per pool per shot. The pool\'s share is secondary damage (no on-hit abilities, no further jumps) and counts toward the 48 hits of the shot.',
      numbers: { pool_share: 0.5, charged: 0.5 },
      impl: 'zone and landing (free): zoneTick on the Chem module sets Charged; hit hook on the Arc module: the pool the enemy was last ticked by (already remembered for Corpse Bloom), one ctx.query of that pool, ctx.hurt with F_NOHOOK' },
    { name: 'Boil-Off',
      line: 'Lightning that strikes a pool boils it into a cloud: 60% wider, lasting 3 s more.',
      rule: 'The first time its Arc strikes an enemy in one of its Chem\'s pools, that pool boils off into a cloud: its radius grows by 60% (to at most 2.5 tiles) and it lasts at least 3 s from that moment. Once per pool. The cloud keeps everything the pool had: its poison, the Chem\'s pool abilities and Live Pools. Carrier clouds and Miasma do not boil.',
      numbers: { radius_mul: 1.6, life: 3, max_radius: 2.5 },
      impl: 'zone and landing (free): hit hook on the Arc module changes the zone (r, until) once; one flag on the zone' },
    { name: 'Storm Cells',
      line: 'Its pools and clouds throw lightning of their own: each strikes once a second at 60%.',
      rule: 'Once a second every pool and cloud of its Chem (carrier clouds and Miasma included) strikes the enemy with the most health inside it for 60% of its Arc\'s normal damage (Thunderclap\'s x4 and Arc Welder\'s x0.8 do not apply), and that strike jumps once to the nearest other enemy within the Arc\'s jump range. At most 8 such strikes a second per machine. They are the Arc\'s damage but secondary: no on-hit abilities, and they do not set off Live Pools.',
      numbers: { per_s: 1, damage: 0.6, jumps: 1, max_per_s: 8 },
      impl: 'zone and landing (free): zoneTick on the Chem module (every 4th tick), ctx.hurt with the damage of the sibling Arc module and F_NOHOOK, one ctx.query for the jump' },
  ]),

  // ================================================================ Arc + Mortar (storm + bombard)
  combo('storm', 'bombard', {
    name: 'Rolling Thunder',
    line: 'Thunder shells: blasts throw lightning, lightning calls shells, shells plant storms.',
    fantasy: 'A shell lands and violet arcs leap out of the blast to everything around it; the Arc strikes and a breath later a shell follows the flash; every fourth shell stays where it fell as a small storm. It is fun because of the rhythm: flash, boom, flash, and the swarm is never out of one or the other.',
    ideas: [
      'Charged Shell: every lightning jump adds 8% to the next shell\'s damage, up to +80%.',
      'Sky Battery: every 6th shell is thrown into the clouds and comes back as a bolt on the biggest crowd on the board.',
      'Flash Bang: enemies hit by a blast and a bolt within one second are Exposed +20% for 2 s.',
      'Grounding Stake: every shell leaves a stake for 4 s; lightning that strikes near it also strikes everything on the crater.',
      'Arc Fuse: a shell that lands on a Charged enemy has a 40% wider blast.',
      'Thunder Run: every 5th strike of the Arc walks small blasts along its chain, one on each enemy it struck.',
    ],
  }, [
    { name: 'Thunder Shells',
      line: 'Its shells burst with lightning: arcs leap from each blast to enemies outside it.',
      rule: 'Every enemy hit by a blast of its Mortar (bomblets included) is Charged for 2 s (shared Charged). Each blast that is not a bomblet also throws arcs to the nearest enemies outside it, within its Arc\'s jump range of the blast\'s edge: one arc for every jump its Arc has (2 at grade II, 7 at grade VI; Thunderclap adds its 3), at most 8, each for 50% of its Arc\'s normal damage (Thunderclap\'s x4 and Arc Welder\'s x0.8 do not apply). The arcs are the Arc\'s damage but secondary: they do not jump on and carry no on-hit abilities. They count toward the 48 hits of the shot.',
      numbers: { arc_damage: 0.5, max_arcs: 8, charged: 2 },
      impl: 'on-hit status + extra hits (free): land hook on the Mortar module: Charged on the hits; one ctx.query of the ring round the blast, ctx.hurt with the damage and the jump count of the sibling Arc module and F_NOHOOK' },
    { name: 'Afterclap',
      line: 'After each lightning strike, a small shell of its Mortar lands on the enemy struck first.',
      rule: 'Half a second after a shot of its Arc, one shell of its Mortar lands on the first enemy that shot struck (on the spot where it stood if it has died): 60% of a shell\'s damage, the full blast radius, with the Mortar\'s on-hit abilities (no bomblets, and it counts for none of the Mortar\'s counters). At most one every 1.5 s. It deals the Mortar\'s normal damage: Heavy Payload\'s x1.8 does not apply to it (its bigger blast does). Its blast throws Thunder Shells arcs like any other; those arcs are not shots of the Arc, so they call no shell.',
      numbers: { damage: 0.6, delay: 0.5, min_gap: 1.5 },
      impl: 'counter or timer + landing (free): shot hook on the Arc module, ctx.lob with the stats of the sibling Mortar module (a secondary shell with 0.5 s of flight, tagged like a bomblet)' },
    { name: 'Storm Seed',
      line: 'Every 4th shell plants a storm where it lands: 3 s of lightning, 4 strikes a second.',
      rule: 'A counter on its Mortar (free shots count). The 4th shell leaves a storm at its landing point for 3 s: a knot of arcs on the ground. Four times a second it strikes the nearest enemy within 1.2 tiles for 60% of its Arc\'s normal damage (Thunderclap\'s x4 and Arc Welder\'s x0.8 do not apply), and that strike jumps once to the nearest other enemy within the Arc\'s jump range. At most 2 storms at a time per machine. The strikes are the Arc\'s damage but secondary (no on-hit abilities). With Skyfall the far shell can plant its storm anywhere on the board.',
      numbers: { every: 4, duration: 3, strikes_per_s: 4, damage: 0.6, radius: 1.2, max_storms: 2 },
      impl: 'counter + zone (free): shot counter on the Mortar module, its land hook adds a ctx.zone (kind strike); the zone\'s tick hurts with the damage of the sibling Arc module and F_NOHOOK, two ctx.query per strike' },
  ]),

  // ================================================================ Arc + Lance (storm + marksman)
  combo('storm', 'marksman', {
    name: 'Storm Rail', favourite: true,
    line: 'A live rail: the beam throws arcs off everything it pierces, then bends and flies on.',
    fantasy: 'The lance\'s beam goes through the line with lightning whiskering off every enemy on it, and at the end it does not stop: it turns toward the next enemy and flies on, a straight-edged lightning bolt across the board. It is fun because it draws the biggest shape in the game, and the Arc follows it out to wherever the lance has just been.',
    ideas: [
      'Thunder Tip: where the beam ends, a full lightning chain leaps on from the last enemy it hit.',
      'Bolt Lance: every 4th strike of the Arc is fired as a straight bolt through everything, out to the lance\'s range.',
      'Tripwire: the beam stays on the lane as a live wire for 2 s and shocks whatever crosses it.',
      'Strung Wire: enemies pierced by one shot are wired together for 2 s: lightning that strikes one strikes them all at 50%.',
      'Induction Rail: each lance shot makes the next 2 strikes of the Arc jump twice more, at full damage.',
      'Arc Flash: every enemy the lance kills starts a free lightning chain where it died, up to 4 a shot.',
    ],
  }, [
    { name: 'Live Rail',
      line: 'Its lance shot is live: every enemy it pierces throws an arc to an enemy off the line.',
      rule: 'Each of the first 8 enemies hit by a shot of its Lance throws one arc to the nearest enemy within its Arc\'s jump range that this shot has not hit, for 40% of its Arc\'s normal damage (Thunderclap\'s x4 and Arc Welder\'s x0.8 do not apply). The arcs are the Arc\'s damage but secondary: they do not jump on and carry no on-hit abilities; they count toward the 48 hits of the shot. Every enemy the shot pierces and every enemy an arc lands on is Charged for 3 s (shared Charged).',
      numbers: { arc_damage: 0.4, max_arcs: 8, charged: 3 },
      impl: 'on-hit status + extra hits (free): hit hook on the Lance module: Charged, one ctx.query, ctx.hurt with the damage of the sibling Arc module and F_NOHOOK' },
    { name: 'Far Strike',
      line: 'Its lightning can start on any enemy its lance hit in the last 3 s, however far away.',
      rule: 'The Lance remembers the first 6 enemies of its last shot for 3 s. Its Arc may start a strike on any of them that is still alive, at any distance, as if it stood in the Arc\'s range: the Arc\'s targeting mode picks among them and the enemies really in range, and the chain runs on from there with all the Arc\'s abilities. So the Arc reaches wherever the Lance has just hit, it is never idle while the Lance has targets, and with Long Watch the lightning follows the lance anywhere on the map.',
      numbers: { memory: 3, remembered: 6 },
      impl: 'inside fire code (small, storm.ts): the Arc\'s target pick also looks at up to 6 remembered enemies (the chain can start on a given enemy, the same entry Dynamo Barrel needs); the 6 ids live in the Lance module\'s own state, written by its shot hook' },
    { name: 'Crooked Lance',
      line: 'Its lance shot bends like lightning: at the end of its line it turns and flies on.',
      rule: 'When a shot of its Lance has hit at least one enemy, the beam turns at the last enemy it hit toward the nearest enemy within 3 tiles that the shot has not hit, and flies on from there for 3 tiles at 80% damage, piercing as before, with the Lance\'s on-hit abilities and Live Rail arcs. It turns once for every 3 jumps its Arc has (twice for a bare Arc at grade VI, three times with Thunderclap), at most 3 times, each turn at 80% of the one before. Each enemy is hit once per shot; the Lance\'s limit of 10 line segments per shot and the cap of 48 hits hold. With Trident or Starburst only the centre line bends.',
      numbers: { jumps_per_turn: 3, max_turns: 3, turn_reach: 3, segment_length: 3, falloff: 0.8 },
      impl: 'extra hits through existing hooks (free): shot hook on the Lance module: per turn one ctx.query and one ctx.line, applied as lance hits with a damage factor (the shot mark is kept, so nothing is hit twice); the turn count reads the jumps of the sibling Arc module' },
  ]),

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
      'Field Shell: the Cryo pulses once where each shell lands, with every pulse ability it owns.',
      'Cold Crater: every frost shell leaves a patch of the cold field where it landed for 4 s.',
      'Glacier Shell: every 6th shell has a double blast, freezes all in it and stays as a cold field for 5 s.',
      'Snowplough: frost shells shove what they freeze back up the lane, so the knot thaws farther from the gate.',
      'Snowball: every enemy its shells freeze adds 5% to the next shell, up to double.',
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
  combo('snare', 'marksman', {
    name: 'Cold Front',
    line: 'A cold slug: the shot freezes its target, frosts the line, and leaves a gate of ice.',
    fantasy: 'The lance picks the biggest thing on the lane and stops it dead from five tiles away, everything behind it on the line left crawling; the beam stays on the road as a white stripe, and every fourth shot the stripe becomes a gate that freezes whatever walks into it. It is fun because it reaches: this is the cold as a sniper, drawing lines across the lane that the swarm has to cross.',
    ideas: [
      'Cold Trail: a slug that kills its frozen target carries the freeze to the next enemy on the line.',
      'Deep Bore: the lance takes 8% of a Frozen enemy\'s health (at most 3x its hit) and thaws it.',
      'Ice Lens: a shot aimed at a Slowed enemy is 50% wider.',
      'Winter Sights: the lance aims at the fastest enemy in range, and its slow lasts three times as long on it.',
      'Glacier Slug: every 5th shot Freezes everything it pierces inside its cold field.',
      'Pressure Ridge: enemies frozen on a frost line take ten cold pulses of damage at once when they thaw.',
    ],
  }, [
    { name: 'Cold Bore',
      line: 'Its lance fires a cold slug: it Freezes the first enemy it hits and Slows the rest.',
      rule: 'Every shot of its Lance Freezes the first enemy it hits (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap) and Slows every other enemy it hits by its Cryo\'s current slow for 2 s, at any distance (shared Slowed: strongest wins, bosses take half). A boss hit first is Slowed like the rest. With Trident or Starburst only the centre line freezes; every line slows.',
      numbers: { slow_share: 1, slow_time: 2, freeze_time: 1.5 },
      impl: 'on-hit status (free): hit hook on the Lance module: freeze(e) on the first hit of a shot, Slowed with the slow value of the sibling Cryo module on the others' },
    { name: 'Frost Line',
      line: 'Its shots leave a frost line on the lane for 3 s: enemies crossing it are Slowed.',
      rule: 'The lane part of the centre beam of each shot of its Lance stays as a frost line for 3 s, 0.5 tiles wide. Enemies on it are Slowed by its Cryo\'s current slow for as long as they stand on it and 1 s after (shared Slowed: strongest wins, bosses take half), and take its Cryo\'s pulse damage 4 times a second. At most 3 frost lines per machine. They share the list of Afterglow scars (24 on the board); with Afterglow owned one line both burns and slows.',
      numbers: { duration: 3, width: 0.5, linger: 1, max_lines: 3 },
      impl: 'zone and landing (free): shot hook on the Lance module adds a line zone (the Afterglow scar list); its tick sets Slowed with the slow value of the sibling Cryo module and hurts with that module\'s pulse damage' },
    { name: 'Frost Gate',
      line: 'Every 4th lance shot leaves a gate of ice: for 3 s it Freezes each enemy that reaches it.',
      rule: 'A counter on its Lance. The frost line of every 4th shot is a frost gate: for 3 s, every enemy that touches it is Frozen where it stands (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). A gate lasts no longer than one freeze and its immunity, so no enemy is frozen twice by the same gate. Bosses on it take the Cryo\'s full slow instead. One gate at a time per machine.',
      numbers: { every: 4, duration: 3, freeze_time: 1.5 },
      impl: 'counter + zone (free): shot counter on the Lance module; the line zone\'s tick calls freeze(e)' },
  ]),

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
  combo('plague', 'marksman', {
    name: 'Lancet',
    line: 'A poisoned lance: the shot infects its whole line and plants a pool at the far end.',
    fantasy: 'One thin shot goes through the column and everything it touched turns green, with a pool spreading under the first enemy it hit, five tiles from the machine; every third shot leaves a row of sick enemies walking on inside their own clouds. It is fun because it poisons by appointment: the lance chooses who, however far away, and the Chem does the rest.',
    ideas: [
      'Acid Trail: the beam leaves a strip of poison on the lane for 3 s at 1.5x strength.',
      'Lethal Dose: Poisoned enemies under 20% health die at once when the lance hits them (never bosses).',
      'Festering Wound: a Poisoned enemy takes 30% of the lance\'s hit again every second for 4 s.',
      'Geyser: a shot that passes through one of its pools makes it erupt: 3 s of poison at once to all in it.',
      'Sickest First: the lance aims along the line with the most Poisoned enemies and gains 10% for each one it pierces.',
      'Drip Feed: the Chem throws its pools as far as the lance can aim.',
    ],
  }, [
    { name: 'Venom Slug',
      line: 'Everything its lance pierces is Poisoned at its Chem\'s full strength for 4 s.',
      rule: 'Every enemy hit by its Lance is Poisoned with the poison per second its Chem\'s pools deal, for 4 s, at any distance (Long Rot does not lengthen it). It is the Chem\'s poison in every way (shared Poisoned: strongest wins), so the Chem\'s abilities ride on it: Acid Bath has stripped the armour before the next shot, Build-up grows it, Wither shrinks the enemy. With Catalyst the next shot sets it off.',
      numbers: { poison_share: 1, duration: 4 },
      impl: 'on-hit status (free): hit hook on the Lance module, Poisoned with the poison value of the sibling Chem module' },
    { name: 'Vial Round',
      line: 'Its lance shot breaks a vial on the first enemy it hits: a pool of its Chem lands there.',
      rule: 'Every shot of its Lance lands one pool of its Chem under the first enemy it hits, however far away. The vial\'s pool has the size and life of the Chem\'s pools without Deluge; its poison and every other pool ability of the Chem apply. It is a normal pool: it counts toward the board\'s 32, and the Chem\'s oldest pool is recycled first. The Chem keeps throwing its own. With Long Watch the pool lands anywhere on the map.',
      numbers: { pools_per_shot: 1 },
      impl: 'zone and landing (free): hit hook on the Lance module (first hit of a shot) lands a pool of the sibling Chem module there (ctx.lob with its stats, no flight time)' },
    { name: 'Outbreak Shot',
      line: 'Every 3rd lance shot infects: the first 4 enemies it pierces walk on as poison clouds.',
      rule: 'A counter on its Lance. The first 4 enemies hit by every 3rd shot become carriers for 5 s: a cloud of radius 1 tile follows each and gives its Chem\'s poison at full strength to every enemy it touches, 4 times a second. They use the Chem\'s carrier list: its limits of 5 carriers per Chem (6 with Pandemic) and 24 on the board hold, and the oldest carrier is replaced. With Patient Zero and Pandemic owned these carriers get the stronger poison, the bigger clouds and the jump to a new host on death.',
      numbers: { every: 3, carriers: 4, duration: 5, radius: 1 },
      impl: 'counter + zone, inside family code (small, plague.ts): shot counter and hit hook on the Lance module call the Chem\'s carrier code, which today is part of the Patient Zero tier and must be callable without it' },
  ]),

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
      'Same Second: every 10 s both hold fire for 1 s, then land a shot and a shell on the same enemy for triple damage.',
      'Walking Line: the mortar\'s shells land one after another along the lance\'s last line, 1 tile apart.',
      'Quick Correction: a shell that kills 3 or more enemies reloads the lance at once.',
      'Bunker Round: shells that land on an enemy the lance has just hit ignore its armour.',
    ],
  }, [
    { name: 'Ranging Shot',
      line: 'Its lance shots burst like shells. Enemies they hit take 25% more from its shells.',
      rule: 'Every shot of its Lance bursts on the first enemy it hits: a blast of its Mortar there, with the Mortar\'s blast radius, at 75% of a shell\'s damage, with the Mortar\'s on-hit abilities (no bomblets, and it counts for none of the Mortar\'s counters). The burst deals the Mortar\'s normal damage: Heavy Payload\'s x1.8 does not apply to it (its bigger blast does). With Trident or Starburst only the centre line bursts. Every enemy hit by its Lance is also ranged for 4 s: blasts of its Mortar (this burst and bomblets included) deal +25% to it. This is the machine\'s own mark, not Exposed, so it multiplies with Exposed.',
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
