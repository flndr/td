# The 3D version: where it stands and what is left

Written on 14 December 2026, when the owner stopped the work: "Can you stop execution for now and write down
what is left? I'm not sure if I'm going to continue making this a 3D game." Everything was stopped at that
moment: seven agents a few minutes into the first real step of the rebuild. Nothing is running. The tests pass
(2,687 pass, 4 skipped, none fail) and the type check is clean on the tree as it was left.

## In one paragraph

The game you can play today is still the 2D game with baked pictures; nothing of the 3D work is in it. What
exists in 3D is three test pages for the phone, the building blocks behind them (towers, enemies, lighting,
aiming), and a written plan. The rebuild of the game itself had just begun and is about one tenth done by my
estimate. If you stop here, the 2D game is unharmed; a short clean-up is needed before the next build of it goes
out.

## What exists and was checked

Three pages, each published as an artifact for the owner (their titles):

1. "BFG – towers as live 3D (test scene)": the real tower models, a free camera. On the owner's iPhone: 58
   frames a second with 8 towers at full sharpness.
2. "BFG – the fight in 3D, seen from a tower (preview)": the board as ground, towers, enemies walking the lane,
   an overview camera and a seat on a tower. Its fight is a stand-in, not the game's rules. Guns turn and tip
   onto their target, shots leave the muzzle along the barrel.
3. "BFG – a real late fight in 3D (phone test)": the game's own simulation, wave 92 onwards, 24 towers. On the
   owner's iPhone with three times the enemies (490 drawn): 49 frames a second, slowest frame 37 ms, 63 draw
   calls, 786k triangles a frame (towers 511k, enemies 193k).

The building blocks, with tests (43 tests in these folders):

- `src/rpg/live3d/`: the tower kit. Any of the 196 combinations built in about 25 ms, one material for every
  tower, instanced heads and bases (24 towers in 52 draw calls), aiming with turn and tip, the muzzles' places, a
  light rig with a throttled shadow pass, stills of a tower for the interface.
- `src/rpg/fight3d/foe-art.ts`, `crowd.ts`: every enemy pose as one geometry and one material, three levels of
  detail, hundreds of enemies in about 20 draw calls.
- `src/rpg/live/scene/`, `field/`, `crowd/`: the three pages (`bun run build:livescene`, `build:livefield`,
  `build:livecrowd`).
- `src/rpg/ui/stills.ts`, `src/rpg/game/faces.ts`: the interface's tower pictures as stills from the models,
  switched off unless a leftover setting is on (see "Loose ends").

The documents: `WORLD3D_PLAN.md` (the whole plan), `WORLD3D_PHASE0.md` and `WORLD3D_PHASE1.md` (the briefs),
`LIVE3D_BUILD.md` (the tower kit's interface), all in this folder.

## What was stopped half-way

The first step of the rebuild ("phase 1": the real game playable in 3D) had run for a few minutes. Its fragments
are in the tree, compile, are used by nothing and were not reviewed: `src/rpg/fight3d/types.ts`, `aim.ts` with
its test, `ground-art.ts`, `overlay-art.ts`, `overlay-numbers.ts`, `overlay-rules.ts`, `src/rpg/live3d/slim.ts`,
`art/rpg/world/ground3d.js`, `art/rpg/world/bake-ground3d.ts`, a ground picture without scenery
(`public/art/rpg/world/ground-dark-dxh1y75n.webp`). Two half-finished edits that broke a test were taken out
again and kept as `WORLD3D_PHASE1_STOPPED.patch` in this folder.

## What is left to make the game 3D

In the plan's order. The sizes are my estimates, not measurements.

1. **The game playable in 3D** (phase 1, just begun). The 3D view that the game's interface talks to; today's
   taps, placing, selecting, zoom and pan through a camera; the ground and the scenery as models; the towers and
   plain shots; enemy states (hit flash, frozen, shields, splitting) and the six bosses with their phases; the
   overlay for health bars, marks and damage numbers; lighter tower models. Roughly one long session with seven
   agents.
2. **Shots and effects** (phase 2). Every explosion, the eight elements' effects, fields, particles, plasma,
   missile trails: almost all of it written anew for 3D. This is the largest piece of the whole rebuild.
3. **The camera you turn, and the seat** (phase 3). Circling and tilting by gesture in the real game, the
   first-person seat on a tower with the interface around it, and new browser checks.
4. **3D as the only view** (phase 4). The 2D drawing code and the 83 MB of baked pictures deleted (only on the
   owner's word), portraits as stills, the website's pages that show tower and enemy pictures given new ones,
   the bake pipeline retired.

Known problems inside that work:

- **Towers are too heavy.** A steady 60 frames a second on the owner's phone needs about 600k triangles a frame
  in all; 24 towers alone are 500k to 720k. They must drop to about half, mostly by rounder parts with fewer
  segments in the models.
- **No joint for raising the barrel.** The whole head tips to aim down. A proper joint is art work on every
  gun.
- **Bosses** show only their opening state; their later phases and their shields and auras are not built.
- **Enemy size.** Enemies are drawn 1.6 times their models, as the 2D game does; beside 3D towers that looks
  large. Undecided.
- **Shots pass through neighbouring towers** on their way to a target.
- **No glow** around the light strips, and creases are flatter than in the baked pictures.
- **Memory.** The enemies' pose data for all 23 kinds is about 60 MB on the graphics chip.
- **Old devices.** Without WebGL 2 there is no 3D; the plan keeps the 2D view as the fallback until phase 4.
- None of the rebuild beyond the three pages has been seen on a phone.

## If the game stays 2D

- The 2D game is as it was: its rules, its interface and its pictures were not changed by the 3D work.
- The last build that was verified from a clean clone and is not on the live site: the new tower interface,
  Plasma, the new landing page (commit `0de62db` with the later fix of the element picker's Take button). The
  live site still serves the older `4779cfa`.
- The bake of tower pictures was stopped on the owner's word with 77 of 117 second-weapon pieces done. The 40
  missing ones show their tower without the second weapon's hardware. Staying 2D means running the bake again.
- The 3D pages and building blocks can stay in the repository unused, move to a branch, or be deleted.

## Loose ends, whichever way it goes

- **A build of the game from the current tree must not be published as it is.** A stopped agent left a
  half-built setting ("Towers: Live 3D") whose code pulls three.js into the game's main file. It is off by
  default and the game plays as before, but the main file is much larger. Fix: remove that setting and its
  traces (`towers3d` in `src/rpg/game/store.ts`, `src/rpg/game/stage3.ts`, the edits in `src/rpg/view/towers.ts`
  and `view.ts`, `main.tsx`, `overlays.tsx`), or build the 3D code apart. About an hour of work.
- **The playable link** still carries the trial of the abandoned idea before this one (Gunner pictures made on
  the device, with a line saying how long each took). The version before it is the plain game with the new
  interface.
- **The abandoned picture-making prototype** is still in the tree (`src/rpg/live/render`, `keep`, `page`,
  `index.ts`, `game.ts`, the setting "Tower pictures", `art/kit/engine-quick.js`, `scripts/live-sizes.ts`,
  `scripts/live-look.ts`, `LIVE_TOWERS.md`). It is switched off and can be deleted.
- **Still waiting for the owner's word since before the 3D work:** whether the verified build goes to the live
  site.

## To pick the 3D rebuild up again

Read `WORLD3D_PLAN.md`, then `WORLD3D_PHASE1.md`. The seven parts of phase 1 and who owns which files are in the
brief; each can be started again from it. The fragments listed above may be used or thrown away.
