# Designing a weapon: rules for all six designers

Read `concept/docs/VISION.md`, `concept/docs/TOWER_RPG_DESIGN.md` (the owner's document) and
`src/rpg/contract.ts` first. One designer owns one file, `weapons/<weapon>.ts`, which exports

- `WEAPON: WeaponDef`: the weapon, its primary tree `p:<w>` and its tree as a secondary mastery `s:<w>`;
- `PAIRS: PairDef[]`: the five pairings in which this weapon is the PRIMARY (`<w>+<other>`), each with its
  gateway effect and its hybrid tree `x:<w>+<other>`.

Everyone follows the same rules so that the six files read as one game.

## The primary tree `p:<w>` (55 to 65 points in all)

- Row 0: one root node (1 rank, 1 point, already owned by a new tower: the model gives it for free).
- Three paths from `PATHS[<w>]` in the contract, side by side: columns 0-1, 2-3, 4-5.
- Per path, rows 1 to 5: five or six nodes. A mix of `attribute` nodes (3 ranks at 1 point each; some with 5
  ranks) and `mechanic` nodes (1 to 3 ranks at 1 to 3 points each). Each path has at least two mechanic nodes
  that change how the weapon behaves, not only numbers.
- Last row: the path's `keystone` (1 rank, 5 points). Its id is fixed in `PATHS`. It needs
  `{ tree: 'p:<w>', path: '<path>', points: 7 }` and `{ level: RULES.keystoneLevel }` (12), and all three share
  the exclusive group `p:<w>/spec`: 7 points in the path and 5 for the keystone are the 12 points a level 12 tower
  has, so the stated level is true (the lint's `reachability` check computes the cheapest route). A keystone
  TRANSFORMS the weapon and has a trade-off with numbers.
- Ordinary nodes can be bought across paths: a Gatling may still buy range. Only keystones exclude each other.
- A specialist who spends all 40 points here must be a strong, complete tower. Put real power deep in the paths.

## The secondary tree `s:<w>` (16 to 20 points besides the gateway)

It grows this weapon's SIGNATURE MECHANIC on somebody else's attack. It must make sense on every other
primary: write it about the mechanic (chaining, piercing, homing, detonation, repetition, focusing), never about
this weapon's own gun.

- `nodes[0]`: the gateway, id `s:<w>/gateway`, kind `gateway`, cost `[2]`, requires `{ level: 8 }`. What it
  gives at once depends on the primary and is written in the PAIRING (`PairDef.gateway`), not here.
- Two short paths (declare them in `secondary.paths`), three or four nodes each, attribute and mechanic nodes.
- Optionally two `keystone` nodes (4 points, exclusive group `s:<w>/spec`, level 12) that specialise the lent
  mechanic.
- Its stats and mechanics have the prefix `<w>.`, for example `arc.jumps`. Parameters that every pairing with
  this secondary uses live here (how many jumps, how far, what share of damage).

## A pairing `x:<w>+<other>` (10 to 14 points besides one keystone)

What `<other>`'s mechanic does on THIS weapon's attack. Start from the owner's catalogue (section 6 of the
design document); where the owner named a synergy, use that name and that effect. Where the catalogue has
nothing, design it: a real change of the attack that follows from both weapons, not "+10% damage".

- `name`, `text`, `role`, `bullets`: what mastery selection shows before the player commits.
- `gateway`: the inherited mechanic as it works on this primary the moment the gateway is bought, already useful
  alone.
- Two to four `hybrid` nodes (2 to 3 points per rank, 1 to 3 ranks). Each requires points in BOTH trees, for
  example `{ tree: 'p:gunner', path: 'rapid', points: 4 }` and `{ tree: 's:arc', points: 3 }`, and never more than
  the keystones ask (at most 8 in the primary tree or one of its paths, at most 4 in the secondary tree).
- Two or three `hybridKeystone` nodes (1 rank, 5 points, exclusive group `x:<w>+<other>/keystone`), each needing
  exactly `{ level: 20 }`, 8 points in `p:<w>`, 4 in `s:<other>` (the gateway's 2 count) and 3 in `x:<w>+<other>`:
  8 + 4 + 3 + 5 = 20, so a level 20 tower that took the gateway at level 8 owns one the moment it turns 20. That
  needs at least one hybrid node whose FIRST rank costs 3 (two 2-point ranks would make 4). Alternative
  transformations of the same pairing, each with a trade-off. Where the owner's document names alternatives
  (Gunner + Arc, Missile + Beam), use them.
- Refer to other weapons' trees only by tree and points (`{ tree: 's:arc', points: n }`), never by their node
  ids: another designer owns those.
- Say in one comment per pairing how it plays with each of your three primary specializations (the owner's
  example: Gatling + Arc discharges often, Sniper + Arc discharges on crits).

## Numbers (provisional; consistency matters more than balance now)

- Scale: the Gunner is the yardstick with damage 48, fire rate 10/s, range 12, crit 5%, crit damage x2: 480
  direct DPS at level 1. Other weapons sit near the same direct DPS for one target, and pay for area, piercing
  or chaining with less of it. Range 12 is three tiles (4 units per tile); stay between 8 and 24.
- Every level gives +3% damage by itself (`RULES.perLevel`). Do not repeat that in trees.
- One rank of an attribute node: about +8% to +15% of one stat (fire rate +15%, damage +12%, range +8%,
  crit +4 points). Three ranks of the same node add up (the ranks list holds the TOTAL per rank).
- A keystone is worth about what 8 to 10 points of attributes would be, in a different shape, with a real cost.
- `conditional: true` on every stat that is not guaranteed on each attack.
- No stat may reach a value that breaks the game by itself (fire rate above 40/s, range above 30, crit above
  100%). Say in a comment where a cap is needed.

## Words

- Plain, short, concrete, with the number: "Fire rate +15%", "Every 12th hit calls a shell on the target".
- `RankDef.text` is the node's whole effect at that rank. `MechanicDef.text` may print stats as `{stat.id}`.
- Every number a text states comes from a mod or a stat. A mechanic text writes no number of its own: it prints
  the stat (`{arc.ionizeTime}`, not "3 s"); the lint's `texts` check fails on a bare number in a mechanic text. A
  rank text writes the number, and that number is a mod's or a stat's base. A duration, a reach, a radius, a count
  or a factor that a text needs is a stat (declared with base, unit, min/max, `conditional` where it is not on
  every attack), so the screens can show it and a node can change it.
- Names are our own. Use the owner's names where the document gives them. Nothing from an existing game or
  film. Arc may have coils, never "a coil with a ball on top".
- No mention of ages, items, perks or the old machine game.

## Before you report

`bunx tsc --noEmit` is clean; `bun test tests/rpg_data.test.ts` passes for your weapon once that test exists
(ids unique and well formed, every requirement resolves, costs match ranks, three keystones in one exclusive
group, five pairings, budgets in range). Remove `stub: true`.

## Rulings on questions that came up (2026-12-06)

- The gateway's 2 points count as points spent in `s:<w>`: `{ tree: 's:arc', points: 3 }` is met by the gateway
  plus one more point.
- The gateway node of `s:<w>` may itself grant the lent mechanic in its general form (`grants`) and carry mods;
  what a pairing adds on top goes in `PairDef.gateway`.
- A weapon's secondary tree uses its own stat and mechanic ids, apart from its primary's (for example
  `railgun.passes` in `s:railgun` and `railgun.pierce` in `p:railgun`), so they never collide.
- Budgets: "55 to 65 in all" for a primary tree counts the root and all three keystones. "16 to 20 besides the
  gateway" for a secondary tree counts its keystones.
- Stats that need a cap in the fight (armour ignore at 100%, fire rate at 40/s): say so in a comment; the fight
  will clamp them.
- Glyph `knockback` exists now.
- The root of a primary tree is free: a new tower owns it, it takes none of the tower's points and it does not
  count as a point spent in the tree or in a path. A level 40 tower has 40 points to spend besides the root.
- `StatDef` has optional `min`, `max` and `integer` now. Use them for caps and counts (a chance capped at 100,
  jumps as a whole number that never goes below 0) instead of leaving it to a comment.
- Stats and mechanics a pairing declares exist only on a tower with that pairing. A pairing may modify its own
  primary's stats and the secondary tree's stats.
- Stuns, slows and push-back on champions and bosses will be weakened by the fight (a share of the duration and
  a pause before the next one). Design for ordinary enemies and say where a boss rule matters.
- Fire rate is capped at 40/s in the core stat. A node may switch a mechanic off with `revokes` (a keystone
  that removes the blast or the focus): the mechanic then leaves the sheet instead of showing a zero.

## Rulings of the data fix (2026-12-06, concept/docs/TOWER_RPG_DATAFIX.md)

- Gates: specialization keystones need 7 points in their path; hybrid keystones need 8 in the primary tree, 4 in
  the secondary and 3 in the pairing tree; no hybrid node asks more than that. The lint proves every keystone is
  reachable at its level (`cheapestRoutes` in `src/rpg/model/lint.ts`, exact).
- Every node of `s:<S>` does something on every primary that can take it, or its text says on which primaries it
  does nothing ("nothing on an Arc or a Beam: their attacks never turn").
- Every pairing with the Arc as secondary grants `arc.charge` in its gateway, with the charge per hit scaled to
  the primary's hits (Railgun and Missile Launcher x3, Cannon x4, Beam x0.1).
- On a Beam a hit is a tick: 10 a second, each a tenth of the Damage stat (which is per second). A lent number
  that is a SHARE of the hit scales by itself; a fixed amount per hit (Arc charge) is scaled in the gateway.
- Distances in texts are range units (4 to a tile), like Range, and every one is a stat whose label says what it
  is ("Spark explosion radius", "Push-back").
- `railgun.pierce` (the Railgun's own) is the TOTAL number of enemies one slug hits; `railgun.passes` (the
  Railgun mastery) counts the EXTRA enemies an attack hits after its target. Texts say "hit" for the first and
  "pierce ... more" for the second.
- The Cannon mastery acts on the explosions it ADDS (Payload, Wide Charges, Concussion, Shaped Charge, Domino
  Blasts), never on a weapon's own blast; Death Explosion acts on every enemy the tower kills.
