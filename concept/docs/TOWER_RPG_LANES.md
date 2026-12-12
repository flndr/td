# Tower RPG: lanes, forms, one addition (the rebuild of the skill trees)

Written by the lead on 2026-12-07 after the owner played the game on a phone. This file is the specification;
`concept/redesign/preview.html` is the picture of it (open it in a browser: a tappable mock of the tower's screen,
then the content). Where the two differ, this file is right: the owner changed three things after seeing the
preview (below).

## Why

The owner, after playing: "the regular skill tree for the base skills is rather complicated, and while the game
is quite hectic, I don't have time to read all the stuff"; "the lane should basically always be rather similar
for all the towers. We need a range lane, a damage lane, something like reload speed or fire rate. And for some
towers also development into single target and some into multi-target"; "most towers play quite similar, and the
play style, once the tower is upgraded, doesn't feel different to other towers"; "if I choose the missile as
specialization, this will add some kind of homing or tracking: we already have that, but it's not that clear in
the skill tree"; "when I click on a tower and then on specializations, I want to see the specialized images of
the resulting tower".

The owner's decisions on the lead's four questions:
1. Four lanes, the fourth one shared and called Spread. "We can make it in a way that you can't max out all the
   lanes. So maybe you can just max out 2 or so."
2. "I want the free choice at level 12" (any form, whatever lanes were pushed).
3. A second weapon adds one thing with one bar; "when you pick the synergy, you have to decide if you want the
   single target or the crowd edition, or it doesn't have to be either way, but you have to pick your synergy,
   and then you get a new bar to strengthen that synergy."
4. "I don't want to trigger anything during fight right now."

## The rules a player meets

- **Four lanes on every tower**, same place, colour and name: **Speed** (fire rate), **Power** (damage), **Reach**
  (range), **Spread** (hits more enemies, each weapon in its own way). Ten steps each, one point a step, no
  conditions. A tower has 40 points for everything, so nobody fills all four: a pure tower fills about two and a
  half, a tower with a second weapon about one and a half.
- **A form at level 12**: a free choice of the weapon's three forms (the 18 specialization keystones that exist),
  3 points, one per tower. Each form shows the picture of the tower it makes, one sentence, what it is best
  against, and its price.
- **Three upgrades per form**, three ranks each, one point a rank, open once the form is owned.
- **A second weapon from level 8** (2 points): it adds ONE thing to every attack, named by one word (Gunner:
  Rapid, Cannon: Explosive, Missile: Homing, Railgun: Piercing, Arc: Charged, Beam: Lock-on), and a **bar of five
  steps** that strengthens that thing. A pairing is called "<adds> <what the tower fires>": Homing Rounds,
  Explosive Slugs, Charged Beam.
- **A synergy from level 20** (3 points): the pairing offers two; the player picks one, and it comes with its own
  **bar of five steps**. Where a pairing allows, one of the two is for crowds and one for a single big enemy.
- Nothing is triggered by hand in the fight. A form's signature (the Autocannon's stun round, the Arc's overloaded
  bolt) fires by itself and must be visible.
- Resetting a tower's points stays free.

Budget, for the record: lanes 40, form 3, upgrades 9, second weapon 2 + 5, synergy 3 + 5 = 67 points of things for
40 points.

## The shape in the data (`src/rpg/contract.ts`: LANES, SHAPE, NodeDef.role/lane/best, WeaponDef.noun, secondary.adds)

**Primary tree `p:<w>`** has exactly these nodes:
- `p:<w>/root` as today (kind `root`).
- Four lanes `p:<w>/speed`, `/power`, `/reach`, `/spread`: kind `node`, `role: 'lane'`, `lane`, 10 ranks, cost 1
  each, no requirement beyond the root. Rank texts are stat lines ("Fire rate +30%"). The name of the first three
  is "Speed", "Power", "Reach" on every weapon; the fourth is named "Spread" too, and its rank text says what
  spreads on this weapon (below).
- Three forms: the keystones with the ids they have today (`p:<w>/<PATHS keystone>`), kind `keystone`, group
  `p:<w>/spec`, `path` = its PATHS id, `requires: [{ level: 12 }]` and nothing else, cost `[3]`, `best`, `tradeoff`.
- Nine upgrades, three per form: kind `node`, `role: 'upgrade'`, `path` = the form's PATHS id,
  `requires: [{ node: <that keystone> }]`, 3 ranks, cost 1 each. Keep the id of today's node where the upgrade is
  today's node.
- Nothing else. Every node of today that is not a lane, a form or an upgrade goes, with its mechanics and tests,
  unless its effect moves into a form (say so in the form's text) or into an upgrade.

**Secondary tree `s:<w>`** has one node: the gateway (2 points, level 8). `secondary.adds` is the one word,
`secondary.signature` the one sentence. Its other nodes, paths, stats and mechanics go.

**Pairing tree `x:<w>+<s>`** has exactly five nodes:
- `x:<w>+<s>/lane`: `role: 'lane'`, 5 ranks, cost 1 each: it strengthens what the gateway added on this weapon.
- Two synergies: kind `hybridKeystone`, one exclusive group, `requires: [{ level: 20 }]`, cost `[3]`, `best`
  ("Crowds", "One big enemy", or what fits), `tradeoff`.
- Two bars, one per synergy: `role: 'bar'`, `requires: [{ node: <its synergy> }]`, 5 ranks, cost 1 each: each step
  raises the numbers of that synergy.
- `PairDef.name` is exactly `${secondary.adds} ${primary.noun}`. `gateway.text` says what the addition does on
  this weapon in one sentence; `text`, `role` and `bullets` shrink to match (one short sentence each, bullets may
  be empty).

`col` and `row` stay in the contract; give them plain values (lanes row 1, forms row 2, upgrades row 3).

## Content

Spread, per weapon (reuse today's stats and mechanics where they exist):

| Weapon | Spread means | Today's basis |
|---|---|---|
| Gunner | bullets bounce on to another enemy (a chance, or a share) | Ricochet, Glancing Fire |
| Cannon | bigger blast | blast radius |
| Missile | pod missiles at other enemies | Pod Missiles |
| Railgun | each slug passes through more enemies | pierce |
| Arc | more jumps | jumps |
| Beam | enemies next to the target take a share of the beam | Spill |

Forms and their upgrades (names as in the preview; the owner of a weapon may change an upgrade where today's
mechanics say otherwise, but keeps three per form and the plain wording):

| Weapon | Form (best against) | Upgrades |
|---|---|---|
| Gunner | Gatling (Crowds) | Spin-Up, Ricochet, Coolant |
| | Autocannon (Armour) | Armour-Piercing, Stun Rounds, Shredder |
| | Sniper (Bosses) | Weak Point, Expanding Rounds, Kill Order |
| Cannon | Cluster Cannon (Crowds) | Packed Casing, Bomblet Charge, Second Breakup |
| | Heavy Artillery (Armour) | Shockwave, Aftershock, Recoil Blast |
| | Siege Cannon (Bosses, distance) | Plunging Fire, Giant Killer, Armour Crack |
| Missile | Swarm Launcher (Crowds) | Barrage, Ripple Fire, Deep Magazines |
| | Cruise Missile (Armour) | Long Flight, Penetrator Tip, Shock Blast |
| | Seeker Battery (Bosses) | Target Marking, Terminal Guidance, Long Pursuit |
| Railgun | Hypervelocity (Crowds) | Overpenetration, Sonic Wake, Lead Solution |
| | Mass Driver (Armour) | Tungsten Core, Momentum, Impact Stun |
| | Multi-Rail (Bosses) | Rail Sync, Wide Gauge, Lattice |
| Arc | Chain Lightning (Crowds) | Forking Bolt, Rebound, Sustained Current |
| | High Voltage (Armour, bosses) | Stunning Shock, Overload, Ionize |
| | Arc Network (Swarms) | Lingering Charge, Death Spark, More Links |
| Beam | Sweeping Laser (Crowds) | Broad Lens, Afterglow, Scorch |
| | Pulsed Laser (Armour) | Charge Coils, Shock Pulse, Overcharge |
| | Focused Laser (Bosses) | Deep Focus, Exposed, Hot Spot |

Renamed on 12 December 2026 (concept/docs/next/RENAMES.md): High Voltage -> Heavy Arc, Overload -> Boosted Bolt; the Beam's heat is its focus.

A form must work on a tower that bought nothing else: where today's keystone leans on a node that goes (the
Gatling's spin needs Spin-Up, the Cluster Cannon needs Bomblets, the Pulsed Laser needs the Capacitor), the form
grants that mechanic itself.

Synergies: of the two or three hybrid keystones a pairing has today, keep the two that measured best in round 2,
if possible one for crowds and one for a single big enemy; reword them (below); give each a bar.

## Wording (every text a player reads)

- A name says what the thing does, in one to three plain words. No brand-like or poetic names for small things.
- A lane's rank: a stat line. An upgrade's rank: one line of at most about 45 characters with its number.
- A form or a synergy: one sentence of at most about 90 characters that says how the tower fights now; `best`;
  and `tradeoff` as one short clause with its number ("Fire rate -45%").
- Mechanic texts (the full sheet) may stay longer, but lose every reference to nodes that are gone.
- Numbers in texts come from stats and mods (the lint enforces it), as today. Nothing from any existing game.

## Numbers

As balanced by the lead with the bots (2026-12-07; the measurements are in `TOWER_RPG_BALANCE.md`, section 6).

- **Lanes, a step:** Speed +10% fire rate, Power +14% damage, Reach +4% range. Spread by weapon: Gunner +10% chance
  that a hit bounces on, Cannon +5% blast radius, Missile pods (1, 2 from step 4, 3 from step 8, each (30 + 2 a
  step)% of the missile), Railgun +1 enemy pierced on odd steps and +1% damage per enemy pierced a step, Arc +1 jump
  at steps 1, 4, 7 and 10 and +3% jump damage a step, Beam 5% of the beam to the enemies next to the target a step.
  The Beam's fire rate adds nothing to a beam, so its Speed is damage x(1 + 8% a step), heat 20% faster a step and
  5% heat kept a step.
- **A step of a pairing is a step for the tower** (`src/rpg/data/pairstep.ts`, `PAIR_STEP`): every step of a
  pairing's lane and of a synergy's bar adds 5% damage besides what it does for the pairing, multiplied with the
  lanes as one more lane would be. Why: a second weapon takes 15 of the 40 points, one and a half lanes, and lanes
  multiply each other, so without this a tower with a second weapon was left behind the same tower without one
  in the middle of a run, whatever its pairing did. The weapon files write only the pairing's own effect; `paid`
  adds this part to the text ("...; damage +25%") and to the modifiers.
- **Forms** keep their multipliers of round 2, except the Arc's High Voltage (damage x5, was x4). The Arc's
  Rebound: jumps that come back to an enemy grow a third as fast as jumps that travel on, so the crowd form is not
  also the best boss killer; with Homing Bolts every enemy further away than a jump takes one leftover jump as a
  spark and the rest come back.
- **The run:** `DIFFICULTY` in `src/rpg/sim/rules.ts` was eased for the middle of a run (towers hold fewer
  multipliers at levels 12 to 30 than the old trees gave).

## Order of work and who owns what

1. **The pilot** converts the Gunner (its data file, its mechanics, its tests) and everything shared: the lint
   (`src/rpg/model/lint.ts`: new shape rules from SHAPE, old shape rules out), what the model needs
   (`src/rpg/model.ts`, `src/rpg/model/`), the core's tests where they use old nodes, the bots
   (`scripts/rpg-bots.ts`, `scripts/rpg-balance.ts`: policies and builds for lanes, forms, upgrades, second weapon,
   synergy, bar), and writes "How to convert a weapon" at the end of this file from what it learned.
2. **The screen** (at the same time): a new tower screen in `src/rpg/ui/` after the preview, and the shell
   (`src/rpg/game/`) around it; `concept/redesign/preview.html` is its picture.
3. **Five owners** convert Cannon, Missile, Railgun, Arc and Beam after the pilot's guide.
4. **The lead**: balance with the bots, the design book, the landing page, the readme, the published previews.
   Nothing goes live without the owner's word.

Saved runs of the old trees cannot be loaded into the new ones: a save from before this rebuild is discarded.

## How to convert a weapon

Written by the pilot after converting the Gunner. Follow it in order; the Gunner's files are the worked example
(`src/rpg/data/weapons/gunner.ts`, `src/rpg/sim/mechanics/gunner/`, `tests/rpg_sim_gunner.test.ts`).

1. **Primary tree, lanes.** Four nodes `p:<w>/speed|power|reach|spread`, kind `attribute`, `role: 'lane'`, `lane`,
   named Speed, Power, Reach, Spread, 10 ranks of cost 1, `requires: [{ node: 'p:<w>/root' }]` (or none), no path.
   Each rank is the WHOLE effect at that rank. The Gunner's helper and two lanes:
   ```ts
   const lane = (l, name, glyph, col, step) => ({ id: `p:gunner/${l}`, kind: 'attribute', role: 'lane', lane: l, name,
     glyph, col, row: 1, ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }] });
   lane('speed', 'Speed', 'rate', 1, (r) => ({ text: `Fire rate +${6 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 6 * r }] })),
   { ...lane('spread', 'Spread', 'split', 4, (r) => ({ text: `${10 * r}% of hits bounce on to another enemy`,
     mods: [{ stat: 'gunner.bounce', op: 'add', value: 10 * r }] })), grants: ['gunner.bounce'] },
   ```
   Spread's rank text says what spreads on your weapon. If Spread needs a mechanic, the lane grants it from rank 1
   and the steps raise its number (the Gunner's Bounce: a chance that a hit bounces on, new mechanic `gunner.bounce`).
2. **Forms.** Keep the three keystone ids of `PATHS`. Each: kind `keystone`, `exclusive: 'p:<w>/spec'`, `path` =
   its PATHS id, `requires: [{ level: 12 }]` and nothing else, `cost: [3]`, `best` ("Crowds", "Armour", "Bosses"),
   `tradeoff` as a short clause with its number and no full stop ("Fire rate -45%"). The rank text is the one
   sentence (about 90 characters) and carries the numbers; numbers of the tradeoff may stand only in the tradeoff.
   A form works alone: put in its `grants` every mechanic it used to lean on (Gatling grants `gunner.spinUp` and its
   glancing fire; the Autocannon grants `gunner.stagger` itself). Keep the round-2 mods.
3. **Upgrades.** Three per form: kind `attribute` (numbers only) or `mechanic` (it grants something), `role:
   'upgrade'`, `path` = the form's PATHS id, `requires: [{ node: 'p:<w>/<keystone>' }]` only, 3 ranks of cost 1.
   Keep today's node id where the upgrade is today's node (`p:gunner/ap-rounds`, `p:gunner/weak-point`). An upgrade
   that grants a mechanic the form already grants is fine (it links the names). Rank lines about 45 characters.
   Rank 1 may carry no mods when the mechanic's base numbers are the effect (`'Every 6th hit on one enemy is a crit'`).
4. **Delete** every other primary node. Then delete the mechanics only those nodes granted and the stats only those
   mechanics or nodes used, in the data AND in `src/rpg/sim/mechanics/<w>/` (remove the `defineMechanic` and its
   entry in the folder's list), and dead branches such as `ctx.has('<w>.gone')`. Search the whole `src/rpg/sim`
   for the deleted ids. The lint warns "nothing in the catalogue grants it" for a mechanic left without a node.
5. **Secondary tree.** `secondary.nodes` = the gateway only; `secondary.paths = []`; `secondary.adds` = your one
   word; `signature` one sentence. KEEP the secondary stats and mechanics that pairings read (yours as primary and
   the other weapons' `x:<other>+<w>`: search the data for `'<w>.` and `{<w>.`). Delete the rest with their code.
6. **Pairings** `x:<w>+<s>`, exactly five nodes, made with three small helpers (copy `pairLane`, `synergy`, `bar`
   from gunner.ts): `x:<w>+<s>/lane` (kind `hybrid`, `role: 'lane'`, 5 ranks of 1, no requirements: the gateway
   opens the tree); two synergies (kind `hybridKeystone`, `exclusive: 'x:<w>+<s>/keystone'`, `requires: [{ level:
   20 }]` only, `cost: [3]`, `best`, `tradeoff`); one bar per synergy (kind `hybrid`, `role: 'bar'`, `requires:
   [{ node: <synergy id> }]` only, 5 ranks of 1). Keep the synergy ids you keep. `name` = `<secondary adds> <your
   noun>`; `text`, `role` one short sentence; `bullets: []` is fine; the gateway text one sentence.
   Pick the two synergies from round 2 (`TOWER_RPG_BALANCE.md`), one for crowds and one for a big enemy where you
   can; the other hybrid nodes and keystones go with their mechanics and stats.
7. **Coverage.** `coverage()` must list every mechanic of your data as implemented and no implementation without
   data. Your test file's coverage test checks both and that every own stat is read by your mechanic code as a
   quoted literal; it fails on a stat you deleted from code but kept in data.
8. **Tests.** Keep `modOf`/`baseOf` (numbers from the data). Rewrite builds: a form is bought alone at level 40
   (`bench({ nodes: ['p:<w>/<keystone>', ['p:<w>/<upgrade>', 2]] })`), a synergy alone after `secondary`. Delete
   the fillers for path points and every test of a deleted node. Add one test per lane that is not a plain stat
   (Spread), one per upgrade that changes behaviour, the pairing lane and each bar (read its numbers with `modOf`).
9. **Lint rules that bite most** (`src/rpg/model/lint.ts`): `requirements` (no `{ tree, points }` anywhere now);
   `primary` "not part of the shape" (a leftover node); `forms` (requires exactly `[{ level: 12 }]`, cost `[3]`,
   exactly 3 upgrades with the form's path); `pairings` (the name rule; a bar per synergy; leftover hybrids);
   `texts` (every mod's number in the rank text: an `add` may state the value or base+value, a `mul` the factor
   or its percent; forms and synergies may use the tradeoff); `names` (Title Case, unique names; lanes exempt);
   `vocabulary` (no closing full stop in rank texts; retired words such as "stops", "goes through", "tiles").
10. **Checks.** `bunx tsc --noEmit`; `bun test tests/rpg_data.test.ts -t <w>` (your describe must be all green;
    the warnings it prints are wording lengths); `bun test tests/rpg_sim_<w>.test.ts`; `bun test tests/rpg_model.test.ts
    tests/rpg_sim.test.ts`. A quick view of every weapon's lint: run `lintWeapon` per weapon as the data test does.
11. **Bots** (only on boards of converted weapons): `bun scripts/rpg-bots.ts --policy=specialist|hybrid|human|casual|none
    --weapon=<w> --seeds=1`, or one build: `bun scripts/rpg-balance.ts board --build=<key> --seed=1`. Keys:
    `<w>/spec/<form>[/<lanes>]` and `<w>/hyb/<second>/<synergy>[/<form>][/<lanes>]`; `<form>` is a PATHS id or the
    keystone slug, `<synergy>` a slug or index, `<lanes>` e.g. `speed+spread`. Examples: `gunner/spec/gatling`,
    `gunner/spec/sniper/power+reach`, `gunner/hyb/arc/thunderstorm`, `gunner/hyb/cannon/1/heavy`. Do not tune.
12. **The Gunner as YOUR second weapon** (`x:<w>+gunner`, yours to convert). `s:gunner` is only its gateway now:
    the nodes Quick Cycle, Wind-Up, Momentum, Hit Counter, Heavy Repeats, Fast Count, Twin Trigger and Drumbeat are
    gone, so no requirement on `s:gunner` points can be met and their tests fail. The Gunner adds **Rapid**: the
    wind-up. Your pairing's gateway grants `gunner.windUp` (and may move `gunner.windUp`, `gunner.windTime`,
    `gunner.windHold` with mods); your lane raises those. Kept for you: stats `gunner.windUp`, `gunner.windTime`,
    `gunner.windHold`, `gunner.nth`, `gunner.countPower` and mechanics `gunner.windUp`, `gunner.count` (the Hit
    Counter, no longer granted by the Gunner's data; it no longer counts crits twice). Gone: `gunner.critCount`,
    `gunner.repeat` (Twin Trigger) and stat `gunner.repeat`. If no pairing grants `gunner.count` after the five
    conversions, the lead deletes it. Its sim test runs it under the wind-up's id.
13. **What the Gunner's pairings read of your secondary** (keep these stats and mechanics, or tell the lead):
    Arc: `arc.charge`, `arc.chargePerHit`, `arc.chargeMax`, `arc.discharge`, `arc.cascadeDepth`, `arc.dischargeGuard`,
    `arc.jumpRange`, `arc.jumpShare`; Beam: `beam.lockTime`, `beam.lockPower`, `beam.lockKeep` (and its Lock code);
    Cannon: `cannon.payload`, `cannon.targets`, `cannon.radius` (no longer `cannon.fuse`); Missile:
    `missile.redirects`, `missile.seekReach`; Railgun: `railgun.passes`, `railgun.passLoss`.

## The five conversions (the lead's rules on top of the guide)

Cannon, Missile, Railgun, Arc and Beam are converted at the same time by five owners. Because of that:

- An owner edits only `src/rpg/data/weapons/<w>.ts`, `src/rpg/sim/mechanics/<w>/**` and
  `tests/rpg_sim_<w>.test.ts`. Never another weapon's file, the lint, the model, the core, the bots, the screens.
- **Do not delete or rename any stat or mechanic of your own `secondary` in this round** (step 5 of the guide says
  to delete the unused ones: not now). The other owners' pairings `x:<other>+<w>` read them while you work. Only
  `secondary.nodes` (down to the gateway) and `secondary.paths` (empty) shrink. The lead removes what nobody
  reads when all five are done; the lint's warning "nothing grants mechanic X" is expected until then.
- In your own pairings `x:<w>+<s>` use the second weapon's stats and mechanics as you find them in its file. If
  you need a change in another weapon's file, write it in your report and build without it.
- Tests of yours that buy another weapon's old nodes (for example `p:gunner/fire-rate`, `s:gunner/*`) are yours to
  rewrite against the new nodes (`p:gunner/speed`, the pairing's lane).
- No balance campaigns. One `specialist` and one `hybrid` run on a board of your weapon show that it plays through;
  the lead balances when all six are in.
