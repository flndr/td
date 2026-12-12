# Build brief: enemies, waves, bosses and sharper guns (the lead)

The owner, 12 December 2026: "I gave you 2 new markdown files to build and adjust the game. Launch as many agents as
you can and build all that." The element file is built (`ELEMENTS_BUILD.md`). This brief is for the other file,
`../BFG_ENEMY_SYSTEM_OWNER_SPEC.md` (the enemy system and progression), and for the owner's wish that the six guns
feel different. Everything in it gets built now, by many agents at once.

## Authority, in this order

1. `../BFG_OWNER_DECISIONS.md`: the owner's answers of 12 December. They override everything below.
2. `../BFG_ENEMY_SYSTEM_OWNER_SPEC.md`: the owner's specification (13 archetypes, defences, targeting, spawning
   rules, modifiers, tiers, formations, waves, bosses, acceptance criteria, fairness rules).
3. This brief and `../BFG_UPDATE_PLAN.md` with `data/plan.json` and `data/plan-overrides.json` (the lead's
   settlement of the design reports; `plan-overrides.json` replaces report values where it has one).
4. The design reports as the working design: `ENGINE.md` (how the fight changes), `COMBAT.md` and
   `data/combat.json` (the guns' numbers, the enemies' numbers), `WAVES.md` and `data/waves.json` (generator, 100
   waves, formations, modifiers, bosses), `SCREENS.md` (mock-ups in the scratch folder `next/ui/`), `ART_A.md`,
   `ART_B.md`, `ART_C.md` (concept models in `art/rpg/world/next/`), `REVIEW.md` (where the reports disagreed:
   section A's "Settle" lines and the table "Number mismatches / Use" hold, except where the owner decided
   otherwise).

## Two rules from the owner that every agent follows

- **No balance passes.** "Don't do balance passes all the time. I didn't tell you to do that." Build to the numbers
  that are written down (below, `plan-overrides.json`, COMBAT, WAVES). Tests prove that rules work (armour takes
  its bite, a shield comes back after a second, nothing spawns from something spawned), not how strong something
  is. Nobody tunes numbers in loops, nobody runs boards of bots to chase a target. If a written number is plainly
  broken (a wave nobody can pass, a tower that does nothing), say so in your report with one measurement; do not
  start tuning. The bots must still be able to play a whole run without errors.
- **Fairness, by rule and by test**: enemies never disable, damage, weaken or re-aim a tower; no complete
  immunity (every defence leaves at least 12.5% of a hit; every repair is capped); nothing fast is released near
  the base; nothing spawns from something spawned; every spawner has a stated maximum.

## Ids (fixed; use exactly these)

- Archetypes: `grunt` (today's mite), `swarm` (swarmling), `runner`, `juggernaut` (new), `bulwark` (brute),
  `sentinel` (shield), `revenant` (new), `phantom` (new), `splitter`, `carrier` (new), `broodmother` (new), `medic`
  (healer), `guardian` (new). Families: standard (grunt, swarm, runner), heavy (juggernaut, bulwark), energy
  (sentinel, revenant, phantom), spawner (splitter, carrier, broodmother), support (medic, guardian).
- Offspring: `splitling` (Splitter), `drone` (Carrier), `hatchling` (Broodmother and the Hive), `spark` (the
  Volatile modifier). Player-facing: Splitlings, Drones, Hatchlings, Sparks.
- Bosses: `harvester` (today's boss; mini-boss on waves 10, 30, 50, 70, 90), `leviathan` (20), `aegis` (40), `hive`
  (60), `overlord` (80), `colossus` (100).
- Modifiers: `reinforced`, `hardened`, `energized`, `regenerative`, `accelerated`, `resistant`, `unstoppable`,
  `volatile` (eight; Resistant and Unstoppable stay two). Tiers: `normal`, `enhanced` (1 modifier), `elite` (2),
  `champion` (3). Today's `champion` enemy kind becomes the tier.
- Targeting, nine modes: First, Last, Strongest, Weakest, Fastest, Support, Shielded, Armoured, Crowd (area
  weapons). Today's "Near" goes; a saved tower that had it gets First. Each weapon starts on a sensible one
  (Cannon and Missile: Crowd; Railgun and Beam: Strongest; the others: First).
- Formations, 13: assault, flood, blitz, column, siege, energy (Energy Assault), infestation, breakthrough, convoy,
  brood, phalanx, ghost (Ghost Wave), invasion.

## Settled numbers (the ones the reports disagreed on)

| Subject | Value |
|---|---|
| Armour | in reference hits (a standard Gunner bullet of the wave): None 0, Low 1, Medium 4, High 8. A hit loses that much, but always keeps at least a quarter of itself. Bulwark High, Guardian Medium, Carrier and Broodmother Low, Juggernaut none. Hardened: +2. Composition cap 10. |
| Armour and lasting damage | a beam meets armour once per quarter second on that quarter second's damage; burning, zones, pools and elemental damage over time ignore armour (elements size their damage from what landed) |
| Shields | every ordinary shield comes back 1 s after the last hit at 50% a second; Sentinel's shield = its health, Guardian's = half; Energized 50%; total shield multiplier of a tower between 0.5 and 3; damage over time hurts shields but does not reset their clock |
| Shield multipliers of the guns | Arc and Beam x2 against shields, Railgun x0.5, the others x1 |
| Repair | Revenant 8% of its health a second; Medic 10% a second to the 4 most hurt within 1.5 tiles, never itself, never a boss; Regenerative 1.5% a second; all repair an enemy receives capped at 10% of its health a second |
| Protection | Guardian 30% within 1.5 tiles, Overlord 30% within 2.5 tiles; never added up: the strongest counts; never on itself |
| Cloak | Phantom: 3 s visible (the last 0.6 s is the warning), 2 s hidden, the whole group in one rhythm. Nothing aims at a hidden enemy (no pick, no re-target, no chain jump); blasts, zones, lines, burns and shots already flying still hit |
| Offspring | Splitter: 3 Splitlings at 30% of a Grunt's health; Carrier: 10 Drones at 10%; Broodmother: 2 Hatchlings every 4 s, 12 at most, at 10%; Hive: Hatchlings, 4 every 3 s (6 below half health), 80 at most; Volatile: 3 Sparks at 20%. All walk at 80% of a Grunt's speed, appear at or behind the parent, ease in from the parent's speed over 1 s, can be hit at once, are not hit by the blast that killed the parent, never spawn, pay no gold (the parent pays for all); experience 2/3 parent, 1/3 offspring |
| Alive limit | 450; 30 places of it are kept free for offspring (they wait up to 2 s) |
| Status resistance | Resistant: status effects last half as long; Unstoppable: slows half as strong; cap 50% on top of today's boss rule; no hidden resistance on heavies |
| Modifiers and tiers | Reinforced (health +60%) from wave 19, replacing today's random elites; the other seven from wave 52 on, one new one every two to four waves, each first alone on Grunts; Elite from 71, Champion from 90 (health x1.5). On the board a tier shows by outline, size and mark; a modifier by its mark; no new body per modifier |
| Bosses | Colossus three phases (100 to 66% plated High, 66 to 33% shielded, 33 to 0% regenerating 2% a second); Overlord: aura and guard, no heal of its own, half damage while 3 or more of its guard live; the Harvester carries modifiers from wave 50 (Enhanced 50, Elite 70, Champion 90); Medics never heal bosses |
| Speed growth | everyone's speed grows to x1.2 by wave 100 |
| Run | a campaign of 100 designed waves, the same for everyone; a win screen at wave 100; endless after it for whoever wants (the generator continues; a boss every tenth wave in the order Leviathan, Aegis, Hive, Overlord, Colossus, a rank stronger per round) |
| Wave bar | names the one defence that matters (ARMOUR, SHIELD, CROWD ...) with marks and counts; the formation's name and question live in the wave panel and the book |
| Art memory | bosses: 8 facings, states as overlays or small extra frames, one boss decoded at a time, about 35 MB decoded each at most; 16 facings only for Juggernaut, Carrier, Broodmother; 8 for everything else, offspring included |

## The six guns (the owner: "why is the cannon shooting like a machine gun? This is meant to be slow firing, heavy damage")

Level-1 ladders (COMBAT 2.1 and 2.3 give every form; shots a second / damage a hit / range in tiles): Gunner 12 /
40 / 3; Arc 2.5 / 130 / 2.75 (5 jumps at 50%); Missile one salvo of 2 every 2 s (0.5 salvos a second), 340 a missile, range 5; Cannon 0.8 / 480 / 4; Railgun 0.5 /
1,430 / 5.5 (its rails glow for 0.5 s only after a pause; it ignores 40% of armour); Beam continuous, cold 250 a
second growing to 625 over 3 s, range 3.5 (it keeps half its Focus on a new target).

New, because the level-1 numbers alone do not hold once a tower is levelled:

- **A rhythm band per gun that nothing can break**, whatever lanes, forms, second weapons, synergies or elements
  are bought: the final shots a second of the main weapon are clamped to Gunner 12 to 30; Arc 2.5 to 4; Missile 0.5
  to 0.8 salvos (a salvo is 2 missiles); Cannon 0.8 to 1.2; Railgun 0.5 to 0.75. (A form may state its own band inside the same spirit:
  COMBAT's forms that are slower than their gun stay slower.) Fire rate bought above the band is not lost: it
  turns into damage per shot at the same worth (rate x damage is kept).
- **The Speed lane on the slow guns** (Cannon, Railgun, Missile, Arc): half of each step is fire rate, half is
  damage per shot, and the text says both. On the Gunner it stays fire rate. The Beam's Speed lane stays as it is.
- **The Gunner as a second weapon on a slow gun** adds salvos (two or three shells, slugs or missiles at once,
  then the gun's normal pause), not a faster stream; synergies that multiplied fire rate (Rolling Barrage x2.6 and
  its like) become bigger or more salvos inside the band.

## Files and who owns them

| Part | Owner | Files |
|---|---|---|
| The fight's enemy framework: archetypes as data, abilities, the damage pipeline (armour, shields, protection, repair cap), targeting modes, spawning, modifiers and tiers, the views for screens and renderer, saves, bots; the worked examples; the guide "How to build an enemy" at the end of this file | ENGINE | `src/rpg/contract.ts`, `src/rpg/sim/contract.ts`, `src/rpg/sim/fight.ts` and what it is split into, `src/rpg/sim/rules.ts`, `src/rpg/sim/enemies/core/**`, `src/rpg/data/enemies/index.ts` and `kit.ts`, `scripts/rpg-bots.ts`, `scripts/rpg-balance.ts`, `tests/rpg_enemies_core.test.ts`, existing fight tests |
| One family of enemies each (after the guide exists) | five family owners | `src/rpg/data/enemies/<archetype>.ts`, `src/rpg/sim/enemies/<archetype>.ts`, `tests/rpg_enemy_<archetype>.test.ts` |
| Modifiers and tiers | one owner | `src/rpg/data/enemies/modifiers.ts`, `src/rpg/sim/enemies/modifiers.ts`, its test |
| Bosses | boss owners | `src/rpg/data/enemies/boss-<id>.ts`, `src/rpg/sim/enemies/boss-<id>.ts`, tests |
| Waves: formations, the generator, the 100 waves, endless, the preview data | WAVES | `src/rpg/sim/waves.ts`, `src/rpg/sim/waves/**`, `src/rpg/data/waves/**`, `tests/rpg_waves*.test.ts` |
| The guns' shared rules (bands, the Speed lane rule, salvos) and the Cannon as the worked example; the guide "How to convert a gun" | GUNS | `src/rpg/model/**` (the band clamp, lint), `src/rpg/data/weapons/cannon.ts`, `src/rpg/sim/mechanics/cannon/**`, `tests/rpg_sim_cannon.test.ts`, `tests/rpg_model.test.ts` |
| One gun each (after the guide exists) | five gun owners | `src/rpg/data/weapons/<weapon>.ts`, `src/rpg/sim/mechanics/<weapon>/**`, `tests/rpg_sim_<weapon>.test.ts` |
| Game art of the enemies and bosses, baked from the concept models | ART | `art/rpg/world/**`, `public/art/rpg/world/**`, `src/rpg/art/world.ts` (generated), `src/rpg/art/manifest.ts` |
| The board: enemy looks (shield, cloak, aura, tier and modifier marks, spawning, healing, boss phases), boss bar | VIEW | `src/rpg/view/**` |
| The screens: wave bar and panel, enemy card for the new enemies, targeting picker, boss line, the wave-100 win screen and endless | SCREENS | `src/rpg/ui/**`, `src/rpg/game/**` |
| Element fixes from the review (`ELEMENTS_REVIEW.md`) | CORE | `src/rpg/sim/elements/**`, `src/rpg/data/elements/**`, element tests, `src/rpg/model/lint.ts` (element part) |
| Book, website, README | BOOK | `src/rpg/book/**`, `src/site/**`, `README.md` |

## Order

1. Now, at once: ENGINE (framework, worked examples, guide), GUNS (rules, Cannon, guide), WAVES (generator and
   data against the ids above), ART (bakes), CORE (element fixes).
2. When ENGINE's guide exists: the family owners, modifiers, bosses, VIEW, SCREENS. When GUNS' guide exists: the
   five gun owners.
3. Then: book and website, one verification from a clean copy, the playable version for the owner.

## Rules for every agent

- **No git.** The lead commits. Stay inside your files. Scratch work goes to
  `/tmp/claude-0/s/158573741181/scratchpad/build/<your name>/`.
- Many agents work at once: `bunx tsc --noEmit` or a test may be red because someone else is mid-edit. Wait a
  minute and run again; fix only what is yours; say what stayed red.
- Nothing that exists may break without a reason written here: the six weapons with their forms, second weapons
  and synergies keep their mechanics (their numbers and rhythm change as said above); the eight elements keep
  working; a run saved before this must still load (a tower's build above all).
- Every number is data, every player-facing text plain, British spelling, no em dashes. Everything original:
  nothing from another game or a film; the word "Tesla" never in player-facing text.
- Your final message to the lead (a hand-back report): what you built, what is tested, what is missing or weak,
  what you need from another owner, with paths.

## How to convert a gun (GUNS, the pilot; the Cannon is the worked example)

Written by GUNS on 12 December 2026 after converting the Cannon. Five owners each convert one gun from this
section: Gunner, Missile Launcher, Railgun, Arc, Beam. The shared rules are built and tested; you only change your
gun's data, mechanics and tests. Build to the numbers below. No balance passes, no boards, no calibrations.

### What is already built (do not rebuild it)

- **The rhythm band** (`src/rpg/model/band.ts`). `WeaponDef.band` and a form's `NodeDef.band` (`{ min, max }`, shots
  a second of the main weapon; contract type `RhythmBand`). The model clamps the bought fire rate to the band on the
  sheet (`engine.ts computeStats`) and moves the rest into damage per shot, rate x damage kept; the sheet keeps
  `rate.min`, `rate.max` and `rate.bought` in `sheet.stats`, and the fire-rate line says in words when the band cut
  in ("its fastest; the fire rate bought beyond it adds 25% damage per shot"). The fight clamps again where a tower
  fires (`fight.ts`, `liveRhythm`): this tick's live multipliers (spin, wind-up, barrage ...) can never break the
  band; what they add beyond it becomes this tick's damage. A form's own band replaces the gun's while it is owned.
  A gun without `band` is not clamped (the Beam, and your gun until you add it).
- **The lint** (`src/rpg/model/lint.ts`, check `rhythm`): no band yet is a warning; once your gun has a band, (1) only
  the Speed lane and the forms may change `rate`; every upgrade, gateway, pairing lane, synergy and bar that changed
  `rate` is an error until it is converted; (2) on a slow gun (Cannon, Railgun, Missile, Arc) every Speed step is
  `rate` pct x and `damage` pct x, the same x, and its text names both ("Fire rate +5%, damage +5%"); the Gunner's
  Speed stays fire rate alone; the Beam has no band.
- **The pipeline stats** `armourPen` (0 to 1), `shieldMult` (default 1), `windUp` (s before the first shot after a
  pause) are ENGINE's `PIPELINE_STATS` (`src/rpg/contract.ts`). The model puts them on every sheet; the sheet shows
  one only when it differs from its default. Set them in your `base` and in node mods by these names; do not declare
  them in your stats (the lint refuses a redeclaration) and you need not list them in `base` when they are default.
  GUNS chose this over adding them to the core set, so no other gun's lint goes red while it is unconverted.
- **The tests that walk every build** (`tests/rpg_model.test.ts`, "rhythm bands"): for every gun with a band, every
  form with its upgrades, alone and with every second weapon, each synergy with its bar and the pairing lane full, at
  level 40 with the Speed lane full: on the sheet the rate is inside the band (the form's own where it has one), rate
  x damage and direct DPS equal the same build without bands, the words appear; in the fight (12 s against a dense
  line that never dies, wind-ups full) the main weapon's attacks a second stay inside the band. They start testing
  your gun the moment you add `band`. Default targeting is ENGINE's (`DEFAULT_TARGETING` in `src/rpg/sim/contract.ts`).

### The steps, in order

1. **Base and band** in `src/rpg/data/weapons/<gun>.ts`: `base` damage, rate, range (range units, 4 to a tile) and
   the pipeline stats from the table below; `band` on the WeaponDef. Update the root's text and the file's header.
2. **Speed lane**: slow gun: `Fire rate +${5 * r}%, damage +${5 * r}%` with both mods 'pct' (full Speed is x1.5 rate,
   so 10 steps take the level-1 rate to the band's top; the band holds the rest). Gunner: keep fire rate.
3. **Forms**: change their `rate` and `damage` mods to the table's numbers (as multipliers on the new base); give a
   form that is meant to be slower or faster than its gun its own `band` (the table gives it; the convention is
   level-1 rate to 1.5 x it, like the gun). Texts state every number (the lint checks); a rate may be stated as the
   result ("0.5 shells a second"), which the lint accepts as base x factor.
4. **Everything else that touched fire rate** (your checklist below): a synergy, bar, lane, gateway or upgrade that
   multiplied `rate` becomes damage, salvos or shots per salvo at the same worth (rate x damage kept); a pure fire
   rate tradeoff (x0.8) becomes the same damage tradeoff (damage x0.8, "Damage -20%"). A mechanic that raised
   `live.rate` may stay (the fight's band turns it into damage) but the Gunner as second weapon on a slow gun must add
   salvos (next point).
5. **The Gunner as your second weapon** (slow guns): the gateway stops granting `gunner.windUp` (it raises the fire
   rate) and grants your pairing's own salvo mechanic, which reads `gunner.windUp`, `gunner.windTime` and
   `gunner.windHold` (the lint's "secondaryUse" wants the gateway to read the Gunner's stats). The Cannon's pattern
   (`x:cannon+gunner`, `src/rpg/sim/mechanics/cannon/pairs.ts`, `loader`): every attack is a salvo of
   `<pair>.salvo` shots (gateway: 2 at 50% each), repeats `SALVO_GAP` apart at the target; the wind-up grows the
   damage of every shot (`live.damage`) to +`gunner.windUp` at full wind-up; synergies that multiplied fire rate add
   a shot to the salvo and multiply the salvo shot's damage so that shots x share equals the old shots x rate x
   damage (Rolling Barrage: 3 x 50% x 2.6 became 3 x 130%). Copy it and keep your pairing's idea.
6. **Mechanics** (`src/rpg/sim/mechanics/<gun>/**`): only where the data's meaning changed (salvos, a stat renamed).
   Read stats, never hardcode numbers.
7. **Tests** (`tests/rpg_sim_<gun>.test.ts`): change the tests whose rhythm changed (they read numbers from the data,
   so most only need their expectations of `rate` and salvo counts rewritten); add tests like the Cannon's "p:cannon:
   the rhythm band" (level-1 numbers; Speed full reaches the band's top; each form's band; a build above the band
   says so; a live x5 fire-rate stand-in still fires at the band's top with the rest in damage). Watch tests of other
   guns that place your gun at a fixed distance: a new range moves enemies in or out of reach (the Cannon's 4 tiles
   broke one Missile test, `Pursuit on the Cannon`: its enemy B now stands inside the Cannon's reach; the Missile owner re-places it).
8. **Checks**: `bunx tsc --noEmit`; `bun test tests/rpg_data tests/rpg_model tests/rpg_sim_<gun>`; then
   `bun test tests/rpg_`; and one bot game: `bun scripts/rpg-bots.ts --policy=human --seeds=1` must end without an error.

### The numbers (COMBAT.md 2.1 and 2.3; the lead's ladders; level 1, before lanes)

Range in tiles (x4 = range units). "Band" is shots a second of the main weapon (the Missile: salvos a second).

| Gun / form | Rate | Damage | Range | Band | Other numbers |
|---|---|---|---|---|---|
| **Cannon** (done) | 0.8 | 480 | 4 | 0.8 to 1.2 | blast 1 tile at 40% |
| Heavy Artillery (done) | 0.5 | 1,776 (x3.7) | 4 | 0.5 to 0.75 | impact x10, blast 1.5 tiles at 55%, stun 0.4 s, armourPen 1, no shots closer than 1.5 tiles |
| Cluster Cannon (done) | 1.0 | 432 (x0.9) | 4 | gun's | 8 bomblets of 35%, impact and blast x0.65 |
| Siege Cannon (done) | 0.9 | 2,448 (x5.1) | 6 | gun's | blast 0.75 tile at 40%, +3% per range unit beyond 8 |
| **Gunner** | 12 | 40 | 3 | 12 to 30 | instant bullets; Speed stays fire rate |
| Gatling | 18 at once, 30 at full spin (1.5 s) | 104 (x2.6) | 3 | gun's | one glance at 70%; drop its own -30% against armour (`gunner.apDamage`) |
| Autocannon | 6 (x0.5) | 620 (x15.5) | 3 | 6 to 9 | armourPen 0.4 (replaces `gunner.armorPen` 40), every 4th hit stuns 0.6 s |
| Sniper | 2.4 (x0.2) | 780 (x19.5) | 4.5 (x1.5) | 2.4 to 3.6 | crit 15% x3, first shot at a new target crits |
| **Missile** | 1 salvo of 2 every 2 s (0.5 salvos a second) | 340 a missile | 5 | 0.5 to 0.8 salvos | homing 3.5 tiles/s, blast 0.6 tile at 40% |
| Swarm Launcher | 1.43 salvos of 4 (one every 0.7 s) | 150 | 5 | gun's | spread over 6 enemies, blast 70% |
| Cruise Missile | 0.45 single missiles | 1,900 | 7 | 0.45 to 0.72 | 2.1 tiles/s, at the toughest enemy |
| Seeker Battery | 0.6 salvos of 3 (one every 1.7 s) | 1,560 | 5 | 0.6 to 0.96 | crit 20% x2.5, marks +20%, a kill flies on 2 times, no blast |
| **Railgun** | 0.5 | 1,430 | 5.5 | 0.5 to 0.75 | pierces 3 (-20% each), armourPen 0.4, shieldMult 0.5, windUp 0.5 |
| Hypervelocity | 1 (x2) | 530 | 6.9 | 1 to 1.5 | pierces 13, no loss |
| Mass Driver | 0.5 | 3,600 | 5.5 | gun's | armourPen 1, windUp 0.8, +15% per enemy pierced |
| Multi-Rail | 0.8 | 530 x 3 rails | 5.5 | 0.8 to 1.2 | the target takes all 3 |
| **Arc** | 2.5 | 130 | 2.75 | 2.5 to 4 | 5 jumps at 50% within 1.5 tiles; shieldMult 2 |
| Chain Lightning | 2.5 | 105 | 2.75 | gun's | 8 jumps at 50%, +90% of the hit per jump, jump range 1.9 tiles |
| High Voltage | 1.75 (x0.7) | 600 | 2.75 | 1.75 to 2.8 | 2 jumps at 80%, 20% stun 0.3 s, +100% to stunned |
| Arc Network | 1.9 | 107 | 2.75 | 1.9 to 3.0 | 5 jumps; links 520% a second, 8 links |
| **Beam** | continuous | 250 a second | 3.5 | none | heat +50% a second to +150%, keeps 50% on a new target, shieldMult 2 |
| Sweeping Laser | continuous | 540 a second | 3.5 | none | 3 more within 2 tiles at full damage; heat to +75%, keeps half |
| Pulsed Laser | 2 pulses a second | 1,440 a pulse | 3.5 | none | crit damage x3.5 |
| Focused Laser | continuous | 760 a second | 3.5 | none | heat +125% a second to +460%, a new target starts from 0 |

Decided by the lead (Missile): COMBAT's design holds: a salvo of 2 missiles every 2 s, 340 a missile (340 a second at level 1, one
missile a second on average); the band is 0.5 to 0.8 salvos a second.

### Your checklist: everything in your files that touches fire rate today (listed from the data on 12 December)

Speed lanes today are "Fire rate +10% a step" on every gun; forms are in the table above.

- **Gunner**: `p:gunner/speed` stays fire rate (12 x 2 = 24 at full, inside 12 to 30). Spin-Up (`gunner.spinMax`,
  live rate) stays; the band caps it at 30. Overflow / Coolant (`gunner.overflow`, "fire rate over the cap turned into
  damage") is now what the band does for everyone: retire it or turn it into damage per bullet at full spin.
  `x:gunner+cannon/saturation-barrage` (rate x0.9) and `x:gunner+railgun/kinetic-spike` (rate x0.9): damage x0.9.
  `gunner+beam` Lock Rate (`gunner+beam.lockRate`, live rate): may stay (band). The Sniper's "bosses +50%"
  (`gunner.bossDamage`): the owner decided it becomes a bonus against enemies with a lot of health.
- **Missile**: `p:missile/speed`: half and half. `p:missile/deep-magazines` (+24% fire rate a rank): damage +24%, or
  a missile more per salvo at rank 3. Barrage (`missile.barrageRate`, live rate while 6 enemies are in range): a
  missile more per salvo while they are. `missile+gunner` gateway (grants `gunner.windUp`): salvos (step 5).
  `x:missile+gunner/lane` (wind-up): salvo damage. `x:missile+gunner/missile-hail` (rate x1.8, wind-up +20): +1
  missile a salvo and shot damage so that the worth is x1.8. `x:missile+gunner/reload-surge` (rate x0.9),
  `x:missile+cannon/overhead-detonation` and `shockwave-warhead` (x0.85), `x:missile+railgun/endless-pursuit` (x0.65),
  `x:missile+beam/orbital-strike` (x0.8): the same factor on damage.
- **Railgun**: `p:railgun/speed`: half and half. `x:railgun+missile/return-run` (rate -30%),
  `x:railgun+cannon/rolling-charge` (-20%), `x:railgun+beam/held-line` (-30%): the same on damage. `railgun+gunner`
  gateway (grants `gunner.windUp`): salvos of 2 slugs (step 5). `x:railgun+gunner/lane` (wind-up +30): slug damage at
  full wind-up. `x:railgun+gunner/stitch-line` (bursts of 3, rate x3): keep the bursts of 3 (they are repeats in
  `mechanics/railgun/gunner.ts`), drop the rate x3, the slugs carry it. `x:railgun+gunner/rail-gatling` (wind-up +40,
  "+65% fire rate"): +65% slug damage at full wind-up, or a third slug in the salvo.
- **Arc**: `p:arc/speed`: half and half. `x:arc+beam/tether-web` (rate x0.85), `x:arc+gunner/hammer-bolt` (x0.8),
  `x:arc+gunner/scatter-volley` (x0.75): the same on damage. `arc+gunner` gateway (grants `gunner.windUp`): salvos of
  2 bolts (step 5); `x:arc+gunner/lane` (wind-up +25): bolt damage at full wind-up.
- **Beam**: no band. `p:beam/pulsed-laser` (rate x0.1): 2 pulses a second (rate x0.2 of the tick rate 10; the damage
  stays a second's worth). `beam+gunner` wind-up already adds damage, not rate: nothing to do. The Beam's armour is
  counted per quarter second by ENGINE (not your rate).

### What not to touch

The band code, the lint's weapon part and `tests/rpg_model.test.ts` (GUNS); the fight's damage pipeline, armour,
shields, targeting and `fight.ts` (ENGINE; GUNS added only the `liveRhythm` call where a tower fires); the element
part of the lint (CORE); other guns' files, including their pairings with your gun as the second weapon (each gun's
file holds the pairings where it is the primary). Mechanic names and ids stay unless a word would mean two things.

## How to build an enemy (ENGINE)

The framework is built and runs the whole game: the waves come from WAVES' generator (`campaignWave`), every enemy
is data plus abilities, and the bots play whole runs (to wave 131, through the campaign's win into endless) without
errors. Four worked examples are complete with data, code and tests: `grunt` (data only), `bulwark` (armour),
`sentinel` (shield), `splitter` with `splitling` (an ability with offspring); the `harvester` is the boss example.
Medic, Swarm and Runner are written with the brief's numbers so that today's enemies keep working (their owners
take them over). Everything else is a **stub**: listed, typed, safe; it walks as a Grunt with its own name.

### Where things are

| What | File | Owner |
|---|---|---|
| Ids and data shapes (`EnemyDef`, `AbilitySpec`, `ModifierDef`, `TierDef`, `BossDef`, `BossPhase`, `DefenceWord`) | `src/rpg/contract.ts` | ENGINE |
| The ability API (`EnemyCtx`, `EnemyAbilityImpl`), what the screens read | `src/rpg/sim/contract.ts` sections 1, 2 and 5 | ENGINE |
| Your enemy's data | `src/rpg/data/enemies/<id>.ts` (bosses `boss-<id>.ts`) exporting `ENEMY` (or `BOSS`) | you |
| Your enemy's own abilities, if the core ones are not enough | `src/rpg/sim/enemies/<id>.ts` exporting `ABILITIES` | you |
| Your tests | `tests/rpg_enemy_<id>.test.ts` | you |
| Helpers: `defineEnemy`, `defineBoss`, `ARMOUR`, `ARMOUR_CAP` | `src/rpg/data/enemies/kit.ts` | ENGINE |
| Core abilities (`heal`, `protect`, `cloak`, `onDeath`, `lay`), `defineAbility`, `num`, `str` | `src/rpg/sim/enemies/core/abilities.ts` | ENGINE |
| The runtime (cadence, repair cap, protection, offspring queue, phases) | `src/rpg/sim/enemies/core/runtime.ts` | ENGINE |
| Composition (tier and modifiers, the caps) | `src/rpg/sim/enemies/core/compose.ts` | ENGINE |
| Targeting score (`scoreFor`, `isHidden`, `speedNow`) | `src/rpg/sim/enemies/core/targeting.ts` | ENGINE |
| Test helpers | `src/rpg/sim/enemies/core/testkit.ts` | ENGINE |
| Run-wide numbers (`SHIELD`, `REPAIR_CAP`, `PROTECT_CAP`, `STATUS_FLOOR`, `SHIELD_MULT`, `BEAM_PACKET`, `REJUDGE`, `WINDUP_PAUSE`, `OFFSPRING`, `CAMPAIGN`, `GRUNT_SPEED`, `speedScale`, `gruntHp`) | `src/rpg/sim/rules.ts` | ENGINE |

You never edit the index files (`data/enemies/index.ts`, `sim/enemies/core/all.ts`): every id already has its files.

### The steps, in order

1. Read the brief's settled numbers for your enemy (above), then `COMBAT.md` and `plan-overrides.json`.
2. Write `src/rpg/data/enemies/<id>.ts` like `bulwark.ts`: remove `stub`, fill every field of `EnemyDef` (player-facing
   `name`, `plural`, `line`, `rule` with numbers, the bar's `word`; `hp` and `speed` against a Grunt; `armour` in
   reference hits with `ARMOUR.none/low/medium/high`; `shield` as a share of its health; `repair` a share a second;
   `threat`, `gold`, `gate`, `radius`, `pack`, `art` (today's sprite until ART bakes yours: `mite`, `runner`,
   `swarmling`, `brute`, `shield`, `splitter`, `healer`, `boss`); `support: true` for Medic and Guardian).
3. Health, speed, armour, shield and repair need NO code: the core runs them. Abilities go in `abilities` as
   `{ id, ...params }`. Use a core ability when it fits:
   - `heal { radius 1.5, every 1, share 0.1, targets 4 }` (Medic): never itself, never a boss, through the cap.
   - `protect { radius 1.5, share 0.3 }` (Guardian, Overlord): the strongest counts, never on the giver, never on a
     boss, at most 50%; it ends in the tick its giver dies or the enemy leaves the radius (`EnemyView.protectFrom`).
   - `cloak { visible 3, hidden 2, warn 0.6 }` (Phantom): one rhythm per wave, counted from the wave's start.
   - `onDeath { of, count, hp, spacing 0.17, back 0 }` (Splitter, Carrier, Volatile): offspring at and behind.
   - `lay { of, every, count, max, hp, back 0.3, half }` (Broodmother, Hive): `half` = how many below half health.
4. If you need behaviour the core abilities do not have, write a module in `src/rpg/sim/enemies/<id>.ts`:
   ```ts
   import { defineAbility, num } from './core/abilities';
   export const pulseShield = defineAbility({
     id: 'guardian.pulse',                 // '<your id>.<what>': unique
     every: (p) => num(p, 'every', 2),     // cadence in seconds (per enemy; the first at a random phase)
     passive: true,                        // keeps running while stunned (default false: pauses)
     pulse(x, e, p, s) { for (const o of x.near(e.x, e.y, 1.5)) if (o !== e) x.protect(e, o, 0.2, 2.1); },
   });
   export const ABILITIES = [pulseShield];
   ```
   and name it in your data: `abilities: [{ id: 'guardian.pulse', every: 2 }]`.
5. Write `tests/rpg_enemy_<id>.test.ts` (see "How to test"), then run `bunx tsc --noEmit`,
   `bun test tests/rpg_enemy_<id>`, `bun test tests/rpg_` and one bot run (`bun scripts/rpg-bots.ts --policy=human
   --seeds=1 --max=60`).

### The ability API (`src/rpg/sim/contract.ts` section 5)

Hooks, all optional, each gets `(x: EnemyCtx, e: Foe, p: your params, s: Float64Array of 4 numbers zeroed at spawn)`:
`spawn` (at spawn, offspring too), `tick` (every 1/60 s: timers only, no queries), `pulse` (at `every(p)` seconds,
first after `first(p)`), `hurt(..., dealt)` (after a hit landed on it), `death(..., killer)` (it died: release
offspring here). Readers for the screens: `left(e, p, s)` (offspring it can still release), `gives(p)` (protection it
gives and its radius), `cloakIn(x, e, p, s)` (seconds to its cloak's change).

`EnemyCtx`: `time`, `dt`, `near(x, y, r)` (alive enemies, hidden ones included), `repair(e, amount, from)` (the only way
to heal: capped, never above full or a passed boss line; `from` = the healer, null for own regeneration; emits
'heal'), `protect(giver, e, share, seconds)`, `release(parent, id, n, { hp, spacing, back })` (the only way to spawn;
refused for an offspring parent and for a non-offspring id), `cloak(e, hidden, next)`, `warn(e, seconds)`,
`show(e, x1, y1, r)` (an 'effect' event named after the archetype), `grunt(e)` (a Grunt's health of e's wave),
`waveStart(e)`, `random()` (seeded).

Pausing: a stun or a freeze pauses every non-`passive` ability (its timer waits); `passive` ones keep going.

### Rules the core enforces (you cannot break them, and must not work around them)

- **The damage pipeline**, in this order: extra damage taken (marks and exposed, one cap +100%); **protection** (the
  strongest aura or boss phase, at most 50%); the **shield** with the tower's total shield multiplier kept between 0.5
  and 3 (weapon stat `shieldMult` x the hit's); **armour on what reaches health only**: a hit loses the armour
  (reference hits x the wave's reference hit, after shred and penetration: the weapon stat `armourPen` plus the
  hit's own), keeps at least a quarter; a **beam** meets armour once per quarter second on that quarter second's
  damage (`BEAM_PACKET`), whatever its tick rate; **lasting damage** (burning, zones, links) ignores armour; elemental
  damage meets it only through its own `armorIgnore` (the elements pass 1). The minimum any hit keeps: 12.5%.
- **Shields** come back 1 s after the last hit at 50% a second; lasting damage hurts a shield without resetting that
  clock. Events `shieldDown` and `shieldUp`.
- **Repair**: all repair an enemy receives (its own `repair` and every healer) is capped strictly: in any one second at
  most 10% of its health (`REPAIR_CAP`, a sliding second: over T seconds at most 10% x ceil(T)). Its own regeneration
  reads the elements' regeneration cut, healing by another the healing cut. `EnemyView.repair` is what it really
  receives a second now (its regeneration while below its line, plus the healing of the last second, capped).
- **Cloak**: nothing selects a hidden enemy: no tower pick, no aim hook's choice, no re-target of a flying shot, no
  carry, no chain jump, no `ctx.nearest` / `ctx.strongest` / `ctx.inRange`; a launch at it becomes a shot at its
  place. Geometry still hits it: blasts, zones, lines, pierce, burns, shots already flying, `ctx.near`, `ctx.line`.
- **Offspring**: at or behind the parent (`parent.d - back - k x spacing`), easing in from the parent's speed over 1 s,
  immediately targetable, released after the tick's actions (the blast that killed the parent never hits them),
  never from an offspring, never with a modifier, no gold (the parent pays), experience 2/3 parent and 1/3 shared by
  all the offspring it can release. 30 of the 450 alive places are kept for them; one waits at most 2 s for a place,
  then is dropped and counted (`stats.droppedBy.offspring`). An offspring's data must have `family: 'offspring'`
  and `speed` at most 1 (`defineEnemy` checks).
- **Status resistance**: `statusTime` (Resistant: durations x 0.5) and `slowPower` (Unstoppable: slows x 0.5) on top of
  the boss rule, never below 0.5 (`STATUS_FLOOR`). Resistant shortens stuns, slows, tower burns and stacking damage
  over time, and marks, exposed and shred tags; the element core reads `EnemyView.statusTime` for the element
  statuses. Push-back is a movement, not a status: Resistant leaves it alone.
- **Speed** grows to x1.2 by wave 100: ONE curve, the wave generator's (`SPEED_SCALE` in src/rpg/data/waves;
  `rules.speedScale` reads it, `WaveSpec.speedScale` is the same number).
- **Repeats and launches at a hidden enemy**: a queued `ctx.repeat` that comes due at a hidden enemy turns to the
  tower's own target, or else goes at the place where the hidden one stands; a launch at one becomes a shot at its
  place. The hidden bit (`ST_HIDDEN`, `EnemyView.hidden`) changes in the same tick as the cloak.
- **Beam damage through `ctx.damage`** (a fan, a spill): pass `DamageOpts.beamTicks` (the beam's ticks a second) and
  armour meets it once per quarter second like the beam's own ticks.
- **Targeting** (nine modes, `TARGET_MODES`): Support picks enemies with `support: true` or giving protection; Shielded
  the most shield; Armoured the most armour; all three fall back to First. Re-judged 4 times a second (`REJUDGE`;
  First every tick); a valid target is kept between. A tower's `windUp` (seconds) delays its first shot after a pause
  of `WINDUP_PAUSE` without a target (activity 'charging').
- **The guns' rhythm band** (GUNS, `src/rpg/model/band.ts`): where a tower fires, `liveRhythm(stats, live.rate)` clamps
  its live fire rate to its gun's band and turns the rest into that shot's damage. No gun leaves its rhythm, whatever
  is bought or active; anything that moves the fire code keeps this one call.
- **Tough** (`EnemyView.tough`, rules.ts `TOUGH` = 4): the one meaning of "a big enemy" for the guns: a boss, or an
  enemy whose maximum health is at least 4 times its wave's Grunt health. Elite and Champion are tiers, never sizes.
- **Status classes** (the boss rule `STATUS_RULE`): 'boss' for bosses, 'champion' for the Champion tier, 'large' for an
  archetype whose body (`radius` in its data, not the tier's drawn size) is 0.2 tiles or more, 'normal' otherwise.
- **Choosing among enemies in a mechanic**: `ctx.near(x, y, r, exclude, true)` leaves hidden enemies out (pass it
  when the list picks a target: a jump, a seek, a launch); without it `ctx.near` is geometry (areas) and keeps them.

### How to test (`src/rpg/sim/enemies/core/testkit.ts`)

`enemyBench()` gives a fight on a straight lane (an enemy at lane distance d stands at (4.5, d - 0.5)) with no tower;
`enemy(f, id, d, { hp, speed, tier, mods, shield, armourHits, abilities })` places one (still unless `speed`);
`strike(f, e, amount, { cause, armorIgnore, shieldMult, beamTicks, tower })` hits it without a tower;
`tower(f, weapon, { tile, level })`; `run(f, seconds)` returns the events (test spawns of one wave share one run, so a
Phantom group spawned by hand hides together); `ofType`, `alive(f, id)`. Test rules, not
strength: "a hit loses 8 reference hits", "the shield is back 1 s after the last hit", "nothing spawns from a
Splitling". `tests/rpg_enemies_core.test.ts` has an example of every rule above; copy from it.

Instrument (no tuning): `bun scripts/rpg-balance.ts archetypes --builds=<keys> --level=40 --ids=<id>,<id>` prints
what one tower of each build deals against a stream of each archetype (its own data), as a share of the health
offered (offspring health is not counted as offered, so spawners read above 100%).

### Limits

At most 6 abilities on one enemy (archetype, modifiers and boss phase together; `MAX_ABILITIES`), 4 numbers of state
each. Armour at most 10 reference hits after composition (`ARMOUR_CAP`), shield at most 3x health, speed at most 3
Grunts (offspring 1), repair at most 10% a second in the data. A pulse that queries (`near`) should run at most 4 times
a second.

### Forbidden

Anything that touches a tower (its damage, range, aim, rate, target): enemies never disable, damage, weaken or re-aim a
tower. Immunity of any kind, invulnerability (a boss's stagger included). Writing an enemy's `hp`, `shield`, `armor` or
`speed` from an ability (use `repair`, `protect`, `release`, `cloak`, or the data). Spawning from an offspring.
Something fast released near the base. Randomness other than `x.random()`. Time other than `x.time`.

## How to write a modifier (ENGINE; the modifier owner)

Data in `src/rpg/data/enemies/modifiers.ts` (`MODIFIERS`, `TIERS`), code (if any) in
`src/rpg/sim/enemies/modifiers.ts` (`ABILITIES`). Today all eight are stubs (`stub: true`: they change nothing). A
`ModifierDef` changes an enemy by numbers: `hp` (x), `speed` (x), `armour` (+ reference hits), `shield` (+ share of
health), `repair` (+ share a second), `statusTime` (x, Resistant 0.5), `slowPower` (x, Unstoppable 0.5), and may add
`abilities` (Volatile: `[{ id: 'onDeath', of: 'spark', count: 3, hp: 0.2 }]`); `threat` (x), `from` (first wave),
`mark` (the glyph the board and the card show), `line`. Compatibility: `notFamilies`, `notEnemies`, `notWith`; the
core also never puts a modifier on an offspring, never lets a stub enemy use one, and clamps the result (armour 10,
shield 3x, speed 3 Grunts, status multipliers 0.5). The tiers (`TIERS`: enhanced 1 modifier, elite 2, champion 3 with
health x1.5; drawn size x1, x1.2, x1.35) are data the core reads; WAVES' generator decides which enemy gets which
tier and modifiers and already counts their health (`WaveGroup.hp`), so `hp` of a modifier matters for test spawns
and for WAVES' numbers. Test with `enemy(f, 'grunt', 7, { tier: 'enhanced', mods: ['hardened'] })` (a test spawn
composes its health with its tier and modifiers unless the test gives `hp`).

**One source for where a modifier goes**: this file (`notEnemies`, `notFamilies`, `notWith`, and `group` with
`withMost`: Accelerated takes at most one durability modifier and never goes with Unstoppable). The wave generator
reads it (src/rpg/data/waves `notOn` is derived from it; `modsValid` checks `notWith` and `withMost`) and the fight
refuses the same combinations (compose.ts). Change it here only.

## How to build a boss (ENGINE; the boss owners)

The worked example is `src/rpg/data/enemies/boss-harvester.ts`. A `BossDef` is an `EnemyDef` with `family: 'boss'`,
`phases` and `stagger` (and optionally `guard`). Write `src/rpg/data/enemies/boss-<id>.ts` with `defineBoss`; code in
`src/rpg/sim/enemies/boss-<id>.ts`.

- **Health**: WAVES' generator sizes the boss (`WaveBoss.hp`); `hp` in the data is used by test spawns only (x10 a
  Grunt's health).
- **Phases by health**: `phases[0].at` is 1; each next phase begins when health falls to its `at` (0.66, 0.33 ...). Its
  `armour`, `shield` (a share of max health, refilled at the change), `repair`, `protect` (at most 0.5) and `speed`
  replace the boss's own; its `abilities` run in that phase only (with the boss's own). One hit that crosses two lines
  runs both changes in order, one `phase` event each. Phases **never heal back**: repair stops at the line passed.
- **Stagger**: `stagger` seconds after each health phase change the boss walks at `staggerSpeed` of its speed (0 stands
  still; default 0.5) with `ST_STAGGERED` and `ST_WARN`; it is never invulnerable.
- **Its own shield rule**: a phase (or cycle step) may give `shieldDelay` (seconds without a hit before it regrows) and
  `shieldRegen` (share of the full shield a second): a boss keeps its own numbers, not the ordinary 1 s and 50%.
  `takes` (0.25 = +25%) is extra damage taken in that phase, under the one cap on extra damage taken.
- **Phases by time** (the Aegis): `cycle: { steps: [{ name, line, seconds, shield, shieldDelay, shieldRegen, takes,
  armour, repair, protect, speed, abilities }], warn }`. The steps repeat in order from its spawn; a step's fields
  override the current health phase's; each change emits `phase` (amount = the step index, name = its name, r = 1)
  and `warn` seconds before it the warning bit is set. `EnemyView.cycle`, `changeIn`, and the bar's `cycle`,
  `changeIn`, `phaseName`, `phaseLine` (the step's) follow it. A phase that repairs (the Colossus' last, 2% a second)
  is capped by REPAIR_CAP and never heals above the line it passed.
- **The module's damage-taken multiplier** (the Overlord): `x.takes(boss, mult)` from an ability of the boss, every
  pulse (it holds until set again): kept between 0.5 and 2; below 1 it counts as protection (the strongest counts,
  at most 50%), above 1 as extra damage taken. Ignored on anything but a boss. `x.guards(boss)` counts its living
  guard: `pulse(x, e) { x.takes(e, x.guards(e) >= 3 ? 0.5 : 1); }`.
- **Guards** (the Overlord): WAVES spawns them with the boss (`WaveBoss.guards`); the fight ties each to the boss
  (`EnemyView.guardOf` = the boss's id: the renderer finds a boss's guards as the alive enemies whose `guardOf` is
  its id, and draws the lines from them) and the bar counts the living ones. A tied guard walks at the boss's pace
  in a formation around it (0.2 to 1 tile ahead or behind, in spawn order); slows and stuns still hold it back, it
  catches up at no more than its own speed; when the boss dies it goes on alone. The "half damage while 3 or more
  guards live" is `x.takes(boss, ...)` from the boss's module (above). **Protection never covers a boss**: no aura,
  not even its own guard's; a boss's damage taken is its phases', its cycle's and `takes`. `EnemyView.takenMult`
  shows the module's multiplier and the protected bit is set while it is below 1 ("Guarded: half damage").
- **Spawner boss** (the Hive): the core `lay` ability with `max` and `half`. Its `lay.max` in the data is the ONE
  source of the most Hatchlings; WAVES' `WaveBoss.maxOffspring` is for its budget and must agree (a test checks it).
- **Modifiers on a boss**: the generator gives the Harvester tiers from wave 50; they compose like any enemy's, and
  the tier shows (`EnemyView.tier`, the bar's `tier`, drawn bigger).
- **Endless rounds**: "a rank stronger" per round means more health only (WAVES' `WaveBoss.hp`); the fight never
  reads `WaveBoss.rank`. Build no per-rank extras.
- **Ability state through phases**: at a health phase change an ability present before and after keeps its state and
  its rhythm (a counter of laid Hatchlings survives half health); new ones start fresh.
- **The bar** (`FightView.bossBar`) reads `name`, phase `name` and `line`, the thresholds, the guards. Test with
  `enemy(f, '<id>', 7, { hp: 1000 })`, `strike` past each line, and check `phase`, the numbers, the event, the line.

## What the screens and the renderer read (ENGINE)

Live objects of the fight, read each frame, no allocation, never kept past the frame.

**Each enemy (`EnemyView`, `FightView.enemies`)**: `arch` (EnemyId: data in `ENEMIES[arch]`: name, plural, line,
rule, word), `family`, `tier`, `mods` (bit i = `MODIFIER_IDS[i]`; marks from `MODIFIERS[id].mark`), `child`
(offspring), `kind` (the sprite until each archetype has its art: `ENEMIES[arch].art`), `r` (already x the tier's
size), `hp`, `maxHp`, `shield`, `maxShield`, `armourHits` (armour in reference hits: 0, 1, 4, 8, ...) and `armor`
(in damage), `repair` (share of its health a second it gets now), `hidden` (1 hidden), `cloakIn` (seconds to the
cloak's change; Infinity never), `offspringLeft` (-1 none), `protectGives` and `protectRadius` (draw one ring per
giver), `protectGets` (what protects it now), `phase` and `nextPhaseAt` (bosses), `speed`, `status` bits: the old
ones plus `ST_HIDDEN`, `ST_WARN` (about to hide, or a boss about to change), `ST_PROTECTED`, `ST_REPAIRING`,
`ST_STAGGERED`; `cycle` (a boss's step of its cycle by time, -1 none), `changeIn` (seconds to its next change by
time: its cloak or its boss cycle; Infinity none: for the ring around it), `takes` (extra damage taken from its
phase), `tough` (a boss, or at least TOUGH = 4 x its wave's Grunt health: "an enemy with a lot of health").
`FightView.enemyAt(x, y)` finds the enemy under a tap.

**The boss bar** (`FightView.bossBar`, null while no boss walks): `enemy`, `id`, `name`, `tier`, `hp`, `maxHp`,
`shield`, `maxShield`, `phase`, `phaseName`, `phaseLine`, `thresholds` (health shares for the marks, first 1),
`guards`, `staggered`, `cycle`, `changeIn` (seconds to its next step; Infinity for a boss without a cycle).

**The wave preview** (`FightView.nextWave()`): WAVES' preview passed through: `word` (the one defence for the bar:
ARMOUR, SHIELD, CROWD ...), `lines` (per archetype: `id`, `count`, `enhanced`, `elite`, `champion`, `mods`, `word`),
`boss`, `isNew` and `newRule` (the newcomer's one-line rule), `formation`, `question`, and WAVES' extras
(`formationId`, `newKind`, `marks`, `tiers`, `modifiers`, `text`). The old `groups` and `theme` stay for the old bar.

**The campaign** (`FightView.campaign`): `last` (100), `won`, `endless`. After wave 100 is cleared the event
`campaignWon` comes, no next wave is sent and `callWave()` is refused until `continueEndless()`.

**Events** (`FightEvent`): `offspring` (enemy = the offspring, x1,y1 = the parent's place, amount = the parent's id),
`heal` (enemy healed, x1,y1 = the healer, amount = health given), `shieldDown`, `shieldUp`, `cloakIn` and `cloakOut`
(amount = seconds until the next change), `phase` (amount = the phase index, name = its name), `campaignWon`;
`effect` with `name` = the archetype for an ability's own visual (`x.show`). `bossSpawn` as before.

**Targeting**: `TARGET_MODES` (nine, in the picker's order), `TARGET_LABELS` (First, Last, Strongest, Weakest,
Fastest, Support, Shielded, Armoured, Crowd), `FightView.modes(tower)` (Crowd only for area weapons),
`DEFAULT_TARGETING` per weapon. A saved 'near' loads as First.
