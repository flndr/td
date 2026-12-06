# Age of Defense: vision

Written by the lead on 2026-12-06, after the player ordered the rework of the tower system and the new theme.
This is the current direction. Where an older document in this folder says something else, this one wins
(see "Which documents are current" at the end). Every agent reads this first.

## Current focus (2026-12-06, the owner's order)

"I want to rethink the combinations and mastery types so you can stop work and balance on that for now. What I
need to continue is we have this GitHub landing page with also the lab, and instead of doing balancing now, update
the landing page to showcase the new towers and their masteries and also the lab."

So: the masteries, their types and the combinations are NOT final; the owner is rethinking them. Balance work and
work on combination content are paused. Everything shown about them must come from the data files, so that it
follows when they change. The work now is the public website: it showcases the machine, its masteries and the lab.

## The game in one sentence

A tower defense for the phone in which you place AI machines and grow each one, augment by augment, through a
huge mastery tree into something monstrous, from the Industrial Age into the future: a power fantasy, not a puzzle.

## What the player said

- At the start of the project: "What I don't want is like a puzzle game. I want to become super strong and kill
  super many waves and yeah, have fun." Runs in the browser, optimized for iOS.
- After the first preview (2026-12-06): "For all skills and all masteries, I want to see how they affect the stats
  of my robot, and the robot should also become some kind of a stats page or character page, like in an RPG game.
  And in the past we had these random perks we could pick after each round. I want these to be items which I can
  then apply to a robot. [...] add these combination points between masteries and see what the effect of these
  elements is. Also with highlighted stats increase. So probably when I click on an update in the skill tree, a new
  window should pop up explaining the effect and showing the change of stats."
- The rework: "Instead of having different towers, I want to have one tower which has a massive skill tree. Each
  tower type we have now is a mastery inside the tree. When upgrading you can advance in the tree and advance
  masteries." Lanes of masteries; "if you advance inside of these lanes, then you have synergies you can also
  unlock"; "you can never unlock all ... you have to pick which lanes in the mastery tree you want to fill up with
  points, and you don't have enough points to do it all, because then the tower would be way too strong." And: "We
  also need a nice interface where you can see those skills and see this tree-like development of a tower."
- The theme: "I want towers to be some kind of AI robot machines, which can be augmented and upgraded. We drop
  all the stone age and medieval stuff. We start right in the industrial age."
- Their inspiration for the tree was a perk screen with vertical lanes and links between neighbouring lanes. It is
  an inspiration for the STRUCTURE only. Our look, names, icons and contents are our own.

## Pillars

1. **Power fantasy.** Gold always turns into power, and smoothly: there is never a stretch in which the player
   has gold and nothing worth buying. (The old game failed here: power froze inside each age, which gave "everything
   dies at the entrance" followed by a wall. See the fourth-pass handover in `SIM_REPORT.md`.)
2. **One machine, many builds.** There is one tower: the machine. What a machine becomes is decided in its own
   mastery tree. Two machines side by side can be completely different things.
3. **You cannot have it all.** A machine's points are capped far below the cost of the tree. Choosing lanes is the
   game's main decision, and it must be felt: a specialist, a deep pair and a broad hybrid are all good and all
   give something up.
4. **Two masteries and their combination.** A machine runs at most two of the eight masteries (the eight tower
   types of the old game, kept with all their abilities). The combination is where the fun is: EVERY pair of
   masteries, 28 in all, has its own combination nodes that fuse the two, in the player's words "mortar combined
   with cryo will damage and freeze in an area of effect, or arc and gun will enable hits to jump to other
   enemies". A machine is known by its pair. A machine with one mastery only is a specialist.
5. **Watch it grow.** The tree is a screen the player enjoys looking at: lanes as conduits, nodes as sockets that
   light up, a build with a shape of its own. On the board the machine visibly carries what it has: its frame of
   the age and a module for each mastery it runs.
6. **From the Industrial Age onward.** The world starts with steam and iron and moves forward through the ages.
   The age sets the machine's frame, opens deeper columns of the tree and raises its level cap. Nothing from before
   the Industrial Age remains.
7. **Phone first, no chores.** Portrait iPhone, one thumb, 44 px targets. A big tree per machine must not turn into
   tapping work: a build can be saved and followed, copied from another machine, and the next sensible node is
   always one tap away.
8. **The machine is a character.** Every machine has a character sheet like in a role-playing game: its level,
   its frame, what each mastery it runs does in real numbers, its items and its couplings. Nothing in the tree is
   bought blind: tapping a node opens a window that explains the effect in plain words and shows the sheet's
   numbers before and after, with every change highlighted. The same holds for synergy nodes and for items.
9. **Perks are items.** The pick of one out of three during a run no longer gives a perk for all towers: it gives
   an item, and the player fits it to a machine. Items make machines differ beyond their trees, and they can be
   taken off and fitted elsewhere.
10. **Our own.** No design, name, icon or picture taken from an existing game or film. Standing ban from the player:
   no lightning tower shown or named as a coil with a ball on top.

## The system, version 0

The contract is `src/mastery/contract.ts`; the design with its numbers is `MASTERY.md` (being written) and
`src/mastery/data/`. In short:

- Every machine has a level. A level is bought with gold, gives one mastery point and makes the machine a little
  stronger by itself.
- The tree has eight lanes. A lane has a spine of six core grades and three branches (the old family's three
  ability paths; all 111 ability tiers are kept as nodes). Buying a lane's first core node installs that mastery's
  weapon or system on the machine.
- A machine runs at most two masteries. Every pair of masteries has combination nodes (three ranks to start with, 28 pairs, 84 nodes), which need both lanes at the node's grade. The catalogue is `COMBINATIONS_WEAPONS.md` (the 15 pairs among the six weapons) and `COMBINATIONS_SUPPORT.md` (the 13 pairs with Salvage or Command).
- The world age gates the tree's columns and the level cap. The point cap is far below the tree's total cost.
- A node can be refunded when nothing the machine owns depends on it.
- Every node, synergy and item has an offer: the machine's sheet as it is and as it would be. A node or item that changes nothing visible on the sheet is a bug.
- The perks of the old game are the first items: fitted to a machine they affect that machine only; a machine has a few item slots that grow with its level.

## The player's answers (2026-12-06)

| Question | Answer |
|---|---|
| One weapon or several per machine? | "Max 2 main weapons per machine. But combinations is what makes the fun: for example mortar combined with cryo will damage and freeze in an area of effect. Or arc and gun will enable hits to jump to other enemies and so on. There are so many cool ideas. Find them for me." Read as: at most two masteries per machine (each its own weapon or system), and every pair has combination nodes that fuse the two. Whether Command and Salvage count toward the two is the lead's reading (they do) and can be changed. |
| Many machines or a few big ones? | "Not relevant currently." The rising price per machine stays; no fixed limit. |
| New ages after the Future? | "Maybe we do that later." Three ages now: Industrial, Modern, Future. |
| Enemies as one red army that turns into machines over the ages (`WORLD.md`)? | "Ok." |
| Lane names Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance? | "Ok fine." Gold stays gold for now. |

## What stays from the game so far

The board and its lane, the gate with its strength of 100, waves on a timer, the nine enemy kinds with champions
and age bosses, the difficulty model (health bands, armour, elites, packs, caps), the nine statuses, all 111
ability tiers (now tree nodes), the sound, the art pipeline and the look (small 3D models pre-rendered to sprites,
daylight, in the spirit of remastered 1990s strategy games), the Industrial, Modern and Future boards and units,
the website, the Tower Lab (it becomes the machine lab), the lane harness and the test suite.

## What goes

The Stone, Bronze and Medieval ages (boards, units, bosses, tower forms). Eight separate tower types in the build
tray and their unlocking by tech level. Three upgrade tracks, "five upgrades then Advance", overtime upgrades and
ability picks at age steps: the tree replaces all of them. What happens to perks and to permanent upgrades between
runs is part of the design (`MASTERY.md`).

## How we get there

1. Now: the interactive preview of the tree with a first look of the machine, published for the player.
2. The player's answers to the four questions; the design and the build plan are adjusted.
3. The rebuild in stages that keep the tests green and the game playable (`MASTERY_BUILD_PLAN.md`).
4. Balance with the lane harness, aimed at pillar 1 first: power per gold grows smoothly at every level.
5. The website, the lab and the leaderboard follow. Until the new game is playable, the live site keeps the old
   game (the state of commit 24eb180 is the last of the family-tower game).

## Which documents are current

- Current: this file, `MASTERY.md`, `MASTERY_BUILD_PLAN.md`, `src/mastery/contract.ts`, `LEAD_NOTES.md`,
  `STYLE_RTS2.md` (the look; its age list is reduced to Industrial, Modern, Future), `abilities/FINAL.md` and
  `abilities.json` (the tiers' rules; names are being changed to the machine theme through `rules.text`),
  the handovers in `SIM_REPORT.md`, `art/README.md`.
- History, kept for reference, no longer the plan: `BRIEF.md` (its hard constraints for iOS, performance and the
  sandboxed viewer still hold), `AGES.md`, `BUILD.md`, `BUILD_PLAN.md`, `ABILITY_AGENT*.md`, `ABILITY_NOTES.md`,
  `AGE_ARTIST.md`, `BALANCE_INPUT*.md`, `balance4/`, `PLAYTEST_*.md`.
