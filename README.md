# BFG

<p align="center">
  <img src="src/rpg/art/logo.webp" width="760" alt="The logo: BFG in letters of cut steel with glowing orange edges, a heavy gun firing above them, and what the letters stand for on a plate below.">
</p>

**Website: https://flndr.github.io/td/** · play: https://flndr.github.io/td/rpg/ · design book: https://flndr.github.io/td/book/

<p align="center">
  <img src="src/site/assets/rpg/wip-sign.png" width="876" alt="Work in progress, an early build: playable from the first wave on; numbers, art and sound are still moving. Lanes, forms and pairings: in. Balance: tuning. Second-weapon hardware: rendering. On a real phone: plays.">
</p>

![A late fight on the phone at wave 57: towers up to level 40 fire beams, lightning and shells into the wave along the lane.](src/site/assets/rpg/hero-wide.webp)

A tower defense game for the phone browser, built portrait-first for the iPhone, in which **every tower is a
build**. Towers level up like characters, and every tower grows the same way: four lanes to push, a form to
choose, a second weapon on top, and an element with its own tree. Then you see how many waves it holds.

BFG: big f***ing guns. The name is shooter players' old shorthand for the biggest gun in the game (it goes back
to Doom). Here every tower can become one. The name is the only thing borrowed.

- **Seven weapons, seven rhythms.** Gunner, Cannon, Missile Launcher, Railgun, Arc, Beam and Plasma. A tower
  carries one for good. Each gun fires inside its own band of shots a second, from a hose of 12 small bullets a
  second (Gunner) to one huge slug every two seconds (Railgun), whatever is bought: fire rate beyond the band
  becomes damage per shot, and the Gunner as a second weapon gives a slow gun salvos, not a faster stream.
  Guns differ against armour (some ignore part of it) and shields (the Plasma two and a half times, Arc and
  Beam double, the Railgun half), and the Railgun winds up. A shield the Plasma breaks is Disrupted: it cannot
  regrow for a while, so the towers further along the lane find the enemy bare.
- **Four lanes, the same on every tower.** Speed (fire rate), Power (damage), Reach (range) and Spread (hits
  more enemies, each weapon in its own way). Ten steps a lane, one point a step: a tap on the lane's plus in the
  tower's skills. A tower earns
  experience by fighting (gold can train it too) up to level 40, with one point per level: enough for about
  two full lanes, not for everything.
- **Twenty-one forms.** At level 12 you choose one of the weapon's three forms, and you see the tower you will
  get before you take it: a Gunner becomes a crowd-spraying Gatling, an armour-breaking Autocannon or a
  boss-hunting Sniper. Every form states what it is best against and its price, and has three upgrades of its
  own.
- **A second weapon adds one thing.** From level 8 any other weapon can be fitted, and its name says what it
  adds: Rapid, Explosive, Homing, Piercing, Charged, Lock-on or Plasma. That makes 42 pairings, named for what
  you get (Homing Rounds, Explosive Slugs, Plasma Shells), each with a bar to strengthen it. At level 20 a
  pairing offers two synergies; you pick one, and it brings its own bar. The tower grows the hardware to show it.
- **Eight elements.** From level 14, after its form, a tower may take one of Fire, Frost, Poison, Corrosion,
  Electricity, Gravity, Radiation and Void. The choice is free and gives the element's base effect: a meter of
  its own (Heat, Chill, Toxicity, Corrosion, Voltage, Pressure, Contamination, Decay) that builds up on enemies.
  Each element has a tree of three branches ending in keystones, paid from element points of their own (one at
  every even level from 14 to 40, 14 in all: one whole branch, or two keystones). How strongly a tower applies
  its element depends on its damage, not on how often it fires. The element changes between waves, free.
  Combinations between towers are not written rules: they come from the fight (gravity packs enemies into a
  poison pool, corrosion strips armour for everyone).
- **Thirteen enemies in five families.** Grunt, Swarm and Runner; Juggernaut and Bulwark; Sentinel, Revenant and
  Phantom; Splitter, Carrier and Broodmother; Medic and Guardian. Each asks one question: armour that takes a
  flat bite out of every hit (a hit always keeps a quarter), shields that come back a second after the last
  hit, repair, a cloak, protection for the enemies around, or offspring (Splitlings, Drones, Hatchlings and the
  Volatile modifier's Sparks). Later waves add eight modifiers and three tiers (Enhanced, Elite, Champion).
  Enemies never touch your towers, and nothing is immune.
- **Six bosses.** The Harvester as the mini-boss on waves 10, 30, 50, 70 and 90; the Leviathan (three armour
  plates), the Aegis (a shield on a clock), the Hive (lays Hatchlings), the Overlord (a guard to kill first)
  and the Colossus (three phases) on waves 20, 40, 60, 80 and 100.
- **A campaign of 100 waves.** The same designed waves for everyone, in seven phases and thirteen formations; a
  new enemy always comes alone first. Clearing wave 100 wins; endless play goes on after it.
- **Nine targeting modes.** First, Last, Strongest, Weakest, Fastest, Support, Shielded, Armoured, and Crowd for
  the area guns; each gun starts on a sensible one.
- **Numbers you can trust.** Every choice says what it changes before you take it, and every tower counts the
  damage it really dealt in the fight: its weapon, its second weapon, its synergy.

**Early and playable.** Every lane, form, pairing, synergy and element is in the game, and so are the thirteen
enemies, the six bosses and the campaign. Nothing is tuned yet: the numbers are the design's. Some enemies and
bosses are still drawn with stand-in art, and the hardware of the second weapons is still being drawn for some
combinations. The direction is written down in
[`concept/docs/VISION.md`](concept/docs/VISION.md), the rules of the lanes in
[`concept/docs/TOWER_RPG_LANES.md`](concept/docs/TOWER_RPG_LANES.md), the design the owner first asked for in
[`concept/docs/TOWER_RPG_DESIGN.md`](concept/docs/TOWER_RPG_DESIGN.md).

<p>
  <img src="src/site/assets/rpg/card.webp" width="200" alt="A Cannon tapped in the fight: under the board its card with Skills, Train +1, Max, Aim, Move and Sell, and gold tabs on the towers with points to spend.">
  <img src="src/site/assets/rpg/skills.webp" width="200" alt="A Cannon's skills open above its card: the lanes Speed, Power, Reach and Spread, each with its plus, and the tabs Form, 2nd weapon, Element and More.">
  <img src="src/site/assets/rpg/form.webp" width="200" alt="Choosing a form in a Cannon's skills: its three forms with their pictures and what each is best against; the Cluster Cannon picked, what it does, and Take for 3 points.">
  <img src="src/site/assets/rpg/meter.webp" width="200" alt="The full page of an Arc tower: the damage it dealt in the fight, 96 percent from the Arc and 2 percent from its second weapon, the mechanics that dealt it, and Copy build.">
</p>

## Where to play

| Address | What it is |
|---|---|
| https://flndr.github.io/td/ | The landing page: the weapons, how a tower grows, what a run is like. |
| https://flndr.github.io/td/rpg/ | **The game.** One page, made for a phone held upright; a run is saved on the device. |
| https://flndr.github.io/td/lab/ | The Balance Lab: the game's own fight run in the browser, a stored test or one you build, the game's numbers against a changed copy, side by side ([`concept/docs/balance/LAB.md`](concept/docs/balance/LAB.md)). |
| https://flndr.github.io/td/lab/report/ | The latest published balance report: the summary page of the balancing framework, a committed snapshot in [`balance/published/`](balance/published/README.md) (refresh: `bun scripts/balance.ts report --summary`, then `bun scripts/balance-publish.ts`, then commit). |
| https://flndr.github.io/td/preview/plasma/ | The Plasma preview: the seventh gun as it was proposed before the owner added it, and its three forms, each firing on a piece of lane. Previews are built from `src/site/preview/`; how to add one: [`concept/docs/PREVIEWS.md`](concept/docs/PREVIEWS.md). |
| https://flndr.github.io/td/book/ | The design book: every weapon with its lanes, forms and upgrades, the 42 pairings with their synergies, the eight elements with their trees, the seven guns' rhythms, the 13 enemies with their offspring, how they defend themselves, modifiers and tiers, the six bosses, the campaign's 100 waves with every wave listed, the nine targeting modes, the upgrades renamed on 12 December 2026, and what is still open. It is built from the same data the game fights with. |

https://flndr.github.io/td/version.txt names the commit the site was built from.

Two earlier games live in this repository too, under their old name Age of Defense: one about a single machine
and its mastery tree, and the first one with eight tower types and six ages. Their source stays here, but the
site no longer builds or serves them (their old addresses `play/`, `classic/`, `machine/` ... answer with the
site's 404 page; `lab/` is now the Balance Lab).

## Running it locally

**Requirements:** [Bun](https://bun.sh). The CI uses Bun 1.4.4. Bun is the only thing to install: Vite,
TypeScript and the other tools come in through `bun install`.

```sh
bun install
bun run dev            # Vite dev server; the game is at http://localhost:5173/rpggame.html (the tower screens alone: /rpg.html, the design book: /rpgbook.html)
bun run typecheck      # tsc --noEmit (TypeScript strict)
bun test               # unit tests (tests/*.test.ts); the game's own are tests/rpg_*.test.ts
bun run build:rpggame  # typecheck, then the game into dist-rpggame/ (one index.html with script and style inlined, plus art/ and fonts/)
bun run build:rpgbook  # typecheck, then the design book into dist-rpgbook/index.html (one file, plus its pictures in img/)
bun run build:rpg      # typecheck, then the tower screens as a page of their own into dist-rpg/
bun run dev:site       # Vite dev server for the website pages
bun run site           # builds everything (this game, the book, the Balance Lab, the website, the previews) and assembles site-out/
```

`VITE_QA=1 bunx vite build --config vite.rpggame.config.ts --outDir <folder>` makes a test build: it keeps the
`?qa` switch and a `window.__game` handle (the fight and the board view) for scripts that drive the page. The
published build has neither.

### Tests

- **Unit tests** (`bun test`) run the real rules and the real fight without a browser: the rules engine and the
  data's lint (`rpg_model`, `rpg_data`), the fight's core (`rpg_sim`), every mechanic of every weapon, its
  second-weapon tree and its pairings (`rpg_sim_<weapon>`), the element core and each element
  (`rpg_elements_core`, `rpg_element_<element>`), the enemy framework, each enemy and boss (`rpg_enemies_core`,
  `rpg_enemy_<id>`, `rpg_boss_<id>`), the campaign (`rpg_waves`), the design book's sources (`rpg_book`), and the sound engine
  (`rpg_audio`). Tests read balance numbers from the data, so changing a number does not break them. The earlier games' tests are still
  there and still run.
- **In the browser** the game is checked with Playwright scripts against a `VITE_QA=1` build at the sizes a
  phone gives it (390 × 590, 375 × 550, 360 × 520 CSS pixels at device pixel ratio 3). Playwright is not a
  dependency of this project.

### Bots and balance

```sh
bun scripts/rpg-bots.ts --policy=human --seeds=2 --report    # a run played by a bot: wave reached, levels, gate by wave
bun scripts/rpg-balance.ts board --build=cannon/spec/siege --seed=1   # a board of one build, to compare builds
bun scripts/rpg-ratio.ts                                     # every synergy against the same tower without a second weapon
```

Policies range from `none` (never spends a point) over `casual` (one lane, never a form) and `human` (forms,
and a second weapon on every other tower) to `specialist` and `hybrid`. What the balance passes found is in
[`concept/docs/TOWER_RPG_BALANCE.md`](concept/docs/TOWER_RPG_BALANCE.md); two written playtests are in
`concept/docs/PLAYTEST_RPG_1.md` and `PLAYTEST_RPG_2.md`.

### The balancing framework

A measuring instrument on the game's own fight: scenarios, telemetry, benchmarks, findings, reports and a
regression suite, behind one command. It measures and never changes a game number.

```sh
bun scripts/balance.ts                              # every command with one line of help
bun scripts/balance.ts simulate gunner-vs-grunt     # one stored scenario on the game's fight
bun scripts/balance.ts matrix tower-enemy --quick   # guns against enemies beside the design's targets
bun scripts/balance.ts findings                     # what the results say a person should look at
bun scripts/balance.ts report --summary             # the report: balance/out/report/summary.html
bun scripts/balance.ts regress                      # has anything moved since the stored baselines?
```

The overview is [`concept/docs/BALANCE_LAB.md`](concept/docs/BALANCE_LAB.md); one guide per part is in
`concept/docs/balance/`.

## How it is put together

TypeScript (strict), Vite, Bun, Preact with signals for the interface, a 2D canvas for the board. No game
engine, no server: the whole game is static files.

| Where | What |
|---|---|
| `src/rpg/contract.ts` | The data contract everything shares: weapons, lanes, forms, pairings, stats, a tower's build and its sheet. |
| `src/rpg/data/` | The game's content: `rules.ts`, one file per weapon (`weapons/<weapon>.ts`) with its lanes, forms and upgrades, what it adds as a second weapon, and the six pairings it leads, one file per element (`elements/<element>.ts`) with its meter and tree, one file per enemy and boss (`enemies/<id>.ts`, the modifiers and tiers in `enemies/modifiers.ts`), and the campaign's formations and phases (`waves/index.ts`). Texts print their numbers from the stats, and a lint checks it. |
| `src/rpg/model.ts`, `src/rpg/model/` | The rules engine: what a build is allowed to buy, the tower's sheet, and the before/after offer of every node. |
| `src/rpg/sim/` | The fight: a combat core (deliveries, triggers, effects, events), `rules.ts` for the fight's numbers, `waves/` for the campaign's 100 waves (`campaignWave(n)`), `enemies/` for the enemies' abilities, and `mechanics/<weapon>/` for every mechanic of the forms, upgrades and pairings. Deterministic, no browser needed. |
| `src/rpg/view/` | The board's renderer: sprites drawn down from larger sources at the device's real resolution, attacks, damage numbers, the boss, and the marks on every tower (its level, its element, a gold tab for points to spend). |
| `src/rpg/ui/` | The tower's skills, a drawer above its card (lanes, forms with the tower's picture, upgrades, second weapon, synergy, element), and its full page behind More: every stat, the damage meter, copying a build. |
| `src/rpg/game/` | The game around them: title, the top bar (its gold opens Train every tower), placing with Undo, the tower's card with its six buttons, pause, saving, the end of a run. |
| `src/rpg/audio/` | Sound, synthesized in the browser (no sound files). |
| `src/rpg/book/` | The design book, generated from the data (and the plan for the next update from `concept/docs/next/data/`); the concept art it shows is in `src/rpg/book/public/img/`. |
| `art/rpg/`, `public/art/rpg/` | The art pipeline and its output (below). |
| `src/site/`, `site/`, `scripts/site-assemble.ts` | The website. The landing page reads the weapons, their forms, what each adds as a second weapon and the rules' numbers from the game's data at build time. Its workshop links the Balance Lab, the published balance report (`balance/published/`) and the previews (`src/site/preview/`, [`concept/docs/PREVIEWS.md`](concept/docs/PREVIEWS.md)). |
| `concept/docs/` | Vision, design, the fight's rules, balance reports, playtests and the lead's notes. |
| `src/` outside `rpg/` and `site/` | The earlier games (the machine game in `src/mastery/`, the classic game, the lab). |

### The art

Every tower is a 3D model written in code (`art/rpg/`, three.js): a base, a head per weapon and form,
and a kit of hardware per second weapon that bolts onto any head. `art/rpg/bake.ts` renders them in a headless
browser into sprite sheets for the board (16 facings, with shadows) and layered portraits for the tower page;
`art/rpg/queue.ts` works through every combination and skips what is up to date. The board, the enemies and the
boss come from `art/rpg/world/` the same way. Nothing is pixel art, and nothing is drawn up from a smaller
source: sprites are stored larger than the phone needs and drawn down. See
[`art/rpg/README.md`](art/rpg/README.md).

## Deployment

`.github/workflows/pages.yml` publishes to GitHub Pages.

**When it runs:** only when `deploy/LIVE` changes on the `claude/tower-defense-game` branch, or when you start it
by hand from the Actions tab ("Run workflow"; you can give it a commit, branch or tag). It does not run on every
push, because the branch gets many work-in-progress commits.

**What it does:**
1. Checks out the commit named on the first line of `deploy/LIVE`, so only a commit someone has checked gets
   published.
2. Installs with Bun, typechecks and runs the unit tests.
3. Builds and assembles everything with `bun scripts/site-assemble.ts --build` (the same as `bun run site`): the
   website at the root, the game under `rpg/`, the design book under `book/`, the Balance Lab under `lab/`, the
   published balance report under `lab/report/`, the previews under `preview/<id>/`.
4. Deploys the result.

**To publish a commit:**
1. Check it in a clean clone: `bun install`, `bun run typecheck`, `bun test`, `bun run site`.
2. Write its full hash on the first line of `deploy/LIVE`.
3. Commit and push to the branch.

## State of the project

**What works:**
- The whole game: seven weapons, four lanes, 21 forms with their upgrades, 42 pairings with two synergies each,
  eight elements with their trees, 13 enemies with 4 kinds of offspring, 8 modifiers and 3 tiers, 6 bosses, a
  campaign of 100 waves with endless after it, nine targeting modes, levels and training, saving and continuing
  a run, the damage meter, copying a build.
- The design book and the website, both generated from the game's data.
- The earlier games (Age of Defense), unchanged in the repository; the site no longer builds or serves them.

**In progress:**
- Balance. Nothing of the new enemies, waves, bosses and gun rhythms is tuned: the numbers are the design's, and
  the owner's table of guns against enemies is a target that has not been measured. The bot results of the
  earlier balance passes describe the game before the campaign.
- The Plasma, the seventh gun, added on 13 December 2026: its numbers are the proposal's and not measured yet,
  and its towers and its hardware on the other guns are still being baked.
- Art: some of the new enemies and the bosses are still drawn with stand-ins until their own art is baked.
- The hardware of the second weapons on the board: drawn for every weapon, rendered so far for some
  combinations.

**Played on a real phone:** the owner played it in a phone's browser: it works, and the sound plays. Not
measured there yet: the frame rate late in a long run.

## Originality

Every design in the game is its own: the weapons and their forms, the lanes, the pairings, the elements, the
towers, the enemies, the boss, the board and the interface. Nothing is copied from another game or film. The
name alone is a nod: "BFG" is what shooter players have called the biggest gun since Doom.

## Licence

No licence has been chosen yet for the game's code and art.

The interface font, Chakra Petch, is included in `public/fonts/`. It is licensed under the SIL Open Font
License 1.1; the licence text is in [`public/fonts/OFL.txt`](public/fonts/OFL.txt).
