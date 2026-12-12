# Tower RPG: the design edit

Written by the design editor on 2026-12-06, after the six weapon designers finished. The six files
(`src/rpg/data/weapons/*.ts`) now read as one game: every pairing builds on its secondary tree, one word names one
thing, every name is unique, and the pairing trees share one shape. Nothing was rebalanced; numbers changed only
where a pairing moved onto shared stats, and every such change is listed below. The owner's names (section 6 of
`TOWER_RPG_DESIGN.md`) are all kept.

`bunx tsc --noEmit` is clean and `bun test tests/rpg_model.test.ts tests/rpg_data.test.ts` passes (146 tests, no
lint warnings).

## 1. The main defect: pairings now build on their secondary tree

A tower with primary P and secondary S owns nodes in `s:S`. The pairing `x:P+S` now reads and modifies S's shared
stats and mechanics wherever the effect is the same kind of thing, so every point in `s:S` makes the pairing
stronger. Private stats remain only for what is truly particular to a pairing. Where a primary hits much faster
or slower than the yardstick, the pairing's gateway scales the shared number (a Railgun charges an enemy with x3
charge per hit; a Cannon's hit counter counts every 4 shells instead of 8).

The lint now enforces it (`secondaryUse`): a pairing's gateway and at least one hybrid node must read or modify a
stat, or switch on a mechanic, of the secondary tree, so the defect cannot come back.

### Per pairing (one line each)

Gunner as primary (the pattern; light touch):
- gunner+arc Conductive Ammunition: unchanged wiring (arc.charge, chargePerHit, discharge, jumps); keystone requirements unified.
- gunner+beam Target Lock: Deep Lock also shortens beam.lockTime; Searing Lock and Tracking Optics scale with beam.lockPower; Lock Volley reads beam.lockTime.
- gunner+cannon Detonator Rounds: explosions now read cannon.payload and cannon.radius (they used fixed 30% and 4); Packed Charges also adds explosion damage; Primed Crits, Shell Rounds, Limpet Rounds and Saturation Barrage use the Cannon mastery's explosion.
- gunner+missile Seeker Rounds: the gateway now reads the Missile mastery's re-targets and reach; Fan Tracking switches on Overkill Guard; Micro-Rockets and Swarm Fire use missile.seekReach. (It read nothing of s:missile before.)
- gunner+railgun Penetrator Rounds: the gateway mechanic now states the Railgun mastery's pierces and damage loss (railgun.passes, passLoss).

Missile Launcher as primary:
- missile+gunner Belt-Fed Launcher: rewired onto the Gunner mastery's wind-up (gunner.windUp, windTime, windHold) in place of private feed stats; Long Belt, Heavy Feed, Steady Feed and Missile Hail modify the wind-up.
- missile+cannon Double Detonation: unchanged wiring; Airburst renamed (Overhead Detonation); distances in range units.
- missile+railgun Piercing Pursuit: unchanged wiring; Tungsten Core renamed (Sabot Casing).
- missile+arc Storm Carrier: unchanged wiring; Relay Warhead now revokes the blast and the sparks instead of setting them to 0.
- missile+beam Focused Warheads: Lens Charge (was Deep Focus) also shortens beam.lockTime; Lock Relay reads beam.lockKeep; Superheated Warheads scales with beam.lockPower; Thermal Execution revokes the blast.

Railgun as primary (rewritten):
- railgun+arc Conductive Spine: the spine's share is the Arc mastery's jump damage (arc.jumpShare, set to 25% by the gateway), it jumps on with arc.jumps and arc.jumpRange, and pierced enemies gain Arc charge (x3); Live Wire and Branching Spine modify arc.jumpShare and arc.jumps; Ground Fault reaches arc.jumpRange.
- railgun+missile Seeking Slug: turns, reach and post-turn damage are missile.redirects, missile.seekReach and missile.redirectBonus (private turns, seekRadius and turnBonus removed).
- railgun+gunner Rail Burst: every slug counts for the Gunner mastery's hit counter; Tracer Slug and Drumfire fire on gunner.nth; Quick Coils and Rail Gatling are the mastery's wind-up (private spin and tracer stats removed).
- railgun+cannon Detonator Slug: explosions are cannon.payload (20% via the gateway) within cannon.radius (2); Sympathetic Charge switches on the Cannon mastery's Chain Reaction; Concussion Line uses cannon.concussion; Terminal Charge revokes the row of explosions.
- railgun+beam Focal Line: focus marks became the Beam mastery's Lock (each pierce is 1 s of Lock, full at beam.lockTime, scaled by beam.lockPower); Long Exposure shortens beam.lockTime; Focal Point adds Lock strength.

Arc as primary (rewritten):
- arc+cannon Cascade Detonation: the final explosion is cannon.payload (40% via the gateway) plus a private share per jump, within cannon.radius; Stunning Cascade uses cannon.concussion; Wide Cascade, Final Charge and Detonation Loop change cannon.radius.
- arc+beam Lightning Tether: tether growth is the Beam mastery's Lock (fills in half of beam.lockTime, bonus scaled by beam.lockPower); Accumulator shortens the Lock; private ramp stats removed.
- arc+gunner Storm Volley: every bolt counts for the hit counter; Spark Spray and Hammer Bolt fire on gunner.nth (Hammer Bolt sets it 2 lower and scales with gunner.countPower); Storm Gatling is the mastery's wind-up.
- arc+missile Seeker Sparks: spark reach is missile.seekReach (x2 via the gateway) and spark damage missile.carryDamage; Far Sparks and Relentless Bolt widen missile.seekReach.
- arc+railgun Lancing Arc: lances pierce railgun.passes enemies losing railgun.passLoss (2 and 60% via the gateway); Focused Lance and Lance Chain lower passLoss; Overshoot pierces with the same numbers; Breaching Current is the mastery's Exit Wound (railgun.exposed).

Cannon as primary (rewritten; all five used private numbers only):
- cannon+beam Thermal Lance: each emitter holds the Beam mastery's Lock (beam.lockTime x0.75 so it fills in the emitter's 3 s; bonus scaled by beam.lockPower); Focused Emitters shortens the Lock; the keystone named like the pairing became Lance Emitters.
- cannon+arc Conductive Shrapnel: arcs are arc.jumps within arc.jumpRange at arc.jumpShare (30% via the gateway), blasts charge enemies (x4) so discharges work; Grounding uses arc.shockTime and Shock; Live Shrapnel and Capacitor Shell modify jumps and jump damage.
- cannon+gunner Autoloader: the loader is the Gunner mastery's wind-up; the gateway halves gunner.nth (a cannon fires few shells); Rattle and Hammer Cycle fire on the hit counter; Double Shot switches on the mastery's Hit Counter itself.
- cannon+missile Guided Shells: re-targeting is missile.redirects within missile.seekReach (Second Pass adds a re-target); Stalker Shell is the mastery's Relentless Pursuit (missile.carryOn, carryDamage); fragments seek within missile.seekReach.
- cannon+railgun Penetrator Shells: pierces and loss are railgun.passes and railgun.passLoss (40% via the gateway); Hardened Tip and Tunnel Shell modify them; Breaching Charge revokes piercing.

Beam as primary (rewritten):
- beam+cannon Thermal Rupture: the rupture is a Cannon mastery explosion: cannon.payload x5 (of the beam's damage per second) within cannon.radius x1.5, build-up shortened by cannon.fuse (Pressure Valves); Blast Front adds to payload and radius; Critical Pressure halves the radius.
- beam+gunner Rotary Lens: the spin is the Gunner mastery's wind-up read as damage (fire rate is only the tick rate on a beam); Stray Bolts fire on gunner.nth ticks; Bolt Storm lowers the hit counter and revokes Focus.
- beam+missile Hunter Beam: the pursuit range is missile.seekReach and spark damage missile.carryDamage; Long Leash and Tireless Chase extend missile.seekReach.
- beam+railgun Lancing Beam: pierces and loss are railgun.passes and railgun.passLoss (2 and 60% via the gateway); Back Burn lowers the loss; Endless Line revokes Focus instead of zeroing it.
- beam+arc Ion Channel: arcs are arc.jumps within arc.jumpRange at arc.jumpShare (30% and 6 via the gateway); Overload Discharge uses arc.discharge and arc.jumps and revokes the steady arcs; Hot Current and Conductive Haze modify the shared jump stats.

### Per weapon (own trees)

- Gunner: stagger became stun (Stun Rounds); armour penetration became armour ignored; limits on armour shred.
- Cannon: stops became stuns, throws became pushes; distances in range units; limits on bomblets, crack (max 20% per stack), crack stacks, breaching round count, the Cannon mastery's payload, radius, fuse (min 20%), chain links; Title Case for every mechanic.
- Missile Launcher: the blast is its own mechanic (Warhead), so Seeker Battery, Thermal Execution and Relay Warhead revoke it; the Missile mastery's tag is now a mark; re-target reach in range units (8, capped at 24); Quick Loader renamed.
- Railgun: goes/passes through became pierces; limits on armour ignored, pierces (integer), damage loss (0 to 100), wake slow (0 to 60), lines; the mastery's armour stat is labelled "Breach: armour ignored" so it never shares a label with a primary's armour stat on one tower; Shock Stop renamed.
- Arc: the Arc mastery's Chain Reaction renamed (Runaway Current); limits on fork and stun chance, jumps, cascade depth (max 5), charge; Title Case.
- Beam: stagger became stun; Burn-Through node renamed after its mechanic (Exposed); Focused Laser revokes Afterglow instead of zeroing it.

## 2. Limits and switches

Every chance and armour share now carries `max: 100`, every loss and slow `min: 0` (slows max 60), every count
`integer` with a floor. `revokes` replaces "set to 0" wherever a keystone removes a mechanic:

| Node | Revokes |
|---|---|
| p:missile/seeker-battery, x:missile+beam/thermal-execution | missile.warhead (the blast) |
| x:missile+arc/relay-warhead | missile.warhead, missile+arc.storm |
| x:railgun+cannon/terminal-charge | railgun+cannon.detonate |
| x:cannon+railgun/breaching-charge | railgun.passThrough, cannon+railgun.pierce |
| x:beam+gunner/bolt-storm, x:beam+railgun/endless-line | beam.focus |
| x:beam+arc/overload-discharge | beam+arc.ion |
| p:beam/focused-laser | beam.afterglow |

Kept as numbers (a number of the mechanic, not the mechanic): Kinetic Spike's and Lance Chain's "no damage
loss", Singularity Lens's "a switch keeps no Lock", Tunnel Shell's loss.

## 3. Glossary (one word per concept)

| Concept | Word | Retired |
|---|---|---|
| The enemy cannot move or act for a time | stun ("stuns it for 0.3 s"; label "Stun") | stagger, stop |
| Speed lowered for a time | slow ("slowed by 25% for 1 s") | |
| Moved back along its path | push back (label "Push-back") | throw back, knockback in texts |
| An attack goes on through an enemy | pierce ("pierces 2 enemies"; "damage lost per enemy pierced") | pass through, go/punch through, penetrate |
| Area damage of the primary's own explosive impact (Cannon shell, missile) | blast ("blast radius") | |
| Any added explosion (Cannon mastery, death, rupture, relay, pairing charges) | explosion, explodes | burst (for damage) |
| A burst of fire (several shots at once) | burst (Rail Burst) | |
| Share of armour not counted | armour ignored ("ignores 30% of armour") | armour penetration, armor |
| Takes more damage from this tower | mark (Missile, Missile mastery, Exit Wound, Ionize) | tag |
| Takes more damage from every tower | exposed (Beam's Exposed, Lock Mark, armour crack) | |
| The Beam's own ramp on one target | focus | |
| The meter the Beam mastery lends | Lock ("full Lock", "Lock strength") | focus mark |
| Arc: the meter on an enemy, its release, its hops | charge, discharge, jump | |
| One application of a primary's damage (shell, missile, slug, bolt, beam tick) | hit | |
| Fire rate up while firing without a pause (Gunner mastery) | wind-up (the Gunner's own is spin-up) | spin, feed, ramp |
| Every Nth hit does something (Gunner mastery) | the hit counter | |
| Distances | range units, 4 to a tile, written as plain numbers ("within 8") | tiles |
| Changes | "+15%", "-30%" (ASCII minus), "+10 points" for additive shares, "x0.5" for a factor, "2x" for a value of a multiplier stat as the sheet prints it, "0.3 s" | − |

Rank and gateway texts state the whole effect at that rank with numbers and units and end without a full stop
(the README's "Fire rate +15%"). Mechanic texts and tradeoffs are sentences. Names are in Title Case.

## 4. Renames (old to new)

Duplicates (the owner's or the weapon's own name kept, the other changed):

| Old | New | Kept by |
|---|---|---|
| Quick Loader (p:missile) | Rapid Racks | p:cannon |
| Airburst (x:missile+cannon keystone) | Overhead Detonation | p:cannon |
| Chain Reaction (s:arc keystone and mechanic) | Runaway Current | s:cannon |
| Long Pursuit (x:arc+missile) | Far Sparks | s:missile |
| Relentless Pursuit (x:beam+missile keystone) | Tireless Chase | s:missile |
| Pursuit (mechanic beam+missile.pursuit) | Hunter Beam (the pairing's name) | s:missile |
| Tungsten Core (x:missile+railgun) | Sabot Casing | p:railgun |
| Deep Focus (x:missile+beam) | Lens Charge | p:beam |
| Deep Focus (x:railgun+beam) | Focal Depth | p:beam |
| Burn-Through (p:beam node) | Exposed (its mechanic's name) | x:railgun+beam |
| Meltdown Chain (x:beam+cannon keystone) | Pressure Cascade | Meltdown, x:cannon+beam |
| Thermal Lance (x:cannon+beam keystone) | Lance Emitters | the owner's pairing Thermal Lance |
| Over-Penetration (x:gunner+railgun) | Piercing Crits | Overpenetration, p:railgun |
| Overpenetration (x:arc+railgun) | Overshoot | p:railgun |
| Exit Wound (x:beam+railgun) | Back Burn | s:railgun |
| Wide Blast (x:arc+cannon) | Wide Cascade | p:cannon |

Renamed on 12 December 2026 (element names, concept/docs/next/RENAMES.md): High Voltage -> Heavy Arc, Overload -> Boosted Bolt, Static Link -> Arc Link, Overload Rounds -> Boosted Rounds, Overload Power -> Boost Power, Overload Discharge -> Boosted Discharge, Static Charge -> Quick Sparks, Volatile -> Death Explosion, Chain Reaction (s:cannon) -> Domino Blasts, Heat (beam.focus) -> Focus, Kept Heat -> Kept Focus, Lance Heat -> Lance Burn, Lock Heat -> Lock Burn, Split Focus -> Split Lock, Overfocus -> Hard Lock, Critical Pressure -> Critical Strain, Pressure Cascade -> Strain Cascade, Rising Pressure -> Rising Strain, Chain Pressure -> Spreading Strain; Singularity Lens removed.

Vocabulary and style: Stagger Rounds (p:gunner) to Stun Rounds; Tagging (s:missile) to Tracking Mark; Shock Stop
(p:railgun) to Impact Stun; Concussive Blast (x:arc+cannon) to Stunning Cascade; Relay Burst (x:cannon+arc) to
Relay Explosion; Title Case for Homing Missiles, Pod Missiles, Cannon Mastery, Dead Zone, Second Breakup, Armour
Crack, Plunging Fire, Breaching Round, Short Fuse, Shaped Charge, Chain Reaction, Step-Up Coils, Static Build-Up,
Jumping Bolt, Stunning Shock, Static Link, Death Spark, Charge and Discharge, Jumping Hits and the Cannon pairings'
mechanics (each now named like the node that grants it).

Node ids that changed with their names (the screens and the book generate from the data and refer to none of
them): p:missile/rapid-racks, s:missile/tracking-mark, s:arc/runaway-current, x:gunner+railgun/piercing-crits,
x:missile+beam/lens-charge, x:missile+railgun/sabot-casing, x:missile+cannon/overhead-detonation,
x:railgun+beam/focal-depth, x:arc+cannon/wide-cascade, x:arc+cannon/stunning-cascade, x:arc+missile/far-sparks,
x:arc+railgun/overshoot, x:cannon+beam/lance-emitters, x:cannon+arc/relay-explosion, x:beam+cannon/pressure-cascade,
x:beam+missile/tireless-chase, x:beam+railgun/back-burn.

## 5. One shape for every pairing tree

- Hybrid nodes in row 0 (three at columns 0.5, 2.5, 4.5 or four at 0.5, 2, 3.5, 5), one per primary path where the
  pairing has a node per path; each needs 4 points in that path (or 6 in the primary tree) and 3 (or 5) in the
  secondary tree; no node-to-node requirements; 1 to 3 ranks of 2 or 3 points.
- Alternative keystones side by side in row 2 (two at 1.5 and 3.5, three at 0.5, 2.5, 4.5), each costing 5 and
  needing exactly level 20, 10 points in the primary tree, 6 in the secondary tree and 4 in the pairing tree.
  Before, the Gunner asked no primary points, the Missile 2 pairing points, the Arc and Cannon only level and
  pairing points, the Beam 8 and 4.
- Pairing budgets: 10 to 14 points besides keystones (all 30 are inside).
- Every pairing has a comment on how it plays with each of the primary's three specializations (checked by hand).

## 6. The lint (src/rpg/model/lint.ts) and its test

Six checks were added; everything that was there is kept.

- `visibility`: every `Mod.stat`, every mechanic parameter and every `{stat}` placeholder resolves to a stat on a
  tower that can own it (core, the primary's, the secondary tree's, or that pairing's); grants and revokes likewise;
  placeholders only in mechanic texts.
- `names`: every name in the game is unique; a node and a mechanic it grants, a pairing and a mechanic its gateway
  grants, and a weapon and its root count as one thing. Names in Title Case.
- `secondaryUse`: see section 1.
- `texts`: every rank text and gateway text states the numbers its mods carry (as the value, the total from the
  base, the percentage of a factor, or a number word such as "twice", "half", "all", "no").
- `vocabulary`: the retired words of the glossary, rank texts without a closing full stop, stat labels unique on
  each tower, counts as integers (warning).
- `layout`: section 5, and node costs within the README's ranges in every tree.

`tests/rpg_data.test.ts` runs every check per weapon as before, and plants one defect per new check in a copy of
the catalogue to prove each is caught.

## 7. Direct DPS (for the lead; not balanced)

Level 1 is a new tower. Level 40 is one specialist per specialization, bought through the model: `newBuild(w, 40)`,
the plan to the keystone (`planTo`, the cheapest legal path), then the primary-tree node with the best direct-DPS
gain per point, one at a time, until the 40 points are spent. Primary tree only, no secondary. Direct DPS counts
crits at their expected value and nothing conditional.

| Weapon | Level 1 | Specialist 1 | Specialist 2 | Specialist 3 |
|---|---:|---:|---:|---:|
| Gunner | 504 (48 x 10/s) | Gatling 2,337 (95 x 21.8/s) | Autocannon 2,326 (258 x 8.0/s) | Sniper 2,868 (364 x 4.3/s, crit 27% x4.0) |
| Cannon | 378 (240 x 1.5/s) | Heavy Artillery 1,691 (1,579 x 1.0/s) | Cluster Cannon 1,001 (395 x 2.4/s) | Siege Cannon 1,639 (1,093 x 1.4/s) |
| Missile Launcher | 473 (150 x 3/s) | Swarm Launcher 2,984 (152 x 16.8/s) | Cruise Missile 2,238 (1,328 x 1.4/s) | Seeker Battery 4,026 (474 x 4.8/s, crit 32% x3.4) |
| Railgun | 420 (160 x 2.5/s) | Hypervelocity 2,629 (443 x 5.6/s) | Mass Driver 2,957 (1,277 x 2.2/s) | Multi-Rail 2,074 (403 x 4.9/s) |
| Arc | 347 (110 x 3/s) | Chain Lightning 952 (209 x 3.9/s) | High Voltage 1,511 (473 x 2.7/s) | Tesla Network 810 (237 x 2.9/s) |
| Beam | 420 (400/s) | Focused Laser 1,147 | Sweeping Laser 1,076 | Pulsed Laser 1,777 (crit x3.4) |

Outliers for the lead:
- Seeker Battery (4,026) is the strongest single-target specialist by far: about 1.4x the best Gunner and 1.8x
  the Gunner's Gatling, from damage x1.25 plus +15% crit and +0.5x crit damage on top of the Guidance path's crit
  nodes. Its tradeoff (no blast) costs nothing in direct DPS.
- Swarm Launcher (2,984) and Mass Driver (2,957) sit above every Gunner specialist while also having area (blast,
  pods) or piercing, which the README says should be paid for with less direct DPS.
- Arc specialists (810 to 1,511) and Cluster Cannon (1,001) are lowest; they pay for chains, links and bomblets
  as designed, but Tesla Network at a third of a Gunner is a large gap.
- Beam specialists read low (1,076 to 1,777) because their Focus ramp (up to +270% for Focused Laser) is
  conditional and does not enter direct DPS; the sheet underrates the Beam until the fight measures it.
- The level-1 spread is fine (347 to 504); the Gunner's 504 is the yardstick's 480 with its 5% crit counted.

## 8. Open questions for the owner

1. Stun or stagger? Your Autocannon description says "stagger"; the edit uses "stun" everywhere for "the enemy
   cannot move or act for a time". Say if you prefer "stagger".
2. The Beam's direct DPS leaves out Focus, its whole identity. Should the character page show a "sustained on one
   target" number next to direct DPS for ramping weapons?
3. Gunner mastery on a Beam: fire rate is only the tick rate, so Quick Cycle and Wind-Up add hits, not damage.
   Rotary Lens reads the wind-up as damage. Should fire-rate nodes on a Beam always turn into damage?
4. Scaling convention: pairings scale shared numbers in the gateway (x3 charge on a Railgun, x5 explosion damage
   for Thermal Rupture, half the hit counter on a Cannon). Thermal Rupture's hybrid texts then state their change
   before that scaling, and the before/after preview shows the result. Acceptable, or should such pairings keep
   their own number on top of the shared one?
5. Two pairings now read the Beam mastery's Lock in a new way: Lightning Tether (each tether fills Lock in half the
   mastery's Lock time) and Thermal Lance (each emitter fills Lock in three quarters of it). Is "Lock" right for
   the owner's "grows stronger the longer it holds" and "embeds emitters"?
6. Distances are now written in range units (4 to a tile) everywhere, as range is. Would players read tiles better?
7. "Mark" (more damage from this tower) and "exposed" (from every tower) stack across trees (Missile mark, Exit
   Wound, Ionize, Beam Exposed, Lock Mark, armour crack). The fight will need one cap for damage taken.
8. The Gunner mastery's gateway grants nothing by itself; each pairing picks wind-up, the hit counter or a fire-rate
   change. Is that the intended "repetition", or should the gateway always switch on the hit counter?
9. Secondary path names repeat node names (the Gunner mastery's path "Hit Counter" and its node "Hit Counter").
   Paths were left out of the unique-name rule; should they be renamed?

## 9. Not resolved

- The per-pairing comment on the three specializations is checked by hand, not by the lint (comments are not data).
- The text check proves that every mod's number appears in its text; it cannot prove the reverse (that every number
  written in a text comes from a mod or a base), so texts without mods were read by hand.
- No balance: the DPS outliers above are reported, not corrected.
