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

Placeholders until the balance pass: Speed +6% fire rate a step, Power +8% damage a step, Reach +4% range a step,
Spread by weapon. Aim for a full lane to be worth about as much as it is today to follow one path to its end
without the keystone. The forms keep their multipliers of round 2. The lead runs the bots when all six weapons
are in and tunes the lanes and the bars then: the owners do not run balance campaigns in this round (one or two
runs to see that nothing is broken are enough).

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
