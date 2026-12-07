# Vision: the tower RPG

Written by the lead on 2026-12-06 (evening), after the owner's third change of direction. This is the current
direction and wins over every older document. Every agent reads this first, then `TOWER_RPG_DESIGN.md` (the
owner's design document, verbatim) and `src/rpg/contract.ts`.

## The owner's order

"Redesign based on these images and the md file. The sprites must be of better quality and can be larger. Create
a new artifact and design the new game." And: "No more ages for the towers and in the game. We focus on tower RPG
now and builds."

The owner's first wish still stands: "I don't want a puzzle game. I want to become super strong and kill super
many waves and have fun."

## The game in one sentence

A tower defense for the phone in which every tower is an RPG character: it has one weapon for life, gains
experience, levels up, and you build it through skill trees, optionally fused with one second weapon's mastery.

## Pillars

1. **Every tower is a build.** One permanent base weapon (primary mastery), its own level, experience and skill
   points. One point per level. The tree is far bigger than the points: you can never have it all.
2. **One optional secondary mastery.** It does not add a second weapon: it changes how the primary attack works,
   by lending the second weapon's signature mechanic. Combinations are directional: Beam + Cannon is not
   Cannon + Beam. No third mastery, no separate element system.
3. **Synergies are hand-made.** Hybrid nodes need investment in both trees. The big hybrid keystones transform
   the attack, come with trade-offs, and where a pairing has several, they exclude each other.
4. **Specialists stay competitive.** A tower that spends everything in its own weapon must be as good a choice
   as a hybrid. Ordinary nodes can be mixed across paths; the big specialization keystones of one tree exclude
   each other.
5. **Power fantasy.** A tower visibly becomes a monster: in its numbers, in what its attack does on the board,
   and in how it looks.
6. **Nothing is bought blind.** Tapping a node opens its details: what it does in plain words, the next rank, and
   the tower's numbers before and after, with the same calculation the fight uses. Conditional damage (chains,
   areas, stacks) is shown apart from guaranteed numbers.
7. **Phone first.** Portrait iPhone, one thumb, 44 px targets; inside the app's viewer the page has only about
   390 x 590 CSS px. Every screen must work at 390 x 590, 375 x 550 and 360 x 520.
8. **The look.** Dark sci-fi ARPG interface: navy backgrounds, metallic framing, cyan for the primary mastery,
   purple for the secondary, gold for synergies; state never shown by colour alone. Towers are heavy gunmetal
   machines with bevelled armour panels and orange and cyan lights, each weapon recognisable by its silhouette;
   a specialization changes the silhouette, a secondary mastery adds hardware with purple light. The owner's
   concept pictures set this look (they are in the lead's scratchpad, not in the repository).
9. **Nothing pixelated.** The owner on the first Gunner pictures: "Overall is nice, weaponry could look more
   brutal, quality of the sprites looks bad though. Game quality must be better. Make high quality sprites. No
   pixelated content in the game." So: every picture in the game is made for an iPhone with device pixel ratio 3
   and is only ever drawn smaller than its source, never larger: tower sprites at 312 px per tile, boards,
   enemies and effects to the same standard, the canvas at the device's real resolution, icons as vectors.
   Review pictures for the owner are shown at device resolution. Weapons are the dominant mass of a tower:
   oversized, heavy, brutal.
10. **Our own.** Nothing taken from an existing game or film. A lightning weapon may have coils; it is never a
   coil with a ball on top.

## What is gone

- **Ages.** No Industrial, Modern, Future ages; the world does not change age and towers have no age forms.
  One setting: science fiction.
- **The machine with eight masteries**, its frames, the support masteries (Salvage, Command, Cryo, Chem), the
  84 combination nodes and items fitted to machines. Equipment is not part of the design ("no equipment system
  has been agreed").
- Balance work on any of the above.

The code of the machine game and its website stay in the repository and online until the new game replaces
them; nobody works on them.

## Lead's rulings (provisional, the owner can overrule each)

| Question | Ruling |
|---|---|
| First roster | The six the document proposes: Gunner, Cannon, Missile, Railgun, Arc, Beam: 30 directional pairings. The other eight weapons are shown as "later". |
| Points | One per level; level cap 40. Everything a tower can buy costs clearly more than 40 (the four lanes alone cost 40), so every tower chooses. |
| Experience | A tower earns experience by fighting (its damage and kills). Gold builds towers and can also train a tower (buy experience), so gold always turns into power. |
| Second weapon | From tower level 8, for 2 points: it adds one thing to every attack (Rapid, Explosive, Homing, Piercing, Charged, Lock-on), with a bar of five steps. |
| Forms and synergies | A form (free choice of three) from level 12; a synergy (one of the pairing's two) from level 20, with its own bar; one of each per tower. |
| Reset | In the prototype a tower's points can be reset freely. The rule for the game is open. |
| Setting | One science-fiction world. Until new boards and enemies exist, the old Future board and units stand in. |
| Name | "Age of Defense" no longer fits a game without ages. The owner decides; nothing is renamed yet. |
| Bosses (2026-12-07) | A boss every 10th wave whose health grows with the run (0.6 x its wave's health at wave 10, 5 x from wave 80); a boss that gets through costs 25 of the gate's 100, less by the health it lost. Reason: the second playtest found a walk from wave 30 to 110 and then a sudden end, and the bots showed that a board either kills a whole wave where it enters or drowns in it, so danger has to come in spikes. |
| Suggestions (2026-12-07) | The one-tap suggestion follows one branch, saves for that branch's keystone and offers it: a player who only follows suggestions ends up specialized. |
| Skill trees (2026-12-07, after the owner played) | The trees were too much to read in a hectic fight and towers felt alike. Rebuilt as `TOWER_RPG_LANES.md` says: four lanes that are the same on every tower (Speed, Power, Reach, Spread; ten steps each; 40 points do not fill them all), a free choice of one of three forms at level 12 shown as the tower's picture, three upgrades per form, a second weapon that adds one named thing with one bar, and one of two synergies with its own bar. Nothing is triggered by hand in the fight. The owner's decisions are quoted in that file. |
| Tokens (2026-12-07) | The owner: "I dint want all my tokens wasted". Agents only where the work needs them; the lead integrates, tests and publishes itself. |
| The name | **BFG** ("big f***ing guns"; first BFGs, then without the s): the owner's choice, 2026-12-07. The earlier games keep the name Age of Defense and are off the landing page. The logo is the owner's own picture (`src/rpg/art/logo.webp`). |

## How we get there

The owner's order of work (2026-12-06, after the swarm had started): "First design it. Make artifacts. Then show
me. Wait for my go until you implement."

1. **Now: design only, as artifacts to look at.** Nothing of the game is implemented or changed in this step.
   - The design book: the six weapons with their trees, the secondary trees, all 30 pairings with their
     synergies and keystones, the rules and example builds with numbers, readable on one page.
   - The screens: the phone prototype of the design document's screens (tower page, primary tree, mastery
     selection, secondary tree, synergies, node details with before and after), to tap through.
   - The tower look: one pilot tower, the Gunner, in the new art (plain, its three specializations, with Arc
     hardware), next to today's sprite, so the owner can judge quality and size.
   The rules calculator (`src/rpg/model.ts`) and the art kit exist only to produce these artifacts.
2. **The lead showed the artifacts and waited.** The owner looked at the redone Gunner art and the design book
   and said (2026-12-06, late evening): "Gunner and design book looks good, continue". That is the go. The
   lead's provisional rulings stand until the owner changes one.
3. **Now: building the game.**
   - The fight (`src/rpg/sim/`): a combat core built from delivery, trigger, condition, effect and propagation;
     the six weapons' attacks; every mechanic of the trees and pairings; towers that earn experience by fighting
     and can be trained with gold; waves, enemies and the gate on one science-fiction board.
   - The art: heads for Cannon, Missile Launcher, Railgun, Arc and Beam (plain and three specializations each)
     and the hardware of every secondary mastery, to the Gunner's standard; the board and the enemies remade
     for device pixel ratio 3 (pillar 9: nothing pixelated).
   - The game around it (`src/rpg/view/`, `src/rpg/ui/`): drawing at the device's real resolution, placing and
     growing towers, the tower page and trees of the prototype inside the game.
4. **Done so far (2026-12-07):** balance with bots (`TOWER_RPG_BALANCE.md`), two playtests
   (`PLAYTEST_RPG_1.md`, `PLAYTEST_RPG_2.md`), a second round on every weapon's trees (`TOWER_RPG_ROUND2.md`:
   each specialization best at something a player can name, no node that does nothing, crowd effects capped),
   the damage meter on the tower page, copy build, the playable game as an artifact.
5. The owner played the game in the browser of their phone (2026-12-07): "Works fine so far". The website shows the
   Tower RPG; the earlier games stay as an archive.
6. Then: the hardware of every second weapon on the board (rendering), tuning the sound by ear, frame rate late
   in a long run on a phone.

## Documents

- Current: this file, `TOWER_RPG_DESIGN.md` (owner), `src/rpg/contract.ts` (lead), `LEAD_NOTES.md`,
  `SPRITE_SPEC.md` (what the engine needs for sprites; its numbers will change with the new art), and whatever
  the agents of this round write (`TOWER_RPG.md`, `art/rpg/README.md`).
- History, no longer the plan: everything about ages, machines, masteries of the machine and their combinations
  (`MASTERY*.md`, `COMBINATIONS_*.md`, `MACHINE_BALANCE.md`, `WORLD.md`, `AGES.md`, `BUILD*.md`, `PLAYTEST_*.md`).
