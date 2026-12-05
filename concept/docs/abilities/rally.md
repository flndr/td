# Rally (code: `beacon`) — special abilities

Forms: War Drums (Bronze) → Bell Tower (Medieval) → Signal Tower (Industrial) → Radar Tower (Modern) → Uplink Spire (Future). Role colour white #E8F0FF.

The Rally starts in the Bronze Age, so it gets **four** ability picks: when it becomes a Bell Tower, a Signal Tower, a Radar Tower and an Uplink Spire.

## What the Rally is today (from the code)

- `config.ts`: range 1.8 tiles (in practice the 8 surrounding tiles), damage boost +20% (+6% per Power level, unlimited), fire-rate boost +10% (+3% per Tempo level, max 12), Reach +8% range per level (max 8). Strength is multiplied by the tower's tier and by the run perk Resonance (+25% boost strength, `m.t.beacon.power`).
- `game.ts` `recompute()`: boosts are worked out only when something changes (build, upgrade, sell, perk). Every tower except Rallies and Treasuries takes the **largest** damage boost and the **largest** rate boost among the Rallies that reach it; the two can come from different Rallies. Nothing is stacked. The boost is baked into `t.s.dmg` and `t.s.rate`; `t.buffed` drives the visual link.
- The Rally never fires (`towerStep` skips it), has no targets and no per-frame cost.

## The design problem and the answer

"Strongest wins" means a second Rally next to the first is wasted today, and every Rally plays the same: put it in the middle of your guns, pump Power. Abilities fix both:

1. **Abilities are what make overlapping Rallies worth it.** Rule for the whole family: *number* boosts (damage, rate, range, discount) still never stack, strongest wins; but *effects* of different kinds coming from different Rallies all apply (a tower can be in one Rally's Volley Call and another Rally's Spotter field at once). The same effect from two Rallies applies once, at the stronger rank.
2. **Mixed ages are the Rally's playground.** Neighbours may be a Stone Age sling thrower and a Future pulse laser. Three abilities speak directly to that: Mentor (old towers get more), Regiment (same-age towers get it anywhere), Keep Pace (an old Rally keeps up with new guns). The player can choose a gold game where one advanced Rally carries a ring of cheap old towers, or one where a whole line marches through the ages together.
3. **Some Rallies join the fight**, but always through their neighbours: the damage of Shockwave is taken from the towers it boosts, Spotter makes everything else hit harder. A Rally never becomes a gun of its own.

Per-target modifiers (Mentor, Champion, Hold the Line, Crescendo) multiply the Rally's boost *before* the strongest-wins comparison, so the tower panel can always say exactly which Rally won and why.

---

## 1. The long list (17 ideas)

Numbers are starting values. "Boost" means both the damage and the rate boost unless stated. "Boosted towers" means the towers this Rally reaches.

### 1. Mentor — *age gap*
- **Line:** "Towers from older ages in range get +50% more boost for each age they lag behind."
- **Rule:** for a boosted tower whose age is lower than this Rally's age, boost × (1 + 0.5 × age gap). A Future Uplink Spire next to a Stone sling thrower (gap 5): boost × 3.5. Towers of the same or a newer age: unchanged. The rate part is capped at +200% for any single tower.
- **Trade-off:** none on paper; it is weak if you advance everything evenly.
- **Ranks:** one pick.
- **Sees / hears:** older towers in range show one small white chevron per age being lifted, under their age badge; the link line to them is thicker. A low horn note when an old tower is first lifted.
- **Build:** small. Needs the tower's age (which the ages system adds anyway) in `recompute()`. No runtime cost.
- **Combines with:** Champion (a Stone Age champion is the funniest tower in the game), Hold the Line, Treasury's Patron (push one tower far ahead, keep the rest cheap).
- **Why it is good here:** a big Rally makes "leave the cheap towers old" a real strategy. It cannot replace age steps: an age step is roughly ×2 on everything, Mentor multiplies only the boost.

### 2. Champion — *big trade-off*
- **Line:** "All of its boost goes to one tower: three times as strong there, none for the rest."
- **Rule:** the Rally chooses one champion in range: by default the tower in range with the most damage dealt; the player can tap "Make champion" in any boosted tower's panel. The champion gets boost × 3 (rank 2: × 4.5). The other towers in range get nothing from this Rally (they can still be boosted by another Rally).
- **Trade-off:** eight boosted towers become one. Huge on a Marksman or Bombard, poor in a wide cluster.
- **Ranks:** 2.
- **Sees / hears:** a solid white tether from the Rally to the champion, a small crown/pennant on the champion, its shots get a white core. Fanfare sting when a new champion is crowned.
- **Build:** small to medium (the panel button and a saved champion id; if the champion is sold, fall back to the default). No runtime cost.
- **Combines with:** Mentor (multiplies), Spotter (champion fire prefers marked enemies), Volley Call.

### 3. Volley Call — *behaviour changer*
- **Line:** "Every 3 s, every tower in range fires one free extra shot, all at once."
- **Rule:** a beat timer of 3.0 s (divided by 1 + this Rally's rate boost, so Tempo speeds the beat). On each beat, every boosted tower that has a target calls `fire()` once without touching its own cooldown. Rank 2: a second free shot 0.15 s after the first.
- **Trade-off:** none, but it is worth far more to slow heavy towers (a Marksman at 0.4 shots/s gets +83% shots; a Shooter at 4/s gets +8%). That pulls the Rally toward Marksmen and Bombards rather than Shooters, which is a placement decision.
- **Ranks:** 2.
- **Sees / hears:** a white ring leaves the Rally on the beat and every neighbour fires in the same frame. The beat sound changes with the form: drum hit, bell, steam whistle, radar ping, crystal chime.
- **Build:** small. A timer on the Rally plus a list of boosted towers (already known in `recompute()`). Performance: at most 8 extra `fire()` calls per Rally every 3 s; with 6 Rallies on rank 2 that is about 32 extra shots per second over the board, much less than one boosted Shooter.
- **Combines with:** Relay (linked Rallies share one beat: half the board fires at once), Crescendo (the beat speeds up), Combined Arms, Champion (the champion fires 2 free shots per beat).

### 4. Spotter — *joins the fight / status*
- **Line:** "Marks the toughest enemy near it every 2 s. Marked enemies take +30% damage."
- **Rule:** every 2 s the Rally marks the enemy with the most health + shield within 3.0 tiles of it (bosses included) for 4 s. Every hit on a marked enemy from any source is × 1.3, applied before armour, so it also helps against armour. Rank 2: marks 2 enemies, reach 4.0 tiles, +40%.
- **Trade-off:** none; it does nothing to the swarm, only to big things.
- **Sees / hears:** a white diamond reticle over the marked enemy and a dotted sight line from the Rally; a short "lock" click. Form flavour: a war banner pointing, a bell-ringer's lantern, semaphore arms, the radar dish tracking, a drone hovering over the target.
- **Build:** small. One `markUntil` field on the enemy, one multiply in `hurt()`, a 2 s `targets()` call in "strong" mode. No measurable cost.
- **Combines with:** Marksman and Bombard families, Hold the Line, Champion. Two Spotters mark two different enemies (marks do not stack on one enemy).

### 5. Relay — *range and placement*
- **Line:** "Links to Rallies within 3 tiles. Towers near any of them get the chain's best boost."
- **Rule:** Rallies within 3.0 tiles of a Relay Rally join its network (and chain on through any other Relay Rallies). Every tower boosted by any member of a network receives the strongest boost found in the whole network, and the network shares one Volley Call beat if any member has it. The members keep their own range.
- **Trade-off:** none. You still have to buy the other Rallies, but a ring of cheap Bronze Age War Drums can carry the boost of one Future Uplink Spire across the board.
- **Ranks:** one pick (rank 2 could make the link range 4.5 tiles if the pool feels thin).
- **Sees / hears:** thin white light lines between linked Rallies; a pulse travels along them when something changes and on every shared beat.
- **Build:** small to medium. A union-find over Rallies in `recompute()`, then the normal strongest-wins pass per network. No runtime cost.
- **Combines with:** Volley Call (board-wide synchronised volley), Keep Pace, Regiment.

### 6. Combined Arms — *synergy with other families*
- **Line:** "Towers in range borrow a trick from each family next to them: slow, splash, poison..."
- **Rule:** for each family among the towers this Rally boosts, every *other* boosted tower's hits gain a small extra:
  - Snare in range: hits slow 15% for 1 s.
  - Bombard: 20% of hits splash 40% of the damage in a 0.5 tile radius.
  - Plague: hits poison for 15% of the hit per second for 2 s (uses the existing `poison` field; never lowers stronger poison).
  - Storm: 15% of hits jump once to a second enemy for 50%.
  - Marksman: 25% of hits ignore armour.
  - Shooter: every 4th shot hits one extra target.
  - Treasury (adjacent, even though it is not boosted): kills by boosted towers pay +20% gold.
- **Trade-off:** none, but it wants a mixed cluster, the opposite of "eight Shooters around one Rally".
- **Ranks:** one pick.
- **Sees / hears:** each boosted tower shows tiny coloured pips (the borrowed families' colours) on its base; its hits get a tint of the borrowed colour.
- **Build:** large (touches every fire function). Performance: the splash and the jump add queries; both are chance-gated (20% / 15%) and only on boosted towers. Budget it as "at most +25% queries for that cluster".
- **Combines with:** Volley Call, Champion (one tower with every trick), Relay (spreads the tricks).

### 7. Shockwave — *joins the fight / crowd*
- **Line:** "Every 2 s it sends out a shock ring: half the average hit of the towers it boosts."
- **Rule:** every 2.0 s, damage = 0.5 × the average per-shot damage (after boost) of the towers this Rally boosts, to every enemy within this Rally's range + 0.5 tiles, with the usual crowd falloff past 8 targets. Rank 2: × 0.8 and the ring pushes non-boss enemies back 0.15 tiles along the lane.
- **Trade-off:** it is only as strong as its neighbours, and only useful if the Rally is placed by the lane (where guns also want to be).
- **Sees / hears:** a white ring like the Snare's frost ring but sharper; the drums' shock rings from the concept art made real. Deep boom.
- **Build:** small; it is the Snare's pulse code with a different damage source. One query per 2 s per Rally.
- **Combines with:** Champion (the average includes only the champion, which is enormous), Mentor, Crescendo.

### 8. Quartermaster — *economy*
- **Line:** "Upgrades for towers in range cost 20% less. Age steps are not included."
- **Rule:** track upgrades (not age steps, not building) for towers this Rally reaches cost × 0.8 (rank 2: × 0.65). Strongest wins. Multiplies with Fire Sale.
- **Trade-off:** no combat effect at all from this pick.
- **Sees / hears:** a small crate icon on affected towers; their panel shows the old price struck through. A coin clink on each discounted upgrade.
- **Build:** small (`levelCost()` reads the discount). No runtime cost.
- **Combines with:** Treasury's Patron (which discounts age steps): a Rally and a Treasury side by side make a cheap "workshop" corner.

### 9. Crescendo — *ramping trade-off*
- **Line:** "While its towers keep firing, the boost climbs to double over 8 s."
- **Rule:** a ramp from 0 to 1 that rises by 1/8 per second while any boosted tower fired in the last second, and falls by 1/3 per second otherwise. Boost × (1 + ramp).
- **Trade-off:** weak at the start of every wave and against thin waves.
- **Sees / hears:** the drumbeat / bell / signal / ping visibly and audibly speeds up; the white aura brightens.
- **Build:** medium. Needs the dynamic boost (see "How to build the dynamic boosts" below).
- **Combines with:** Volley Call (the beat speeds up with the ramp: 3 s down to 1.5 s), Hold the Line.

### 10. Hold the Line — *boss tool*
- **Line:** "While a boss is close to its towers, its boost is tripled."
- **Rule:** checked 4 times a second: if any boss is within this Rally's range + 2.5 tiles, boost × 3 (rate part capped at +200%).
- **Trade-off:** does nothing between bosses.
- **Sees / hears:** the banner/beam turns bright and flutters, a war horn when it triggers, a red-white edge on the aura.
- **Build:** small to medium (dynamic boost, but only toggles a few times per boss).
- **Combines with:** Spotter, Champion, Mentor.

### 11. Broadcast — *range trade-off*
- **Line:** "Double range, but the boost is 40% weaker."
- **Rule:** range × 2 (1.8 → 3.6 tiles, about 40 tiles covered), boost × 0.6.
- **Trade-off:** clear both ways.
- **Sees / hears:** a taller mast/standard, a wide faint ring under it.
- **Build:** small.
- **Combines with:** Regiment, Spotter (longer reach for marks: Spotter's reach also doubles), Quartermaster (discount over a wide area).

### 12. Lookout — *range and placement for the neighbours*
- **Line:** "Towers in range see 0.8 tiles farther."
- **Rule:** +0.8 tiles flat range for boosted towers (strongest wins). Flat on purpose: a Snare goes from 1.8 to 2.6 (+44%), a Marksman from 5.0 to 5.8 (+16%).
- **Trade-off:** none.
- **Sees / hears:** affected towers' range ring gets a white outer band when selected; a small lookout flag on them.
- **Build:** small (`recompute()` already runs before `computeTiles()`).
- **Combines with:** Snare and Shooter families; lets the back row reach the lane.

### 13. Keep Pace — *age economy*
- **Line:** "Its boost is never more than one age behind the newest tower it boosts."
- **Rule:** for the strength of its boost, this Rally counts as max(its own age, newest boosted tower's age − 1).
- **Trade-off:** none, but it is a saving, not power: you skip age steps on the Rally.
- **Sees / hears:** the Rally's age badge shows a small arrow and the borrowed age.
- **Build:** small.
- **Combines with:** Relay, Treasury Patron. (Rare in practice, since abilities are only picked at age steps, but strong for a Rally you stopped advancing at the Medieval Age.)

### 14. Market Day — *economy, Treasury synergy*
- **Line:** "Also boosts Treasuries in range: they pay half its damage boost more."
- **Rule:** Treasuries in range: income × (1 + 0.5 × this Rally's damage boost), payout timer × (1 + 0.5 × rate boost). Strongest wins. Today Treasuries are excluded from boosts; this is the one way in.
- **Trade-off:** no combat effect for the Treasuries' tiles.
- **Sees / hears:** a white link line to the Treasury; its coins come out white-gold.
- **Build:** small.
- **Risk:** see Risks; it must stay worse than putting a gun there in mid game.

### 15. Regiment — *age matching*
- **Line:** "Boosts every tower of its exact age anywhere on the board, at half strength."
- **Rule:** towers outside its range whose age equals this Rally's age get 0.5 × its boost (strongest wins with all other boosts). Towers in range get the full boost as usual.
- **Trade-off:** rewards keeping the line in step, the opposite of Mentor; it falls off for towers you push past the Rally.
- **Sees / hears:** the age badges of all matching towers glow white; a faint flag on each.
- **Build:** small.
- **Combines with:** Relay (each network member brings its own age), Broadcast.

### 16. Field Banner — *strange, placement*
- **Line:** "Drag its banner to any tile within 3 tiles. The boost circle moves there."
- **Rule:** the Rally places a free banner marker (it does not occupy the tile; it may stand on the lane). The Rally's boost circle is centred on the banner. The player can move it any time between waves, once per wave during a wave.
- **Trade-off:** none; it removes the placement puzzle instead of adding one.
- **Sees / hears:** a white banner/flag/hologram on the board, a dotted tether to the Rally.
- **Build:** medium to large (drag UI on the board, saved position). No runtime cost.
- **Why strange:** it may feel like fiddling, and it hides the clean "boost the 8 around it" rule.

### 17. Era Bridge — *strange, age gap*
- **Line:** "Older towers in range fight as if they were one age newer (up to its own age)."
- **Rule:** a boosted tower with a lower age than this Rally gets one extra age power step (about × 2 damage), on top of the normal boost.
- **Trade-off:** none.
- **Sees / hears:** older towers in range shimmer with a ghost of their next form (a translucent overlay of the next form's sprite).
- **Build:** small in the simulation, medium in the renderer (the ghost overlay).
- **Why strange:** it is very strong and could make one Rally plus old towers better than buying age steps; the ghost visual is lovely though. If tried, make it exclusive with Mentor.

### Also considered, dropped
War Cry (a 3 s burst of triple boost every 10 s) is Crescendo with a worse feel; Morale Shock (enemies near the Rally turn back) is the Snare's job.

---

## How to build the dynamic boosts

Today boosts are static and free. Volley Call, Spotter and Shockwave only need timers on the Rally. Crescendo and Hold the Line change the boost while the wave runs: give each tower two fields `dynD` and `dynR` (default 1), set them from the Rallies 4 times a second (≤ 40 towers × few Rallies, trivial), and read them where shots happen: damage `t.s.dmg * t.dynD` in the fire functions, cooldown `1 / (t.s.rate * t.dynR)` in `towerStep`. The strongest-wins comparison for those towers is redone at the same 4 Hz.

---

## 2. Shortlist: the 8 to ship

| # | Ability | Kind | Why |
|---|---|---|---|
| 1 | **Mentor** | age gap | The answer to mixed ages; it creates a gold strategy (one Rally lifts many old towers). |
| 2 | **Champion** | trade-off | The single biggest power-fantasy moment: one tower becomes absurd. |
| 3 | **Volley Call** | behaviour | Visible, rhythmic, makes the whole cluster feel alive; turns the Rally toward slow heavy guns. |
| 4 | **Spotter** | joins the fight, boss tool | A Rally that does something to enemies; makes Rally + Marksman a pairing. |
| 5 | **Relay** | placement | The reason to build several Rallies; cheap old Rallies become useful again. |
| 6 | **Shockwave** | joins the fight, crowd | The Rally hits things itself, scaled by its neighbours, so it never falls off. |
| 7 | **Combined Arms** | synergy | Makes mixed clusters exciting and gives every family a reason to stand next to the others. |
| 8 | **Quartermaster** | economy | A plain, useful gold pick for players who want one; pairs with Treasury's Patron. |

Left out: Crescendo and Hold the Line (good, but mostly "a bigger number sometimes"; keep Hold the Line as the first substitute if a boss tool is wanted on top of Spotter), Broadcast and Lookout (fine but quiet), Regiment (interesting but pulls against Mentor; a second release), Market Day (snowball risk), Keep Pace (rarely matters), Field Banner and Era Bridge (strange).

## 3. How they are offered

**(a) Random draw, not fixed choices.** The Rally has only four picks, so fixed choices would make every Rally the same after a few runs. Draw from the family pool, with two guarantees for the first pick (Bell Tower): at least one ability that changes the neighbours (Mentor, Champion, Volley Call, Combined Arms) and at least one that does something on its own (Spotter, Shockwave). A rank-2 upgrade of an owned rankable ability (Champion, Volley Call, Spotter, Shockwave, Quartermaster) can appear in the draw as "Rank II".

**(b) Three offered**, four at the Future step (the last pick should feel generous). One free reroll per pick is cheap and avoids a dead draw.

**(c) Age gates.**
- Any age (Medieval onward): Mentor, Champion, Volley Call, Spotter, Shockwave, Quartermaster.
- Industrial onward: Relay (you need several Rallies first), Combined Arms (you need several families; Storm unlocks with the first Industrial tower).
- Hold the Line, Crescendo, if added: any age.

**(d) Dream builds at the Future form (Uplink Spire, four picks).**
- **The Kingmaker** — Champion, Champion II, Mentor, Spotter. Its champion is a Stone Age Sling Thrower kept on purpose: five ages behind, boost × 4.5 × 3.5. A man with a sling, tethered to a crystal spire by a white beam, one-shotting the Harvester's escorts while the spire's drone marks the target. Absurd, delightful and still not better than a real Future gun, which keeps it a joke build that works rather than the correct answer.
- **The Conductor** — Volley Call, Volley Call II, Relay, Combined Arms. Three cheap Rallies linked across the board share one beat: every 3 s (faster with Tempo) twenty towers fire twice in the same instant, each shot carrying frost, poison, splash and chain. The screen-wide synchronised volley is the signature image of the Rally.
- **Command Post** — Spotter II, Shockwave II, Relay, Quartermaster. A Rally that fights: two marked giants taking +40% from everything, a shock ring every 2 s pushing the swarm back, and every upgrade in the network cheaper.

**How abilities on one Rally combine:** per-target multipliers (Mentor, Champion, Hold the Line) multiply each other; timers (Volley Call, Shockwave, Spotter) run independently; Relay spreads boosts and the beat but not Spotter marks or Shockwave rings (those stay local, to keep their cost bounded).

## 4. Risks

- **"Why is my second Rally doing nothing?"** Already true today. The tower panel must show "Boosted by: Bell Tower (+140%: Mentor × 2)" and, on a Rally, "3 of 8 towers take a stronger boost from another Rally". Without that, Mentor, Champion and Relay are unreadable.
- **Mentor and Champion multiplying.** × 4.5 × 3.5 = × 15.75 on the boost. Fine on damage; rate must stay capped (+200% per tower) or a Stone Shooter would fire hundreds of times a second (the `shots < 4` loop guard would hold, but it would look broken).
- **Relay making Rallies mandatory.** If one Future Rally plus three Bronze relays is clearly the best use of gold on every board, it is too strong. Watch the share of runs that take it; the tuning knob is the link range.
- **Volley Call on Plague and Bombard** adds shells and pools in bursts; pools merge by design and `MAX_ZONES` caps them, so the cost is bounded, but the synchronised burst is a frame spike at 3x speed with many Rallies. Stagger linked beats by a frame or two if needed.
- **Combined Arms** is the biggest implementation and the hardest to read. The coloured pips are essential. If it proves too much, ship a cut version with only slow, poison and armour-piercing (no extra queries).
- **Market Day / Quartermaster** move the Rally toward economy. Neither may beat simply building a Treasury; both are kept modest on purpose.
- **Dynamic boosts** (Crescendo, Hold the Line) make the panel's numbers move during a wave; show the base boost and a live "× 2.0" badge instead of changing numbers.
