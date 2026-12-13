# Player policies: the players that play full games

Owner: POLICIES. Code: `src/rpg/balance/policy/`, stored build sequences: `balance/policies/`, the command
`src/rpg/balance/commands/policies.ts`, the test `tests/balance_policy.test.ts`.

A full-game simulation needs someone to play: to place towers, train them, spend their points, choose second weapons,
elements and targeting, and send waves. A **policy** is such a player. It plays the game's own fight
(`createFight`) with the game's own commands, between ticks, under the game's rules: gold, levels, unlock
requirements (a second weapon from level 8, a form from 12, an element from 14 and changed only between waves), the
pads of the board, at most 30 towers. It never gets the test controls (`addGold`, `setLevel`, `spawn` ...): the
fight it is handed is guarded and throws if a policy reaches for them.

Policies are **measuring tools that stand for plausible players**, not players that try to win. None is tuned. They
differ from each other on purpose and in a way you can see on the board, so that a change in the game can be read
as "this kind of player now does better or worse".

## The eight policies

Every figure below is **measured** on seed 1, playing the whole campaign (`--max=100`), with the game as it was on
2026-12-12.

| id | what it does | what it deliberately does not do | seed 1, whole campaign |
| --- | --- | --- | --- |
| `generalist` | Every weapon in turn (the order drawn from the seed), the three forms in turn, the first two lanes sharing the points before the form, a second weapon on every other tower, an element on every third with its points spread over its branches, 30% of the gold into training the lowest tower. | Never pushes one lane to the end before the form, never completes an element branch (no element keystone), never favours one weapon. | won, gate 100, first leak wave 73, 22 towers |
| `specialist` | Two towers, three from wave 8, four from 20, five from 40; each takes its form at 12 after 9 points in one lane, an element at 14 with one branch first toward its keystone; once the board is at its size every spare coin trains the lowest tower. | Never takes a second weapon, never spreads points over lanes or branches, never builds wide. | won, gate 61.1, first leak wave 43, 5 towers at level 40 |
| `swarm` | Area and chain weapons only (Cluster Cannon, Swarm Launcher, Chain Lightning, Arc Network, Gatling as the cheap filler), Speed and Spread lanes first, Fire, Electricity and Poison on their spreading branches, area weapons on Crowd. | No Railgun, no Beam, no anti-armour or anti-boss form, no Strongest targeting. | won, gate 56.3, first leak wave 34, 21 towers |
| `heavy` | Single-target and anti-armour forms (Mass Driver, Focused Laser, Autocannon, Multi-Rail, Cruise Missile, Heavy Artillery), Power lane first, Corrosion and Void, targeting Armoured or Strongest. | No crowd form, no Spread lane first, no spreading element branch. | won, gate 86.7, first leak wave 43, 22 towers |
| `control` | Every other tower carries Frost (on Fastest) or Gravity (on Crowd where offered) from level 14, on fast-hitting carriers (Gatling, Chain Lightning, Swarm Launcher); the towers between are plain damage (Cluster Cannon, Hypervelocity). | Takes no damage element at all; before level 14 it has no control of its own. | won, gate 59.4, first leak wave 34, 22 towers |
| `synergy` | Towers in pairs placed side by side: a Gravity Arc beside a Fire Cluster Cannon, a Corrosion Gunner with Arc beside a Radiation Railgun with Gunner, a Radiation Beam with Arc beside an Electricity Swarm Launcher; second weapons and their synergies at 20. | Never places the second tower of a pair for coverage alone while a tile within 2.5 tiles of its partner is free; never takes an element that does not serve its partner. | won, gate 84.6, first leak wave 43, 22 towers |
| `economy` | Starts with two towers and adds one only after a leak or when it holds twice the price (at most 2 + 1 every 6 waves); from wave 10 keeps half the next tower's price back; trains nothing before wave 20, then at most a quarter of its spending; calls each wave as soon as the lane is clear (the call bonus). | Never spends its reserve, never trains early, never builds ahead of the pressure it has seen. | won, gate 83.3, first leak wave 43, 18 towers, 43,529 gold unspent |
| `reference` | Follows `balance/policies/reference.json` exactly: one tower of every weapon (and a second Gunner and Cannon), each a form and an element, on fixed tiles in a fixed order with fixed training, then spare gold trains the lowest tower. | Decides nothing of its own: no reaction to leaks, enemies or gold beyond its steps. | won, gate 80.5, first leak wave 34, 8 towers |

Two more stored sequences play as `script:<id>`: `script:tall-railgun` (three Railguns side by side, trained hard)
and `script:wide-gunners` (ten Gatling Gunners on the best free tiles, points written out by hand, no training, every
wave called early).

### Plasma, the seventh gun (13 December 2026)

Which policy takes Plasma, and why:

- `generalist`: **yes**. "Every weapon in turn" reads the game's list of guns (`WEAPON_IDS`), so it draws Plasma into
  its seeded order with the other six, and its second weapons come from every pairing the game has, Plasma's
  included. (Its roster cycled over six guns by a written 6; it now cycles over the whole list.) Its games are not
  those of before: the shuffle has seven guns to order (on seed 2 of `rg-game-generalist` the second tower is a
  Plasma). With Plasma taken out of the list it reads, it plays exactly the games of before (same end states).
- `specialist`, `swarm`, `heavy`, `control`, `synergy`, `economy`: **unchanged**. Each is a fixed roster of named
  builds that its description lists (the swarm policy's area and chain forms, the heavy policy's six single-target
  forms ...); adding Plasma would change what the policy is and every figure measured with it. None of their texts
  says "every weapon". A policy that uses Plasma's forms on purpose would be a new policy, for the owner to ask for.
- `reference` and the stored sequences (`balance/policies/*.json`): **unchanged**, as written ("one tower of every
  weapon" in the reference means the six of the day it was written).

### How the seven rule-following policies work

They share one loop (`adaptive.ts`), the old bots' (`scripts/rpg-bots.ts` runBot): at each decision the player either
places the next tower of its **roster** (if the board is below its size, the gold is there, and its own condition
holds) or trains its lowest tower (if training's share of its spending allows, or always once the board is full);
then it spends every tower's points along that tower's **wish list** (the bots' `buildWish` and `spendWish`, now in
`src/rpg/balance/scenario/wish.ts`), takes the element as soon as the game allows it, and sends the next wave if its
pace says so. A tower goes on the free tile that covers the most lane for its weapon's range (`place.ts`); ties are
broken by the policy's seeded generator. What differs between them is only their definition in `policies.ts`: the
roster (weapons, forms, lanes, second weapons, elements, branch order, targeting, which tower stands beside which),
the size of the board over the waves, the training share, the reserve, the condition to build, and the pace.

Randomness: only the generalist's weapon order and the choice among equally good tiles, both drawn from the game's
seed mixed with the policy's id (`rng.ts`). The same seed plays the same game, command for command.

## How a runner plays a game with a policy

`src/rpg/balance/policy/types.ts` says it, and `playGame` (`play.ts`) does exactly this:

```ts
import { createFight } from '../../sim';
import { attachPolicy, DECISION_TICKS, getPolicy } from '../policy';

const fight = createFight({ seed });
const player = attachPolicy(getPolicy('specialist'), fight, { seed });
player.act();                        // once before the first tick: it places and calls wave 1 itself
while (!stop) {
  for (let k = 0; k < DECISION_TICKS && !fight.over; k++) fight.step();
  player.act();                      // after every DECISION_TICKS (30) ticks, never inside a tick
}
player.log;                          // every command it issued, with tick, wave, arguments, result and gold
```

Calling `act()` more or less often makes a different player: keep the cadence. The runner decides when to stop
(waves, time, the gate, the campaign won); a policy never calls `continueEndless`.

`playGame(policy, seed, { maxWave, log })` returns a `GameSummary`: how far it got (last wave sent, highest wave
cleared, won, lost), the gate by wave, the first leak, the gold (start, earned, spent on placing and on training,
left), every tower (weapon, form, second weapon and synergy, element, its strongest branch and keystones, targeting,
the wave it was placed, its level when every wave was sent, the waves at which it got its form, second weapon,
element and first element keystone, its lanes, damage, kills, gold put in), the commands by name, and (with `log`)
the whole command log. `formatSummary` prints it.

## Writing a build sequence

A build sequence is a JSON file in `balance/policies/<id>.json`. It says what to place where and when, which point
to spend when, which second weapon, which element and branch, which targeting. It is followed **exactly**:

- `steps` are done one at a time, in order. A step waits for its `wave` (not before that wave has been sent) and for
  its gold; nothing after it happens before it is done.
- each tower's `points` and `elementPoints` are bought in their order as the tower's levels bring the points. An item
  waits for its points and its level (a form at 12, a second weapon at 8, an element at 14 once the form is owned);
  nothing later in the same list is bought before it.

```json
{
  "format": "bfg-build-sequence",
  "version": 1,
  "id": "my-defence",
  "description": "One plain sentence: what this defence is.",
  "calls": "timer",
  "then": "train-lowest",
  "towers": {
    "A": { "weapon": "gunner", "build": "gunner/spec/rapid/el:frost:shatter" },
    "B": { "weapon": "cannon", "points": ["p:cannon/speed@9", "p:cannon/cluster-cannon", "p:cannon/speed"],
           "element": "fire", "elementPoints": ["e:fire/thermal-potency@2"], "targeting": "thickest" }
  },
  "steps": [
    { "place": "A", "at": [6, 4] },
    { "place": "B", "at": "best", "wave": 3 },
    { "train": "A", "to": 8 },
    { "target": "A", "mode": "fast", "wave": 10 }
  ]
}
```

| field | meaning |
| --- | --- |
| `format`, `version` | always `"bfg-build-sequence"` and `1` |
| `id` | lower-case letters, digits and `-`; the file's name |
| `calls` | `"timer"` (default): only the first wave is called, the game's countdown sends the rest; `"clear"`: the next wave is called as soon as no enemy is on the lane |
| `then` | what spare gold does once every step is done: `"save"` (default) or `"train-lowest"` (one level at a time for the lowest tower, the first placed among equals) |
| `towers.<name>.weapon` | gunner, cannon, missile, railgun, arc, beam |
| `towers.<name>.build` | a build key (the syntax at the top of `src/rpg/balance/scenario/build.ts`: `cannon/spec/cluster/el:fire:combustion`, `gunner/hyb/arc/thunderstorm`, `railgun/ranks/power@9+mass-driver`, `.../t:strong`). Spec and hyb keys are written out in the bots' order (form at 12 after 9 points of the first lane; a second weapon at 8 ...) and cut where the tower's 40 points end. Not together with `points`. |
| `towers.<name>.points` | build points in order: `"<node id>"` (to its last rank), `"<node id>@<rank>"` (to that rank; a later item may take the same node further), `"secondary:<weapon>"` for the second weapon |
| `towers.<name>.element`, `elementPoints` | the element, taken as soon as the game allows, and its nodes in order (same syntax, `e:<element>/...` ids) |
| `towers.<name>.targeting` | the mode set when placed (default: the weapon's own). Crowd (`thickest`) only for Cannon, Missile and Arc |
| `steps[]` | `{ "place": name, "at": [column, row] or "best" }`, `{ "train": name, "to": level }`, `{ "target": name, "mode": mode }`, each with an optional `"wave"` |

Node ids are the game's: `p:<weapon>/<lane or form or upgrade>` (lanes `speed`, `power`, `reach`, `spread`; forms
such as `p:gunner/gatling`), `x:<weapon>+<second>/<node>` for a pairing, `e:<element>/<node>` for an element. The
board is 10 columns by 14 rows; `bun scripts/balance.ts policies check` tells you if a tile is lane or scenery.

**What is refused before a single tick**, with the JSON path and the reason: unknown fields, wrong types, unknown
weapons, elements, nodes and modes, a step naming a tower that does not exist or is not placed yet, a tower placed
twice or never, a tile off the board, on the lane or taken twice, more than 30 towers, and every build that the
game's model refuses when the points are bought in order at level 40: an upgrade before its form ("Needs
Gatling."), a rank beyond the node's last, a second second weapon, more points than a tower ever has ("Costs 3
points (you have 0)."), an element without a form ("Needs a form first."). What only time decides (the gold, the
levels) is not an error: the sequence waits. If, while playing, something is refused that waiting cannot cure, the
summary lists it under `stuck` and the command exits with 1.

## Commands

```
bun scripts/balance.ts policies
generalist
  does:     Every weapon in turn (order from the seed), forms in turn, points shared between two lanes, ...

bun scripts/balance.ts policies play --policy=specialist --seed=1 --max=40
specialist seed 1: reached wave 40 (the limit); gate 100; first leak none; 0 enemies leaked; 13 min 54 s of fight (measured)

bun scripts/balance.ts policies play --policy=script:balance/policies/tall-railgun.json --max=5
script:tall-railgun seed 1: reached wave 5 (the limit); gate 97.6; first leak wave 3; 16 enemies leaked; 1 min 28 s of fight (measured)

bun scripts/balance.ts policies check balance/policies/reference.json balance/policies/tall-railgun.json
balance/policies/reference.json: valid (8 towers, 13 steps)
balance/policies/tall-railgun.json: valid (3 towers, 10 steps)
```

`--json` prints the summary as JSON, `--log` adds every command issued. A whole campaign takes from about 4 seconds
(generalist, heavy) to 30 (the reference, whose towers carry more element effects) on this machine.

## What this does not do

- It does not optimise or search: no policy tries builds to find a better one, and none reacts to the waves'
  composition beyond what its description says. Build optimisation is left out on purpose (the owner's brief,
  section 17: deterministic scripted policies first).
- It does not sell or move towers, reset elements, or play endless waves after the campaign.
- It reports what one game on one seed did; comparing policies over many seeds is a batch of the runner (`game` mode
  scenarios with a `policy`) and the statistics of STATS.
- It changes no number of the game.
