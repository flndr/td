# Age of Defense: combinations with Salvage and Command

The catalogue of the 13 pairs that involve Salvage or Command, written by the combination designer for this part on 2026-12-06.
It follows `VISION.md` (pillar 4: a machine runs two masteries, and every pair has its own combination nodes) and the contract in `src/mastery/contract.ts`.
The data is `src/mastery/data/combos.support.ts`: 13 pairs, 39 nodes, and the ideas that were not built. Names, card lines, rules and idea lists below are printed from that file, so the two cannot disagree.
The 15 pairs among the six weapons are the other designer's (`combos.weapons.ts`). Every number is a starting value.

What the two kinds of pair are about:

- **A Salvage pair earns the way its weapon fights, and its rig feeds the weapon.** Each weapon makes a different kind of wreck: the Gun a streak of them, the Arc gilded ones, the Cryo frozen ones, the Chem dissolving ones, the Mortar heaps, the Lance whole ones. And the payout, which used to be a number ticking up, is now something you see in the fight: a scrap shell, a slug, a belt of rounds, a frozen enemy, a pool, a bolt.
- **A Command pair puts its weapon into the hands of the cluster.** The weapon's own trick is shared (arcs between machines, cold from every machine, beams from every machine, chem in every weapon), called (kills call shells, the cluster's hits call lightning), timed (the trap springs, the fifth shell) or aimed (idle weapons fire where the lance points).

---

## 1. Five favourites

1. **Pressed Scrap** (Compactor, Salvage + Mortar, rank 1): the mortar's kills become its next shell: you watch the cube grow, and the rig finally does something in the fight.
2. **Frozen Asset** (Cold Storage, Salvage + Cryo, rank 1): with every payout the rig points at the richest enemy on the lane, freezes it in gold ice and dares you to break it before it thaws.
3. **Live Links** (Substation, Command + Arc, rank 1): the uplink's tethers turn into lightning fences, so where you place the next machine decides where the lightning stands.
4. **Converge** (Crossfire, Command + Lance, rank 1): one lance shot becomes a star of beams from every machine around it, and the star grows with every machine you add.
5. **Lodestrike** (Arc Furnace, Salvage + Arc, rank 3): one bolt forks to every gilded enemy on the whole board at once: gold is where the lightning goes.

Favourite pairs, marked in the data and with a star below: **Cold Storage** (Salvage + Cryo), **Compactor** (Salvage + Mortar), **Substation** (Command + Arc), **Crossfire** (Command + Lance).

## 2. The 13 pairs

| Pair | Hybrid | One line | Rank 1, the fusion |
|---|---|---|---|
| Salvage + Command | **The Depot** | It carries no weapon: it pays, it leads, and its cluster's kills end up in its press. | Salvage Orders |
| Salvage + Gun | **Brass Mill** | A gun that keeps count: every kill in a row pays more, and payouts come back as bullets. | Running Tally |
| Salvage + Arc | **Arc Furnace** | Lightning that plates what it strikes in gold, and then comes back for the gold. | Electroplate |
| Salvage + Cryo | **Cold Storage** | It puts the richest enemy on ice, takes a toll at the door and liquidates the field. | Frozen Asset |
| Salvage + Chem | **Leach Works** | Its acid leaches the gold out of enemies while they are still walking. | Leaching |
| Salvage + Mortar | **Compactor** | It presses the wrecks it makes into shells and fires them back. | Pressed Scrap |
| Salvage + Lance | **Harpoon** | One clean shot, one whole wreck: it spears the lane and winches the value home. | Clean Kill |
| Command + Gun | **Signal Gun** | A gun that leads: it lights the target, widens the net and calls the volleys. | Tracer Rounds |
| Command + Arc | **Substation** | Its uplink is a power line: arcs stand between its machines, and the whole grid strikes. | Live Links |
| Command + Cryo | **Cold Trap** | Its cold field is a trap and the uplink springs it: caught, frozen, shot by everyone. | Sprung Trap |
| Command + Chem | **Wildfire** | Its chem is fuel: what it soaks, the cluster sets alight and finishes off. | Accelerant |
| Command + Mortar | **Firebase** | Fire support on call: the cluster's kills, eyes and targets bring its shells down. | Follow-Up |
| Command + Lance | **Crossfire** | One aims, all fire: beams from every machine in its net cross on the same enemy. | Converge |

## 3. How to read the nodes

- Rank 1 sits in grade column II and costs 2 points, rank 2 in column IV for 3 points, rank 3 in column VI for 4 points. A rank needs both lanes' core nodes of its column and the rank below it.
- Every node works with the two base modules alone. No node needs a tier, a perk or a third mastery; tiers make them better.
- "Weapons it boosts" always includes the machine's own weapon. Where a Command node works through other machines, its rule says what it does when the machine stands alone.
- "On every payout" means each time the rig pays, whatever the payout is turned into (gold, volleys, XP, a Prototype). A payout-triggered effect never reads the amount paid. If no enemy is there to use it on, it is kept (the rule says how many) and released when enemies arrive, so Harvest's payouts at the end of a wave are not lost.
- Every gold bonus is a salvage bonus: it counts as Gilded (strongest wins, it never adds to another gild) and stays inside the cap of x4 kill gold on one enemy. Bosses get their own, smaller numbers.
- Every freeze goes through the one freeze gate (1.5 s frozen, then 1.5 s immune, never bosses, off at the live cap). No node moves an enemy. Extra hits respect the 48 hits per shot. Nothing an effect causes can trigger that effect again.

---

## 4. The catalogue

### Salvage + Command: The Depot

*It carries no weapon: it pays, it leads, and its cluster's kills end up in its press.*

Gold threads run from every kill its cluster makes back to the rig, one enemy at a time wears its claim tag, and every twenty seconds a gold ring opens over the cluster and everything fires double. It is fun because your best weapons become your earners without giving up a single shot.

**Rank 1: Salvage Orders** (column II, 2 points). Kills by weapons it boosts pay more gold: half the boost they carry, at least 15%.

> Every weapon that carries this machine's Command boost claims its kills for the rig: the enemy counts as Gilded when it dies. The value is half of the damage boost that weapon carries from this machine, never less than 15% and never more than 60%: 15% up to Command grade III, 20% at grade IV, 30% at grade VI, and twice that on its Prime Unit. Strongest gild wins and the cap on salvage bonuses holds (x4 kill gold on one enemy).

**Rank 2: Claim Tag** (column IV, 3 points). Tags the toughest enemy in reach. If it dies tagged, the rig pays out at once.

> Every 3 s it tags the enemy with the most health and shield within its Command reach + 1 tile (bosses included) for 4 s: Exposed +15% and Gilded +50%. If that enemy dies while tagged, the Salvage rig makes one full payout at once, with everything its payouts do, at most one such payout every 3 s. With the Spotter tier the tag rides on the Spotter's mark and the stronger Exposed counts.

**Rank 3: Windfall** (column VI, 4 points). Every 20 s, a 5 s Windfall: weapons it boosts fire twice as fast, kills pay double.

> A 20 s timer that only runs while enemies are on the board. Then, for 5 s, every weapon that carries its Command boost fires x2 as fast (inside the usual +200% cap on boosted fire rate) and every enemy such a weapon kills is Gilded +100% (inside the x4 cap). A gold ring over the cluster shows it.

**In a fight.** It stands in the middle of a cluster and fires nothing. Every kill by a weapon it boosts sends a gold thread back to the rig: 15% more gold at first, 30% with a full Command spine, twice that for its Prime Unit. Every 3 seconds a tag lands on the toughest enemy in reach: the cluster hits it 15% harder, it pays half as much again, and the moment it dies the rig pays out on the spot. Every 20 seconds the gold ring opens for 5: double fire rate, double gold.

**More ideas (not built).**

- **Requisition**: every payout orders one free shot from every weapon it boosts.
- **Prize Machine**: the machine in its reach with the most kills this wave is boosted twice over next wave.
- **Supply Crate**: every 5th payout drops a crate on a machine it boosts: its next level costs 10% less.
- **Wreck Rights**: a boss killed inside its reach leaves a wreck; the rig strips it for 5 payouts over 10 s.
- **Piece Rate**: every 25 kills made by the weapons it boosts, the rig pays out at once.
- **Last Lot**: the last enemy of every wave goes to auction: it pays triple to whoever kills it.
- **Standing Contract**: each wave it names one enemy kind; kills of that kind by its cluster pay +50%.

### Salvage + Gun: Brass Mill

*A gun that keeps count: every kill in a row pays more, and payouts come back as bullets.*

A tally wheel on its flank clicks up with every kill and the coins get bigger with it; when the press pays, the belt runs gold for a few seconds. It is fun because you watch a number climb and you know it is money: let the gun rest for two seconds and the count is gone.

**Rank 1: Running Tally** (column II, 2 points). Each kill within 2 s of the last adds to its tally: +5% gold a step, up to +100%.

> Its gun keeps a tally. A kill by the gun within 2 s of its last kill raises the tally by 1, up to 20. Two seconds without a kill and the tally is back at 0. Every kill of the gun pays +5% gold for each step the tally shows at that moment, so from the 21st kill in a row every kill pays double. It is a salvage bonus: strongest wins against Gilded, inside the cap of x4 kill gold on one enemy; a boss pays half of it. The tally is a wheel of 20 pips on the machine.

**Rank 2: Scrap Belt** (column IV, 3 points). Each payout loads 3 s of scrap rounds: +60% damage, and their kills count double.

> On every payout the rig links scrap rounds into the gun's belt: enough for 3 seconds of firing, at most 18 seconds loaded. The belt only runs while the gun fires, so nothing is lost between waves. While it runs, every hit of the gun deals +60% damage and every kill of the gun raises the tally by 2 instead of 1. Free shots use the belt too.

**Rank 3: Full Tally** (column VI, 4 points). A full tally cashes in: an instant payout and 4 s of double fire rate. It restarts at 10.

> When the tally reaches 20 the machine cashes in: its rig makes one full payout at once, with everything its payouts do (so the Scrap Belt is loaded again), and its gun fires twice as fast for 4 s (inside the +200% cap on boosted fire rate). The tally then starts again from 10. At most one cash-in every 8 s; until then a full tally simply stays full.

**In a fight.** It wants a stream of small enemies. The wheel on its flank climbs with every kill, and from the 21st kill in a row every kill pays double. From rank 2 every payout feeds 3 seconds of scrap rounds into the belt (60% harder, kills count double), which carries the streak through tougher enemies. With rank 3 a full wheel cashes in: a payout now, 4 seconds at double fire rate, and the wheel restarts half full. Put it where enemies arrive without a break: two seconds without a kill cost the whole count.

**More ideas (not built).**

- **Spent Brass**: every 40 shots the press turns the casings into a quarter payout.
- **Bullion Round**: every 10th payout casts one round from the payout itself: 20x damage, a kill pays triple.
- **Field Raise**: every 100 kills of its gun give this machine one free level until the wave ends, up to 5.
- **Chip Shots**: crits of its gun knock scrap off big enemies: 1% of their kill gold a crit, up to 25% each.
- **Hot Hand**: while the tally is above 10, every shot of its gun hits one more enemy.
- **Contract Kill**: its gun always shoots the enemy worth the most gold in range; that kill pays +50%.
- **Brass Rain**: at a full tally every kill showers casings: enemies within 1 tile are Gilded +30% for 3 s.

### Salvage + Arc: Arc Furnace

*Lightning that plates what it strikes in gold, and then comes back for the gold.*

Every enemy its bolt touches walks on sparkling gold, a gilded enemy that dies throws a spark into its neighbour, and every so often one bolt forks to every gilded enemy on the board at once. It is fun because the gold shows you where the lightning will go next.

**Rank 1: Electroplate** (column II, 2 points). Its lightning plates what it strikes: Gilded +25% for 4 s. Lightning seeks the gilded.

> Every enemy struck by its Arc (jumps included) is Gilded +25% for 4 s: it pays that much more gold, whoever kills it (shared Gilded: strongest wins, inside the x4 cap; a boss is plated +12%). And gold conducts: its lightning jumps to a Gilded enemy from 1.5 times its jump range, 3.5 tiles at most. That is the reach Charged gives; the two do not add. Gold from any source counts, Gold Dust and Golden Road included, so a gilded stretch of lane pulls its chains along.

**Rank 2: Ground Fault** (column IV, 3 points). A Gilded enemy that dies in its range throws a spark: half a strike, and it gilds too.

> When a Gilded enemy dies inside its Arc's range, killed by anything, a spark jumps from it to the nearest enemy within 1.6 tiles: 50% of the Arc's damage, credited to the Arc, and that enemy is Gilded +25% for 4 s. At most 8 sparks a second. A kill made by a spark throws no spark. Sparks deal the Arc's normal damage: Thunderclap's x4 does not apply.

**Rank 3: Lodestrike** (column VI, 4 points). Every 4th payout, one bolt strikes every Gilded enemy on the board. Its kills pay double.

> On every 4th payout its Arc throws a Lodestrike without touching its cooldown: one bolt that hits every Gilded enemy on the whole board, 48 at most, for 150% of the Arc's damage. Enemies it kills pay double (Gilded +100%, bosses +50%, inside the x4 cap). It deals the Arc's normal damage: Thunderclap's x4 does not apply, and it does not jump on. With no Gilded enemy on the board it is kept, 2 at most, and thrown one second after its Arc next strikes.

**In a fight.** Every strike leaves its targets sparkling: they pay a quarter more to whoever kills them, and its next chain reaches for them from half as far again. From rank 2 each gilded enemy that dies nearby throws a spark into its neighbour, so gold and lightning spread through a crowd together. Every fourth payout (about every 20 seconds) the Lodestrike hits every gilded enemy on the board at once, wherever it is. It belongs where most of the killing happens; with Gold Dust or Golden Road it has a road to follow.

**More ideas (not built).**

- **Tap the Furnace**: each payout overcharges the next strike: it starts on two enemies at once.
- **Chain Yield**: the further down the chain an enemy dies, the more it pays: +15% per jump before it.
- **Slag Puddles**: enemies its lightning kills melt into a hot puddle for 3 s that burns what walks through.
- **Scrap Rods**: wrecks of its kills stand as lightning rods for 3 s: chains jump through them for free.
- **Flash Smelt**: a strike that kills 3 or more enemies at once makes the rig pay out on the spot.
- **Hot Furnace**: each kill stokes it: +2% lightning damage a kill, up to +50%, cooling 5% a second.
- **Magnet Crane**: its strikes magnetise wrecks: each kill within 3 tiles brings the next payout 0.2 s closer.

### Salvage + Cryo: Cold Storage ★

*It puts the richest enemy on ice, takes a toll at the door and liquidates the field.*

With every payout one enemy snaps into a block of gold ice and bursts into coins if your weapons break it in time; everything else pays a toll just for walking in. It is fun because the rig points at the best target on the lane and dares you to kill it before it thaws.

**Rank 1: Frozen Asset** (column II, 2 points). Each payout freezes the richest enemy in its cold field. Killed frozen, it pays double.

> On every payout its Cryo picks the enemy worth the most gold inside its cold field and puts it on ice for 1.5 s: it is Frozen if it can be (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap), and held at the Cryo's full slow if it cannot. For those 1.5 s it is Gilded +100% (a boss +50%; inside the x4 cap), whoever kills it. With no enemy in the field the freeze is kept, up to 6.

**Rank 2: Weigh Station** (column IV, 3 points). Every enemy that enters its cold field pays 10% of its kill gold on the spot, once.

> The first time a pulse of its Cryo touches an enemy, that enemy pays a toll of 10% of its kill gold at once (a boss 5%). The toll is paid whether the enemy later dies or reaches the gate. An enemy pays it once in its life, whichever machine takes it. It counts toward the cap of x4 kill gold on one enemy. With Long Throw or Wide Field the station is wherever the field is.

**Rank 3: Liquidation** (column VI, 4 points). Every 4th payout freezes its whole field. What dies in the next 3 s pays double.

> On every 4th payout the Frozen Asset becomes a Liquidation: every enemy in its cold field is Frozen (shared Frozen rules; a boss takes the Cryo's full slow for 1.5 s instead) and Gilded +100% for 3 s (a boss +50%), inside the x4 cap, whoever kills it. With no enemy in the field it is kept, 2 at most.

**In a fight.** Its cold field slows everything as a Cryo does. On each payout (every 5 seconds) the richest enemy in the field snaps into gold ice for 1.5 seconds; kill it in that time and it pays double. From rank 2 every enemy pays a tenth of its bounty the first time the cold touches it, so it wants to stand first on the lane. Every fourth payout the whole field freezes and everything in it pays double for 3 seconds: the moment to have the heavy weapons pointed there.

**More ideas (not built).**

- **Deep Shelf**: wrecks that fall in its field keep: each raises the next payout by 2%, up to double.
- **Ice Block**: a Frozen Asset that outlives its freeze drops its plating: Cracked 50% for 4 s.
- **Brine Tap**: each pulse that catches 5 or more enemies brings the next payout 0.3 s closer.
- **Shard Dividend**: an enemy that dies frozen shatters into coin shards that hit and gild 2 neighbours.
- **Impound**: every 3rd Frozen Asset is lifted by the claw and set down 1 tile back up the lane.
- **Second Lot**: the weapon that breaks a Frozen Asset gets a free shot at the next richest enemy.
- **Winter Stock**: every enemy frozen during a wave adds 1% to that wave's Harvest, up to +50%.

### Salvage + Chem: Leach Works

*Its acid leaches the gold out of enemies while they are still walking.*

Poisoned enemies trail gold drips all the way down the lane, the press tips its waste onto the road in a wide green pool, and every fourth pour is a golden lake that strips armour and doubles every bounty in it. It is fun because it earns from everything it touches, even what gets away, and the lane ends up painted in its colours.

**Rank 1: Leaching** (column II, 2 points). Enemies it poisons drip gold: 2% of their kill gold each second, up to 30% each.

> While an enemy is Poisoned by its Chem it drips gold: 2% of its kill gold per second, paid once a second, up to 30% of its kill gold in its whole life (a boss: up to 10%). The drip is paid whether or not the enemy dies. One enemy never drips more than its limit in all, however many machines poison it. The drip counts toward the cap of x4 kill gold on one enemy. Long Rot and carriers keep enemies dripping after they have left the pools.

**Rank 2: Tailings** (column IV, 3 points). Each payout tips the press's waste onto the lane beside it: a wide pool of its poison.

> On every payout the press tips its tailings onto the lane point nearest to the machine: a pool of its Chem's poison at full strength, 1.5 times as wide as its normal pool, for 5 s. It is a pool of the Chem like any other: enemies in it drip, and every pool ability works in it. There is one tailings pool per machine, outside the pool cap; a new one replaces the old. With no enemy on the board the tailings are kept, up to 6 payouts of them, and poured one after another.

**Rank 3: Aqua Regia** (column VI, 4 points). Every 4th payout pours a golden pool: fast drip, no armour, and deaths in it pay double.

> Every 4th tailings pool is Aqua Regia: a golden pool twice as wide as its normal pool, for 6 s. It poisons like any pool of the Chem. Enemies in it drip five times as fast (their limit stays), lose all armour (Cracked 100% while they stand in it) and are Gilded +100% while in it and for 1 s after (a boss +50%; inside the x4 cap), whoever kills them.

**In a fight.** Its pools poison as a Chem's do, and every poisoned enemy drips gold while it walks: 2% of its bounty a second, 30% at most. From rank 2 each payout adds a wide pool right beside the machine, so there is always poison at its feet. Every fourth of those pools is golden: enemies in it drip five times as fast, have no armour, and pay double if they die there. It earns from enemies it never kills, so it sits best at the entrance, where everything still walks.

**More ideas (not built).**

- **Sump**: its pools are basins: each enemy that dies in one adds to its haul, paid when the pool dries.
- **Residue**: an enemy that dies while it drips leaves a puddle of the poison where it fell, for 3 s.
- **Rendered Down**: an enemy killed by a poison tick dissolves whole: it pays +50%.
- **Gold Fever**: an enemy that has dripped its full share takes double poison from then on.
- **Pickling Bath**: armour is metal: every armoured enemy it poisons pays 5% of its kill gold, once.
- **Assay**: its pools show what an enemy is worth: the richest enemy in each pool is Exposed +25%.
- **Distillate**: for every 100 gold leached in a wave, its poison is 5% stronger until the wave ends.

### Salvage + Mortar: Compactor ★

*It presses the wrecks it makes into shells and fires them back.*

Every few seconds the press slams, a cube of scrap drops into the tube and a glowing shell flies out; the more it has just killed, the bigger the cube. It is fun because the mortar feeds itself: a good blast loads the next shell, a heap of kills pays by the heap, and in the end the shells land molten.

**Rank 1: Pressed Scrap** (column II, 2 points). Each payout fires a free scrap shell: +10% damage for every kill since the last one.

> On every payout its mortar fires one free scrap shell at its own target, without touching its cooldown. The scrap shell deals +10% damage for each enemy its mortar has killed since the last scrap shell, up to +150% (15 kills), and carries every ability of the mortar. Kills made by a scrap shell count for the next one. With no enemy in range the shell is kept, up to 6 kept shells. It counts for the mortar's shot counters like any free shot.

**Rank 2: By the Heap** (column IV, 3 points). Kills that fall together pay more: +15% gold for each kill already in the heap.

> A heap is every kill its mortar makes within 0.8 s of the first one. The second kill of a heap pays +15% gold, the third +30%, and so on up to +90% from the seventh kill on. Bomblets, skips and aftershocks that land in that time join the heap; the next heap starts with the first kill after it. It is a salvage bonus: strongest wins against Gilded, and the cap of x4 kill gold on one enemy holds. A boss that dies in a heap pays half of the bonus.

**Rank 3: Slag Pour** (column VI, 4 points). Scrap shells land molten: a slag pool that burns, and what dies in it pays double.

> Every scrap shell (Pressed Scrap) leaves a slag pool where it lands, as wide as its blast, for 4 s. Enemies in it are Burning at 50% of the mortar's hit per second (shared Burning) and are Gilded +100% while they stand in it and for 1 s after (bosses +50%; inside the x4 cap). At most 3 slag pools per machine at once; they are outside the pool cap. Slag is not poison: nothing sets it off.

**In a fight.** It fires as a Mortar does, and every 5 seconds the press adds a free scrap shell that is stronger for every enemy the mortar has killed since the last one: two and a half times the damage after 15 kills. From rank 2 its kills pay by the heap: the more enemies die in the same moment, the more each one pays, up to +90%. With rank 3 every scrap shell lands molten and leaves a burning pool in which every death pays double. Aim it at the thickest part of the lane.

**More ideas (not built).**

- **Vault Shell**: every 10th payout is fired as one shell: 5x damage, and its kills pay triple.
- **Crater Claim**: the claw works each crater: a blast that kills 3 or more pays a quarter payout.
- **Wrecking Ball**: scrap shells roll on 2 tiles up the lane after landing, crushing what they pass.
- **Coin Shrapnel**: enemies killed by a blast burst into scrap that hits 3 neighbours and gilds them.
- **Hopper Dump**: every 5th payout empties the hopper: six scrap shells in two seconds.
- **Magnet Shell**: gold from kills within 3 tiles of a blast flies to this machine and counts 10% more.
- **Buyback**: 2% of the kill gold its shells earn is paid into this machine's own next level.

### Salvage + Lance: Harpoon

*One clean shot, one whole wreck: it spears the lane and winches the value home.*

A kill in one blow leaves a whole wreck, and a whole wreck pays more; every payout casts the next slug from scrap, and the great shot flies out to the edge of the map and tears back along its own line. It is fun because every shot is a small bet: did it kill clean?

**Rank 1: Clean Kill** (column II, 2 points). An enemy its lance kills in one blow leaves a whole wreck: +50% gold.

> When a hit of its lance kills an enemy that still had more than half of its health before that hit, the kill is clean and pays +50% gold. Every beam of the lance counts: prongs, sweeps and bounces. It is a salvage bonus: strongest wins against Gilded, inside the cap of x4 kill gold on one enemy. A boss is far too big to die in one blow, so it does not pay it.

**Rank 2: Scrap Slug** (column IV, 3 points). Each payout casts a scrap slug: the next lance shot hits twice as hard and kills clean.

> On every payout the rig casts one scrap slug, at most 6 waiting. The next shot of its lance fires it: every hit of that shot deals double damage, and every kill it makes counts as a Clean Kill whatever health the enemy had. One slug per shot; free shots use slugs too.

**Rank 3: Reel-In** (column VI, 4 points). Every 3rd slug is a harpoon: it flies to the map edge, then tears back along its line.

> Every 3rd scrap slug is a harpoon. Its shot flies on to the edge of the map, and 0.4 s later it is winched back along the same line and hits everything on that line a second time at full slug damage. Kills on both passes are clean and pay +100% instead of +50% (inside the x4 cap). Only its main line comes back: prongs and bounces fly once. The way back has its own 48 hits, is not a shot for any counter, and never returns twice.

**In a fight.** Its lance fires as usual, and every kill in one blow (the enemy was above half health) pays half as much again. From rank 2 each payout casts a slug: the next shot hits twice as hard and all its kills are clean. With rank 3 every third slug is a harpoon that flies to the map edge and tears back along its line, hitting everything twice and paying double for every kill. It wants a long straight and enemies it can kill outright; against a boss it is a plain lance with a strong second shot.

**More ideas (not built).**

- **Skewer**: every extra enemy one shot kills raises the gold of all its kills by 20%, up to double.
- **Tow Cable**: the shot leaves a cable on the lane for 2 s; wrecks made on it are hauled in for +30%.
- **Prize Shot**: its lance always aims at the enemy worth the most gold in its range.
- **Core Sample**: the first big enemy on its line gives up 3% of its kill gold a hit, up to 30%.
- **Salvage Tug**: a big enemy it hits is hooked for 2 s: Slowed 30% while the claw strips its plating.
- **Self-Made**: half the extra gold from clean kills is paid into this machine's own next level.
- **Long Haul**: the further away a clean kill is made, the more it pays: +10% for each tile.

### Command + Gun: Signal Gun

*A gun that leads: it lights the target, widens the net and calls the volleys.*

White tracers pick out one enemy and every weapon near it hits that enemy harder; every few seconds the gun's count runs out and the whole cluster fires in the same frame. It is fun because the gun you wanted in the middle of the cluster anyway now runs the cluster.

**Rank 1: Tracer Rounds** (column II, 2 points). Its gun lights up its target: Exposed by half its Command boost, at least 10%, for 2 s.

> Every hit of its gun on its main target sets Exposed for 2 s. The value is half of its Command's damage boost and never less than 10%: 10% at Command grade II, 20% at grade IV, 30% at grade VI. Shared Exposed: strongest wins, cap 50%. Extra targets, bounces and fragments do not carry it. So the gun carries the boost onto the enemy: every weapon on the board that hits the lit enemy gains, also one the uplink cannot reach.

**Rank 2: Line of Sight** (column IV, 3 points). Its Command reaches every machine its gun can reach.

> The Command's reach becomes the gun's range whenever that is longer; it is never shorter than its own reach. Both count with their own tiers: a Long Barrel gun (range x1.8) carries the full boost 4.3 tiles out, a Spray gun changes nothing. Boost strength is unchanged.

**Rank 3: Fire Order** (column VI, 4 points). Every 20th shot of its gun calls a volley: every weapon it boosts fires a free shot.

> A counter on its gun (free shots count). On the 20th shot, at most once every 3 s: the enemy that shot hits is Exposed +30% for 3 s, and every weapon that carries its Command boost fires one free shot at its own target without touching its cooldown (the Sync Fire rule; at most 20 free shots per frame). With Sync Fire owned it is a second beat that runs as fast as the gun fires.

**In a fight.** Its gun fires at one enemy and lights it up: everything on the board hits that enemy harder, 10% at first and 30% with a full Command spine. From rank 2 its boost reaches as far as the gun shoots, so a long-barrelled Signal Gun at the back boosts a whole stretch of lane. With rank 3 every 20th shot, about every 3 seconds, every weapon it boosts fires a free shot at once.

**More ideas (not built).**

- **Walk the Fire**: weapons it boosts turn to the gun's target whenever they can reach it.
- **Covering Fire**: while a slow weapon it boosts is reloading, its gun fires 30% faster.
- **Roll Call**: every 2 s its gun puts one shot into the target of each weapon it boosts.
- **Hot Barrels**: each crit of its gun gives every weapon it boosts +10% crit chance for 2 s.
- **Ammo Runner**: every 10th shot of each weapon it boosts is fired twice.
- **Last Round**: when its gun kills, the slowest weapon it boosts reloads at once.

### Command + Arc: Substation ★

*Its uplink is a power line: arcs stand between its machines, and the whole grid strikes.*

Crackling arcs hang between this machine and its neighbours, right across the lane, and whatever walks under them is shocked; the more the cluster fires, the more often the lightning answers. It is fun because you build the fence yourself: where you place the next machine decides where the lightning stands.

**Rank 1: Live Links** (column II, 2 points). A standing arc joins it to each machine it boosts. Enemies under an arc are shocked.

> A standing arc runs from this machine to each other machine inside its Command reach, to the 4 nearest at most. An enemy within 0.25 tiles of an arc takes 40% of its Arc's damage per second (4 ticks a second, armour applies, credited to the Arc) and is Charged for 2 s. The damage is counted from the Arc's plain strike: Thunderclap and Arc Welder do not change it. An enemy under several arcs is hurt by one of them. With no other machine in reach, one arc runs to the nearest point of the lane instead. Arcs burn only while enemies are on the board.

**Rank 2: Induction** (column IV, 3 points). Every 40th hit landed by the weapons it boosts gives its Arc a free strike.

> The machine counts every hit landed by a weapon it boosts. Its own strikes count; free strikes, Live Links and damage over time do not. At 40 hits its Arc fires one free strike at its own target without touching its cooldown, at most one per second. A free strike deals the Arc's normal damage: Thunderclap's x4 does not apply to it. With nothing in the Arc's range the count waits at 40.

**Rank 3: Grid Strike** (column VI, 4 points). Every 3rd strike is also thrown from every machine it boosts: a full chain from each.

> A counter on its Arc (free strikes count). On every 3rd strike, besides its own chain, a chain with all its jumps and abilities starts from each other machine inside its Command reach, 6 machines at most, on the enemy nearest to that machine within the Arc's range of it. Each of those chains deals 60% damage. All chains of one grid strike share the 48 hits of that shot and no enemy is hit twice. They deal the Arc's normal damage: Thunderclap's x4 does not apply. Alone, with no other machine in reach, its own chain is thrown twice.

**In a fight.** Standing arcs join it to up to four neighbours. Enemies that walk under one take 40% of a lightning strike per second and are Charged, so its chains find them. From rank 2 the cluster's fire feeds it: every 40 hits by the weapons it boosts buy a free strike, one a second at most. With rank 3 every third strike is thrown from every neighbour as well, a chain from each. Build it between machines on both sides of the lane, so the arcs cross the road.

**More ideas (not built).**

- **Feeder Lines**: every strike also leaps from each machine it boosts to the enemy nearest that machine.
- **Step-Up**: a machine at the end of a Live Link fires 15% faster while enemies are under that link.
- **Lightning Rods**: its chains may jump to a machine it boosts and leap on from there with fresh reach.
- **Load Shedding**: when a weapon it boosts has nothing to shoot, its fire rate is lent to the Arc.
- **Flashover**: an enemy killed under a Live Link bursts in a full chain.
- **Peak Load**: every 15 s all Live Links flare for 2 s: triple damage and twice as wide.
- **Common Ground**: enemies its lightning strikes cannot recharge shields for 4 s.

### Command + Cryo: Cold Trap

*Its cold field is a trap and the uplink springs it: caught, frozen, shot by everyone.*

The ring fills with slowed enemies, flashes white, and every weapon in the cluster fires into it in the same instant; later the cold reaches every machine it boosts and the whole trap freezes shut. It is fun because you can see it coming: the fuller the ring, the closer the snap.

**Rank 1: Sprung Trap** (column II, 2 points). When a pulse catches 6 or more enemies, every weapon it boosts fires a free shot.

> When one pulse of its Cryo slows 6 or more enemies, the trap is sprung: every weapon it boosts fires one free shot at its own target without touching its cooldown (the Sync Fire rule; at most 20 free shots per frame), and its own Cryo pulses again at once. A boss in the pulse counts as 6. At most one sprung trap every 5 s.

**Rank 2: Cold Chain** (column IV, 3 points). Its cold pulses also go out from every machine it boosts, at half size.

> Each pulse of its Cryo is repeated around every other machine inside its Command reach, 8 at most: half the field's radius, the full slow, half the pulse damage, and every on-pulse status of the Cryo (Brittle's Exposed; Undertow's shove, inside the shared budget). Relay pulses never Freeze by themselves. An enemy is hit by one pulse of a round only. Enemies caught by relay pulses count for the Sprung Trap: the trap is the whole cluster now.

**Rank 3: Zero Hour** (column VI, 4 points). A trap sprung on 12 or more freezes them all; for 3 s its cluster hits Frozen for double.

> When the trap is sprung with 12 or more enemies caught (relay pulses count, a boss counts as 6), it is Zero Hour: every enemy caught is Frozen (shared Frozen rules; a boss takes the Cryo's full slow for 1.5 s instead), every weapon it boosts fires 2 free shots instead of 1, and for 3 s the weapons it boosts deal double damage to Frozen enemies. Shatter's double does not multiply with it: the stronger of the two counts. At most one Zero Hour every 12 s; a smaller catch still springs the plain trap.

**In a fight.** Its field slows as a Cryo does. When one pulse catches six or more enemies the trap springs: every weapon it boosts fires a free shot, at most every 5 seconds. From rank 2 the cold pulses also go out from every neighbour, so the trap is the whole cluster. With rank 3 a catch of twelve or more freezes them all, gives two free shots each, and for 3 seconds the cluster deals double damage to frozen enemies. It belongs where the crowd is thickest: the entrance or a bend.

**More ideas (not built).**

- **Heat Exchange**: each enemy in its cold makes the weapons it boosts fire 2% faster, up to +30%.
- **Ice Wire**: the links to the machines it boosts ice the lane: an enemy crossing one is Frozen once.
- **Cold Finish**: enemies below 20% health caught by a pulse are Frozen so the cluster can finish them.
- **Held Breath**: the Cryo waits for a crowd: a pulse held back for 3 s is twice as wide.
- **Long Shadow**: enemies that leave its field still Slowed stay Slowed for 3 s more.
- **Bait**: its field marks the slowest enemy in it; every weapon it boosts gets +25% crit against it.
- **Winter Quarters**: a weapon it boosts that fires 5 s without a pause gains +25% fire rate until it rests.

### Command + Chem: Wildfire

*Its chem is fuel: what it soaks, the cluster sets alight and finishes off.*

Green enemies burst into white flame the moment another weapon touches them, and the half-dead simply drop; in the end every machine in the cluster stands in its own toxic cloud and fires coated rounds. It is fun because one sprayer turns every plain weapon near it into a chemical one.

**Rank 1: Accelerant** (column II, 2 points). Poisoned enemies hit by a weapon it boosts catch fire: 30% of the hit a second, 2 s.

> Its poison soaks enemies. When a weapon it boosts hits an enemy that is Poisoned by its Chem, that enemy is Burning at 30% of the hit per second for 2 s (shared Burning: strongest wins; a weapon's burn is capped at 3 times its own hit per second). Fire and poison tick side by side. Its own pools smoulder too: enemies standing in them are Burning at 20% of its poison per second, so the node works with no other weapon near.

**Rank 2: Mop-Up** (column IV, 3 points). A Poisoned enemy below 12% health dies at once when a weapon it boosts hits it.

> When a weapon it boosts hits an enemy that is Poisoned, by anything, and has less than 12% of its health left, the enemy dies at once; the kill belongs to that weapon. Never bosses. The poison ticks of its own Chem count as hits, so it mops up inside its own pools too.

**Rank 3: Gas Mains** (column VI, 4 points). Every machine it boosts vents a toxic cloud and fires coated rounds that poison.

> The uplink pipes its chem to every machine inside its Command reach, 8 at most, its own included. Each stands in a permanent cloud of radius 1 tile that poisons at 60% of its Chem's poison per second (outside the pool cap; with Miasma its own machine keeps the stronger cloud). And every hit of a weapon it boosts Poisons its target at 50% of the Chem's poison per second for 3 s (shared Poisoned: strongest wins). Both are the Chem's own poison: Accelerant lights it, Mop-Up finishes it, and every tier that rides on its poison rides on these.

**In a fight.** Its pools poison. Any weapon it boosts that hits a poisoned enemy sets it alight for 30% of that hit per second, so heavy hitters beside it start fires everywhere. From rank 2 a poisoned enemy below 12% health dies the moment the cluster touches it. With rank 3 every machine in reach stands in its own toxic cloud and all their hits poison, so the whole cluster soaks, lights and finishes by itself. It wants hard-hitting neighbours: a Mortar or a Lance machine gains most.

**More ideas (not built).**

- **Burn Order**: every 12 s the uplink lights every pool of its Chem at once: 3 s of fire on all inside.
- **Gas Call**: every 5 s its sprayer throws a free pool onto the target of the strongest weapon it boosts.
- **Fever Pitch**: each enemy that dies Poisoned in its reach speeds the cluster by 2% for 3 s, up to +30%.
- **Marker Dye**: Poisoned enemies are seen by the whole net: weapons it boosts reach them 1 tile farther.
- **Backdraft**: a Burning enemy that dies in one of its pools sets the whole pool alight for 2 s.
- **Dosing Clock**: on every beat, Poisoned enemies in its reach take 1 s of their poison at once.
- **Sterile Field**: enemies inside its reach that are Poisoned cannot be healed or recharge shields.

### Command + Mortar: Firebase

*Fire support on call: the cluster's kills, eyes and targets bring its shells down.*

Every kill its cluster makes is answered by a shell on the same spot, its mortar fires wherever one of its machines can see, and with every fifth shell all the cluster's targets go up at once. It is fun because the shells always land where the fight is.

**Rank 1: Follow-Up** (column II, 2 points). When a weapon it boosts kills, its mortar drops a half shell on that spot. One a second.

> When a weapon that carries its Command boost kills an enemy inside its mortar's range, the mortar lobs one follow-up shell onto the spot where the enemy fell: 50% damage, full blast, every on-hit ability of the mortar, without touching its cooldown. At most one follow-up per second. Kills by its own mortar call one too; kills by a follow-up shell do not. Follow-ups are not shots for the mortar's counters.

**Rank 2: Spotting Net** (column IV, 3 points). Its mortar can shell anything within 2 tiles of a machine it boosts.

> Every machine inside its Command reach spots for the mortar: the mortar may aim at any enemy within 2 tiles of one of them, as well as at anything in its own range. Follow-up shells reach as far: a kill a spotter saw calls one too. Machines boosted only through Relay or Open Channel do not spot. Artillery's minimum range still holds. The boost itself is unchanged.

**Rank 3: Time on Target** (column VI, 4 points). Every 5th shell, one more shell lands on the target of every weapon it boosts.

> A counter on its mortar (free shots count, follow-ups do not). With every 5th shell, one more full shell of its mortar lands at the same moment on the target of each other weapon it boosts, 6 shells at most, wherever those targets are. They carry every ability of the mortar, are not shots for its counters and call no follow-ups. Alone, with no other weapon in reach, the 5th shell lands twice.

**In a fight.** Its mortar fires as usual. Each time a weapon it boosts kills, a half-strength shell lands where the enemy fell, one a second at most, into whatever was walking beside it. From rank 2 it may shell anything within 2 tiles of any machine in its reach, so it can stand well back. With rank 3 every fifth shell brings one more down on the target of every weapon it boosts, six at most, all in the same moment.

**More ideas (not built).**

- **Danger Close**: shells that land within 1 tile of a machine it boosts deal +40%.
- **Ranging Fire**: a shell that kills nothing makes the next one home in on its target for +50%.
- **Smoke Shells**: every 4th shell is smoke: enemies in it are Slowed 30% and the cluster crits them more.
- **Counter-Battery**: when an enemy slips past the last machine it boosts, the mortar fires at it at once.
- **Rolling Barrage**: on every beat a line of 3 shells walks up the lane ahead of the cluster's first enemy.
- **Fuse Caps**: every 6th hit of each weapon it boosts bursts like a small shell: 25% of the mortar's blast.
- **Last Protective Fire**: when the gate is hit, every weapon it boosts and the mortar fire at once.

### Command + Lance: Crossfire ★

*One aims, all fire: beams from every machine in its net cross on the same enemy.*

Its lance fires and thin lines flick in from every machine around it, crossing on the target and raking whatever stands in their way; idle weapons far down the lane turn and shoot at what it has just hit. It is fun because one long shot becomes a star of beams, and the star grows with every machine you add.

**Rank 1: Converge** (column II, 2 points). When its lance fires, every machine it boosts fires a thin lance at the same enemy.

> With every shot of its lance, each other machine inside its Command reach, 6 at most, fires a thin beam from where it stands through the lance's target: 30% of the lance's damage, half its width, 4 tiles long, hitting everything on its line. The beams are the lance's own hits: they share the 48 hits of the shot, an enemy is hit once per shot (by the lance itself first), and they carry its on-hit abilities at their own damage. They are not shots for the lance's counters. Alone, with no other machine in reach, the lance fires one such beam itself 0.3 s after the shot.

**Rank 2: Indirect Fire** (column IV, 3 points). Weapons it boosts with nothing in range fire at what its lance just hit, however far.

> Every enemy its lance hits is spotted for 3 s. A weapon it boosts that has no enemy in its own range may fire at a spotted enemy instead, however far away it is: guns, arcs, mortars, chem sprayers and other lances do; a Cryo does not. Such shots deal 75% damage. The lance itself gains nothing from it.

**Rank 3: Full Battery** (column VI, 4 points). Every 3rd shot, the beams from its machines are full lances with all its abilities.

> A counter on its lance (free shots count). On every 3rd shot the beams of Converge are full lances, from the 4 nearest machines at most: 100% damage, full width, the lance's own range from where each machine stands, with every ability of the lance (they split, pierce and paint as it does). Each such lance has its own 48 hits. They are not shots for the lance's counters and call no further beams. Kill Shot stays the lance's own: a copy never carries it.

**In a fight.** Each time its lance fires, up to six neighbours fire a thin beam through the same enemy, 30% damage each, each raking its own line across the lane. From rank 2 weapons it boosts that have nothing to shoot fire at whatever the lance just hit, however far away, at 75% damage. With rank 3, on every third shot, the neighbours' beams are full lances with every ability the lance has. Spread its neighbours around the lane: the wider the angles, the more of the crowd the star covers.

**More ideas (not built).**

- **Relay Shot**: where its line ends, the nearest machine it boosts fires the shot on along its own best line.
- **Kill Order**: the first enemy its lance hits is under orders for 3 s: weapons it boosts always crit it.
- **Sabot Issue**: every 6th hit of each weapon it boosts flies on through its target for 2 tiles.
- **Sight Line**: its beam stays on the lane for 2 s; enemies on that line are Exposed to its cluster.
- **Rangefinder**: weapons it boosts gain half of the range its lance has over theirs.
- **Lead by Example**: each enemy one shot pierces raises its boost by 3% for 4 s, up to +30%.
- **Last Word**: an enemy that gets past every machine it boosts takes one free lance shot in the back.

---

## 5. What changed in the first design's nodes

The first design had six nodes for two of these pairs, and they are being implemented now. All six keep their ids, their names and their mechanics. Two got one more number each; four are untouched.

| Node | Change | Why |
|---|---|---|
| Tracer Rounds (Command + Gun, 1) | The Exposed value is now half of the Command's damage boost, and never less than the old 10%. Same hook, same keys (`exposed`, `duration`), one new key (`boost_share`). | A flat 10% is a taste at grade II and nothing at grade VI. At the moment it is bought the number is the same (the boost is 20% there), so nothing moves for a first machine. And it makes the node the pair's idea: the gun carries the boost onto the enemy. |
| Line of Sight (Command + Gun, 2) | None. | It changes where the machine wants to stand, which is what rank 2 is for. |
| Fire Order (Command + Gun, 3) | None. | A gun that calls the volleys is the pair's showpiece. |
| Salvage Orders (Salvage + Command, 1) | The gild is now half of the boost the killing weapon carries, never less than the old 15% and never more than 60%. Same hook, same key (`gilded`), two new keys (`boost_share`, `max`). The sentence "its own weapons count" is gone. | Same reason as Tracer Rounds, and it ties the two lanes together: a stronger uplink earns more, a Prime Unit earns double. The ceiling is new and needed (see the abuse list). A Depot has no weapons of its own since the two-mastery rule. |
| Claim Tag (Salvage + Command, 2) | None. | |
| Windfall (Salvage + Command, 3) | None. | |

The example builds "Signal Gun" and "The Depot" in `rules.ts` use these ids and stay legal. The two hybrids are named after them.

## 6. What the simulation needs

| Kind | Nodes | Which |
|---|---|---|
| Free rows of the build plan's table only (stats, statuses on hit, counters, timers, kills, payouts, zones) | 33 | all others |
| Free rows plus one small change inside a family's or the core's own code | 4 | Electroplate, Reel-In, Spotting Net, Indirect Fire |
| The new cross-module entry point | 2 | Grid Strike, Full Battery |

Notes for the implementer:

- **No node needs `siblingShot` itself.** A Salvage or Command machine has one weapon, so "its sibling fired" is always a payout hook or a shot hook that reads `t.host.modules`. Grid Strike and Full Battery need the other half of that work: a weapon's fire function started from another place at a chosen enemy (the call Dynamo Barrel and Line Barrage need too).
- **5 Command nodes act on the hits of other machines' weapons** (Induction, Zero Hour, Accelerant, Mop-Up, Gas Mains). A module's hooks cannot see those hits. The one place that can is the path Combined Arms already has in `hurt()` (a bit on each boosted weapon, set by the aura; `borrowPreHit` and `borrowHit`). They need that path opened once for pair effects: a second bit field and a pointer to the giving module. It is one null check per hit for weapons that carry nothing.
- **8 nodes walk the Command module's list of machines or weapons in reach** (Live Links, Grid Strike, Cold Chain, Gas Mains, Spotting Net, Time on Target, Converge, Full Battery). `rally.ts` keeps that list (`rs.reach`); it needs an accessor. All of them run per shot or per pulse of one module, never per enemy.
- **7 payout nodes keep what they cannot use** (Scrap Belt, Lodestrike, Frozen Asset, Liquidation, Tailings, Pressed Scrap, Scrap Slug): one small helper, a counter on the module that is released while enemies are in range.
- **Gold from a kill hook** (Running Tally, By the Heap, Clean Kill, Reel-In) should go through one helper "extra kill gold inside the Gilded cap", the way Seeker Rounds and Mother Lode top kill gold up today. Leaching and Weigh Station pay without a kill and use the enemy's paid-fraction field (Strip for Parts has it) and one flag bit.
- Indirect Fire keeps the same "spotted by the lance" list that the weapons catalogue's Far Strike (Arc + Lance) keeps. Build it once.

---

## 7. The honest part

### 7.1 The strongest abuse of each pair, and what stops it

| Pair | Strongest abuse I can think of | What stops it |
|---|---|---|
| **The Depot** | Prime Unit, Jump Start and Hold the Line can push the boost on one machine very high. With Salvage Orders at half the boost, that machine's kills would pay the x4 cap all the time. Second: Claim Tag's instant payouts with Arsenal (each one a volley) or Prototype (each one progress). | Salvage Orders has a ceiling of +60%, is Gilded (strongest wins, never adds) and sits inside the x4 cap. A Claim Tag payout needs a tagged enemy to die and comes at most once every 3 s. Nothing here pays per hit or per second: every coin needs a kill. |
| **Brass Mill** | Keep the tally full on the escorts of a boss wave and take the boss kill with the gun: double gold for a boss, which is worth about ten regular waves. Second: the loop of rank 3 (cash-in pays out, the payout loads the belt, the belt makes kills, the kills fill the tally). | A boss pays half of the tally bonus (+50% at most), inside the x4 cap. The loop is limited by its one gate: one cash-in every 8 s, so at most 0.6 extra payouts per timer payout, whatever the payouts are turned into. The tally needs kills, so keeping an enemy alive earns nothing. |
| **Arc Furnace** | Fork or Storm Tree lets one strike gild up to 48 enemies, so nearly everything near it pays +25% and a Lodestrike hits 48 enemies at once. Two or three furnaces on one stretch. | Gilded is strongest-wins: two furnaces do not add, and Gold Dust's +50% simply replaces the plating. The x4 cap holds. A Lodestrike comes only with every 4th payout, deals the Arc's normal damage (no Thunderclap), does not jump and has 48 hits. A spark's kill throws no spark, and there are 8 sparks a second at most. A boss is plated +12% only. |
| **Cold Storage** | A row of Cold Storage machines, each taking the toll; or Long Throw and Wide Field to toll the whole wave at the entrance. Freezing the same enemy again and again with Frozen Asset, Flash Freeze and Standstill. | An enemy pays the toll once in its life, whichever machine takes it (one flag on the enemy), and a boss pays 5%. So the toll is at most 10% of a wave's gold for the whole board, however many are built. It is paid on entry, so a slow or stalled enemy pays nothing more. Frozen Asset pays only for a kill inside 1.5 s. Every freeze goes through the one gate: frozen at most half the time, never bosses, off at the live cap. |
| **Leach Works** | This is the pair that pays for enemies that stay alive. Slow them (Bog, a Cryo next door), keep them poisoned for long (Long Rot, carriers) and collect the drip without ever killing; or let a boss walk the whole lane dripping. | Every enemy has a lifetime limit: 30% of its kill gold, 10% for a boss, shared by all machines that poison it and counted toward the x4 cap. Past the limit a living enemy pays nothing. Aqua Regia's x5 only reaches the same limit sooner. Letting enemies through for the drip gives up the other 70% and costs the gate. |
| **Compactor** | Time a boss's death into a heap of six small kills for +90% of a boss's gold. Keep one heap running for ever with a very fast mortar. Use the free scrap shells to speed up Carpet, The Big One and Skyfall. | A boss pays half of the heap bonus, inside the x4 cap. A heap is 0.8 s from its first kill, not from its last, so it cannot be kept running. Scrap shells count for the mortar's counters exactly as Sync Fire's free shots do: one extra count in about five. They never read the payout's amount, so Jackpot and Arsenal change nothing. Slag pools: three at most, 4 s each. |
| **Harpoon** | Heavy Slug halves the fire rate, so with a payout every 5 s every single shot is a scrap slug: double damage on top of x2.6, and every kill clean. Reel-In with Starburst or Sweep. | That first one is what the pair is for, and it is bounded by the slugs: one per payout, six waiting. A boss never dies in one blow, so it never pays Clean Kill. Only the main line of a harpoon comes back; prongs and bounces fly once, and the way back is not a shot for any counter. |
| **Signal Gun** | Line of Sight with Long Barrel carries the full boost 4.3 tiles out, more than the Signal path's Broadcast gives at 60% strength. Fire Order hands whole free shots to slow, heavy weapons (a Thunderclap Arc, a Heavy Slug Lance). | Both are the first design's risks 14 and 4 and keep its answers: cap the reach at 3.6 tiles if it replaces the Signal path; Fire Order has a gap of 3 s and the board allows 20 free shots a frame. Tracer Rounds is Exposed: strongest wins, cap 50%, so it never adds to Paint, Brittle or Spotter. |
| **Substation** | Broadcast doubles the Command's reach, so a link can be almost 5 tiles long; laid along a straight it shocks a long stretch of lane all the time. A cluster of fast guns fills Induction's count several times a second. Thunderclap on everything. | Four links at most, half a tile wide in all, and an enemy is hurt by one link at a time. Link damage, free strikes and grid chains all use the Arc's plain strike: Thunderclap and Arc Welder never change them. Induction gives one free strike a second at most. The chains of a grid strike share the 48 hits of one shot. |
| **Cold Trap** | Stack every freeze there is: Flash Freeze, Standstill and Zero Hour on one field. Stack every free shot there is: Sync Fire, Fire Order from a Signal Gun next door, and the trap. | All freezes go through the one gate: an enemy is frozen at most half the time, bosses never, nothing at the live cap. The trap has its own gaps (5 s, Zero Hour 12 s), and the board allows 20 free shots a frame. Zero Hour's double on Frozen does not multiply with Shatter's: the stronger counts. |
| **Wildfire** | A slow, heavy neighbour (Heavy Slug, Heavy Payload, Thunderclap) starts enormous burns: 30% of a quadruple hit per second. Gas Mains with Acid Bath: every hit of every weapon in the cluster then strips all armour for 3 s. | Burning is the shared status: strongest wins, 2 s, and one weapon's burn is capped at 3 times its own hit per second. Mop-Up never touches bosses. Gas Mains is the one to watch (see the list below): if it measures too high, coated rounds should count as the Chem's poison for Accelerant and Mop-Up only, not for Acid Bath, Build-up and Wither. |
| **Firebase** | Follow-Up with Cluster Bomb: every follow-up bursts into bomblets. Spotting Net with Broadcast: the net is 2 tiles around every machine in a 3.6-tile reach, a third of the board. Time on Target in a cluster of six: six extra full shells with every fifth shell. | Follow-ups come once a second at half damage, are not shots for any counter (no Carpet or Skyfall from them) and their kills call no more. Machines boosted through Relay or Open Channel do not spot, and Artillery's minimum range holds. Time on Target is capped at six shells, and those shells count for nothing. |
| **Crossfire** | Full Battery with Starburst: four copies, each split in five and bouncing off the map edge, every 7.5 s. Indirect Fire as free damage for a whole back line that would otherwise idle. | Copies come on every 3rd shot from 4 machines at most, never carry Kill Shot, are not shots for any counter and call no further beams. A Converge beam never hits an enemy the lance already hit. Indirect Fire is for idle weapons only, at 75%, and only for 3 s after a lance hit: a weapon with anything in its own range gains nothing. |

The three gold rules, checked against all 21 Salvage nodes:

- **Nothing pays more the longer an enemy is kept alive without a cap.** Two nodes pay for living enemies at all. Leaching has a lifetime limit per enemy (30%, bosses 10%). Weigh Station pays once per enemy. Everything else pays on a kill or on the rig's own timer.
- **Nothing rewards holding gold back.** No node reads the player's gold, and no node reads the size of a payout. The meters that exist (the tally, the kills since the last scrap shell, kept shells and slugs) are capped, are not gold and cannot be spent by choice.
- **Nothing pays for hits on bosses without a limit.** No node pays per hit. A boss pays the tally and the heap at half, Lodestrike, Liquidation, slag and Aqua Regia at +50% instead of +100%, the toll at 5%, the drip up to 10%, plating +12%, and never a Clean Kill.
- Instant payouts exist in two nodes of mine: Full Tally (one per 8 s) and the first design's Claim Tag (one per 3 s, in the pair without a weapon). No machine can have both.
- One thing the balancer should know: all of this is extra gold on top of an economy that already has Scrap Magnet (x2 within 2 tiles for one point). The x4 cap is what keeps the sum bounded, not these nodes' own numbers.

### 7.2 Nodes I suspect are too strong

| Node | Why | First thing to turn |
|---|---|---|
| Weigh Station | 10% of the gold of everything that enters, paid up front, even for what leaks. Simple and big. | 10% to 6%. |
| Leaching | An entrance Chem keeps enemies poisoned for 10 to 15 s, so most of them reach the limit: close to +30% of a wave's gold. | The limit to 20%, or the rate to 1.5%. |
| Time on Target, Full Battery, Grid Strike | Each multiplies a whole weapon by the number of neighbours. In a full cluster they roughly triple it. | Fewer machines (4), then 75% damage. |
| Gas Mains with Acid Bath | The whole cluster's hits strip all armour. | Coated rounds do not carry Acid Bath, Build-up and Wither. |
| Live Links with Broadcast | Links up to 4.8 tiles long along a straight. | Cap a link at 3 tiles. |
| Follow-Up | In a cluster that kills once a second it adds 60% to a Mortar for 2 points. | One follow-up per 1.5 s. |
| Scrap Slug with Heavy Slug | Every shot becomes a slug. | The slug's x2 becomes +80%. |
| Sprung Trap | It is a Sync Fire (a 1-point tier) with a condition, in dense waves always met. | Gap 5 s to 6 s, or 8 enemies. |
| Salvage Orders on a Prime Unit | +60% gold on the kills of the board's strongest machine. | The ceiling to 45%. |

### 7.3 Nodes I suspect are too weak

| Node | Why | First thing to turn |
|---|---|---|
| Tracer Rounds | +10% on one enemy at rank 1, as in the first design. It only grows with the Command spine. | Start at 15%. |
| Clean Kill | Late in a run a lance may no longer kill anything from above half health. Then only Scrap Slug makes kills clean. | "Above half" to "above a third". |
| Induction | Next to slow weapons 40 hits take a long time. | 40 to 25 hits. |
| Electroplate | Where Gold Dust (+50%) already lies, the plating adds nothing and only the seeking is left. | Plating to +35%. |
| Ground Fault | Half a strike on one enemy per death is small late in a run. | The spark jumps once more. |
| Mop-Up | 12% is about 14% more damage, against non-bosses only. | 12% to 15%. |
| Frozen Asset in a boss wave | The boss is always the richest and cannot be frozen, so for as long as it is in the field nothing turns to ice: the boss is slowed and gilded instead. Useful, but it may read as the node not working. | With a boss in the field, also freeze the richest enemy that can be frozen. |
| Running Tally in thin waves | Early waves come in packs with gaps; the tally lapses between them. | Window 2 s to 3 s. |

### 7.4 What I am least sure of

- **Whether a Command pair is fun on a board with few machines.** Every Command node does something for a machine standing alone, but most are built for four to six neighbours. With the placing price the first age has about 8 machines in all.
- **Free shots add up.** Sync Fire, Grand Volley, Fire Order, Sprung Trap and Zero Hour can all reach the same weapon. Each has its own gap and the board allows 20 a frame, but nobody has measured three sources on one Thunderclap Arc.
- **Two pairs share a template with a neighbour in the weapons catalogue.** Indirect Fire and Far Strike both fire at what the lance hit; Tailings is a payout-made pool next to Gold Dust's payout-made dust. I kept them because they play differently, and moved Residue (puddles where poisoned enemies die) to the ideas because the weapons catalogue's Spill does the same.
- **Payout rhythm with Harvest.** With Harvest all payouts of a wave come at once when it is cleared. Kept effects then open the next wave (six scrap shells, six freezes, six slugs in its first seconds). That is strong and looks good, but it is a different machine from the timer version, and the every-4th-payout showpieces come about once a wave.
- **The rig side of a Salvage weapon machine.** Its nodes never read the payout's size, so the rig's grades give the weapon side only the faster timer (grades IV and VI). The points in the Salvage spine buy gold and unlock ranks; whether that feels like enough is a balance question.

### 7.5 What the character sheet shows for every node

Every node adds or changes at least one number line on the sheet, in the section of the module it changes, and its name appears under "Couplings" with its card line. The numbers below are the rule's own; the sheet shows them worked out for the machine (a 40% link on a 120-damage Arc reads "48 a second").

| Pair | Node | What the sheet shows |
|---|---|---|
| **The Depot** | 1. Salvage Orders | Command, number line "Kill gold, weapons it boosts": +15% (rises with the Command grade to +30%). |
|  | 2. Claim Tag | Salvage, number line "Instant payouts": at most 1 per 3 s; and the effect line "Claim Tag: the toughest enemy in reach takes +15% and pays +50%". |
|  | 3. Windfall | Command, number line "Windfall": 5 s in every 25 s, fire rate x2, kill gold x2. |
| **Brass Mill** | 1. Running Tally | Gun, number line "Kill gold at a full tally": +100% (+5% per kill in a row, 20 steps, lapses after 2 s). |
|  | 2. Scrap Belt | Gun, number line "Scrap rounds": +60% damage for 3 s per payout; the damage line shows the belt value beside the plain one. |
|  | 3. Full Tally | Salvage, number line "Cash-in": 1 payout and 4 s of fire rate x2, at most every 8 s. |
| **Arc Furnace** | 1. Electroplate | Arc, number lines "Enemies it strikes pay": +25% for 4 s, and "Jump reach to Gilded enemies": 1.5x. |
|  | 2. Ground Fault | Arc, number line "Spark from a Gilded death": 50% of a strike, up to 8 a second. |
|  | 3. Lodestrike | Arc, number line "Lodestrike": 150% of a strike on every Gilded enemy on the board, every 4th payout. |
| **Cold Storage** | 1. Frozen Asset | Cryo, number line "Frozen Asset": 1 enemy per payout (every 5 s), frozen 1.5 s, pays x2. |
|  | 2. Weigh Station | Salvage, number line "Toll on entering the cold field": 10% of kill gold (bosses 5%). |
|  | 3. Liquidation | Cryo, number line "Liquidation": whole field frozen and x2 gold for 3 s, every 4th payout. |
| **Leach Works** | 1. Leaching | Chem, number line "Gold drip from poisoned enemies": 2% of kill gold a second, up to 30% each. |
|  | 2. Tailings | Chem, number line "Tailings pool": 1.5x radius, beside the machine, renewed with every payout. |
|  | 3. Aqua Regia | Chem, number line "Golden pool": every 4th payout, 2x radius, drip x5, armour 0, kill gold x2. |
| **Compactor** | 1. Pressed Scrap | Mortar, number line "Scrap shell": 1 per payout (every 5 s), +10% damage per kill since the last, up to +150%. |
|  | 2. By the Heap | Mortar, number line "Kill gold by the heap": +15% for each kill before it, up to +90%. |
|  | 3. Slag Pour | Mortar, number line "Slag pool": 4 s, burns for 50% of a hit a second, kill gold x2 inside. |
| **Harpoon** | 1. Clean Kill | Lance, number line "Kill gold for a kill in one blow": +50%. |
|  | 2. Scrap Slug | Lance, number line "Scrap slug": 1 per payout (every 5 s), damage x2, kills clean. |
|  | 3. Reel-In | Lance, number line "Harpoon": every 3rd slug, to the map edge and back, clean kills pay +100%. |
| **Signal Gun** | 1. Tracer Rounds | Gun, number line "Lit target takes": +10% (rises with the Command grade to +30%). |
|  | 2. Line of Sight | Command, the existing line "Reach" changes: 2.0 tiles becomes the gun's 2.4 (4.3 with Long Barrel). |
|  | 3. Fire Order | Command, number line "Volley": 1 free shot for every weapon it boosts, every 20th shot of the gun. |
| **Substation** | 1. Live Links | Arc, number line "Live Links": up to 4 arcs, 40% of a strike per second to enemies under them. |
|  | 2. Induction | Arc, number line "Free strike": every 40 hits of its cluster, at most 1 a second. |
|  | 3. Grid Strike | Arc, number line "Grid strike": every 3rd strike, a chain at 60% from up to 6 machines. |
| **Cold Trap** | 1. Sprung Trap | Command, number line "Trap": 6 enemies in one pulse give every weapon it boosts 1 free shot, at most every 5 s. |
|  | 2. Cold Chain | Cryo, number line "Relay pulses": from up to 8 machines, half radius, full slow, half damage. |
|  | 3. Zero Hour | Cryo, number line "Zero Hour": 12 caught: all Frozen, 2 free shots, x2 to Frozen for 3 s, at most every 12 s. |
| **Wildfire** | 1. Accelerant | Chem, number lines "Poisoned enemies hit by its cluster burn": 30% of the hit a second for 2 s, and "Its pools burn": 20% of its poison a second. |
|  | 2. Mop-Up | Chem, number line "Poisoned enemies die at": 12% health (never bosses). |
|  | 3. Gas Mains | Chem, number lines "Clouds": on up to 8 machines, radius 1, 60% of its poison, and "Coated rounds": 50% of its poison for 3 s. |
| **Firebase** | 1. Follow-Up | Mortar, number line "Follow-up shell": 50% damage on every kill by its cluster, at most 1 a second. |
|  | 2. Spotting Net | Mortar, the existing line "Range" changes: 3 tiles, and 2 tiles around each machine it boosts. |
|  | 3. Time on Target | Mortar, number line "Every 5th shell": 1 more shell on the target of each weapon it boosts, up to 6. |
| **Crossfire** | 1. Converge | Lance, number line "Converging beams": 30% damage, from up to 6 machines, 4 tiles long. |
|  | 2. Indirect Fire | Command, number line "Idle weapons fire at spotted enemies": any distance, 75% damage, 3 s after a lance hit. |
|  | 3. Full Battery | Lance, number line "Every 3rd shot": full lances from up to 4 machines. |
