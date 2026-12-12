# BFG, the element system: how it is built

Written by the lead for the agents who implement it (2026-12-12). The owner's specification is
`../BFG_ELEMENTS_OWNER_SPEC.md` ("BFG – Elemental Enhancement & Specialization System"): read it in full, it is the
authority. This file settles what the specification leaves to the implementation and says who touches which files.

The owner: "Okay, next use an agent swarm to implement the elemental concept." So this is built, not only
designed. An earlier design of this round (`ELEMENTS.md`: five elements with one bar each) is **superseded** by the
owner's specification; its audit of what already exists in the game (its sections on overlaps, the caps, the
status effects) is still worth reading.

## What is built

A third layer on every tower, after the base weapon and its form (the specification's "weapon specialization"):
**one element out of eight**, optional, each with **its own skill tree** of a root and three branches of five
nodes ending in a keystone (16 nodes a tree, 128 in all, 24 keystones). Elements add mechanics, not plain damage:
statuses that build up on enemies, explosions at thresholds, things that happen when an enemy dies, zones that stay
on the ground, effects that spread, and gravity that moves enemies along the lane. Towers work together through
what they leave on the enemies and on the ground; there are no pair reactions between named elements.

The eight: Fire, Frost, Poison, Corrosion, Electricity, Gravity, Radiation, Void. Their branches and keystones are
the specification's sections 5 to 13, with its node names.

## The lead's decisions

1. **Where it sits and when it opens.** A tower may take an element once it has a form (level 12) and has reached
   **level 14**. Choosing an element is free and gives the tree's root (the base effect). One element per tower.
   The element can be changed or removed at any time for free: that empties its tree and gives its points back
   (like "Start this tower over").
2. **Its own points.** The element tree is paid from **element points**, a pool of its own: **one at every even
   level from 14 to 40, 14 in all**. The tower's 40 build points (lanes, form, upgrades, second weapon, synergy) are
   untouched, so nothing that exists is rebalanced by this and a tower without an element loses nothing.
3. **What a tree costs.** Every node is bought in order within its branch (node n needs at least one rank of node
   n-1; a branch's first node needs the root). Costs in element points: an attribute or enhancement node has up to
   **3 ranks at 1 point each**; a mechanic node has **1 rank for 1 point**; a keystone has **1 rank for 3 points**.
   The shortest way to a keystone is 7 points, a full branch is at most 13 (3 + 1 + 3 + 3 + 3). So 14 points are one
   full branch, or two keystones with nothing else, never three keystones (21). A branch's five nodes are, in the
   specification's order: 1 an attribute, 2 to 4 its mechanic and enhancements as the specification names them,
   5 the keystone. Where the specification's fifth "progression" line and its keystone carry the same name, they are
   one node.
4. **Each element has one meter with its own name** (a player never sees two things called "charge"): Fire **Heat**,
   Frost **Chill**, Poison **Toxicity**, Corrosion **Corrosion**, Electricity **Voltage** (the Arc's existing
   "charge" stays the Arc's), Gravity **Pressure**, Radiation **Contamination**, Void **Decay**. Ids: `fire`,
   `frost`, `poison`, `corrosion`, `electricity`, `gravity`, `radiation`, `void`.
5. **Fire rate does not decide how strong an element is** (specification, section 15). A hit applies build-up in
   proportion to the share of the tower's damage per second that the hit is, so that every weapon fills an enemy's
   meter at about the same pace when it fires at one enemy; area, chain and piercing attacks apply the full amount
   to the main target and a stated, smaller share to the others. The core owns this rule; elements only set how
   much a full second of fire applies.
6. **What exists stays and shares its caps.** The existing caps hold for everything together (`CAPS` in
   `src/rpg/sim/rules.ts`): slows of all kinds at most 60%, armour shred 75%, extra damage taken +100%, the boss
   rule for stuns and slows. Freezing counts as a stun under the boss rule and leaves an enemy immune to the next
   freeze for a time. Existing weapon burns, slows, stuns and marks keep working as they are; an element's status is
   its own state beside them. New limits (meters, stacks, zones per tower and in all, explosion targets,
   propagation depth, displacement, health-based damage) live in ONE place, `ELEMENT_LIMITS` / `ELEMENTS` in
   `src/rpg/sim/rules.ts`, not scattered.
7. **Ownership** (specification, section 19): an enemy holds one state per element (meter, stacks, time left) and a
   small, bounded list of contributions by tower (at most four per element; the weakest goes), each with the
   mechanics that tower had unlocked when it applied. A trigger on the enemy (threshold, death) runs once per
   mechanic for the strongest contribution that has it. No object per hit.
8. **Gravity moves enemies only along the lane** (the game's enemies walk by path progress): a pull moves an enemy
   back towards an anchor behind it, never forward, never off the lane, by a bounded distance and less for heavy
   enemies, champions and bosses; enemies behind the anchor are slowed instead. The picture may add a sideways
   lean towards the anchor.
9. **Deterministic and bounded.** Everything runs in the fight's fixed tick, uses its random source and its
   spatial lookups, and respects the tick's budgets (`LIMITS`). No effect may start an unbounded chain: depth,
   targets, per-enemy cooldowns and attenuation are part of every propagating mechanic.
10. **Names.** The specification's node, branch and keystone names are used as written. Where one collides with a
    name the game already uses for something else (the Arc's "Overload", "Static Link", "Chain Lightning",
    "charge"), the existing weapon's text is left alone and the pilot lists the collision in its guide; the lead
    decides renames.
11. **Words a player reads** follow `../TOWER_RPG_LANES.md`, section "Wording": plain words, the number with its
    unit, British spelling, no jargon, one line where one line fits.

## Files and who owns them

| Files | Owner |
|---|---|
| `src/rpg/contract.ts`, `src/rpg/model/**`, `src/rpg/model.ts`, `src/rpg/sim/contract.ts`, `fight.ts`, `rules.ts`, `registry.ts`, `src/rpg/sim/elements/core/**`, `src/rpg/data/elements/index.ts`, `src/rpg/data/index.ts`, `scripts/rpg-bots.ts`, `scripts/rpg-balance.ts`, `tests/rpg_elements_core.test.ts`, and every existing test | **CORE** (the pilot) only |
| `src/rpg/data/elements/<element>.ts`, `src/rpg/sim/elements/<element>.ts`, `tests/rpg_element_<element>.test.ts` | that element's owner |
| `src/rpg/ui/**`, `src/rpg/game/**` (the screens) | **SCREENS** only |
| `src/rpg/view/**` (the board's renderer) | **VIEW** only |
| `src/rpg/book/**`, `src/site/**`, `README.md` | **BOOK** only |

An element owner who needs something from the core that is not there does not edit the core: it says so to the lead
in its report (what, why, the smallest interface that would do), works around it if it can, and marks the place.

## Order

1. **CORE** builds the foundation and one element end to end as the pilot, **Poison** (it exercises stacking
   damage, spreading on death, a threshold explosion and pools on the ground), and writes the guide
   "How to build an element" into this file.
2. Then, in parallel: the seven other elements (Gravity and Fire first in importance: they prove pulling and
   bounded chain reactions), the screens, the renderer.
3. Then: the design book and the website, the balance and stress runs with bots, a review against the
   specification's tests (section 28) and acceptance criteria (section 29).

## Rules for every agent

- **No git.** Do not commit, stash, reset or push. The lead integrates.
- Stay inside your files (table above). Run `bunx tsc --noEmit` and the tests you touch before you report
  (`bun test tests/rpg_` runs the game's tests in a few seconds; all of them must stay green).
- Nothing that exists may break: the six weapons, their forms, upgrades, second weapons and synergies, the saves
  (a run saved before this must still load), the bots.
- Everything original: no names, mechanics or art lifted from another game or a film.
- Scratch work goes to `/tmp/claude-0/s/158573741181/scratchpad/elements/<your name>/`.
- Your final message to the lead: what you built, what is tested, what is missing or weak, what you need from
  another owner, in ten to twenty lines, with paths.
