# Tower RPG: weapon owners, round 2 (after balance and the first playtest)

Written by the lead on 2026-12-07. Six agents, one per weapon, work at the same time. Read this whole file, then
`VISION.md`, `TOWER_RPG_BALANCE.md` (all of it: it is the evidence for everything below) and
`PLAYTEST_RPG_1.md` (findings 4 and 5).

## Where the game stands

The balance pass brought the six weapons within reach of each other (best specialist boards end at waves 142 to
154, the best hybrids at 154 to 174) and eased the run so that a first-time player reaches the late game. It did
that with numbers only, and it lists what numbers could not do: nodes that do nothing, keystones whose trade-off
is false or no longer a number, hybrids that still multiply with crowd size, specializations that are best at
nothing, and tests that pin numbers. The game's subject is BUILDS: a node that does nothing and a keystone
nobody would pick are holes in the game. This round closes them, weapon by weapon.

## What you own

For your weapon `<w>` only: `src/rpg/data/weapons/<w>.ts` (the primary tree `p:<w>`, the secondary tree `s:<w>`,
and the five pairings `x:<w>+<other>` in which your weapon is the primary), `src/rpg/sim/mechanics/<w>/**` and
`tests/rpg_sim_<w>.test.ts`. Nothing else: not the core (`src/rpg/sim/*.ts`: a core agent is working there on
events and speed, behaviour unchanged), not `src/rpg/sim/rules.ts` or `waves.ts` (the run's curve is settled),
not another weapon's files, not the contract, the model, the screens or the art. If you need something from
another owner or the core, say exactly what in your report; do not edit it.

## The lead's rulings for this round

1. The run's curve and the level of power stay where the balance pass put them. Your weapon's best specialist
   board must stay inside 142 to 154 (two seeds) and its best hybrid no more than 10% above its best specialist.
   Check with `bun scripts/rpg-balance.ts` (read section 1 of the balance report for how) before and after.
2. Every node of your trees and pairings must be worth taking by somebody. "Worth" is measured: at least 3% in
   one of the profile's columns (crowd, armour, boss) on the builds it is meant for, or a lane effect the
   instrument can show (enemies stunned per minute, leaks prevented on a board): where the profile cannot see a
   node's use, build the small measurement that can and report its number. A node that cannot be made worth
   taking is redesigned (keep its place in the tree, its cost and, where it still fits, its name; change what it
   does), never deleted and never left as it is.
3. A node that does nothing on a build it can be bought on (armour ignore on a tower that ignores all armour, a
   blast upgrade on a keystone without a blast) either gets a second effect that works there, or the keystone
   says in its text which nodes it makes useless and the tree shows why (use `revokes` so the mechanic leaves the
   sheet). Do not let a player buy a rank that changes nothing.
4. Every specialization keystone transforms the weapon and has a trade-off stated as a number that is TRUE in the
   fight; the three specializations of a weapon are each best at something a player can name (crowds, armour,
   bosses, range, reliability). A hybrid keystone changes the attack in a way that shows on the board.
5. Crowd multiplication is capped: an effect that hits "everything in the area" for a share of something that
   itself grows with the wave (max health, charge on every enemy in a blast, an explosion at every chain end)
   gets a target cap or acts on the main target and the nearest few. Say the cap in the text as a stat.
6. Numbers a text states come from stats and mods (the lint enforces it). Tests read numbers from the sheet or
   the data, never hardcode a balance number: rewrite the ones the balance report lists for your weapon, so the
   next balance pass is free.
7. The sheet must tell the truth about what a node does to damage. Where a keystone changes the shape of the
   attack (three lines instead of one, a blast, a chain), the weapon's `directDps` and its conditional stats must
   show it: a player must never read "DPS -23%" on a keystone that makes the tower stronger. Add the stat rows
   that are missing (lines, total across lines, per pulse, per salvo) and mark what is conditional.
8. The first sentence of your weapon's `line` (the tray shows it when the weapon is chosen) is at most 45
   characters and says what the weapon does in plain words ("Fast bullets at one enemy.").
9. No new stats, mechanics or nodes beyond what a redesign needs; no change to tree shapes, costs, gates or ids
   (saved builds and the art refer to them); names stay unless a redesign makes one false. Nothing from any
   existing game or film.

## Before you report

`bunx tsc --noEmit` clean; `bun test tests/rpg_data.test.ts tests/rpg_model.test.ts tests/rpg_sim.test.ts
tests/rpg_sim_<w>.test.ts` green (the other weapons' tests may be red while their owners work: say if one is red
because of you); `coverage()` still complete; the balance check of ruling 1 with its numbers. No git commands.
Scratch files in `/tmp/claude-0/s/158573741181/scratchpad/rpg-r2-<w>/`, scripts written with the Write tool.

Report: a table of every node you changed (what it did, what it does, the measured worth before and after), the
keystones' trade-offs as they now read, the balance check, the tests you rewrote, and what you need from the
core, the model or another owner.
