# Treasury (code: `mint`) — special abilities

Forms: Forager's Hut (Stone) → Trading Post (Bronze) → Mint (Medieval) → Factory (Industrial) → Bank Tower (Modern) → Matter Forge (Future). Role colour gold #FFD23F.

The Treasury starts in the Stone Age, so it gets **five** ability picks: at the Trading Post, Mint, Factory, Bank Tower and Matter Forge.

## What the Treasury is today (from the code)

- `config.ts`: pays 10 gold every 5 s (`income 10`, `rate 0.2`). Yield +20% income per level (compounding, unlimited), Speed +8% per level (max 10), Bounty +2% kill gold per level (max 15). Income is × tier and × the run perk Compound (+35% per pick).
- `game.ts`: `mintStep()` pays on the timer (first payout one period after building, nothing before the first wave). Every Treasury's Bounty is **added together** into one global kill-gold bonus (`this.bounty`), applied to every kill on the board. Treasuries cannot be boosted by Rallies and are not targets of anything.
- Existing run perks already cover "more of the same": Bounty (+15% kill gold), Compound (+35% Treasury income), Interest (3% of gold held per wave, capped at 2× the wave's kill gold), Fire Sale (−7% prices). No ability below repeats them.

## The design problem: gold now buys ages

Age steps cost gold and are roughly a doubling each. That makes the Treasury both more important and more dangerous:

- **Snowball.** A Treasury that doubles its income at each age step pays for its own next step faster and faster. If income × age multiplier outruns the price of age steps, the best play is "Treasuries first, everything else later", which is a spreadsheet, not a power fantasy.
- **Mandatory.** If kill gold alone cannot keep a line advancing, every run must open with a Forager's Hut.

The answer in this ability set:

1. **Half the pool turns gold into something else**: kills (Mercenaries), XP and perks (Tuition), an epic perk (Wonder), slow (Gold Dust). A Treasury is worth building even by a player who does not care about gold, and taking these picks deliberately *reduces* the gold it makes.
2. **The other half ties gold to the current wave, not to the Treasury's own size.** Toll Booth, Shakedown and Gold Dust multiply *kill* gold, which is fixed per wave (every enemy pays once, whoever kills it). Mercenaries, Tuition and Wonder convert at rates measured in "the current wave's gold", so they scale with the game and cannot run away.
3. **Patron discounts age steps instead of printing gold.** It helps you advance without growing the money supply, and it is local: it changes *where* you put the Treasury (next to the tower you are pushing through the ages).
4. Recommendation for the age system itself (outside abilities): the Treasury's own age step should multiply its income by about × 1.6, not × 2, while age-step prices grow faster than that. Then each Treasury age step pays back more slowly than the last, which is the no-snowball guarantee; the abilities are where the Treasury gets exciting instead.

**Converters.** Mercenaries, Tuition and Wonder take a share of each payout. Rule for combining them on one Treasury: each payout is split into equal shares, one for gold and one for each converter (one converter: half and half; two: thirds). Wonder takes the gold share as well. Converters convert at better than 1:1 (stated per ability), so taking one is a fair trade, not a loss.

---

## 1. The long list (15 ideas)

"Payout" means one timer payout as it is today. "Wave gold" means the total kill gold of the current wave (`makeWave(w).gold × mods.gold`), which the game already computes.

### 1. Patron — *age economy, placement*
- **Line:** "Age steps for the towers around it cost 25% less."
- **Rule:** towers within 1.8 tiles (the 8 around it) pay × 0.75 for their age steps (rank 2: × 0.6). Not the Treasury itself. Strongest wins between Patrons. Multiplies with Fire Sale.
- **Trade-off:** no gold of its own beyond the normal payout; worthless if you never advance those neighbours.
- **Ranks:** 2.
- **Sees / hears:** a small gold laurel on each patronised tower; their "Advance to ..." button shows the old price struck through. On advancing, a stream of coins flies from the Treasury into the tower, with a cash-register chime.
- **Build:** small; the age-step price function reads the discount. No runtime cost.
- **Combines with:** Rally's Quartermaster (upgrade discount) and Mentor (push one tower far, keep the rest old and boosted). Build your "main gun" next to the Treasury.

### 2. Toll Booth — *placement, kill economy*
- **Line:** "Enemies killed within 2 tiles of it pay double gold."
- **Rule:** kills within 2.0 tiles of the Treasury pay × 2 kill gold (rank 2: × 2.5 within 2.5 tiles). Strongest wins between Toll Booths. The global Bounty applies on top as today.
- **Trade-off:** it wants a spot by the lane where kills happen, which is also where guns want to stand.
- **Ranks:** 2.
- **Sees / hears:** a dashed gold arc across the lane where the toll zone is (a toll gate in the Bronze Age, a turnstile, a barrier, a scanner gate); kills in it burst into a few coins instead of embers. A soft "ka-ching", throttled.
- **Build:** small. Precompute a per-tile toll multiplier when towers change; `kill()` reads one array entry. O(1) per kill.
- **Combines with:** Gold Dust (more kills in the zone), Mercenaries, a Rally cluster beside it.

### 3. Mercenaries — *joins the fight, converter*
- **Line:** "Half of each payout hires a volley that strikes the front of the swarm."
- **Rule:** the converted share G of a payout becomes damage D = 2 × G × (health per gold this wave), where health per gold = (Mite health × hpScale(w)) / (Mite gold × goldScale(w) × mods.gold). D is split over 6 shots at the 6 enemies furthest along the lane anywhere on the board (rank 2: 10 shots and D × 3). Normal hits: armour, crits do not apply.
- **Trade-off:** less gold. But since the damage is pegged to the wave's health per gold, it never falls off and never explodes.
- **Ranks:** 2.
- **Sees / hears:** a volley of gold tracers fired from the Treasury: sling stones from the hut, arrows from the trading post, crossbow bolts, musket smoke, rifle tracers, and in the Future a swarm of small gold drones that dart out and back. Coin jingle plus a volley crack.
- **Build:** small to medium; reuses the Shooter's tracer and `hurt()`. 6 to 10 hits every few seconds per Treasury: negligible.
- **Gold loop check:** no loop. Kill gold per wave is fixed (each enemy pays once); Mercenaries kill enemies sooner, they do not create more of them.
- **Combines with:** Toll Booth (if the front of the swarm is in the toll zone), Harvest (see below), Gold Dust.

### 4. Harvest — *a different gold game*
- **Line:** "No timer. Each cleared wave pays 6 payouts at once; calling a wave early pays 1 more."
- **Rule:** the timer stops. When a wave is cleared (the existing `runDone`), pay 6 × the payout. Each early call of the next wave pays 1 payout immediately. At the normal pace (a wave about every 20–25 s) this is a little more than the timer would pay (4–5 payouts), and much more if you clear fast and call early.
- **Trade-off:** nothing while you wait; rewards an aggressive, call-early style and punishes stalling.
- **Ranks:** one pick.
- **Sees / hears:** the Treasury visibly fills (baskets, amphorae, coin sacks, crates, vault counter, ingot stack) during the wave and bursts on clear: "HARVEST +X" in gold.
- **Build:** small. Hook into `runDone()` and the early-call function.
- **With converters:** the Mercenary share is paid as one big volley at the start of the next wave, not on an empty board.
- **Combines with:** Mercenaries, Tuition, the Interest perk (gold arrives just before interest is counted).

### 5. Shakedown — *boss and big-target tool*
- **Line:** "Bosses and big enemies near it drop gold as they lose health."
- **Rule:** enemies with radius ≥ 0.2 (Brutes, Splitters, bosses; the code's `BIG_R`) within 2.5 tiles: each 10% of max health they lose while in range pays 10% of their kill gold extra, so up to + 100% of their gold (rank 2: 3.5 tiles, + 150%).
- **Trade-off:** nothing against the small swarm.
- **Sees / hears:** coins spill from big enemies as they are hit (a capped number of coin particles), and a thin gold thread to the Treasury.
- **Build:** small to medium; one "paid fraction" field per enemy, checked in `hurt()` only for big enemies in a Shakedown zone (per-tile mask as for Toll Booth).
- **Combines with:** Rally's Spotter, Marksman family, Toll Booth (both apply: they are different kinds of gold).

### 6. Gold Dust — *crowd tool, joins the fight*
- **Line:** "Each payout scatters gold dust on the nearest lane: enemies in it slow and pay +50%."
- **Rule:** on every payout (the gold is still paid), a dust zone of radius 0.9 appears on the lane point nearest to the Treasury (within 3 tiles) for 4 s, refreshing the existing one. Enemies in it are slowed 25% (normal slow rules: 85% cap, bosses half) and are "gilded" for 3 s: + 50% kill gold. Rank 2: radius 1.2, 6 s, slow 35%.
- **Trade-off:** needs a Treasury within 3 tiles of the lane.
- **Sees / hears:** a glittering gold patch on the road; gilded enemies get gold sparkles over their ember colour. Treasury throws a handful of coins in an arc on each payout.
- **Build:** medium. A new zone kind on the Plague pool code; at most one zone per Treasury, so `MAX_ZONES` is not a concern. One query every 0.25 s per zone, as pools do.
- **Combines with:** Toll Booth (gilded + toll add: + 50% and × 2 → × 2.5), Snare and Plague families, Mercenaries.

### 7. Tuition — *strange, converter*
- **Line:** "Half of each payout becomes XP instead of gold, so perks come sooner."
- **Rule:** the converted share G becomes XP = 2 × G × (XP per gold this wave), where XP per gold = (Mite XP × xpScale(w) × mods.xp) / (Mite gold × goldScale(w) × mods.gold). Rank 2: × 3.
- **Trade-off:** less gold, more run-wide perks. XP needed per level grows quadratically, so the effect is strong early and settles down.
- **Ranks:** 2.
- **Sees / hears:** payouts float as teal "+XP" text instead of gold; a small lamp/scroll/screen glow on the Treasury. The XP bar ticks.
- **Build:** small (`addXp()` exists).
- **Combines with:** Wonder (both feed the perk game), Harvest.

### 8. Wonder — *strange, big*
- **Line:** "Stops paying gold to build a Wonder. Each Wonder finished gives a free epic perk."
- **Rule:** all payouts go into Wonder progress at 1:1. A Wonder costs 8 × the wave gold of the wave in which it is started; each following Wonder on the same Treasury costs 50% more (in wave-gold units). When finished: an immediate epic perk pick (the existing epic pool, same as the guaranteed epic at a new tech age), then the next Wonder starts. Kill bounty (the Bounty track) still works.
- **Trade-off:** no timer gold at all from this Treasury.
- **Sees / hears:** scaffolding grows on the tile as a progress ring fills: a standing stone, a ziggurat, a cathedral spire, a clock tower, a skyscraper crown, an alien arch. Fireworks and a fanfare on completion; the finished Wonder stays drawn on the Treasury.
- **Build:** medium (progress state, the perk screen call, the Wonder sprites per age).
- **Combines with:** Tuition, Patron, Rally's Market Day.

### 9. Jackpot — *trade-off, fun*
- **Line:** "Most payouts are smaller, but one in ten pays eight times as much."
- **Rule:** each payout: 90% chance of × 0.45, 10% chance of × 8 (average × 1.2).
- **Trade-off:** spiky income.
- **Ranks:** one pick.
- **Sees / hears:** a spinning token (shell, coin, reel, ticker) over the Treasury on each payout; a jackpot sprays coins with a small screen shake and a slot-machine chime.
- **Build:** small.
- **Combines with:** Harvest (a jackpot harvest), Mercenaries (a jackpot volley).

### 10. Paymaster — *synergy with neighbours*
- **Line:** "Each payout also pays the troops: towers around it fire 25% faster until the next one."
- **Rule:** towers within 1.8 tiles get + 25% fire rate as long as the Treasury's timer keeps paying (it applies always in practice). Payout × 0.75. Separate from Rally boosts (it is not a Rally boost, so it stacks with one); strongest wins between Paymasters.
- **Trade-off:** a quarter of the gold.
- **Sees / hears:** coins arc to each neighbour on every payout; neighbours flash gold.
- **Build:** small.
- **Risk:** it is "a weaker Rally"; keep only if the pool needs a combat-support pick.

### 11. Scrap Yard — *utility*
- **Line:** "Towers sold within 2 tiles of it refund 100% of their cost instead of 70%."
- **Rule:** `sellValue` × 1/0.7 for towers in range. No gain from build-and-sell loops (you get back what you paid).
- **Trade-off:** nothing in combat; it is a respec tool.
- **Sees / hears:** a scrap pile / crane / recycling arm on the Treasury; sold towers dissolve into coins that fly to it.
- **Build:** small.

### 12. Vault — *a different gold game*
- **Line:** "Keeps its payouts. The stash grows 15% each wave; tap to cash in."
- **Rule:** payouts go into a stash on the tower. Each cleared wave the stash grows 15%, until it reaches 5 × the current wave gold (then it only grows by new payouts). Tap the Treasury → "Cash in".
- **Trade-off:** locked gold versus growth.
- **Build:** medium (button, save).
- **Risk:** close to the Interest perk and closer to a puzzle than a power fantasy; long list only.

### 13. Bribe — *strange, safety net*
- **Line:** "When an enemy reaches the exit, pay gold instead of a life (once every 10 s)."
- **Rule:** if you have the gold, a leak costs 20 × that enemy's kill gold instead of a life (a boss: 3 × its kill gold per life it would take). Cooldown 10 s (rank 2: 5 s).
- **Trade-off:** spends gold you would have used for age steps.
- **Sees / hears:** a gold flash at the exit and "BRIBED −X".
- **Build:** small.
- **Why strange:** it can hide that a run is failing; but it fits the fantasy of buying your way out.

### 14. Roadside Market — *placement*
- **Line:** "Pays 12% more for each lane tile next to it."
- **Rule:** income × (1 + 0.12 × lane tiles among its 8 neighbours), up to 5 tiles (+ 60%).
- **Trade-off:** it sits on a tile a gun wants.
- **Build:** small, static.

### 15. Antique Dealer — *strange, age gap*
- **Line:** "Pays 10% more for every tower on the board at least two ages behind the world."
- **Rule:** income × (1 + 0.1 × number of towers whose age ≤ world age − 2), up to + 100%.
- **Trade-off:** rewards relics, the opposite of advancing.
- **Sees / hears:** old towers get a small gold price tag when the Treasury is selected.
- **Build:** small (counted on world-age change and tower changes).
- **Why strange:** it pays you for being behind, which may feel wrong; but with Rally's Mentor it makes a coherent "old town" build.

---

## 2. Shortlist: the 8 to ship

| # | Ability | Kind | Why |
|---|---|---|---|
| 1 | **Patron** | age economy, placement | Speaks directly to "gold buys ages" without printing more gold; decides where the Treasury stands. |
| 2 | **Toll Booth** | placement, kill economy | Moves the Treasury from the back corner to the lane; scales with kills, not with itself. |
| 3 | **Mercenaries** | joins the fight | A Treasury that shoots, self-balancing against the wave. The headline ability. |
| 4 | **Harvest** | gold game | Changes how you play the wave clock: call early, clear fast. |
| 5 | **Shakedown** | boss tool | Bosses become jackpots; pairs with the Marksman and Rally's Spotter. |
| 6 | **Gold Dust** | crowd tool | The Treasury touches the lane: slow plus extra gold, very visible. |
| 7 | **Tuition** | strange | Trade gold for perks; a different reason to build a Treasury at all. |
| 8 | **Wonder** | strange, big | Fits "Age of Defense" perfectly; a long-term goal on one tile, with a monument to show for it. |

First substitute: Jackpot (pure fun, cheap to build). Left out: Paymaster (a weaker Rally), Scrap Yard (quiet), Vault (puzzle-like, overlaps Interest), Bribe (hides failure), Roadside Market (just a number), Antique Dealer (odd incentive).

## 3. How they are offered

**(a) Random draw from the pool**, with one guarantee at the first pick (Trading Post): at least one gold-maker (Toll Booth, Harvest, Patron) and at least one converter or fighter (Mercenaries, Gold Dust, Tuition), so a new player sees on the first pick that a Treasury can be more than a bank. Rankable abilities (Patron, Toll Booth, Mercenaries, Shakedown, Gold Dust, Tuition) can reappear as "Rank II".

**(b) Three offered**, four at the Future step. One free reroll per pick.

**(c) Age gates.**
- Bronze onward (first pick): Patron, Toll Booth, Mercenaries, Harvest, Gold Dust, Jackpot.
- Medieval onward: Shakedown (bosses get serious), Tuition (perks matter once the build is forming).
- Industrial onward: Wonder (it needs a long run ahead to pay off, and its cost is anchored to wave gold, which is large by then).
- At most two converters on one Treasury: once it has two, the third is not offered.

**(d) Dream builds at the Future form (Matter Forge, five picks).**
- **The Mercenary Company** — Mercenaries, Mercenaries II, Toll Booth, Gold Dust, Shakedown. Built at the lane's bend: every payout a swarm of gold drones lifts off the Forge and shreds the front of the swarm; behind them a glittering gold road slows everything, the toll arc doubles what dies in it, and the Harvester sheds coins with every hit. A Treasury that is also one of your best guns and still pays.
- **Wonder of the World** — Patron, Tuition, Wonder, Harvest, Patron II. The economist's run: the Forge stands in the middle of the main battery, every age step around it 40% off, waves called early for the harvest, XP pouring into perks, and every few waves a new Wonder rises on the tile and hands over an epic perk. By the Future it carries a skyline of finished monuments.
- **The Gold Rush** — Toll Booth II, Gold Dust II, Jackpot, Harvest, Shakedown. Pure money: a lane that turns gold, jackpot harvests, bosses that pay triple. Strong, but every source here is kill gold or a fixed number of payouts per wave, so it stays bounded.

**How abilities on one Treasury combine:** converters split payouts into equal shares (see above); Harvest changes *when* payouts come and every other payout ability follows it; kill-gold abilities add their bonuses (Gold Dust + 50%, Shakedown + 100%) and Toll Booth multiplies the sum, with a hard cap of × 4 kill gold per enemy from Treasury abilities.

## 4. Risks

- **Snowball.** Watched by: income age step × 1.6, kill-gold bonuses capped at × 4 per enemy, converters anchored to the current wave's health/XP/gold, Wonder cost anchored to wave gold and rising 50% per Wonder. The one open lever is the existing additive global Bounty: with several Treasuries it already adds up across the board; with Toll Booth on top, review its 15-level cap.
- **Mandatory Treasury.** The balance target for the age system should be: a run with no Treasury still advances a solid line (for example, most towers reach the world's age around the time the world does), and a run with Treasuries is ahead by roughly one age on its main towers, not two.
- **"My Treasury stopped paying."** Converters, Harvest and Wonder all reduce or remove the timer gold. The tower panel must say it plainly ("Payout: 1/3 gold, 1/3 Mercenaries, 1/3 XP"), and the floating text must show what each payout became (gold, teal XP, a volley).
- **Patron + Quartermaster corners** could make one tile cluster the only right answer. Both are modest, and the cap of "strongest wins" keeps two Patrons from stacking.
- **Tuition and Wonder** feed the perk system; if perk picks become too frequent, the level-up screen interrupts play too often. Watch for more than one perk screen per wave from Tuition; Wonder perks are rare by design.
- **Performance** is not a concern for this family: Mercenaries adds at most 10 hits per payout, Gold Dust one zone per Treasury, Toll Booth and Shakedown are per-tile lookups.
