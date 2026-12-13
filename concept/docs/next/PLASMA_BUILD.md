# Plasma, the seventh gun: the lead's build brief

The owner decided on 13 December 2026: "add the plasma". The design is `concept/docs/next/PLASMA_PREVIEW.md` with its
data in `concept/docs/next/data/plasma.json`. Read both whole before you start: they are written in the shape of
the game's six guns so that the gun can be built without redesign. This file says who builds what, what is fixed, and
the rules. Where they disagree: the owner's standing rules and `concept/docs/BFG_OWNER_DECISIONS.md` first, then this
file, then the proposal.

## What is decided

- **Plasma is added as proposed.** Id `plasma`, name Plasma. A plain gun and three forms with these PATHS ids and
  keystones: `lance` (Plasma Lance), `field` (Plasma Field), `storm` (Plasma Storm).
- **The proposal's three recommendations are taken:**
  1. Seven buttons in the dock in ONE row at the same height, so the board never moves. They must fit a 360 px phone.
  2. The shield role is shared with the Arc: no number of the Arc changes. The Arc stays the crowd shield gun;
     Plasma opens one shield and keeps it down for the board.
  3. Fields: the strongest field of each tower counts on an enemy, from at most two towers at once (the limit the
     elements' ground zones already use).
- **Words.** "Lance" stands (a straight, concentrated strike, as in its two earlier uses). Plasma's texts say "shot",
  never "bolt" (the Arc's word), and never "overcharged" (Overcharge is the Beam's). "Disrupted" is new and means one
  thing: a shield that cannot regrow for a while. The word "Tesla" never appears.
- **The glow is the artist's hot rose-pink `#ff3a8c`** (not the proposal's magenta). Second-weapon hardware stays
  purple, as for every gun.
- **The numbers go in as the proposal writes them.** They are proposals: nobody tunes them, before or after. The
  balancing framework will measure the gun when it stands, and the owner reads the result. If a written number makes
  the gun plainly not work (a form that cannot fire, a field that never lands), say so with one measurement and ask
  the lead; do not adjust it yourself.
- **Nothing else changes.** No number, lane or form of the six existing guns; each only gains its pairing with
  Plasma. No new element, enemy, node kind, tree shape, point cost or save format. Old saves load as before.

## The proof that nothing else moved

Adding a gun must not change any outcome that has no Plasma in it. The lead holds reference outputs
(`/tmp/claude-0/s/158573741181/scratchpad/balance/golden-fixed.txt`, made by `golden.sh` in the same folder) and the
balancing framework's regression suite (`bun scripts/balance.ts regress`: 66 scenarios whose end states must stay
identical; the engine hash will change, the end states must not). Whoever touches the fight's core or another gun's
files runs both before reporting. The old bots (`scripts/rpg-bots.ts`) keep their explicit list of six weapons, so
their rows stay as they are.

## Who builds what

Nobody edits another owner's files. If you need a change there, tell the lead.

| Owner | Builds | Files |
| --- | --- | --- |
| GUN | The gun itself, first as a skeleton that compiles, then whole: the ids in the contract (`WEAPON_IDS`, `PATHS`, out of `LATER_WEAPONS`); the weapon's data (root, four lanes, three forms with their upgrades, the lane it lends as a second weapon, its six pairings as the primary: Plasma with each other gun as its second weapon, two synergies and a bar each); its fight code (the shot with its lead aim, the shield multiplier, Disrupted, the Lance, the Field with its stacking rule, the Storm's fan and blasts, Shield Blast, the pairing mechanics); the Disrupted hook in the core's shield rule and what the screens and the renderer read of it; a provisional entry in every table keyed by weapon so that the tree compiles; the registries. | `src/rpg/contract.ts` (weapon ids only), `src/rpg/data/weapons/plasma.ts`, `src/rpg/data/index.ts`, `src/rpg/sim/mechanics/plasma/**`, `src/rpg/sim/mechanics/index.ts`, the smallest possible edits in `src/rpg/sim/fight.ts`, `src/rpg/sim/contract.ts`, `src/rpg/sim/rules.ts`, `src/rpg/model/**` where a table is keyed by weapon, `tests/rpg_sim_plasma.test.ts`, the weapon lists of `tests/rpg_data.test.ts` and `tests/rpg_model.test.ts` |
| PAIRS-A | Plasma as the second weapon of the Gunner, the Cannon and the Missile Launcher: each gun's pairing with Plasma (its lane of 5 on that gun, two synergies, their bars) in data and fight code, with tests. | the pairing blocks in `src/rpg/data/weapons/{gunner,cannon,missile}.ts`, a new `plasma.ts` in each of `src/rpg/sim/mechanics/{gunner,cannon,missile}/` and its line in that folder's `index.ts`, the pairing tests in `tests/rpg_sim_{gunner,cannon,missile}.test.ts` |
| PAIRS-B | The same for the Railgun, the Arc and the Beam. | the same for `railgun`, `arc`, `beam` |
| SCREENS | Seven guns in the interface: the dock's tray in one row of seven, the second-weapon row of the build screen (six choices now), the roster (Plasma out of "later"), the gun's colour, mark and texts wherever the screens key by weapon, Disrupted on the enemy card and in its details, the default targeting. Checked with Playwright at 390 x 590, 375 x 550 and 360 x 520. | `src/rpg/ui/**`, `src/rpg/game/**` (not `main.tsx`'s test hook), `src/rpg/art/*marks*.ts` |
| EFFECTS | What the board shows and what is heard: the shot, the Lance's gathering glow and heavy shot, the orb and the field lying on the lane, the Storm's fan and small blasts, the Disrupted mark on an enemy, the gun's glow; four firing sounds and the field's hum. | `src/rpg/view/**`, `src/rpg/audio/**`, `tests/rpg_audio.test.ts`, the view's own tests |
| ART | The gun's art into the game: Plasma registered in the art modules, everything baked through the queue (the four heads, the six second weapons on each of them, Plasma's hardware on the 24 existing heads, the portraits), the manifest regenerated, what the game preloads. About 2.75 hours of baking, one piece at a time behind the shared lock. | `art/rpg/**`, `public/art/rpg/**`, `src/rpg/art/manifest.ts` (generated), `src/rpg/art.ts` if a table there is keyed by weapon |
| BOOK | The design book and the texts around the game: the weapon's chapter (from the data), "six guns" becoming seven wherever a text counts, the pairing table at 7 x 7, the owner's table of guns against enemies with its Plasma column back, the words list, the README's counts. | `src/rpg/book/**`, `tests/rpg_book.test.ts`, `README.md` |
| BALANCE | The balancing framework with a seventh gun: the owner's Plasma column back among the targets, Plasma in the matrices, the forms and keystone carriers, the policies' weapon lists, the Balance Lab's pickers, new regression scenarios for Plasma with their baselines, the guides' counts. Then the first measurements of the gun (quick settings), as facts. | `src/rpg/balance/**`, `balance/**`, `tests/balance_*.test.ts`, `concept/docs/balance/**`, `scripts/rpg-bots.ts` and `scripts/rpg-balance.ts` only where a list must name the gun |

The landing page and the site belong to the SITE agent and the lead (the counts there change last).

## Order

1. **GUN publishes the skeleton first**: the ids, the data file with the root, the stats, the lanes and the three
   forms as data (mechanics may still be empty), the lane Plasma lends as a second weapon, the names and ids of all
   twelve pairings, and a provisional entry in every table keyed by weapon, so that `bunx tsc --noEmit` is clean and
   the game starts with a seventh gun that fires a plain shot. GUN then tells the lead "skeleton in" and appends to
   this file a section "What the others read" (the ids of stats, mechanics, tags and events; the second-weapon lane's
   node ids; the Disrupted field and status bit; where each provisional table entry is).
2. ART starts at once (baking needs only the art modules).
3. When the skeleton is in, the others start in parallel, each in its own files.
4. The lead integrates: the whole test suite, the reference outputs, the regression suite, the game in a browser at
   phone sizes, the playable artifact, the preview page's status line.

## Rules for everyone

- **No git.** The lead commits and pushes snapshots while you work.
- Work in `/home/user/td`. Scratch files in `/tmp/claude-0/s/158573741181/scratchpad/plasma-build/<your name>/`.
- TypeScript strict. Run `bunx tsc --noEmit` and your own tests before you report; if you touched the fight's core or
  another gun's files, also `bun test tests/rpg_sim.test.ts tests/rpg_sim_*.test.ts tests/rpg_data.test.ts tests/rpg_model.test.ts`,
  the reference outputs and `bun scripts/balance.ts regress`.
- The data lint (`src/rpg/model/lint.ts`, run by `tests/rpg_data.test.ts`) is the judge of a gun's data: one word,
  one meaning; no bare numbers in texts; every pairing present; the rhythm band kept.
- Texts a player reads: plain words, British spelling, no dashes as punctuation, no jargon without a definition.
- The machine has 4 cores and several agents share it: `nice -n 10` for long runs; bakes only behind the lock
  (`flock /tmp/claude-0/s/158573741181/scratchpad/bake.lock`).
- Your report to the lead: the files; what a player can now do that they could not; what you did not build and why;
  every edit outside your own files with the proof that other outcomes did not change; anything in the game that
  looked wrong (a finding, not a fix).

## What the others read (GUN, skeleton in: 13 December 2026)

The skeleton is in: `plasma` is in `WEAPON_IDS` and `PATHS` (out of `LATER_WEAPONS`), `src/rpg/data/weapons/plasma.ts`
holds the whole gun as data, `bunx tsc --noEmit` is clean (apart from `src/site/preview/layout.ts`, "WORLD_ART is possibly
null", not Plasma's), `tests/rpg_data.test.ts`, `tests/rpg_model.test.ts`, `tests/rpg_sim.test.ts` and every
`tests/rpg_sim_*.test.ts` pass, and a Plasma tower placed in a test fight fires its plain shot (the core's
`projectile` delivery, which leads its target; 7 tiles a second) at 1.6 a second with shields at x2.5.

**Ids.** Weapon `plasma`, name "Plasma", noun "Plasma", adds "Plasma", delivery `projectile`, band 1.6 to 2.4.
Paths (`PATHS.plasma`): `heavy` Heavy Plasma -> `p:plasma/lance` Plasma Lance (band 0.9 to 1.35); `containment`
Containment -> `p:plasma/field` Plasma Field (band 0.6 to 0.9); `flurry` Flurry -> `p:plasma/storm` Plasma Storm (the
gun's band). Nodes: `p:plasma/root` (Plasma Projector), lanes `p:plasma/{speed,power,reach,spread}`, upgrades
`p:plasma/{long-disruption,melting-point,shield-blast}` (Lance), `p:plasma/{wide-field,long-field,clinging-plasma}`
(Field), `p:plasma/{wider-fan,wide-blasts,tight-fan}` (Storm); gateway `s:plasma/gateway` (Plasma Mastery). The data
lint now counts Plasma among the slow guns (`SLOW_GUNS` in `src/rpg/model/lint.ts`: Speed = half fire rate, half damage).

**Stats.** Base: `damage` 240, `rate` 1.6, `range` 14, `crit` 5, `critMult` 2, `shieldMult` 2.5. Own:
`plasma.speed` (shot speed, range units a second: 28 = 7 tiles a second), `plasma.disrupt` (s a broken shield stays
down, 2), `plasma.fieldDamage` (% of the shot a second), `plasma.fieldRadius` (range units, 2), `plasma.fieldTime`
(s, 1.5), `plasma.fan` (shots per fan, 1), `plasma.fanAngle` (degrees), `plasma.blast` (%), `plasma.blastRadius`,
`plasma.melt` (%), `plasma.meltTime` (4 s), `plasma.shieldBlast` (%), `plasma.shieldBlastRadius` (4), `plasma.cling`
(s). Lent (`s:plasma`): `plasma.lendShare` (30%), `plasma.lendRadius` (2), `plasma.lendTime` (1.5 s),
`plasma.lendShield` (x2.5), `plasma.lendGuard` (0.5 s). Pairings: `plasma+gunner.{salvo,salvoDamage,hammerEvery,
hammerMult,hammerDisrupt}`, `plasma+cannon.{targets,fade,fadeTargets,shaped}`, `plasma+missile.{creep,pursuitReach}`,
`plasma+railgun.{lineTime,lineShare,breach,rideTime}`, `plasma+arc.{fieldCharge,liveJumps,capEvery,capStun}`,
`plasma+beam.{lockDamage,lockDisrupt,pass}`.

**Mechanics.** `plasma.shot` (root: speed, look, Disrupted), `plasma.field` (Spread lane and the Field form: fields
under the target), `plasma.lance`, `plasma.orb`, `plasma.fanShot`, `plasma.melt`, `plasma.shieldBlast`, `plasma.cling`,
`plasma.lend` (the gateway: lent fields); `plasma+gunner.{salvos,hammer,split}`, `plasma+cannon.{explode,detonation,
shaped}`, `plasma+missile.{guided,creep,pursuit}`, `plasma+railgun.{pierce,line,breach}`, `plasma+arc.{field,live,
capacitor}` (and the Arc's own `arc.charge`), `plasma+beam.{lock,deep,passed}` (and the Beam's own `beam.lock`).
Code in `src/rpg/sim/mechanics/plasma/` (step 2 done: every id above is implemented). Plasma's shot flags and
tags (`FAN`, `HAMMER`, `CAPACITOR`, the field places, `CLING`, `CAP_MARK`) are reached through `marks()` in
`shared.ts`: declared on first use, so that importing `lendField` from another gun's folder renumbers nothing.
The form-only stats (`plasma.fan`, `fanAngle`, `blast`, `blastRadius`, `fieldDamage`, `fieldRadius`, `fieldTime`)
carry their base in their StatDef, not in `WeaponDef.base`, so the plain sheet does not list them.

**Looks and events** (EFFECTS draws by these; until then the renderer draws what it draws for a bullet):
- Shots: projectile kind `bullet` with `look` `plasma.shot` (plain), `plasma.lance` (the Lance's heavy shot),
  `plasma.fanShot` (each shot of a Storm fan); the orb: kind `shell` (lobbed) with look `plasma.orb`. The `fire` event
  carries the same name.
- Fields: zones of kind `field` with look `plasma.field` (Spread and Field form, mechanic `plasma.field`) and
  `plasma.lend` (a lent field on another gun); a line field (Piercing Plasma) has look `plasma+railgun.pierce`, a field
  riding on an enemy follows it (FieldView as for every zone).
- Blasts: explosions named `plasma.fanShot` (the Storm's small blasts) and `plasma.shieldBlast` (Shield Blast).
- A shield broken by a Plasma shot: the core's `shieldDown` event as ever, plus an `effect` event named
  `plasma.shot` or `plasma.lance` at the enemy (`enemy` set): the shards.
- The Lance's gathering glow: the tower's `charge` meter (TowerView.charge) is the progress to the next heavy shot,
  0 to 1; draw the glow over its last quarter second.

**Disrupted** (named now, built in the core): `EnemyView.disrupted` = seconds left during which the shield cannot
regrow (0 when not), and the status bit `ST_DISRUPTED` (1048576, in `src/rpg/sim/contract.ts`) while it is above 0.
Mechanics set it with `ctx.disrupt(e, seconds)` (the longer wins). The core's shield rule (`moveEnemies` in
`src/rpg/sim/fight.ts`) waits for it on top of the shield's own delay; an enemy never disrupted has `disruptUntil` -1
and behaves exactly as before (its hash too).

**The second-weapon lane Plasma lends** lives in each pairing with Plasma as the second weapon: `x:<gun>+plasma/lane`
(5 steps). The general lane is `plasma.lendShare` +6 a step (36 to 60%); a pairing whose gateway is about something
else strengthens that instead. The gateway node is `s:plasma/gateway`; it grants `plasma.lend`, which lays NOTHING by
itself (the lead's ruling): it only pays the tower's plasma fields every 0.25 s under the stacking rule. Each
pairing's own gateway mechanic decides which hits leave a field and calls the one helper:

```ts
import { lendField, type LendOpts } from '../plasma/shared';   // src/rpg/sim/mechanics/plasma/shared.ts
lendField(ctx, x, y, hitAmount, opts?: LendOpts): Zone | null
interface LendOpts {
  r?: number;            // radius in tiles (a line: its half-width) instead of {plasma.lendRadius} (2 = half a tile)
  seconds?: number;      // instead of {plasma.lendTime} (1.5 s)
  share?: number;        // multiplier on {plasma.lendShare} % of hitAmount a second (2 = double strength)
  follow?: Foe | null;   // the field rides on this enemy and ends when it dies
  x1?: number; y1?: number;   // a line field from (x, y) to (x1, y1), half-width r
  free?: boolean;        // true: outside the "one every {plasma.lendGuard} s per tower" guard (default false)
  name?: string;         // its look and the damage's name, default 'plasma.lend'; use '<gun>+plasma.<what>'
}
```

Rules inside the helper, whatever the options: damage a second = hitAmount x {plasma.lendShare}% x share; shields take
x{plasma.lendShield} (2.5) whatever the tower's own multiplier (the helper passes 2.5 / the tower's shieldMult, the
core multiplies back and keeps the total in 0.5..3); at most one field every {plasma.lendGuard} (0.5) s per tower
unless `free` (a `free` field neither waits for the guard nor starts it); the stacking rule (only the strongest of the
tower's fields counts on an enemy, and the fields of at most two towers count on an enemy at once); damage cause
`zone` (ignores armour, does not hold the shield's clock, the elements' zone share 0.4); the damage is dealt by
`plasma.lend`, so its build source is the second weapon's for the meter and the telemetry. It returns the zone
(kind `field`, look = name; move it by writing x, y, x1, y1, end it with `end()`), or null when no field was made (the
guard, no damage, the core's 8 zones per tower). Every option is supported, line fields under the stacking rule
included (an enemy within the half-width of the segment stands in it). The field's damage is fixed when it is laid:
to make one stronger later, lay a new one (the strongest counts). `hitAmount` is what the pairing calls "the hit"
(for example `hit.amount * (hit.crit ? hit.critMult : 1)`, or a shell's damage).

**The six placeholder pairings** (PAIRS-A: gunner, cannon, missile; PAIRS-B: railgun, arc, beam). Each is a block
marked `PLACEHOLDER (Plasma skeleton ...)` just above `export const PAIRS` at the end of the PRIMARY gun's file, and
its constant is the last entry of that `PAIRS` list: `PLASMA_ROUNDS` in `src/rpg/data/weapons/gunner.ts`,
`PLASMA_SHELLS` in `cannon.ts`, `PLASMA_MISSILES` in `missile.ts`, `PLASMA_SLUGS` in `railgun.ts`, `PLASMA_BOLTS` in
`arc.ts`, `PLASMA_BEAM_PAIR` in `beam.ts`. Ids `gunner+plasma` ... `beam+plasma`, names Plasma Rounds, Plasma Shells,
Plasma Missiles, Plasma Slugs, Plasma Bolts, Plasma Beam; synergy names as the proposal gives them; no stats and no
mechanics of their own (so no other gun's coverage test moves); the gateway grants `plasma.lend`; the lane is the
general one; the bars are dummies. Replace the whole block.

**Provisional entries** (each marked `// provisional (Plasma skeleton): <owner> replaces this`):

| Where | What | Owner |
| --- | --- | --- |
| `src/rpg/sim/contract.ts` `DEFAULT_TARGETING` | `plasma: 'shielded'` (the proposal's) | SCREENS |
| `src/rpg/game/view.ts` `WEAPON_COLOR` | `#ff3a8c` | SCREENS |
| `src/rpg/ui/glyph.tsx` `P.plasma` | a round shot in a ring | SCREENS |
| `src/rpg/ui/portrait.tsx` `HEADS.plasma`, `Secondary` accent | the Beam's head; a round purple module | SCREENS |
| `src/rpg/ui/dev/fixture-data.ts` | imports `plasma.ts` into `files` | SCREENS |
| `src/rpg/view/palette.ts` `WEAPON_TINT.plasma` | `TINTS.red` (no pink glow sprite yet) | EFFECTS |
| `src/rpg/view/towers.ts` `GEOM.plasma` and a `drawHead` branch | the vector stand-in head: a short barrel with a pink ball | EFFECTS |
| `src/rpg/audio/director.ts` `WEAPON_SOUND.plasma` | the Cannon's sound | EFFECTS |
| `tests/rpg_audio.test.ts` (the `want` table) | `plasma: 'cannon'` | EFFECTS |
| `src/rpg/balance/targets/index.ts` `BRIEF_WEAPON_TABLE.plasma`, `col.plasma` | the proposal's grades (+, +, +, ~, ++); column 3 | BALANCE |
| `src/rpg/balance/bench/matrix/grade.ts` `gunColumn` | Plasma -> the 'arc/beam' column until the owner's Plasma column is back | BALANCE |

Not provisional (GUN's own): `DELIVERY.plasma = 'projectile'` in `src/rpg/sim/fight.ts`. The book (`src/rpg/book/**`)
compiles as it is: `LATER_WEAPONS` no longer lists Plasma, so the roster and the book's "later" list lose it by
themselves; BOOK's text work is untouched.

**Art.** Nothing of Plasma is baked: `towerBoardArt('plasma', ...)` and `towerPortrait('plasma', ...)` find no head and
return null, and the screens fall back as they do for any head without art: the board draws the vector stand-in
(`src/rpg/view/towers.ts` `bakeStandIn`: its own base plus the provisional Plasma head above), the tower page draws
`portrait.tsx`'s stand-in (the Beam's head for now). An existing head with Plasma as its second weapon finds no
hardware and is drawn without it (the art module's existing rule).
