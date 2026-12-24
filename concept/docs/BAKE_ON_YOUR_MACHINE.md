# Baking the art on your own machine

The game draws baked pictures: every tower head, hardware set, shadow and portrait (and the enemies) is rendered
ahead of time from the three.js models in `art/rpg/` by a headless Chromium, then stored as WebP images under
`public/art/rpg/` with a manifest. So far this ran in a small cloud container, one piece at a time, in software. On a
strong machine the same bake runs several pieces at once, and can use the graphics chip.

You type the commands in a terminal, in the repository's folder. They are the same on macOS, Linux and Windows
(PowerShell or Windows Terminal). Times below are from the cloud container (4 cores, software rendering); your
machine prints its own.

## 1. What you need once

| | macOS | Linux (Debian, Ubuntu) | Windows |
|---|---|---|---|
| Git | `xcode-select --install` | `sudo apt install git` | `winget install Git.Git` |
| Bun (runs the scripts) | `curl -fsSL https://bun.sh/install \| bash` | the same | `powershell -c "irm bun.sh/install.ps1 \| iex"` |
| ImageMagick (writes the WebP files) | `brew install imagemagick` | `sudo apt install imagemagick` | `winget install ImageMagick.ImageMagick` |

Open a new terminal after installing, so the new commands are found.

## 2. Get the repository

```
git clone https://github.com/flndr/td
cd td
git switch claude/tower-defense-game
bun install
bunx playwright install chromium
```

`bun install` fetches the libraries (three.js, Playwright and the rest; a minute). `bunx playwright install chromium`
downloads the Chromium the bake drives (about 150 MB, once). On Linux, if Chromium later complains about missing
libraries, run `sudo bunx playwright install-deps chromium` once.

If you already have the repository: `git switch claude/tower-defense-game`, `git pull`, `bun install`.

## 3. Check the machine

```
bun run bake:check
```

It takes about half a minute and prints one line per need, `ok` or `NO` with what to do, then either `READY` or
`NOT READY` with the list of what to get. It also tries the graphics chip (that line is optional) and says how many
pieces it would bake at once. Then measure the machine's speed once (one or two minutes; the plan uses it):

```
bun run bake:check --bench
bun run bake:check --bench --gpu
```

Each prints the seconds one board facing takes, against 6.6 s in the cloud container.

## 4. See the plan

```
bun run bake:plan
```

It bakes nothing. It prints:

1. the machine, the number of workers (pieces at once) and the renderer Chromium really uses (`SOFTWARE` or
   `GRAPHICS CHIP` with its name);
2. every piece it would bake and why (`missing`, `model changed`, ...), each with its estimated time;
3. `Renderers:` which renderer made the pieces that stay and which will make the new ones, and `MIXED` if the run
   would mix them;
4. the cost table for 16 facings (today), 32 and 64: time, files, megabytes and the largest atlas in pixels;
5. the same for the enemies (more facings, more walk frames).

Today about 41 pieces are missing (hardware of the Missile Launcher and the Railgun and their portraits): about
1.8 hours one at a time in the cloud container; the plan divides that by your workers and your speed.

Add `--gpu` to see the plan with the graphics chip: `bun run bake:plan --gpu`.

## 5. A trial piece, and its pictures against the repository's

```
bun run bake:trial
bun run bake:compare
```

`bake:trial` bakes the shared base and the Gunner's plain head with its portrait into a trial folder
(`.bake/trial`, never into the game; 2 to 5 minutes). `bake:compare` compares them, pixel for pixel, with the same
pictures in the repository. In software you should see `IDENTICAL` for every picture. If you do not, the software
renderer on your processor differs slightly from the cloud's (possible on an Apple processor); read the numbers as
below.

Then the same with the graphics chip:

```
bun run bake:trial --gpu
bun run bake:compare
```

What to check:

1. **The number.** Each picture gets a line like `portrait gunner/plain: SLIGHTLY DIFFERENT: mean 0.84, largest 41,
   0.62 % of pixels over 8, alpha up to 12`. The mean is the average difference of a colour channel (0 to 255).
   Under 1, with under 1 % of the pixels over 8: the eye cannot tell, and mixing old and new pieces is safe. The
   last line, `RESULT`, names the worst picture.
2. **The picture.** Open `.bake/compare/portrait-gunner_plain.png`: on the left the repository's portrait, in the
   middle the trial's, on the right their difference made 8 times brighter. Look at the light strips, the glow
   around them, the shadow under the gun and the edges: they must look the same. Black on the right is good.
3. **The renderer.** The trial's lines end with `(the trial was rendered with: gpu: ...)` naming your chip. If it
   says `software` although you asked for `--gpu`, Chromium fell back: try `--headed` (a Chromium window opens for
   each piece; leave it alone), or another `--angle` (`metal` on macOS, `d3d11` or `d3d11on12` on Windows, `vulkan`
   or `gl` on Linux).

Then decide (section 7): software for everything (safe, slower), or the graphics chip for everything.

## 6. The full run

Software (the art stays exactly as it was made so far):

```
bun run bake
```

Or the graphics chip for everything, so the art is uniform (bakes every piece again; the plan shows how many and
how long):

```
bun run bake --gpu --rebake-all
```

What you see: the plan as in section 4, then one line per finished piece (`baked hardware railgun/mass+arc in
2 min 10 s`) and a progress line: `[12/41] 12 baked, 8 running; 14 min 05 s so far, about 31 min left`. At the end
a summary: how many were baked, which failed and why (with the log file), the megabytes written and the size of
`public/art/rpg`.

Stopping and going on: press Ctrl-C at any time. The pieces being baked are dropped (they leave nothing half
written), the finished ones stay and the manifest is updated. Run the same command again and it continues with what
is left; nothing is baked twice. Closing the terminal or a crash is just as safe.

Keep the machine awake while it bakes: on macOS start it as `caffeinate -i bun run bake`; on Windows set the power
plan to never sleep while plugged in; on Linux `systemd-inhibit bun run bake`.

Other options: `--workers 2` (pieces at once; in software the default is at most 4, because the software renderer
already spreads one piece over every core and more only choke the machine), `--weapons railgun,missile`, `--only hardware`, `--max 5` (stop after 5 pieces).

## 7. Decide: software or graphics chip

Pieces from the graphics chip may differ slightly from software ones (section 5 shows how much). The plan always
says whether a run would mix them. If the difference is invisible (mean under 1), either way is fine. If you can
see it, bake everything with one renderer: `bun run bake --gpu --rebake-all` (all with the chip) or, to go back,
`bun run bake --rebake-all` (all in software). Every piece records which renderer made it.

## 8. Look at the result

```
bun run bake:plan
```

must now say `0 pieces to bake: everything is up to date`. Pictures of any weapon, as the owner pictures so far
(each head, each hardware set, all facings, a phone screen) go to `.bake/review`:

```
bun art/rpg/bake.ts run /art/rpg/review.js owner '{"weapon":"railgun"}' --out .bake/review
```

and in the game itself: `bun run dev`, then open the address it prints.

## 9. Commit and push

```
bun run typecheck
git status
git add public/art/rpg art/rpg/.cache src/rpg/art/manifest.ts src/rpg/art/world.ts art/rpg/world/.cache bun.lock
git commit -m "Art baked on my machine: the missing hardware sets and portraits"
git push origin claude/tower-defense-game
```

`git status` should list only images under `public/art/rpg/`, records under `art/rpg/.cache/` and the manifest
(`bun.lock` too if `bun install` changed it). The `.bake/` folder (logs, lock, trial) is never committed: git
ignores it. If `git push` is refused because the branch moved on, run `git pull --rebase` and push again; if git
reports a conflict in `src/rpg/art/manifest.ts`, take either side and run `bun art/rpg/bake.ts manifest`, which
writes it again from the records.

## 10. More pictures (options, off by default)

The plan prints what each costs before you bake anything.

- **Tower facings**: `--facings 32` or `--facings 64` (all towers), or per gun: `--facings-for railgun=64,gunner/precision=32`
  (long barrels gain most). Every board piece of that gun is baked again; its hardware follows its head. No atlas
  may exceed 4096 pixels on a side: the plan names any that would, and the bake refuses them.
- **Enemies**: `--unit-facings x2` (or a number) and `--unit-frames 8`, optionally `--kinds grunt,swarm`.

**Do not commit pictures with more facings until the game can draw them.** Today the game's drawing assumes 16
facings for the towers; a tower with 32 would point the wrong way. The manifest notes each piece's facing count, so
the game can be taught to read it first. Until then, bake options into a trial folder to look at them:
`bun run bake --facings 32 --out .bake/try32 --weapons railgun`.

## 11. When something fails

| What you see | What to do |
|---|---|
| `NOT READY` in `bake:check` | do what each `NO` line says, then check again |
| `Another bake is running (process ...)` | a bake is still running in another terminal: wait, or stop it with Ctrl-C there. If none runs (the machine was restarted), delete the folder `.bake/lock` |
| `Chromium did not start with this renderer` | run `bunx playwright install chromium` again; with `--gpu`, try `--headed` or another `--angle`, or bake in software |
| `NOTE: you asked for the graphics chip but Chromium fell back to software` | as above; the run would still work, in software |
| `FAILED <piece>` in the summary | the runner tried twice. Run `bun run bake` again; if the same piece fails again, its log (`.bake/logs/...`, named in the summary) says why: send it to us. The piece keeps its old pictures meanwhile |
| `FRAME ERROR ... empty colour frame` or `GL ERROR` | the renderer lost its picture (often the graphics chip under heavy load): run again with fewer workers (`--workers 4`), or in software |
| `colour atlas ... is over 4096 px` | that gun is too large for so many facings: use fewer for it (`--facings-for <gun>=32`) |
| `WEBP ENCODE FAILED` or ImageMagick not found | install ImageMagick (section 1), open a new terminal; on Windows the command is `magick` |
| The machine gets very hot or slow | stop with Ctrl-C and start again with fewer workers (`--workers 4`) |
| `bun install` changed `bun.lock` | commit it with the art |
