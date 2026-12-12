# Tower RPG: the data fix

Written by the design editor on 2026-12-06, after the six implementers had turned the 241 mechanics into code.
Their work showed faults in the DATA: gates that a tower cannot reach at the stated level, mechanics nothing
switches on, numbers that live only in a sentence, and wordings that promise more than happens. This edit fixes the
data (`src/rpg/data/weapons/*.ts`), its rules (`src/rpg/data/README.md`), the lint (`src/rpg/model/lint.ts`) and its
test (`tests/rpg_data.test.ts`). No mechanics code was touched: section 2 is the list each implementer works from.

Names, node ids, mechanic ids and stat ids are unchanged, except that the mechanic `arc.jump` is removed (B below).
Labels changed where a label said the wrong thing (listed in section 2). Budgets stay within the README's ranges.

Checks: `bunx tsc --noEmit` is clean; `bun test tests/rpg_data.test.ts tests/rpg_model.test.ts` passes (152 tests,
no lint warnings). The implementers' tests: section 6.

## 1. What changed

### A. Gates: the stated levels are now true

A specialization keystone (5 points) needed 8 points in its path: 13 points, while the rule says level 12. A hybrid
keystone (5 points) needed 10 in the primary tree, 6 in the secondary and 4 in the pairing tree: 25 points, while
the rule says level 20.

- Every specialization keystone (18) now requires **7 points in its path** and level 12: 7 + 5 = 12.
- Every hybrid keystone (73) now requires **8 points in the primary tree, 4 in the secondary tree (the gateway's 2
  count) and 3 in the pairing tree**, and level 20: 8 + 4 + 3 + 5 = 20. A tower that takes the gateway at level 8
  owns a hybrid keystone the moment it turns 20.
- That route spends exactly 3 points in the pairing tree, so a pairing needs a hybrid node whose FIRST rank costs 3
  (two ranks of 2 make 4, and 21). Six pairings had none:
  - the five Railgun pairings: the single-rank node of each now costs 3 (was 2): Closed Circuit
    (railgun+arc), Target Picking (railgun+missile), Tracer Slug (railgun+gunner), Sympathetic Charge
    (railgun+cannon), Refraction (railgun+beam). Their pairing budgets go from 12 to 13.
  - gunner+beam: Searing Lock is one rank of 3 points giving the full 50% armour ignored at full Lock (was two ranks
    of 2 points, 25% each). Budget 14 to 13. Decision: of the ways to get a 3-point first rank inside the budget of
    14, this changes one node and keeps its full effect (it mirrors gunner+missile's Gap Finder, 25% for 3 points).
    Making Lock Volley cost 3 would have taken the pairing to 15, out of the README's range.
- Hybrid nodes that asked 5 points in the secondary tree (more than the keystone now asks) ask 4: Conductor Mesh,
  Lock Volley, Fire Discipline, Long Bore (Gunner), Chain Rupture, Bearings, Long Leash, Back Burn, Hot Current
  (Beam). No hybrid node asks more than 8 in the primary tree or 4 in the secondary tree.
- The lint proves it (section 3). The model itself was also driven through the route for all 30 pairings (buy 8
  primary points, the gateway, 2 secondary points, 3 pairing points, the keystone: 20 points) and every one
  succeeds.

### B. Mechanics nothing switched on, or that did nothing

- `arc.jump` (Jumping Hits) was granted by no node. **Removed from the data.** Decision: every pairing with the Arc
  as secondary already makes its own jumps with the Arc mastery's numbers (Conductive Shrapnel's arcs, Storm
  Carrier's sparks, the Conductive Spine, the Ion Channel, discharges): a second, generic "every hit jumps" on top
  would make two chains from one hit. No pairing's text asks for hits that jump on directly.
- missile+arc and beam+arc now grant `arc.charge` in their gateway, so the Arc mastery's Charge path (Static
  Build-Up, Heavy Discharge, Shock, Capacitor Burst), Conduction and Runaway Current work there:
  - missile+arc: charge per hit x3 (30 a hit): a launcher hits about 3 times a second against the Gunner's 10, the
    same scaling as the Railgun (x3) and the Cannon (x4).
  - beam+arc: charge per hit x0.1 (1 a tick). The Beam ticks 10 times a second like the Gunner fires, but each tick
    is a tenth of the Beam's Damage, which is per SECOND, while a discharge is a share of the whole Damage. At x1 a
    beam's target would discharge every second for 150% of the beam's damage per second (+150%); at x0.1 it
    discharges every 10 s, worth 15% of the beam's damage, what a discharge is worth on a Gunner.
- The check of all 30 pairings is section 4. Texts now say where a secondary node does nothing.
- The Beam check: the only fixed amount per hit that any secondary lends is the Arc's charge (scaled above). Every
  other lent per-hit number is a share of the hit (explosion damage, pierce loss, spall, fly-on damage) or a count
  of hits (the hit counter counts 8 ticks, 0.8 s, as it counts 8 Gunner shots), and scales with a tick by itself.

### C. Numbers that lived only in texts are stats

Every mechanic text now prints its numbers as `{stat.id}`; the lint fails on a bare number in a mechanic text. 39
stats were added (section 2 lists each with its base and the constant it replaces). Missile: the reach of Pursuit
Logic and of the Seeker Battery's fly-ons is "within range" (no stat): that is what the code already does.

### D. Wordings

Applied as the lead read them, in rank texts, mechanic texts and tradeoffs:

- Runaway Current: "up to 3 discharges in a row after the first"; its mechanic counts `arc.cascadeDepth` discharges
  after the first (stat label "Discharges in a row after the first").
- Final Charge: "Jumps deal {arc.chainShare} of the hit; the final explosion carries {arc+cannon.perJump} per jump."
- Lancing Arc: "Every jump is a lance: it also strikes up to {railgun.passes} enemies standing on the line between
  its two ends ..." (the gateway: up to 2, each taking 40% of the jump's damage).
- Kinetic Spike: bullets "gain 25% more at each enemy they pierce" (the gains compound). Primed Crits: "Every
  critical hit also explodes". Relay Warhead: "each jump deals {missile+arc.relayDamage} of the missile's damage".
- Cluster Cannon: the bomblets' share is multiplied by 1.54 (1 / 0.65), so bomblets hit as hard as before the
  shell's x0.65; the text says the charge goes into the bomblets.
- Rolling Barrage: "Fires its shells in salvos of 3: fire rate x2.2, damage x0.5, blast radius x0.8". The
  beam+cannon growth comment: six steps of 25% make +150% (now the stat `beam+cannon.growthSteps`). Tireless Chase
  no longer repeats Hunter Beam's hold (and its tradeoff no longer claims it). Overcharge: "the nearest enemy
  within range". Homing Spark: "within {missile.seekReach}". Overload Discharge: "focus included".
- Railgun: Rail Coil "Shots hit up to {railgun.pierce} enemies in a line" (`railgun.pierce` is the TOTAL number of
  enemies one slug hits; label "Enemies hit per shot"); every text that changes it says "hit 1 enemy fewer / more"
  (Return Stroke, Kill Chain, Rail Gatling). `railgun.passes` counts EXTRA enemies after the target: the Railgun
  mastery's gateway, gunner+railgun's gateway and mechanic, cannon+railgun's mechanic now say so. Target Picking:
  "+15% damage after it has turned". Hunting Slug has no rule of its own beyond its mods: its texts say plainly it is
  Seeking Slug with ten more turns. Rail Burst: "quick" dropped. Tracer Slug and Drumfire: "its own count, at the hit
  counter's number"; Drumfire "hitting twice as many enemies" (was "twice the pierces").
- Distances: every distance a mechanic text names is a stat in range units whose label says what it is (Spark
  explosion radius, Relay explosion radius, Blast Channel radius, Micro-rocket radius, Spall reach, Refraction reach,
  Stitch band width, Gap between lines). The Cannon's "Airburst shift" label is now "Airburst reach".
- The Cannon mastery: its texts say it acts on the explosions it ADDS (Explosions, Payload, Wide Charges,
  Concussion, Shaped Charge, Chain Reaction), never on the weapon's own blast; Volatile acts on every enemy the tower
  kills, by any of its attacks.
- Singularity Lens: its tradeoff and mechanic say that a switch keeps no Lock and no other node gives the Lock back.

### Per weapon, in short

- Arc: keystones 7; hybrid keystones 8/4/3; `arc.ionizeTime`, `arc.dischargeGuard`, `arc+gunner.hammerMult`,
  `arc+gunner.hammerJumps`, `arc+beam.snapStun`, `arc+missile.sparkRadius`, `arc+missile.swarmJumps` added;
  `arc.jump` removed; Runaway Current, Final Charge, Lancing Arc reworded.
- Gunner: keystones 7; hybrid keystones 8/4/3; four hybrid nodes ask 4 secondary points (was 5); Searing Lock one
  rank of 3; `gunner.spinGrace`, `gunner.shredTime`, `gunner+arc.fieldGrow`, `gunner+arc.strikeReach`,
  `gunner+cannon.disciplineHits`, `gunner+cannon.barrageSpan`, `gunner+cannon.barrageGuard`,
  `gunner+missile.rocketRadius` added; Thunderstorm gains `arc.cascadeDepth` +3; Primed Crits, Kinetic Spike,
  Penetrator Rounds reworded; s:gunner texts say what they do on a Beam and where Wind-Up adds nothing.
- Missile Launcher: keystones 7; hybrid keystones 8/4/3; missile+arc grants `arc.charge` (x3); Pursuit Logic and
  the Seeker Battery's fly-ons "within range"; Relay Warhead reworded; s:missile texts say what does nothing on a
  Railgun, an Arc or a Beam.
- Cannon: keystones 7; hybrid keystones 8/4/3; `cannon.aftershockDelay`, `cannon.crackTime`, `cannon.plungeFree`,
  `cannon+arc.relayRadius`, `cannon+arc.stormLoss`, `cannon+gunner.hammerRadius`, `cannon+railgun.channelRadius`,
  `cannon+railgun.tunnelDelay` added; Cluster Cannon's bomblet share x1.54; s:cannon texts (added explosions, Short
  Fuse); Rolling Barrage, Storm Front, Penetrator Shells reworded.
- Railgun: keystones 7; hybrid keystones 8/4/3; five hybrid nodes cost 3; `railgun.shredTime`,
  `railgun.shredStacks`, `railgun.railGap`, `railgun.exposedTime`, `railgun.sunderTime`, `railgun.spallReach`,
  `railgun+missile.killPierce`, `railgun+gunner.stitchBand`, `railgun+beam.lockPerPierce`,
  `railgun+beam.refractLock`, `railgun+beam.refractReach`, `railgun+beam.holdTime` added; pierce wording throughout.
- Beam: keystones 7; hybrid keystones 8/4/3; five hybrid nodes ask 4 secondary points (was 5); beam+arc grants
  `arc.charge` (x0.1); `beam.lockBurnTime`, `beam+cannon.growthSteps`, `beam+missile.shedReach`,
  `beam+arc.dischargeFocus` added; Overcharge, Homing Spark, Tireless Chase, Overload Discharge, Singularity Lens
  reworded.

### The lint and its test

- `keystones`: a specialization keystone needs exactly 7 points in its path (an error now; it was a warning).
- `layout`: a hybrid keystone needs exactly level 20, 8 / 4 / 3 points; a hybrid node asks at most 8 points in the
  primary tree and 4 in the secondary tree.
- `reachability`: besides the old check (every node within 40 points), the exact cheapest route to every
  specialization keystone is at most 12 points and to every hybrid keystone at most 20 (`cheapestRoutes`, exported
  from lint.ts: a breadth-first search over every legal set of purchases in the primary and secondary trees, and
  every combination of hybrid ranks; the greedy `planTo` cannot be used for this, it spends 4 pairing points through
  2-point nodes and finds no 20-point route).
- `texts`: a mechanic text may not contain a bare number.
- `tests/rpg_data.test.ts` plants one defect per new rule (an 8-point path gate, the old 10/6/4 gate, a pairing
  with only 2-point hybrid nodes, a hybrid node asking 5 secondary points, a number in a mechanic text) and checks
  that every keystone's cheapest route is exactly 12 or 20 points.

## 2. THE LIST FOR THE IMPLEMENTERS

Gates for every folder: specialization keystones need 7 path points; hybrid keystones need 8 primary, 4 secondary,
3 pairing points at level 20. Test builders that buy an exact old budget (8 path points; 10 / 6 / 4 at level 25)
still reach the keystones only if they buy the right nodes: see section 6.

New stats are all `conditional: true`; "replaces" names the constant in your folder or the number in the old text.

### src/rpg/sim/mechanics/arc/

| New stat | Base | Replaces |
|---|---|---|
| `arc.ionizeTime` (s, primary) | 3 | `IONIZE_TIME` (primary.ts), Ionize's "for 3 s"; the tag's keep must follow the stat |
| `arc.dischargeGuard` (s, s:arc) | 1 | `DISCHARGE_GUARD` (tags.ts), "at most once per second"; read per tower at each discharge |
| `arc+gunner.hammerMult` (x) | 4 | `HAMMER_MULT` (pairs.ts), Hammer Bolt's "x4" |
| `arc+gunner.hammerJumps` | 2 | `HAMMER_JUMPS` (primary.ts), Hammer Bolt's "2 more jumps" |
| `arc+beam.snapStun` (s) | 0.5 | `SNAP_STUN` (pairs.ts), Snap Line's "0.5 s" |
| `arc+missile.sparkRadius` | 2 | `WARHEAD_RADIUS` (pairs.ts), Warhead Sparks' "within 2" (range units) |
| `arc+missile.swarmJumps` | 1 | Hunter Swarm's "chain of 1 jump" |

- `arc.jump` is gone from the data: remove the `jump` mechanic (secondary.ts), `CHAIN_HIT` if nothing else uses it,
  its lines in SHARED.md and its tests (the coverage tests now report it as unknown).
- `arc.charge` is now granted by missile+arc (`arc.chargePerHit` x3) and beam+arc (x0.1). The SHARED.md paragraph
  "On Missile and Beam primaries nothing in the data grants arc.charge" is obsolete. Check that a missile's blast
  (cause 'explosion') charges every enemy in it, as a Cannon blast does, and that beam ticks charge (cause
  'attack'). On beam+arc, `arc.shock` listens to cause 'discharge' and the Beam's Capacitor pulses are cause
  'discharge' (name 'beam.capacitor'): the data says a DISCHARGE stuns; filter on `hit.name === 'arc.charge'`
  (agree with the Beam implementer).
- `arc.cascadeDepth` counts discharges AFTER the first (Runaway Current's text now says so; your `again` already
  reads it that way). Thunderstorm (gunner+arc) now adds +3 to it (Gunner folder).
- Texts whose meaning changed: Lancing Arc (a lance strikes up to `railgun.passes` enemies standing on the line
  between the jump's two ends, each the jump's damage less `railgun.passLoss`); Final Charge (jumps deal
  `arc.chainShare` of the hit, the numbers are unchanged); Runaway Current (above).

### src/rpg/sim/mechanics/gunner/

| New stat | Base | Replaces |
|---|---|---|
| `gunner.spinGrace` (s) | 1 | `SPIN_GRACE` (primary.ts), Spin-Up's "spins down after 1 s without a target" |
| `gunner.shredTime` (s) | 3 | `SHRED_SECONDS` (shared.ts), Shredder's "for 3 s"; the tag's keep must follow the stat |
| `gunner+arc.fieldGrow` (s) | 3 | `FIELD_GROW` (arc.ts), Conductive Field's "over 3 s" |
| `gunner+arc.strikeReach` (x) | 2 | `STRIKE_REACH` (arc.ts), Thunderstrike's "twice as far" |
| `gunner+cannon.disciplineHits` | 3 | `DISCIPLINE_HITS` (cannon.ts), Fire Discipline's "3 or more ... as 3 hits" |
| `gunner+cannon.barrageSpan` (s) | 1.5 | `BARRAGE_SPAN` (cannon.ts), "land over 1.5 s" |
| `gunner+cannon.barrageGuard` (s) | 2 | `BARRAGE_GUARD` (cannon.ts), "at most one barrage every 2 s" |
| `gunner+missile.rocketRadius` | 4 | `ROCKET_RADIUS` (missile.ts), Micro-Rockets' "within 4" |

- Thunderstorm: the keystone now adds `arc.cascadeDepth` +3; its mechanic text names it ("up to
  {arc.cascadeDepth} in a row after the first") and the guard `arc.dischargeGuard`. Replace `again: LIMITS.maxDepth`
  with `again: 'arc.cascadeDepth'`.
- Searing Lock (gunner+beam) is one rank (3 points, `gunner+beam.lockPen` +50). The mechanic is unchanged.
- Kinetic Spike: the gain compounds: x(1 + spike/100) at each enemy pierced (the text says "25% more at each enemy").
- Primed Crits: "Every critical hit also explodes" (your code already reads it so: no x blastMult).
- Penetrator Rounds: bullets pierce their target and go on to up to `railgun.passes` MORE enemies.
- Rolling Lock (gunner+beam): with the Beam mastery's Singularity Lens, a kill's Lock does not come back on the
  next target (Singularity Lens: "no other node gives the Lock back").
- s:gunner texts (no code change): Quick Cycle and Twin Trigger's fire rate are ticks on a Beam; Wind-Up switches on
  nothing new on Missile Launcher and Cannon pairings (their gateways grant it).

### src/rpg/sim/mechanics/missile/

- No new stats. Pursuit Logic and the Seeker Battery's fly-ons say "within range" (your `rangeTiles`).
- missile+arc's gateway now grants `arc.charge` with `arc.chargePerHit` x3 (the Arc's code charges; nothing for you
  unless your missile hits do not reach `arc.charge`'s listeners).
- Relay Warhead: "each jump deals {missile+arc.relayDamage} of the missile's damage": check that the core's chain
  `share` does not compound per jump (70% of 70% ...); every jump is 70% of the missile's damage.
- Lock Relay (missile+beam): with Singularity Lens the Lock is not passed on (Singularity wins).
- s:missile texts (no code change): Pursuit, Redirect, Second Wind and Overkill Guard say they do nothing where the
  attack lands at once (your header already reads it so).

### src/rpg/sim/mechanics/cannon/

| New stat | Base | Replaces |
|---|---|---|
| `cannon.plungeFree` | 8 | `PLUNGE_FREE_UNITS` (shared.ts), Plunging Fire's "beyond 8" |
| `cannon.aftershockDelay` (s) | 0.6 | `AFTERSHOCK_DELAY`, "0.6 s after impact" |
| `cannon.crackTime` (s) | 4 | `CRACK_KEEP` (the CRACK tag's keep), "Stacks fade 4 s after the last hit" |
| `cannon+arc.relayRadius` | 2 | `SMALL_BLAST_UNITS` for Relay Explosion |
| `cannon+railgun.channelRadius` | 2 | `SMALL_BLAST_UNITS` for Blast Channel |
| `cannon+arc.stormLoss` (%) | 20 | `STORM_LOSS`, Storm Front's 20% per jump; linear: the k-th jump deals (1 - k x loss) of the arc |
| `cannon+railgun.tunnelDelay` (s) | 0.4 | `TUNNEL_DELAY`, Tunnel Shell's "0.4 s later" |
| `cannon+gunner.hammerRadius` (x) | 2 | Hammer Cycle's "twice the blast radius" |

- Cluster Cannon also multiplies `cannon.bombletDamage` by 1.54 (data only; your code reads the stat). Bomblet
  damage under the keystone is now 1.54 x what it was.
- s:cannon: Explosions, Payload, Wide Charges, Concussion, Shaped Charge and Chain Reaction act on the explosions the
  mastery ADDS, never on a weapon's own blast; Volatile acts on every enemy the tower kills. Check that nothing of
  yours applies `cannon.payload`, `cannon.radius` or Concussion to a shell's or missile's own blast.
- Short Fuse says it does nothing on Missile Launcher, Railgun and Arc (no code change).
- Rolling Barrage, Storm Front, Penetrator Shells: wording only (Storm Front: linear loss, above).

### src/rpg/sim/mechanics/railgun/

| New stat | Base | Replaces |
|---|---|---|
| `railgun.shredTime` (s) | 4 | `SHATTER_TIME` (shared.ts) |
| `railgun.shredStacks` | 3 | `SHATTER_STACKS` |
| `railgun.railGap` (range units) | 2 | `RAIL_GAP` = 0.5 tile: read `units(stat('railgun.railGap'))` |
| `railgun.exposedTime` (s, s:railgun) | 2 | `EXIT_TIME` |
| `railgun.sunderTime` (s, s:railgun) | 4 | `SUNDER_TIME` |
| `railgun.spallReach` (s:railgun) | 4 | `SPALL_REACH`; Spall now says "the nearest enemy within {railgun.spallReach}" |
| `railgun+missile.killPierce` | 1 | Kill Chain's "1 more enemy" |
| `railgun+gunner.stitchBand` | 4 | `STITCH_BAND` (gunner.ts) |
| `railgun+beam.lockPerPierce` (s) | 1 | `LOCK_PER_PIERCE` (beam.ts) |
| `railgun+beam.refractLock` (s) | 1 | `REFRACT_LOCK` |
| `railgun+beam.refractReach` | 2 | `REFRACT_REACH` |
| `railgun+beam.holdTime` (s) | 0.6 | `HOLD_TIME` |

- The SHATTER, EXIT and SUNDER tags' keeps must follow the stats.
- Costs: Closed Circuit, Target Picking, Tracer Slug, Sympathetic Charge and Refraction cost 3 (was 2).
- Your reading 1 (shared.ts) is now the data's: `railgun.pierce` is the total hit by a slug ("Shots hit up to ...",
  label "Enemies hit per shot"), `railgun.passes` the extra enemies. Texts that changed with it: Rail Coil, Return
  Stroke, Kill Chain, Rail Gatling ("hit 1 enemy fewer"), Drumfire ("hitting twice as many enemies").
- Hunting Slug has no rule of its own: it is Seeking Slug with `missile.redirects` +10. If `railgun+missile.hunt`
  does more than Seeking Slug does with ten more turns, drop the extra.
- Target Picking: +`missile.redirectBonus` once the slug has turned (not per turn; Second Wind already does that).
- Tracer Slug and Drumfire keep their own count at `gunner.nth` (not the Hit Counter's tally).

### src/rpg/sim/mechanics/beam/

| New stat | Base | Replaces |
|---|---|---|
| `beam.lockBurnTime` (s, s:beam) | 2 | `HEAT_TIME` (lock.ts), Lock Heat's "over 2 s" |
| `beam+cannon.growthSteps` | 6 | Critical Pressure's "up to six times" (six steps of 25% make +150%) |
| `beam+missile.shedReach` (x) | 2 | Seeker Swarm's "twice its range" |
| `beam+arc.dischargeFocus` (%) | 50 | Overload Discharge's "focus falls to half" (50% of the focus cap) |

- beam+arc's gateway now grants `arc.charge` with `arc.chargePerHit` x0.1 (1 charge a tick). See the Arc folder for
  Shock and Capacitor pulses.
- Overload Discharge: the discharge is a share of the beam's damage per second WITH focus.
- Overcharge: the leftover jumps to the nearest enemy WITHIN RANGE. Homing Spark: the nearest enemies within
  `missile.seekReach`.
- Tireless Chase: the "never changes target before its prey dies" sentence is gone (it is Hunter Beam's own hold);
  the keystone is reach, focus speed and range only. If your code gave Tireless Chase a hold of its own, it is the
  same as Hunter Beam's.
- Singularity Lens: a switch keeps nothing and NO other node gives the Lock back (Lock Relay, Rolling Lock, pushes
  in retarget hooks): Singularity wins. SHARED.md's "your pairing's call" is now ruled.
- Hybrid nodes Chain Rupture, Bearings, Long Leash, Back Burn, Hot Current ask 4 secondary points (was 5).

## 3. Reachability: the cheapest route to every node

Points a tower must spend to own the node's first rank: the root is free; secondary and pairing nodes include the
gateway (2); requirements are checked at the first rank, as the model does. Computed by `cheapestRoutes`
(src/rpg/model/lint.ts). Every specialization keystone costs exactly 12 (was 13) and every hybrid keystone exactly 20
(was 25). Secondary keystones cost 9 or 10 (they need level 12).

| Tree | Node and cheapest route in points (* keystone) |
|---|---|
| p:gunner | Gunner 0, Fire Rate 1, Spin-Up 3, Twin Feed 4, Coolant Loop 4, Ricochet 6, Gatling 12*, Heavy Calibre 1, Armour-Piercing Rounds 3, Stun Rounds 3, Dense Core 4, Shredder 5, Autocannon 12*, Extended Barrel 1, Targeting Optics 2, Weak Point 3, Expanding Rounds 3, Kill Order 5, Sniper 12* |
| s:gunner | Gunner Mastery 2, Quick Cycle 3, Wind-Up 4, Momentum 6, Hit Counter 3, Heavy Repeats 4, Fast Count 5, Twin Trigger 9*, Drumbeat 9* |
| p:cannon | Cannon 0, Heavy Charge 1, Wide Blast 1, Shockwave 2, Dense Filling 2, Aftershock 4, Recoil Blast 3, Heavy Artillery 12*, Quick Loader 1, Bomblets 2, Airburst 3, Packed Casing 3, Bomblet Charge 6, Second Breakup 4, Cluster Cannon 12*, Long Barrel 1, Armour Crack 1, Plunging Fire 3, Giant Killer 2, Spotter 4, Breaching Round 5, Siege Cannon 12* |
| s:cannon | Cannon Mastery 2, Payload 3, Wide Charges 4, Concussion 4, Volatile 4, Unstable Mix 5, Short Fuse 3, Shaped Charge 10*, Chain Reaction 10* |
| p:missile | Missile Launcher 0, Rapid Racks 1, Pod Missiles 1, Spread Fire 2, Pod Racks 2, Ripple Fire 4, Deep Magazines 3, Heavy Warhead 1, Blast Charge 1, Long Flight 2, Extended Fuel 2, Penetrator Tip 4, Shock Blast 4, Target Optics 1, Pursuit Logic 1, Threat Sorting 2, Target Marking 3, Weak-Point Seeker 3, Terminal Guidance 5, Swarm Launcher 12*, Cruise Missile 12*, Seeker Battery 12* |
| s:missile | Missile Mastery 2, Redirect 3, Second Wind 4, Long Pursuit 4, Guided Impact 3, Overkill Guard 4, Tracking Mark 4, Relentless Pursuit 9*, Lethal Tracking 9* |
| p:railgun | Rail Coil 0, Coil Cycling 1, Long Rails 2, Overpenetration 2, Lead Solution 4, Sonic Wake 3, Flash Capacitors 6, Hypervelocity 12*, Dense Slugs 1, Tungsten Core 2, Momentum Transfer 2, Shatter 4, Impact Stun 4, Heavy Capacitors 6, Mass Driver 12*, Split Capacitors 1, Charged Rails 2, Twin Rail 2, Rail Sync 3, Wide Gauge 3, Lattice Lines 7, Multi-Rail 12* |
| s:railgun | Railgun Mastery 2, Hardened Tips 3, Deep Penetration 4, Line Up 4, Penetrator Core 3, Exit Wound 4, Spall 4, Lancing Line 10*, Armour Breaker 10* |
| p:arc | Arc Emitter 0, Conductive Air 1, Extra Jump 3, Sustained Current 2, Forking Bolt 5, Rebound 4, Chain Lightning 12*, Step-Up Coils 1, Stunning Shock 3, Spark Gap 2, Overload 6, Ionize 3, High Voltage 12*, Long Arc 1, Static Link 3, Quick Recharge 2, Lingering Charge 4, Death Spark 6, Tesla Network 12* |
| s:arc | Arc Mastery 2, Static Build-Up 3, Heavy Discharge 4, Shock 4, Strong Current 3, Long Jump 4, Conduction 5, Runaway Current 10*, Capacitor Burst 10* |
| p:beam | Beam Emitter 0, Lens Power 1, Fast Focus 1, Deep Focus 2, Exposed 5, Hot Spot 3, Lock-On 6, Focused Laser 12*, Wide Aperture 1, Spill 2, Heat Sinks 2, Broad Lens 3, Afterglow 3, Scorch 8, Sweeping Laser 12*, Capacitor 1, Focusing Optics 1, Charge Coils 2, Hard Light 2, Shock Pulse 4, Overcharge 9, Pulsed Laser 12* |
| s:beam | Beam Mastery 2, Quick Lock 3, Concentrate 4, Overfocus 6, Residual Lock 3, Lock Mark 5, Lock Heat 7, Singularity Lens 10*, Split Focus 10* |
| x:gunner+arc | Rapid Charge 9, Shockbreaker 9, Thunderstrike 10, Conductor Mesh 13, Thunderstorm 20*, Overload Rounds 20*, Conductive Field 20* |
| x:gunner+beam | Deep Lock 9, Searing Lock 10, Tracking Optics 9, Lock Volley 12, Fixation 20*, Tracer Beam 20*, Rolling Lock 20* |
| x:gunner+cannon | Quick Belt 9, Packed Charges 9, Primed Crits 10, Fire Discipline 13, Saturation Barrage 20*, Shell Rounds 20*, Limpet Rounds 20* |
| x:gunner+missile | Fan Tracking 9, Gap Finder 10, Weak-Spot Seeker 9, Micro-Rockets 11, Swarm Fire 20*, Rocket Battery 20* |
| x:gunner+railgun | Riddle 9, Hardened Jackets 9, Piercing Crits 10, Long Bore 13, Kinetic Spike 20*, Rail Round 20* |
| x:cannon+beam | Focused Emitters 9, Seeded Blast 9, Stacked Cores 10, Lance Emitters 20*, Meltdown 20* |
| x:cannon+arc | Grounding 9, Relay Explosion 10, Live Shrapnel 9, Storm Front 20*, Capacitor Shell 20* |
| x:cannon+gunner | Rattle 10, Drum Magazine 9, Double Shot 10, Rolling Barrage 20*, Hammer Cycle 20* |
| x:cannon+missile | Seeking Fragments 9, Hunter Bomblets 10, Second Pass 9, Stalker Shell 20*, Shell Swarm 20* |
| x:cannon+railgun | Blast Channel 10, Hardened Tip 9, Kinetic Core 9, Tunnel Shell 20*, Breaching Charge 20* |
| x:missile+gunner | Long Belt 9, Heavy Feed 10, Steady Feed 9, Missile Hail 20*, Reload Surge 20* |
| x:missile+cannon | Shock Front 9, Packed Charge 9, Bursting Pods 10, Overhead Detonation 20*, Shockwave Warhead 20* |
| x:missile+railgun | Sabot Casing 9, Hardened Nose 9, Needle Pods 10, Endless Pursuit 20*, Rail Launch 20* |
| x:missile+arc | Charged Fuel 9, Forked Sparks 9, Static Charge 10, Thunderhead 20*, Relay Warhead 20* |
| x:missile+beam | Lens Charge 9, Lock Relay 10, Superheated Warheads 9, Solar Pursuit 20*, Thermal Execution 20*, Orbital Strike 20* |
| x:railgun+arc | Closed Circuit 10, Live Wire 9, Branching Spine 9, Live Line 20*, Return Stroke 20*, Ground Fault 20* |
| x:railgun+missile | Sharp Turns 9, Target Picking 10, Wide Seeker 9, Hunting Slug 20*, Kill Chain 20*, Return Run 20* |
| x:railgun+gunner | Quick Coils 9, Same Track 9, Tracer Slug 10, Rail Gatling 20*, Stitch Line 20*, Drumfire 20* |
| x:railgun+cannon | Sympathetic Charge 10, Heavier Charges 9, Wider Charges 9, Terminal Charge 20*, Rolling Charge 20*, Concussion Line 20* |
| x:railgun+beam | Long Exposure 9, Focal Depth 9, Refraction 10, Held Line 20*, Burn-Through 20*, Focal Point 20* |
| x:arc+cannon | Volatile Charge 9, Stunning Cascade 10, Wide Cascade 9, Chain Demolition 20*, Final Charge 20*, Detonation Loop 20* |
| x:arc+beam | Steady Current 9, Accumulator 9, Focused Links 10, Tether Web 20*, Focal Tether 20*, Snap Line 20* |
| x:arc+gunner | Spark Spray 10, Rolling Thunder 9, Held Charge 9, Storm Gatling 20*, Hammer Bolt 20*, Scatter Volley 20* |
| x:arc+missile | Warhead Sparks 10, Target Priority 9, Far Sparks 9, Hunter Swarm 20*, Relentless Bolt 20*, Pursuit Lock 20* |
| x:arc+railgun | Focused Lance 9, Overshoot 10, Breaching Current 9, Lance Chain 20*, Breach Bolt 20* |
| x:beam+cannon | Pressure Valves 9, Blast Front 9, Charged Pulses 9, Chain Rupture 13, Critical Pressure 20*, Pressure Cascade 20* |
| x:beam+gunner | Overspin 10, Stray Bolts 9, Strobe Edge 9, Bearings 12, Overdrive Lens 20*, Bolt Storm 20* |
| x:beam+missile | Homing Spark 9, Split Spark 9, Focus Relay 10, Long Leash 12, Tireless Chase 20*, Seeker Swarm 20* |
| x:beam+railgun | Carried Heat 10, Longer Line 9, Penetrator Pulse 9, Back Burn 12, Endless Line 20*, Core Drill 20* |
| x:beam+arc | Carried Focus 10, Conductive Haze 9, Pulse Arcs 9, Hot Current 12, Overload Discharge 20*, Ion Web 20* |

Renamed on 12 December 2026 (concept/docs/next/RENAMES.md): Volatile -> Death Explosion, Chain Reaction (s:cannon) -> Domino Blasts, Overload -> Boosted Bolt, High Voltage -> Heavy Arc, Static Link -> Arc Link, Overfocus -> Hard Lock, Lock Heat -> Lock Burn, Split Focus -> Split Lock, Overload Rounds -> Boosted Rounds, Static Charge -> Quick Sparks, Critical Pressure -> Critical Strain, Pressure Cascade -> Strain Cascade, Overload Discharge -> Boosted Discharge; Singularity Lens removed.

## 4. Check B: does every secondary node do something on every primary?

For each of the 30 pairings, every node of `s:<S>` was checked against what the pairing and the shared mechanics
read (the implementers' code was read to confirm behaviour where the data alone does not say).

| Secondary | Primaries where every node works | What did nothing, and the fix |
|---|---|---|
| s:arc | gunner, cannon, railgun (their gateways grant `arc.charge`) | missile, beam: no `arc.charge`, so Static Build-Up, Heavy Discharge, Shock, Capacitor Burst did nothing and Conduction / Runaway Current only half; FIXED: both gateways grant `arc.charge` (x3, x0.1). `arc.jump`: granted nowhere; REMOVED. |
| s:gunner | arc, railgun | missile, cannon: the Wind-Up node switches on what the gateway already granted; TEXT says so. beam: Quick Cycle and the Wind-Up node add ticks, not damage (Rotary Lens already reads the wind-up as damage), Twin Trigger's fire-rate cost costs nothing; TEXTS say so. Hit Counter, Heavy Repeats, Fast Count, Momentum, Drumbeat work everywhere. |
| s:cannon | every primary for Payload, Wide Charges, Concussion, Shaped Charge, Chain Reaction (every pairing adds explosions) and Volatile (any kill) | Short Fuse acts on build-ups: only gunner+cannon (the count to an explosive round) and beam+cannon (rupture pressure); missile, railgun, arc build up nothing; TEXT says so. |
| s:missile | gunner, cannon | railgun: Pursuit (gateway) and Overkill Guard do nothing (an instant line); Redirect and Second Wind work through Seeking Slug. arc, beam: Pursuit, Redirect, Second Wind and Overkill Guard do nothing (attacks land at once); Long Pursuit (reach of sparks / of the hold), Guided Impact, Tracking Mark, Relentless Pursuit and Lethal Tracking work. TEXTS say so. |
| s:railgun | all five (each pairing's pierce reads `railgun.passes` and `railgun.passLoss`; Breach, Exit Wound, Spall, Line Up and both keystones are generic) | nothing |
| s:beam | all five (the Lock fills by time on target on every tower; every pairing scales its full-Lock effect by `beam.lockPower`; Overfocus, Lock Mark, Lock Heat, Residual Lock and Split Focus act on that Lock) | nothing. Note: on arc+beam, cannon+beam and railgun+beam the pairing keeps its own Locks (tethers, emitters, pierces); Residual Lock and Split Focus act on the tower's Lock only, which their texts already say. |

Beam check (all five beam+X): beam+cannon lends no per-hit number (ruptures already x5 of the damage per second);
beam+gunner's hit counter and Twin Trigger are shares of a tick and its counts are ticks (8 ticks = 0.8 s, as 8
Gunner shots); beam+missile's fly-on is 60% of a tick and its mark a refresh; beam+railgun's loss and spall are
shares of the tick; beam+arc's charge per hit was a fixed amount: scaled x0.1.

## 5. Not settled

1. Two cost changes were needed for A and are design changes, not wording: the five Railgun single-rank hybrid nodes
   cost 3 (budgets 13), and Searing Lock is one rank of 3 points. The lead may prefer other nodes.
2. beam+arc x0.1: the Arc's header said "the Gunner at 10 hits/s is the yardstick", which by the letter gives x1
   for a Beam; x0.1 follows the discharge's real worth (above). missile+arc x3 follows the Railgun and Cannon
   precedent, which makes a discharge worth more of the tower's DPS on a slow heavy weapon (about +50% on a launcher
   against +15% on a Gunner) than on the Gunner. Balance, not data: for the lead.
3. Word numbers that are rules, not tunables, are left in texts: "at once", "one more line", Second Breakup's "two
   bomblets of half damage", Return Run's "turns around once", Drumfire's "twice as many enemies". Rank texts cannot
   print stats, so a rank text still writes the base value of a stat (the lint checks a rank text's mods, not the
   reverse).
4. The lead's "Missile: Warhead radius 2" was read as arc+missile's Warhead Sparks (`WARHEAD_RADIUS`); the
   launcher's own blast radius was already the stat `missile.blast`.
5. Thunderstorm's depth is +3, the same as Runaway Current; with both, `arc.cascadeDepth` is capped at 5.
6. Other texts still say "(the hit counter)": Spark Spray, Rattle, Double Shot, Stray Bolts, Hammer Cycle, Hammer
   Bolt. If their code keeps its own tally, as Tracer Slug's does, they need the same rewording.
7. `planTo` (src/rpg/model/plan.ts, the model owner's) is greedy: it finds no route to a hybrid keystone at level 20
   and none to two Arc keystones at level 12. Screens that use it for "what would it take?" will overstate; the
   exact search is `cheapestRoutes` in lint.ts.
8. Documents outside my files now say old things: TOWER_RPG_EDIT.md section 5 (the 10 / 6 / 4 gate, "3 (or 5)"),
   arc/SHARED.md (`arc.jump`, "nothing grants arc.charge on Missile and Beam"), beam/SHARED.md (Singularity "your
   pairing's call").

## 6. The implementers' tests after this edit

Before the edit 3 tests failed (p:arc rebound, cannon+beam Seeded Blast, cannon+beam Lance Emitters). After it 22
fail; the same 3 are not mine (unchanged failures, same numbers). The other 19 come from this edit, and each owner
fixes them with section 2:

- Arc: the registry report (tests/rpg_sim.test.ts) and the Arc coverage test name `arc.jump` as unknown: it left the
  data and is still implemented.
- Railgun: the coverage test lists the 12 new railgun stats as unread; Closed Circuit, Target Picking, Tracer Slug,
  Sympathetic Charge and Refraction fail to buy (they cost 3, the test gives 2 points); the keystone tests Live Line,
  Return Stroke, Ground Fault, Rolling Charge, Terminal Charge, Concussion Line and the crowded-lane registry test
  fail to buy their keystone (their builder spends an exact budget that now runs through a 3-point node).
- Gunner: the coverage test lists the 8 new gunner stats as unread; the Searing Lock test buys a second rank that no
  longer exists.
- Cannon: the coverage test lists the 8 new cannon stats as unread.
- Beam: the coverage test lists the 4 new beam stats as unread.
- Missile: nothing fails.
