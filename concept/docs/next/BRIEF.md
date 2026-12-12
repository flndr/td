# BFG, the next update: the brief for the design round

Written by the lead for the agents of the design round (2026-12-12). Read this first, then the owner's
specification (`../BFG_ENEMY_SYSTEM_OWNER_SPEC.md`), then your own assignment.

## What the owner asked for

> First update the game book and come up with new unit design and wave progression. [...] Make me artifact preview
> first on how you plan to update the game. After that we are going to implement. What is still missing though are
> the we had something like elemental add-ons to towers. So after we pick specialization, we could also do things
> like burning, corrosion, electric, ice, and so on. And in general, towers must feel more unique regarding fire
> rate, damage, and so on.

Together with the specification "BFG – Enemy System & Progression" (13 enemy archetypes in five families, defence
mechanics, modifiers and elites, formations, waves from a threat budget, a progression over 100 waves, five bosses,
targeting modes, a wave preview).

So this round is **design only**. Its product is a plan the owner can look at (the lead builds a preview page from
your reports) and, after the owner's go, the implementation. Four things are being designed:

1. **Enemies:** the 13 archetypes, their defences and abilities, modifiers and elites, five bosses.
2. **Waves:** formations, a threat budget, the progression, what the player is told before a wave.
3. **Elements:** a new step in a tower's build after its form: burning, corrosion, electric, ice "and so on".
4. **Tower identity:** the six weapons must feel different in fire rate, damage per hit, range and behaviour.

## The game as it is (2026-12-12)

- **BFG** ("big f***ing guns"), a tower defence for the phone browser. Repository `/home/user/td`, TypeScript,
  Vite, Bun, Preact. The game is `src/rpg/` (`contract.ts`, `data/`, `model/`, `sim/`, `view/`, `ui/`, `game/`,
  `book/`). `README.md` says how it is put together. Rules of the trees: `concept/docs/TOWER_RPG_LANES.md`.
- **Six weapons:** Gunner, Cannon, Missile Launcher, Railgun, Arc, Beam (`src/rpg/data/weapons/<weapon>.ts`).
- **A tower's build:** four lanes (Speed, Power, Reach, Spread; 10 steps each), a form at level 12 (three per
  weapon, 18 in all, each with three upgrades), a second weapon from level 8 that adds one thing (Rapid, Explosive,
  Homing, Piercing, Charged, Lock-on) with a bar of five steps, a synergy at level 20 with its own bar. 40 levels,
  40 points: lanes 40 + form 3 + upgrades 9 + second weapon 2 + 5 + synergy 3 + 5 = 67 points of things to buy.
- **The fight** (`src/rpg/sim/`): `fight.ts` (the core), `rules.ts` (every number of the run), `waves.ts` (wave
  recipes), `mechanics/<weapon>/` (what forms, upgrades and pairings do), `contract.ts` (types and the API).
  Deterministic, no browser needed.
- **Enemies today** (`rules.ts` KINDS, `waves.ts`): mite, runner, swarmling, brute (armoured), shield (regenerating
  shield), splitter (mites on death), healer; a champion and a boss ("the Harvester") every tenth wave; a 6% chance
  of an elite (three times the health). Armour is a flat cut per hit with a floor (`ARMOR_FLOOR` 0.25); shields
  recharge 3 s after the last hit (`SHIELD`). Status effects that exist: stun, slow, burning (damage over time),
  marks and "exposed" (more damage taken), armour shred. Targeting modes: first, last, strong, near, thickest.
- **Tools that measure:** `bun scripts/rpg-balance.ts profile --builds=<keys> --levels=24,40` (one tower against a
  crowd, armoured enemies, a boss; half a second), `bun scripts/rpg-balance.ts board --build=<key>` (a whole run of
  one build; minutes), `bun scripts/rpg-ratio.ts` (every synergy against the same tower without a second weapon),
  `bun scripts/rpg-bots.ts --policy=human --seeds=2` (a mixed run). Build keys: `<weapon>/spec/<form>`,
  `<weapon>/hyb/<second>/<synergy>`. `concept/docs/TOWER_RPG_BALANCE.md` section 6 has the latest numbers.
- **The design book** (`src/rpg/book/`) is generated from the game's data. The website (`src/site/`) too.
- **Art:** every tower and enemy is a 3D model written in code and rendered to sprites (`art/rpg/`, three.js;
  enemies and the board in `art/rpg/world/`, see its README).

## Where the specification and the game differ (the lead's working assumptions)

- **Weapons.** The specification lists "Gunner, Cannon, Missile, Arc / Beam, Railgun, Plasma". The game has Arc
  and Beam as two weapons and no Plasma. **Assume the game's six weapons stay.** Read the matrix column "Arc /
  Beam" as two columns: Arc (its chain profile) and Beam (its sustained profile). What the specification gives
  Plasma (energy damage, strength against shields, lasting damage zones, damage over time) is not a weapon here:
  where it is useful, it is a candidate for the elements. The owner will be asked to confirm this in the preview;
  note where your design would change if Plasma became a seventh weapon instead.
- **Names.** Adopt the specification's 13 archetype names. The enemies that exist map as follows: mite → Grunt,
  swarmling → Swarm, runner → Runner, brute → Bulwark (it is the armoured one), shield → Sentinel, splitter →
  Splitter, healer → Medic. New: Juggernaut, Revenant, Phantom, Carrier, Broodmother, Guardian. "Champion" becomes
  the top tier of modified enemies (the specification's Normal / Enhanced / Elite / Champion), and the Harvester is
  joined or replaced by the five bosses (Leviathan, Hive, Aegis, Overlord, Colossus).
- **"Existing tower and mastery definitions are preserved."** The lanes, forms, upgrades, second weapons and
  synergies stay as they are in kind. Numbers may move (the owner asks for more distinct towers), and the elements
  are the one new step, by the owner's own word.
- **The run.** Today a run is endless (the bots reach wave 130 to 160; a boss every ten waves). The specification
  describes 100 waves in seven phases. Assume: the 100 waves are the designed campaign, and the run goes on after
  wave 100 as an endless mode with the same generator. Say what you would do differently.

## Working names for this round (so that parallel work fits together)

- **Elements (working set, the elements designer decides):** Burn, Corrosion, Shock, Frost; candidates Plasma and
  Poison. One element per tower, chosen after the form.
- **Defences:** health, armour (flat per hit, with a floor), energy shield (regenerates after a pause), health
  regeneration, damage resistance (capped), status resistance (never an immunity).
- **Enemy abilities (reusable):** shield regeneration, health regeneration, cloaking, spawn on death, periodic
  spawning, area healing, protection aura, defensive phases (bosses).
- **Modifiers:** Reinforced, Accelerated, Hardened, Energized, Regenerative, Resistant, Unstoppable, Volatile.
- **Tiers:** Normal, Enhanced (one modifier), Elite (one or two), Champion (up to three).
- **Formations:** Assault, Flood, Blitz, Siege, Convoy, Phalanx, Infestation, Hive, Energy Assault, Ghost Wave,
  Breakthrough, Invasion.
- **Targeting modes to add:** Weakest, Fastest, Support, Shielded, Armored (today: first, last, strong, near,
  thickest).

## Rules for every agent of this round

- **Design only.** Do not change the game: nothing under `src/`, `scripts/`, `tests/`, `public/` or `site/`, unless
  your assignment names a file there. You may read and run everything. Scratch work goes to your own folder under
  `/tmp/claude-0/s/158573741181/scratchpad/next/<your name>/`.
- **No git.** Do not commit, stash, reset or push. The lead integrates.
- **Your products:** a report `concept/docs/next/<NAME>.md` and, where your assignment says so, data as JSON in
  `concept/docs/next/data/<name>.json`. The lead builds the preview page from these files, so the JSON must be
  complete and must agree with the report. Write numbers you can defend: measure with the tools above where a
  measurement is possible, and say which numbers are measured and which are estimates.
- **The owner's fairness rules are hard rules** (specification, section 1 and 8): enemies never disable, damage or
  weaken towers; no complete immunities; nothing fast is released near the end of the lane; offspring never spawn
  offspring; effects are predictable and visible.
- **Keep it readable in a fight.** The owner found the first skill trees too much to read in a hectic fight; that
  is why the trees became lanes. Anything a player must decide or recognise has to work in one glance on a phone.
  Prefer one clear rule to three clever ones.
- **Everything original.** No names, units, art or mechanics lifted from another game or a film.
- **Words a player reads** follow `concept/docs/TOWER_RPG_LANES.md`, section "Wording": plain words, the number
  with its unit, no jargon; British spelling ("armour") in player-facing text.
- **When you finish**, end your report with: what you decided, what you are unsure of, and the questions only the
  owner can answer (with your recommendation for each). Your final message to the lead: five to fifteen lines with
  the same three things and the paths of your files.
