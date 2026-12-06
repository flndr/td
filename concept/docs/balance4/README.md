# Fourth balance pass: family analysts

One file per tower family in this folder, written by that family's analyst from measurements with `scripts/lane.ts` (the headless straight-lane harness). The balance agent owns the game data and decides what to apply.

## Brief for an analyst (the same for all eight)

Work in your own copy so you can change numbers freely without touching the game: `git clone -q /home/user/td /tmp/claude-0/s/158573741181/scratchpad/analyst-<family>` and link `node_modules` from the main checkout. In the copy you may edit anything (data, `abilities.json` then regenerate, config, your module) to test a proposal. In the main repository you write exactly one file: `concept/docs/balance4/<family>.md`.

The harness (run from the copy):
- `bun run scripts/lane.ts --help` (all options and what the columns mean)
- `bun run scripts/lane.ts worth` (every family, standard tower with 3/1/1 upgrades per age and the bots' pick plan, in its own world age; damage families as a ratio to the damage-family mean; support families as added worth per gold next to a standard Shooter)
- `bun run scripts/lane.ts worth --build none` (the same, tier-less)
- `bun run scripts/lane.ts sweep <family> [--builds none,A,B,C,plan] [--ages 2,3] [--partner bombard] [--seeds 2] [--boss]`
- `bun run scripts/lane.ts run --wave 75 [--waves 3] --lane "storm,age=3,build=A" --lane "shooter,age=3,build=plan + rally,age=3,build=B"`; tower spec: `family[,age=A][,build=none|A|B|C|plan|a-b-c][,buy=d.r.t][,at=c:r][,mode=first|strong|last]`
- Options: `--seeds N`, `--meta none|decent|all`, `--perks typical|none`, `--load L`, `--dense K`, `--hp X`, `--world A`.
- NEVER run `lane.ts calibrate` (it moves every baseline; figures are comparable only while `scripts/lane-cal.json` is unchanged).

What your family must reach:
1. Worth its gold at every age it exists in. A standard tower of your family, in its own world age, within about 0.8 to 1.25 of the damage-family mean per gold (support families: adding one next to a standard damage tower is worth about as much per gold as adding a second damage tower). Judge the family in its role too: single-target families against champions, elites, bosses and thin streams (`--boss`, `--dense`), area families against packs. A family may be below par outside its role if it is clearly above par inside it; say which situations you measured.
2. A hit that matters: a tower with standard investment kills or visibly weakens ordinary enemies of its own world age.
3. Abilities: each full path about 5 to 8 times a tier-less tower in the situation the path is made for and at least about 3 times in general play; every tier adds at least about 15% somewhere; no tier makes the tower worse in its path's own situation.

What to deliver in `concept/docs/balance4/<family>.md`:
- The before table (today's numbers) for your family across ages and builds, with the exact commands.
- The smallest set of number changes that reaches the targets, as exact keys with old and new values (base stats, track steps, prices, tier numbers in `abilities.json`), tested in your copy, with the after table.
- Behaviour changes inside your module that numbers cannot reach, described exactly (do not make them in the main repository yet).
- What you could not reach and why; what is measured against what is reasoned.
Keep runs small (the machine is shared by many agents). Finish within about half an hour; a good partial answer soon beats a complete one late. Then send the lead three lines (SendMessage to "main"): the family's state today, your main proposal, and anything the balance agent must decide.
