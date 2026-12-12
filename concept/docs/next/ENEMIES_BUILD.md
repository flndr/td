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
40 / 3; Arc 2.5 / 130 / 2.75 (5 jumps at 50%); Missile 1 pair / 340 / 5; Cannon 0.8 / 480 / 4; Railgun 0.5 /
1,430 / 5.5 (its rails glow for 0.5 s only after a pause; it ignores 40% of armour); Beam continuous, cold 250 a
second growing to 625 over 3 s, range 3.5 (it keeps half its Focus on a new target).

New, because the level-1 numbers alone do not hold once a tower is levelled:

- **A rhythm band per gun that nothing can break**, whatever lanes, forms, second weapons, synergies or elements
  are bought: the final shots a second of the main weapon are clamped to Gunner 12 to 30; Arc 2.5 to 4; Missile 1
  to 1.6 salvos; Cannon 0.8 to 1.2; Railgun 0.5 to 0.75. (A form may state its own band inside the same spirit:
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
