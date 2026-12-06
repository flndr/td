# Age of Defense: combinations of the six weapons

The catalogue of combination nodes for the 15 pairs among Gun, Arc, Cryo, Chem, Mortar and Lance. Written by the
combination designer on 2026-12-06 for the owner, after the ruling: "Max 2 main weapons per machine. But
combinations is what makes the fun: for example mortar combined with cryo will damage and freeze in an area of
effect. Or arc and gun will enable hits to jump to other enemies and so on. There are so many cool ideas. Find them
for me."

What is here: 15 hybrids, each with a name, three combination nodes (45 in all, in the tree as data:
`src/mastery/data/combos.weapons.ts`) and six or seven further ideas that are NOT built, for you to pick from (91
in all). The 13 pairs with Salvage or Command are another designer's (`COMBINATIONS.md` will join the two). Names,
card lines and ideas in this document are the same texts as in the data file. Every number is a starting value for
the balancer.

## My five favourites of the 45 nodes

1. **Frost Shells** (Cryo + Mortar, rank 1): your own example, and it reads on the board at once: two shells slow a
   knot of the swarm, the third lands white and the knot stands still.
2. **Crooked Lance** (Arc + Lance, rank 3): a lance shot that turns corners like lightning draws the biggest shape
   in the game and makes the lance work on any board, straight or not.
3. **Storm Cells** (Arc + Chem, rank 3): every pool and cloud throws its own lightning, and with carriers those
   clouds walk down the lane inside the swarm.
4. **Canister Shells** (Gun + Mortar, rank 2): every shell bursts into the gun's own bullets, so whatever the gun's
   bullets do (crack armour, burn, bounce) now happens to a whole blast at once.
5. **Frost Gate** (Cryo + Lance, rank 3): a line of ice across the lane that freezes whatever walks into it is the
   clearest wall the game can have without ever holding anything for long.

Close behind: Slipstream (Gun + Lance, rank 1), Mad Minute (Gun + Mortar, rank 3), Creeping Frost (Gun + Cryo, rank
3) and Live Pools (Arc + Chem, rank 1). My four favourite pairs as whole machines are marked with a star in the
table.

## The 15 pairs

| # | Pair | Hybrid | In one line | Rank 1, the fusion |
|---|---|---|---|---|
| 1 | Gun + Arc | **Spark Repeater** | Every bullet is live: hits jump to the next enemy and feed the lightning. | Live Rounds |
| 2 | Gun + Cryo | **Rimefire** | Ice in the belt: the gun freezes what it shoots, breaks it, and the frost spreads. | Ice Rounds |
| 3 | Gun + Chem | **Fever Gun** | Dosed rounds: every bullet adds poison, kills spill it, a sick swarm speeds the gun. | Dosed Rounds |
| 4 | Gun + Mortar | **Drumfire** ★ | A gun that fires shells and shells that fire bullets: one long roll of explosions. | Grenade Belt |
| 5 | Gun + Lance | **Enfilade** | The lance draws a line and the gun pours down it; the gun's crits reload the lance. | Slipstream |
| 6 | Arc + Cryo | **Aurora** | Cold lightning: bolts chill what they strike, and the cold field carries the bolt on. | Rime Charge |
| 7 | Arc + Chem | **Acid Storm** ★ | Live pools: lightning runs through its poison, boils it into clouds, the clouds strike. | Live Pools |
| 8 | Arc + Mortar | **Rolling Thunder** | Thunder shells: blasts throw lightning, lightning calls shells, shells plant storms. | Thunder Shells |
| 9 | Arc + Lance | **Storm Rail** ★ | A live rail: the beam throws arcs off everything it pierces, then bends and flies on. | Live Rail |
| 10 | Cryo + Chem | **Antifreeze** | Cold pools: the poison slows, the cold pumps the poison, the pools freeze over. | Slush |
| 11 | Cryo + Mortar | **Avalanche** ★ | Shells that burst cold: blasts slow the swarm, frost shells freeze it, then break it. | Frost Shells |
| 12 | Cryo + Lance | **Cold Front** | A cold slug: the shot freezes its target, frosts the line, and leaves a gate of ice. | Cold Bore |
| 13 | Chem + Mortar | **Blight Battery** | Dirty shells: every blast poisons, pools go off under shellfire, the dead burst. | Dirty Shells |
| 14 | Chem + Lance | **Lancet** | A poisoned lance: the shot infects its whole line and plants a pool at the far end. | Venom Slug |
| 15 | Mortar + Lance | **Bracket** | The lance ranges, the mortar follows: shots burst, shells fall along the line. | Ranging Shot |

## How to read the catalogue

**How a pair is built.** A machine that runs two masteries can buy that pair's three nodes. Rank 1 (grade column
II, 2 points) is THE fusion: the moment the two weapons become one idea, felt from the first shot. Rank 2 (column
IV, 3 points) changes how the pair plays: a loop, a pay-off, a second way the two feed each other. Rank 3 (column
VI, 4 points) is the showpiece: the reason to name a machine after the pair. Each needs both lanes at its grade and
the rank below it. None needs a tier: all 45 work with the two bare weapons, and all get better when the weapons
get their tiers.

**Words.** "Its gun", "its Arc" and so on mean the weapons on the same machine. Slowed, Frozen, Poisoned, Burning,
Charged, Exposed and Cracked are the game's shared statuses with their shared limits. A "side hit" is extra damage
that carries no abilities and can never set off another side hit.

---

## The catalogue

### 1. Gun + Arc: Spark Repeater

*Every bullet is live: hits jump to the next enemy and feed the lightning.*

A stream of bullets with a violet thread running off every impact, so one target is never just one target; every
few seconds the stored charge leaves as one thick bolt. It is fun because the fastest weapon and the widest one
stop taking turns: the gun aims the lightning.

**Rank 1: Live Rounds** (column II, 2 points, `syn:shooter+storm:1`)

> Its gun's hits jump: each bullet arcs to the nearest enemy for 40%. Both are Charged.

Every bullet that hits throws a small arc to the nearest other enemy within the Arc's jump range (1.6 tiles) for
40% of the bullet's damage. The enemy hit and the enemy the arc reaches are both Charged for 2 seconds, so the
Arc's own lightning finds them from 1.5 times as far. The arc is a side hit: it cannot crit and does not jump
again. Limit: 24 arcs a second.

**Rank 2: Charge Feed** (column IV, 3 points, `syn:shooter+storm:2`)

> Each gun hit on a Charged enemy adds 4% to its next lightning strike, up to +120%.

The machine stores charge. Every gun hit on a Charged enemy adds 4% to the next lightning strike, up to +120%. A
fast gun fills the store between two strikes; the strike empties it.

**Rank 3: Dynamo Barrel** (column VI, 4 points, `syn:shooter+storm:3`)

> Every 12th shot of its gun throws a free lightning chain from the enemy it hits.

The gun counts its shots. On every 12th shot the Arc throws a whole lightning chain from the enemy that shot hit,
for free, on top of its own strikes. A gun without tiers does that about every 2 seconds; a fast gun twice a second
at most.

**In a fight.** Put it at a bend where enemies bunch. The gun's stream sits on one enemy and thin arcs flick off it
to the neighbours; the Arc's bolts reach unusually far, because everything near the stream is Charged. A thick bolt
means the store was full. With rank 3 a chain leaves the gun's target every few seconds, wherever the gun is
aiming, also beyond the Arc's own range.

**Against the first design.** **Rank 1 changed.** The first design's Live Rounds only set Charged (a status the Arc
likes). You described this fusion as "hits jump to other enemies", so the gun's hits now jump. The Charged part is
kept, so the work already done on it stays. Ranks 2 and 3 are untouched.

**More ideas for this pair (not built):**

- **Capacitor Belt:** after each lightning strike, the next 6 bullets each carry a full lightning jump.
- **Rod Round:** a critical hit of the gun makes its target a lightning rod: the next strike starts there and loses
  no jump.
- **Tracer Arc:** the lightning always starts on the gun's main target and hits it 50% harder.
- **Overcrank:** the gun fires 30% faster while the Arc recharges; every strike resets it.
- **Split Feed:** when lightning kills its target, the jumps it had left are fired by the gun as free shots.
- **Welded Barrels:** lightning can crit, with the gun's crit chance.

### 2. Gun + Cryo: Rimefire

*Ice in the belt: the gun freezes what it shoots, breaks it, and the frost spreads.*

Every few rounds a white tracer turns its target into a statue in a puff of frost, the gun chews through the statue
at double strength, and the freeze creeps outward to whatever stood next to it. It is fun because the gun finally
gets to stop something: pick a target, freeze it, break it, and watch the ice walk through the pack.

**Rank 1: Ice Rounds** (column II, 2 points, `syn:shooter+snare:1`)

> Every 6th shot of its gun is an ice round: it Freezes its target and chills around it.

The gun counts its shots. Every 6th shot is an ice round: the enemy it hits is Frozen for 1.5 seconds and every
enemy within 0.8 tiles of it is Slowed by the Cryo's slow. A gun without tiers fires one about every 1.3 seconds.
If one shot hits several enemies, the ice round freezes each of them. Bosses are never frozen; they are slowed.

**Rank 2: Glass Targets** (column IV, 3 points, `syn:shooter+snare:2`)

> Its gun hits Frozen enemies twice as hard; killing one loads an ice round at once.

The gun deals double damage to Frozen enemies and 30% more to Slowed ones. When it kills a Frozen enemy, its very
next shot is an ice round (once a second at most). In a crowd of small enemies it freezes, kills, freezes, kills.

**Rank 3: Creeping Frost** (column VI, 4 points, `syn:shooter+snare:3`)

> Its gun's hits on a Frozen enemy pass the freeze on to the nearest enemy that is not.

While the gun is hitting a Frozen enemy, each hit freezes the nearest unfrozen enemy within 1.2 tiles, up to 6 a
second. The ice walks outward from the gun's target through the pack.

**In a fight.** It wants a target that lasts: set it to Strong and stand it inside a bend, so the cold field covers
the lane. A white tracer every few rounds, a statue, and the stream hitting the statue for double. With rank 3 a
patch of ice grows round it while the gun keeps hammering. It is a holder: it buys time for every machine near it.
Triple Shot makes each ice round freeze three enemies; Barrage makes every 24th shot freeze everything in range.

**More ideas for this pair (not built):**

- **Sleet:** every cold pulse rakes its field: each enemy in it takes 60% of a gun hit.
- **Stopping Power:** every hit on the gun's main target slows it 4 points more, up to the 85% cap.
- **Cold Barrels:** each cold pulse cools the gun: its next 2 shots cost no time.
- **Icicles:** bullets pass through Slowed enemies and hit the next enemy behind them.
- **Snow Blind:** an enemy that thaws is Exposed +25% for 2 s.
- **Hard Frost:** with a boss in range ice rounds come every 3rd shot, and the boss takes the Cryo's full slow.

### 3. Gun + Chem: Fever Gun

*Dosed rounds: every bullet adds poison, kills spill it, a sick swarm speeds the gun.*

Green tracers stitch the swarm and every enemy they touch walks on dripping; where one drops, a puddle spreads, and
the more of the crowd is sick, the faster the barrels spin. It is fun because the gun stops caring whether its
target dies now: everything it has touched is already dying, and it only gets faster.

**Rank 1: Dosed Rounds** (column II, 2 points, `syn:shooter+plague:1`)

> Its gun fires dosed rounds: each hit adds 20% of its Chem's poison, up to full strength.

Every bullet that hits adds a dose: 20% of the poison the Chem's pools deal, up to full strength after 5 hits on
the same enemy. The poison lasts 3 seconds after the last hit. It is the Chem's own poison, so whatever the Chem's
abilities do to poisoned enemies (no armour, growing poison, shrinking health) now happens to everything the gun
touches, at the gun's range.

**Rank 2: Spill** (column IV, 3 points, `syn:shooter+plague:2`)

> Poisoned enemies its gun kills spill: a small pool of its Chem is left where they fell.

When the gun kills a Poisoned enemy, a small pool is left where it died: 60% of a normal pool's radius, 2 seconds,
full poison. Up to 2 a second, 5 at a time.

**Rank 3: Feeding Frenzy** (column VI, 4 points, `syn:shooter+plague:3`)

> Its gun fires 3% faster for every Poisoned enemy in its range, up to 90% faster.

The gun fires 3% faster for every Poisoned enemy inside its range, up to 90% faster at 30 enemies. A Poisoned boss
counts as 10. More shots are more doses, so it spins itself up.

**In a fight.** Give the gun many targets (Double and Triple Shot) or a long reach (Long Barrel) and it paints a
whole stretch green. The Chem's pools mark the entrance of its range; behind them every enemy the gun has touched
is still dripping. Where the swarm thins out you see the puddles of its kills, and in a thick wave the barrels
blur. It is the pair for the Chem's Corrosion path: the gun carries Acid Bath to every enemy it can see.

**More ideas for this pair (not built):**

- **Overflow:** once an enemy's dose is full, every further hit squirts full poison onto 2 enemies next to it.
- **Gas Round:** every 10th shot bursts into a toxic cloud that follows its target for 4 s.
- **Pressure Feed:** every 20th shot, the Chem throws a pool at whatever the gun is shooting, however far.
- **Corrosive Tips:** bullets ignore the armour of Poisoned enemies and crit them 20% more often.
- **Bad Batch:** a critical hit on a Poisoned enemy makes it take 1 s of its poison at once.
- **Stirring Fire:** every hit on an enemy standing in a pool makes that pool last 0.2 s longer.

### 4. Gun + Mortar: Drumfire ★

*A gun that fires shells and shells that fire bullets: one long roll of explosions.*

Every fifth round out of the gun is a grenade, so its stream walks a line of small blasts through the swarm, and
every shell the mortar drops bursts into a spray of the gun's own bullets. It is fun because it is the loudest
machine on the board: nothing it fires is only a bullet or only a shell, and every twelve seconds it stops
pretending and everything is a grenade.

**Rank 1: Grenade Belt** (column II, 2 points, `syn:shooter+bombard:1`)

> Every 5th shot of its gun is a grenade: a small shell of its Mortar bursts on the target.

The gun counts its shots. Every 5th shot also lands a grenade on its target: a small shell of the Mortar, with 60%
of a shell's damage and 60% of its blast radius, carrying the Mortar's on-hit abilities (fire, cracked armour, the
shove). A gun without tiers throws about one a second, a little more often than the Mortar itself fires; a fast gun
up to 4 a second.

**Rank 2: Canister Shells** (column IV, 3 points, `syn:shooter+bombard:2`)

> Its shells are packed with bullets: every enemy in a blast also takes a hit of its gun.

Every enemy caught in one of the Mortar's blasts (grenades included) also takes a hit of the gun at 60% damage, up
to 12 enemies per blast. These are real gun hits: they can crit and carry the gun's on-hit abilities, so Shred
cracks a whole blast's worth of armour at once.

**Rank 3: Mad Minute** (column VI, 4 points, `syn:shooter+bombard:3`)

> Every 12 s, for 3 s: each shot of its gun is a grenade and its Mortar fires twice as fast.

Every 12 seconds, for 3 seconds, every shot of the gun is a grenade (up to 10 a second) and the Mortar fires twice
as fast.

**In a fight.** The gun's stream is dotted with small explosions, and every mortar shell goes off twice: the blast,
then a rattle of tracers into everything it hit. It is strongest where the swarm is thickest: a bend, or the mouth
of the lane. Every 12 seconds the stretch in front of it disappears in grenades for 3 seconds. The gun's fire-rate
tiers (Spray, Wind-Up) are worth double here: they are more grenades.

**More ideas for this pair (not built):**

- **Airburst:** shells burst above the swarm: the blast is 30% wider and its canister hits always crit.
- **Walking Fire:** the mortar aims where the gun is shooting, and a shell that lands on the gun's target hits it
  for double.
- **Beehive:** every 4th shell fires one gun shot at every enemy within 2 tiles of where it lands.
- **Hot Brass:** every enemy a grenade kills makes the next grenade come one shot sooner.
- **Shell Shock:** enemies hit by a blast are dazed for 1 s: the gun crits them 30% more often.
- **Drum Magazine:** the mortar borrows half of the gun's fire-rate bonuses.

### 5. Gun + Lance: Enfilade

*The lance draws a line and the gun pours down it; the gun's crits reload the lance.*

A beam cracks across the lane and for a second the gun's tracers follow it, every round going through everything on
that line; then the lance fires again, sooner than it should, and now and then it does not stop firing at all. It
is fun because it makes a firing lane: put it at the end of a straight and the whole straight is inside one stream.

**Rank 1: Slipstream** (column II, 2 points, `syn:shooter+marksman:1`)

> For 1 s after its lance fires, the gun's shots also fly down the beam, through everything.

Each lance shot opens a slipstream along its beam for 1 second. While it is open, every shot of the gun also sends
a round down the beam that hits every enemy on that line for 60% of a gun hit. The gun keeps shooting its own
target too. For a gun without tiers that is 4 or 5 rounds through the whole line after every lance shot.

**Rank 2: Hot Reload** (column IV, 3 points, `syn:shooter+marksman:2`)

> Every critical hit of its gun cuts 0.2 s off its lance's reload: up to twice as fast.

Every critical hit of the gun takes 0.2 seconds off the lance's reload. Up to 5 crits a second count, which is the
lance firing twice as fast. Slipstream rounds crit too, so a full line reloads the lance by itself.

**Rank 3: Belt-Fed Lance** (column VI, 4 points, `syn:shooter+marksman:3`)

> Every 5th lance shot goes full auto: 1 s of lance shots at the gun's fire rate, 40% each.

After every 5th lance shot the lance goes on firing for 1 second at the gun's fire rate (6 shots for a gun without
tiers, 12 at most), each shot at 40% damage and along a freshly aimed line.

**In a fight.** It belongs at the end of a long straight, aimed down it. Crack: the beam. Then a second of tracers
running the same line, through everything on it. With crit on the gun the lance fires again almost at once, and
every fifth shot it does not stop: a second of beams chasing the swarm. Line Up on the lance and crit on the gun
are what it wants most.

**More ideas for this pair (not built):**

- **Needle Belt:** every 4th shot of the gun is a needle: 40% of a lance shot through everything on its line.
- **Long Sight:** the gun shoots as far as the lance can aim.
- **Pinned Target:** the lance aims at the gun's main target and hits it 10% harder for every bullet it took since
  the last lance shot.
- **Open Lane:** every kill inside the slipstream holds it open 0.2 s longer, up to 3 s.
- **Finishing Burst:** enemies the lance leaves under 15% health are finished by the gun at once (never bosses).
- **Through and Through:** slipstream rounds that reach the end of the line fly back along it at half damage.

### 6. Arc + Cryo: Aurora

*Cold lightning: bolts chill what they strike, and the cold field carries the bolt on.*

Blue-white bolts leave a trail of enemies crawling under frost, the first one struck stands frozen, and inside the
cold field one strike runs from enemy to enemy until the whole bend lights up. It is fun because each weapon makes
the other's targets: the cold feeds the chain and the chain spreads the cold.

**Rank 1: Rime Charge** (column II, 2 points, `syn:storm+snare:1`)

> Its lightning is cold: enemies it strikes are Slowed. Its cold pulses Charge enemies.

Everything the lightning strikes, jumps included, is Slowed by the Cryo's slow for 1.6 seconds, however far from
the machine it stands. And every enemy the cold pulses slow is Charged for 2 seconds, so lightning reaches it from
1.5 times as far.

**Rank 2: Cold Snap** (column IV, 3 points, `syn:storm+snare:2`)

> Its lightning freezes the first enemy it strikes if that enemy is Slowed.

If the first enemy of a strike is already Slowed, it is Frozen for 1.5 seconds. With rank 1 that works anywhere:
one strike chills a target, the next one freezes it.

**Rank 3: Superconductor** (column VI, 4 points, `syn:storm+snare:3`)

> Lightning jumps to Slowed enemies for free: one bolt runs through the whole cold field.

A jump that lands on a Slowed or Frozen enemy is free: it uses up none of the Arc's jumps and loses no damage. One
strike can run through up to 24 enemies this way.

**In a fight.** Put it inside a bend, so the cold field covers the lane. A bolt goes out and everything it touched
is frosted and crawling; the next bolt runs through those same enemies without spending a jump and frosts new ones
at its tips. The first enemy of each strike stands frozen. After a few strikes the whole bend is one conductor and
a single bolt lights all of it.

**Against the first design.** **Rank 1 changed.** The first design's Rime Charge only had the cold pulses set
Charged. That part is kept. Added: the lightning itself now chills what it strikes. That is the fusion in your
sense (the Arc's hits carry the Cryo's effect), and it lets the two later ranks work beyond the 1.8 tiles of the
cold field. Ranks 2 and 3 are untouched.

**More ideas for this pair (not built):**

- **Thundersnow:** every 4th cold pulse crackles: everything it touches takes 30% of a lightning strike.
- **Ice Rod:** a Frozen enemy struck by lightning forks the bolt: three jumps leave it instead of one.
- **Black Frost:** lightning that kills a Frozen enemy bursts it into shards that hit and Slow its neighbours.
- **Cold Circuit:** every Frozen enemy in range gives its lightning one more jump, up to 4.
- **Ground Frost:** the first enemy of every strike leaves a small patch of the cold field for 3 s.
- **Polar Arc:** bosses cannot freeze, so lightning on a Slowed boss strikes it a second time at 60%.

### 7. Arc + Chem: Acid Storm ★

*Live pools: lightning runs through its poison, boils it into clouds, the clouds strike.*

A bolt touches one enemy in a pool and the whole pool flashes; the pool boils up into a wide green cloud, and the
cloud starts throwing lightning of its own. It is fun because its ground fights back: every pool is a trap wired to
the Arc, and with carriers the storm clouds walk down the lane inside the swarm.

**Rank 1: Live Pools** (column II, 2 points, `syn:storm+plague:1`)

> Its pools conduct: lightning that strikes one enemy in a pool strikes everyone in it.

Enemies standing in one of the Chem's pools or clouds are Charged, so lightning is drawn to them. When a bolt hits
one of them, everyone else in that pool takes 50% of that hit too (once per pool per strike).

**Rank 2: Boil-Off** (column IV, 3 points, `syn:storm+plague:2`)

> Lightning that strikes a pool boils it into a cloud: 60% wider, lasting 3 s more.

The first time lightning strikes into a pool, the pool boils off into a cloud: 60% wider, and it lasts at least 3
more seconds. The cloud keeps the poison and still conducts.

**Rank 3: Storm Cells** (column VI, 4 points, `syn:storm+plague:3`)

> Its pools and clouds throw lightning of their own: each strikes once a second at 60%.

Every pool and cloud throws lightning of its own: once a second it strikes the healthiest enemy inside it for 60%
of a lightning strike, and that strike jumps once. The clouds of carriers and Miasma count. Up to 8 strikes a
second.

**In a fight.** Pools land at the edge of its range. The first bolt that touches one lights the whole pool, and it
swells into a cloud; from then on the cloud flickers by itself. The best version owns the Chem's Carrier path: then
the storm clouds ride on enemies and walk down the lane in the middle of the swarm, each one striking once a
second.

**More ideas for this pair (not built):**

- **Fuse Wire:** a Poisoned enemy killed by lightning passes the bolt on: one free jump at full damage from where
  it died.
- **Galvanic Etch:** lightning strips 40% of the armour of Poisoned enemies for 3 s.
- **Vapour Trail:** every lightning jump leaves a thin strip of poison under its path for 2 s.
- **Sour Rain:** every 8 s a bolt from the sky hits the fullest pool and bursts 2 s of its poison at once.
- **Grounded:** lightning deals 5% more for every Poisoned enemy in range, up to double.
- **Ion Bloom:** every enemy that dies inside a live pool makes that pool 5% wider.

### 8. Arc + Mortar: Rolling Thunder

*Thunder shells: blasts throw lightning, lightning calls shells, shells plant storms.*

A shell lands and violet arcs leap out of the blast to everything around it; the Arc strikes and a breath later a
shell follows the flash; every fourth shell stays where it fell as a small storm. It is fun because of the rhythm:
flash, boom, flash, and the swarm is never out of one or the other.

**Rank 1: Thunder Shells** (column II, 2 points, `syn:storm+bombard:1`)

> Its shells burst with lightning: arcs leap from each blast to enemies outside it.

Everything a shell's blast hits is Charged for 2 seconds. And each blast throws arcs to the nearest enemies OUTSIDE
it: one arc for every jump the Arc has (2 at grade II, 7 at grade VI, 8 at most), each for 50% of a lightning
strike.

**Rank 2: Afterclap** (column IV, 3 points, `syn:storm+bombard:2`)

> After each lightning strike, a small shell of its Mortar lands on the enemy struck first.

Half a second after every lightning strike a small shell lands on the first enemy struck: 60% of a shell's damage,
the full blast radius. At most one every 1.5 seconds. That shell's blast throws arcs like any other.

**Rank 3: Storm Seed** (column VI, 4 points, `syn:storm+bombard:3`)

> Every 4th shell plants a storm where it lands: 3 s of lightning, 4 strikes a second.

Every 4th shell leaves a storm where it lands for 3 seconds: a knot of arcs on the ground that strikes the nearest
enemy 4 times a second for 60% of a lightning strike, each strike jumping once. Two storms at a time at most.

**In a fight.** A shell lands, and the blast grows violet fingers that reach the enemies the blast missed. The Arc
strikes, and half a second later a shell drops on the flash. Every fourth shell stays where it fell, crackling for
three seconds. From far away it reads as flash, boom, flash, boom. It is the widest of the area pairs: the shell
takes the middle of a knot and the lightning takes its edges.

**More ideas for this pair (not built):**

- **Charged Shell:** every lightning jump adds 8% to the next shell's damage, up to +80%.
- **Sky Battery:** every 6th shell is thrown into the clouds and comes back as a bolt on the biggest crowd on the
  board.
- **Flash Bang:** enemies hit by a blast and a bolt within one second are Exposed +20% for 2 s.
- **Grounding Stake:** every shell leaves a stake for 4 s; lightning that strikes near it also strikes everything
  on the crater.
- **Arc Fuse:** a shell that lands on a Charged enemy has a 40% wider blast.
- **Thunder Run:** every 5th strike of the Arc walks small blasts along its chain, one on each enemy it struck.

### 9. Arc + Lance: Storm Rail ★

*A live rail: the beam throws arcs off everything it pierces, then bends and flies on.*

The lance's beam goes through the line with lightning whiskering off every enemy on it, and at the end it does not
stop: it turns toward the next enemy and flies on, a straight-edged lightning bolt across the board. It is fun
because it draws the biggest shape in the game, and the Arc follows it out to wherever the lance has just been.

**Rank 1: Live Rail** (column II, 2 points, `syn:storm+marksman:1`)

> Its lance shot is live: every enemy it pierces throws an arc to an enemy off the line.

Each of the first 8 enemies the lance shot goes through throws an arc to the nearest enemy that is NOT on the line,
for 40% of a lightning strike. Everything the shot or an arc touches is Charged for 3 seconds.

**Rank 2: Far Strike** (column IV, 3 points, `syn:storm+marksman:2`)

> Its lightning can start on any enemy its lance hit in the last 3 s, however far away.

The lance remembers the first 6 enemies of its last shot for 3 seconds. The Arc may start a strike on any of them,
however far away, as if they stood in its range. With the lance's 5 tiles that more than doubles the Arc's reach.

**Rank 3: Crooked Lance** (column VI, 4 points, `syn:storm+marksman:3`)

> Its lance shot bends like lightning: at the end of its line it turns and flies on.

At the last enemy it hits, the beam turns toward the nearest enemy it has not hit and flies on for 3 more tiles at
80% damage, still piercing, still throwing arcs. It turns once for every 3 jumps the Arc has: twice at grade VI,
three times with Thunderclap.

**In a fight.** The beam goes down the line with a whisker of lightning off every enemy on it. At its end it kinks
and runs on through the next group, then kinks again: a straight-edged bolt drawn across the board. A moment later
the Arc's own chain starts out there, on whatever the lance just hit. Stand it far back with a long view; it does
not need the lane to be straight any more.

**More ideas for this pair (not built):**

- **Thunder Tip:** where the beam ends, a full lightning chain leaps on from the last enemy it hit.
- **Bolt Lance:** every 4th strike of the Arc is fired as a straight bolt through everything, out to the lance's
  range.
- **Tripwire:** the beam stays on the lane as a live wire for 2 s and shocks whatever crosses it.
- **Strung Wire:** enemies pierced by one shot are wired together for 2 s: lightning that strikes one strikes them
  all at 50%.
- **Induction Rail:** each lance shot makes the next 2 strikes of the Arc jump twice more, at full damage.
- **Arc Flash:** every enemy the lance kills starts a free lightning chain where it died, up to 4 a shot.

### 10. Cryo + Chem: Antifreeze

*Cold pools: the poison slows, the cold pumps the poison, the pools freeze over.*

Every pool is a patch of the cold field, so the swarm wades through green slush at a crawl; each cold pulse
squeezes another dose out of the poison, and every few seconds the pools flash white and everything in them stands
still. It is fun because it turns the lane itself into the weapon: nothing walks over this machine's ground at its
own speed.

**Rank 1: Slush** (column II, 2 points, `syn:snare+plague:1`)

> Its pools are cold: enemies in them are Slowed as if they stood in its cold field.

Enemies standing in one of the Chem's pools are Slowed exactly as if they stood in the Cryo's cold field. In its
clouds (carriers, Miasma) by half as much.

**Rank 2: Shock Dose** (column IV, 3 points, `syn:snare+plague:2`)

> Each cold pulse makes Poisoned enemies in it take 1 s of their poison at once.

Every cold pulse squeezes the poison: each Poisoned enemy the pulse touches takes 1 second of its poison at once
(at most twice a second per enemy). The poison stays on.

**Rank 3: Black Ice** (column VI, 4 points, `syn:snare+plague:3`)

> Every 6 s its pools flash-freeze everything standing in them.

Every 6 seconds every pool and cloud flash-freezes everything standing in it for 1.5 seconds. Bosses are not
frozen; they take the Cryo's full slow instead.

**In a fight.** The pools land where the swarm enters its range, so the swarm slows before it even reaches the cold
field. Inside the field each pulse makes the poisoned enemies flash green and lose a slice of health. Every six
seconds the pools turn white and everything in them stops. It is the best pair for holding one stretch of lane: put
it at the entrance or at the tightest bend and widen the pools (Deluge, Corpse Bloom).

**Against the first design.** **One number changed.** Slush was already a fusion in your sense (the pools do what
the cold field does). At half the Cryo's slow it was hard to feel, because most pools lie inside the field anyway.
Pools now carry the full slow; clouds stay at half. Ranks 2 and 3 are untouched.

**More ideas for this pair (not built):**

- **Cold Burn:** enemies that leave a pool keep its slow for as long as they stay Poisoned.
- **Brine:** every pool a cold pulse touches lasts 1 s longer, up to twice its life.
- **Thaw Shock:** an enemy that thaws while Poisoned takes 2 s of its poison at once.
- **Sleet Mist:** every cold pulse leaves the cold field hanging as a toxic mist for 2 s at 40% of the poison.
- **Hard Winter:** Poisoned enemies that die inside the cold field leave a small frozen puddle that poisons and
  slows.
- **Cold Rot:** while an enemy is Frozen its poison deals double.

### 11. Cryo + Mortar: Avalanche ★

*Shells that burst cold: blasts slow the swarm, frost shells freeze it, then break it.*

White shells arc out, and where each one lands a knot of the swarm is left crawling or frozen solid; the next shell
lands on statues and they burst into ice. It is fun because the cold stops being a ring round the machine: you
throw it wherever the mortar reaches, and frozen things break.

**Rank 1: Frost Shells** (column II, 2 points, `syn:snare+bombard:1`)

> Its shells burst cold: blasts Slow what they hit, and every 3rd shell Freezes it.

Every blast Slows what it hits by the Cryo's slow for 1.6 seconds. Every 3rd shell is a frost shell: its blast
Freezes everything in it for 1.5 seconds before the damage lands. A Mortar without tiers fires one every 3.75
seconds. Bosses are not frozen; a frost shell gives them the Cryo's full slow.

**Rank 2: Icebreaker** (column IV, 3 points, `syn:snare+bombard:2`)

> Its blasts hit Slowed enemies 40% harder and Frozen ones twice as hard.

Blasts deal 40% more to Slowed enemies and double to Frozen ones. A frost shell's own blast already counts: it
freezes and breaks in the same landing.

**Rank 3: Icefall** (column VI, 4 points, `syn:snare+bombard:3`)

> Frozen enemies its shells hit burst into ice: each one is a small blast of its own.

Every Frozen enemy a shell hits bursts into ice: every other enemy within 0.7 tiles of it takes 50% of the shell's
damage. Up to 6 bursts per shell. In a tight knot every enemy is hit by the shell and by its neighbours' ice.

**In a fight.** This is your example, built as you described it: the blast damages and freezes in an area. Two
shells leave the swarm crawling; the third lands white and a whole knot stands still, already cracked by the double
damage. With rank 3 that knot goes off like a string of charges. It is at its best with a wide blast (Heavy
Payload, Artillery) and with anything that packs enemies together. It also makes the Cryo useful far from the
machine: the cold lands wherever the Mortar can reach.

**More ideas for this pair (not built):**

- **Field Shell:** the Cryo pulses once where each shell lands, with every pulse ability it owns.
- **Cold Crater:** every frost shell leaves a patch of the cold field where it landed for 4 s.
- **Glacier Shell:** every 6th shell has a double blast, freezes all in it and stays as a cold field for 5 s.
- **Snowplough:** frost shells shove what they freeze back up the lane, so the knot thaws farther from the gate.
- **Snowball:** every enemy its shells freeze adds 5% to the next shell, up to double.
- **Hailstones:** bomblets freeze too, but only the first enemy each one touches.
- **Whiteout Drill:** while 5 or more enemies stand in its cold field, the mortar fires 30% faster.

### 12. Cryo + Lance: Cold Front

*A cold slug: the shot freezes its target, frosts the line, and leaves a gate of ice.*

The lance picks the biggest thing on the lane and stops it dead from five tiles away, everything behind it on the
line left crawling; the beam stays on the road as a white stripe, and every fourth shot the stripe becomes a gate
that freezes whatever walks into it. It is fun because it reaches: this is the cold as a sniper, drawing lines
across the lane that the swarm has to cross.

**Rank 1: Cold Bore** (column II, 2 points, `syn:snare+marksman:1`)

> Its lance fires a cold slug: it Freezes the first enemy it hits and Slows the rest.

Every lance shot Freezes the first enemy it hits for 1.5 seconds and Slows everything else on its line by the
Cryo's slow for 2 seconds, at any distance. Bosses are never frozen.

**Rank 2: Frost Line** (column IV, 3 points, `syn:snare+marksman:2`)

> Its shots leave a frost line on the lane for 3 s: enemies crossing it are Slowed.

Where the beam crossed the lane it stays for 3 seconds as a frost line: enemies on it are Slowed by the Cryo's slow
(and for 1 second after) and take the Cryo's pulse damage. Up to 3 lines at a time.

**Rank 3: Frost Gate** (column VI, 4 points, `syn:snare+marksman:3`)

> Every 4th lance shot leaves a gate of ice: for 3 s it Freezes each enemy that reaches it.

Every 4th shot leaves a frost gate instead: for 3 seconds every enemy that reaches that line is Frozen where it
stands for 1.5 seconds. One gate at a time. Bosses get the Cryo's full slow on it.

**In a fight.** Set the lance to Strong: the biggest enemy on the lane stops dead five tiles from the machine, and
the column behind it slows. White stripes lie across the road wherever the beam crossed it. Every fourth shot one
of them turns solid, and for three seconds the swarm piles up frozen in a row along it. Place it so the beam
crosses the lane more than once (across a U-bend): every crossing is another stretch of line.

**More ideas for this pair (not built):**

- **Cold Trail:** a slug that kills its frozen target carries the freeze to the next enemy on the line.
- **Deep Bore:** the lance takes 8% of a Frozen enemy's health (at most 3x its hit) and thaws it.
- **Ice Lens:** a shot aimed at a Slowed enemy is 50% wider.
- **Winter Sights:** the lance aims at the fastest enemy in range, and its slow lasts three times as long on it.
- **Glacier Slug:** every 5th shot Freezes everything it pierces inside its cold field.
- **Pressure Ridge:** enemies frozen on a frost line take ten cold pulses of damage at once when they thaw.

### 13. Chem + Mortar: Blight Battery

*Dirty shells: every blast poisons, pools go off under shellfire, the dead burst.*

Green-trailed shells land in its own pools and the pools go up in a flash of poison and fire; what dies there
bursts and poisons the next rank. It is fun because the ground it has soaked is primed: every shell into a pool is
a second, bigger explosion.

**Rank 1: Dirty Shells** (column II, 2 points, `syn:plague+bombard:1`)

> Its shells splash chem: enemies they hit are Poisoned at 30% strength for 3 s.

Every enemy hit by a blast is Poisoned at 30% of the Chem's strength for 3 seconds. Its pools overwrite that with
the full poison.

**Rank 2: Flashpoint** (column IV, 3 points, `syn:plague+bombard:2`)

> A shell landing in one of its pools sets it off: 2 s of poison at once, then fire.

A shell that lands in one of the Chem's pools sets it off: everyone in the pool takes 2 seconds of the poison at
once and burns for 2 seconds. The pool stays. Once per pool every 1.5 seconds.

**Rank 3: Toxic Cascade** (column VI, 4 points, `syn:plague+bombard:3`)

> Poisoned enemies killed by its shells burst, hurting and poisoning all around them.

A Poisoned enemy killed by a shell bursts: everyone within 1 tile takes 10% of its max health and the Chem's full
poison for 4 seconds. Enemies killed by a burst burst too, up to 12 per shell.

**In a fight.** Pools first, shells second. The Chem soaks a stretch of lane and the Mortar aims into it: every
shell into a pool is a green flash and then fire. When the swarm is weak enough, one shell starts a chain of bursts
that runs through the whole pool. Set both weapons to Thickest and put it where the lane is slow.

**Against the first design.** **Nothing changed.** Dirty Shells is your pattern exactly (the blast poisons in an
area), Flashpoint is a set-up and a pay-off, Toxic Cascade is a chain reaction. I would only tune numbers: 30% for
3 seconds is modest.

**More ideas for this pair (not built):**

- **Slop Shell:** every 4th shell carries a full pool and leaves it where it lands.
- **Splash Back:** a shell landing in a pool throws the pool outward: it is 30% wider from then on.
- **Crater Sump:** a pool that lands where a shell has just hit lasts twice as long.
- **Fume Trail:** shells leave a thin toxic cloud under their flight path for 2 s.
- **Deep Dose:** enemies standing in one of its pools take 50% more from its blasts.
- **Second Helping:** every enemy that bursts in a Toxic Cascade makes the next shell come 10% sooner.

### 14. Chem + Lance: Lancet

*A poisoned lance: the shot infects its whole line and plants a pool at the far end.*

One thin shot goes through the column and everything it touched turns green, with a pool spreading under the first
enemy it hit, five tiles from the machine; every third shot leaves a row of sick enemies walking on inside their
own clouds. It is fun because it poisons by appointment: the lance chooses who, however far away, and the Chem does
the rest.

**Rank 1: Venom Slug** (column II, 2 points, `syn:plague+marksman:1`)

> Everything its lance pierces is Poisoned at its Chem's full strength for 4 s.

Everything the lance shot goes through is Poisoned at the Chem's full strength for 4 seconds, at any distance. It
is the Chem's own poison, so its abilities ride on it.

**Rank 2: Vial Round** (column IV, 3 points, `syn:plague+marksman:2`)

> Its lance shot breaks a vial on the first enemy it hits: a pool of its Chem lands there.

Every lance shot also lands a pool of the Chem under the first enemy it hits, however far away. The Chem keeps
throwing its own pools as well.

**Rank 3: Outbreak Shot** (column VI, 4 points, `syn:plague+marksman:3`)

> Every 3rd lance shot infects: the first 4 enemies it pierces walk on as poison clouds.

Every 3rd lance shot infects the first 4 enemies it goes through: for 5 seconds each walks on inside a cloud of 1
tile that poisons everything it touches at full strength.

**In a fight.** One green line through the column every 2.5 seconds, with a pool opening under its first victim far
down the lane. Every third shot four enemies carry clouds onward into the ranks ahead of them. It poisons at five
tiles what the Chem alone reaches at 2.6, and with Long Watch anywhere on the map. Its natural tiers are the
lance's Catalyst (it sets the poison off) and the Chem's Corrosion path (the lance then hits bare armour).

**More ideas for this pair (not built):**

- **Acid Trail:** the beam leaves a strip of poison on the lane for 3 s at 1.5x strength.
- **Lethal Dose:** Poisoned enemies under 20% health die at once when the lance hits them (never bosses).
- **Festering Wound:** a Poisoned enemy takes 30% of the lance's hit again every second for 4 s.
- **Geyser:** a shot that passes through one of its pools makes it erupt: 3 s of poison at once to all in it.
- **Sickest First:** the lance aims along the line with the most Poisoned enemies and gains 10% for each one it
  pierces.
- **Drip Feed:** the Chem throws its pools as far as the lance can aim.

### 15. Mortar + Lance: Bracket

*The lance ranges, the mortar follows: shots burst, shells fall along the line.*

The lance cracks once and its shot bursts on the first thing it hits; a breath later shells land all along the line
it drew, from as far away as the lance can see. It is fun because the two slowest, heaviest weapons become one fire
plan: point the lance at something and the whole battery agrees.

**Rank 1: Ranging Shot** (column II, 2 points, `syn:bombard+marksman:1`)

> Its lance shots burst like shells. Enemies they hit take 25% more from its shells.

Every lance shot bursts on the first enemy it hits: a blast the size of the Mortar's, at 75% of a shell's damage,
with the Mortar's on-hit abilities. And every enemy the lance hits takes 25% more from the Mortar's blasts for 4
seconds.

**Rank 2: Fire Mission** (column IV, 3 points, `syn:bombard+marksman:2`)

> Its mortar can fire as far as its lance can aim.

The Mortar can fire as far as the Lance can aim: 5 tiles instead of 3.

**Rank 3: Line Barrage** (column VI, 4 points, `syn:bombard+marksman:3`)

> Every 3rd lance shot calls a shell onto each of the first 4 enemies it hit.

After every 3rd lance shot a shell lands on each of the first 4 enemies it hit, half a second later, at 75% damage.

**In a fight.** It sits far back. The lance's shot bursts on the first enemy of the column, and the Mortar, which
now reaches as far as the lance, drops its shells on enemies that are already marked. Every third shot a row of
four shells walks down the line the lance drew. It wants a long straight, and it is the only area pair that works
from five tiles away.

**Against the first design.** **Rank 1 changed.** The first design's Ranging Shot was a mark (+25% from shells): a
number, not a fusion. The mark is kept. Added: the lance shot itself now bursts like a shell on the first enemy it
hits, which is the Lance's hit carrying the Mortar's effect. Ranks 2 and 3 are untouched.

**More ideas for this pair (not built):**

- **Fire for Effect:** when the lance kills its target, the mortar fires 3 shells at that spot within one second.
- **Flat Shell:** every 4th shell is fired flat along the lance's last line and blasts at each of the first 3
  enemies on it.
- **Same Second:** every 10 s both hold fire for 1 s, then land a shot and a shell on the same enemy for triple
  damage.
- **Walking Line:** the mortar's shells land one after another along the lance's last line, 1 tile apart.
- **Quick Correction:** a shell that kills 3 or more enemies reloads the lance at once.
- **Bunker Round:** shells that land on an enemy the lance has just hit ignore its armour.

---

## What changed against the first design

The first design had 15 nodes for the five neighbouring pairs, and they are being built right now, so every change
costs work. All 15 ids are kept. Eleven nodes are unchanged to the letter. Four differ, all at rank 1, and in each
case the first design's part is still inside the node, so nothing built is thrown away:

| Node | First design | Now | Why |
|---|---|---|---|
| Live Rounds (Gun + Arc 1) | Gun hits set Charged | The same, and each hit throws an arc to the nearest other enemy for 40% | You named this fusion yourself: "hits jump to other enemies". Setting a status was a taste, not a fusion |
| Rime Charge (Arc + Cryo 1) | Cold pulses set Charged | The same, and lightning Slows everything it strikes by the Cryo's slow | The Arc's hits now carry the Cryo's effect, and ranks 2 and 3 work outside the cold field |
| Ranging Shot (Mortar + Lance 1) | Lance hits mark: +25% from shells | The same, and each lance shot bursts like a shell on the first enemy it hits | A +25% mark is a number. The burst is the Lance's hit carrying the Mortar's effect |
| Slush (Cryo + Chem 1) | Pools slow by half the Cryo's slow | Pools slow by the full value; clouds stay at half | Already a real fusion; at half strength it was hard to feel, because most pools lie inside the cold field. A number only |

Unchanged: Charge Feed, Dynamo Barrel, Cold Snap, Superconductor, Shock Dose, Black Ice, Dirty Shells, Flashpoint,
Toxic Cascade, Fire Mission, Line Barrage. Dirty Shells and Slush were already fusions in your sense. One
recommendation that I did NOT make in the data, because it is the first design's rule: Line Barrage should say what
Dynamo Barrel says (its shells deal the Mortar's normal damage, so Heavy Payload does not ride on them).

---

## The honest part

### 1. The strongest abuse of each pair, and what stops it

1. **Spark Repeater** (Gun + Arc). A Spray gun with Wind-Up and Triple Shot lands about 40 hits a second: 40 Live
   Rounds arcs, Static Charge arcs on top, a Charge Feed store that is always full for a Thunderclap strike, and a
   Dynamo chain every 12 shots.
   *What stops it:* Live Rounds stops at 24 arcs a second and its arcs are side hits: they do not arc again, do not
   fill the store and are not shots. Static Charge keeps its own 10 a second. The store stops at +120% and one
   strike spends it. Dynamo chains come twice a second at most and at the Arc's normal damage, so Thunderclap's x4
   never rides on a free chain.
2. **Rimefire** (Gun + Cryo). Barrage with ice rounds freezes up to 24 enemies at once; Creeping Frost freezes 6
   more a second; Glass Targets with Shatter is x4 on everything frozen.
   *What stops it:* Every freeze goes through the freeze gate: 1.5 seconds frozen, then 1.5 seconds in which that
   enemy cannot be frozen, never a boss, nothing at the live cap. So no enemy is frozen more than half the time,
   whatever the gun does. The kill reload is once a second, Creeping Frost 6 a second. The x4 needs the Cryo's
   Shatter tier and never applies to a boss.
3. **Fever Gun** (Gun + Chem). Dosed Rounds carry Acid Bath: everything the gun touches has no armour and takes 15%
   more from everyone, out to a Long Barrel's 4.3 tiles. Feeding Frenzy on top of Spray and Firestorm.
   *What stops it:* A dose never exceeds what standing in one of the Chem's pools gives. Acid Bath is a tier the
   machine has to buy, and Spray and Long Barrel pull the gun's range in opposite directions. The frenzy is +90% at
   most, counts only enemies inside the gun's own range, and sits inside the general cap on boosted fire rate
   (+200%). Spill pools are small, short and five at most.
4. **Drumfire** (Gun + Mortar). A gun at 14 shots a second throws grenades at the limit all the time, each with the
   Mortar's on-hit abilities, and each blast throws 12 gun hits with Shred and Firestorm. Heavy Payload would make
   every grenade 1.8 times stronger without its price, because the Mortar's slower fire does not slow the gun.
   *What stops it:* Grenades stop at 4 a second (10 in the Mad Minute), are tagged like bomblets (no bomblets of
   their own, no Carpet or Big One counters) and deal the Mortar's normal damage: Heavy Payload's x1.8 does not
   apply to them. Canister hits are not shots: they move no counter and no Wind-Up and throw no grenades, so
   nothing loops. Shoves stay inside each enemy's shared shove budget.
5. **Enfilade** (Gun + Lance). Crit items on the gun and a full line in the slipstream keep Hot Reload at its
   limit, so the lance always fires twice as fast and a full-auto burst comes every few seconds; with Starburst
   every burst shot is five bouncing lines.
   *What stops it:* Only 5 crits a second count, so the lance never fires more than twice as fast. Burst shots do
   not count toward the next burst, deal 40%, are 12 at most, and Heavy Slug's x2.2 does not apply to them. The
   slipstream follows the centre line only. One shot never makes more than 48 hits or 10 line segments.
6. **Aurora** (Arc + Cryo). With rank 1 the chain makes its own Slowed targets, so Superconductor is no longer tied
   to the cold field: a Thunderclap strike at x4 with no falloff through 24 enemies every 2.5 seconds.
   *What stops it:* 24 hits per strike (the first design's limit), and a jump is only free onto an enemy that is
   ALREADY Slowed when it lands, so the first strike into a fresh pack pays for every jump. Bosses take half the
   slow and are never frozen. Cold Snap freezes one enemy per strike, through the freeze gate.
7. **Acid Storm** (Arc + Chem). Pandemic gives six carriers whose clouds walk the whole lane; each is a Storm Cell
   and each shares every Arc hit with everyone inside it. Deluge pools that boil off cover a whole bend.
   *What stops it:* A pool shares a strike once per shot, inside the shot's 48 hits. Storm Cells stop at 8 strikes
   a second per machine, at 60% of the Arc's normal damage (no Thunderclap), and their strikes do not set off Live
   Pools. Carrier clouds and Miasma do not boil; a boiled pool is at most 2.5 tiles wide. The Chem's own limits on
   carriers (6 per Chem, 24 on the board) hold.
8. **Rolling Thunder** (Arc + Mortar). A Carpet (six full blasts) throws up to 48 arcs in one landing. An Arc
   Welder fires 3.6 strikes a second, each asking for a shell. Skyfall plants storms anywhere on the board.
   *What stops it:* 8 arcs per blast, none from bomblets, 48 hits per shot. Afterclap comes once every 1.5 seconds
   whatever the Arc's fire rate, and the arcs of its blast are not shots of the Arc, so they call no shell. Two
   storms at a time. Every arc and storm strike uses the Arc's normal damage and every extra shell the Mortar's
   normal damage, so Thunderclap and Heavy Payload do not ride along for free.
9. **Storm Rail** (Arc + Lance). Crooked Lance with Momentum: the bonus the shot builds on its first line (3% per
   hit, 30% per kill, up to +300%) carries through every turn. With Long Watch, Far Strike lets the Arc start
   chains anywhere on the map.
   *What stops it:* At most 3 turns of 3 tiles, each 20% weaker than the one before; every enemy is hit once per
   shot; 10 line segments and 48 hits per shot, as for every lance. Only the centre line of a Trident or Starburst
   bends. Far Strike only reaches enemies the lance hit in the last 3 seconds, 6 of them at most.
10. **Antifreeze** (Cryo + Chem). Slush with Deluge and Creeping Slick: lakes that carry the Cryo's full slow crawl
    up the lane, far outside the cold field. Shock Dose with Rapid Pulse and Build-up pumps a boss's x4 poison
    several times a second.
    *What stops it:* Slowed never stacks (the strongest counts), stops at 85%, bosses feel half of it, and it
    switches off at the live cap. Carrier clouds carry only half the slow. Shock Dose is limited to 2 doses a
    second per enemy. Black Ice goes through the freeze gate like every freeze.
11. **Avalanche** (Cryo + Mortar). A frost Carpet freezes six blasts' worth of lane at once; a frost Skyfall
    freezes the biggest crowd anywhere on the board. Icebreaker times Shatter times Exposed is about x6 on
    everything frozen, before Icefall's bursts.
    *What stops it:* The freeze gate: 1.5 seconds frozen, then 1.5 seconds immune, so two frost shells in a row
    cannot hold the same enemies; never bosses; nothing at the live cap. Only every 3rd shot is frost, and bomblets
    never freeze. Icefall is 6 bursts per shell at most, and its shards are side hits: they do not freeze, do not
    burst others and get no bonuses. The x6 needs tiers from both lanes and never applies to a boss.
12. **Cold Front** (Cryo + Lance). Long Watch puts frost gates anywhere on the map. A beam across a U-bend makes a
    gate at every crossing. Cold Bore on Strong targeting freezes the most dangerous enemy with every shot.
    *What stops it:* A gate lasts 3 seconds, which is one freeze plus its immunity, so no enemy is frozen twice by
    the same gate; one gate at a time; never bosses; nothing at the live cap. Cold Bore freezes one enemy per shot,
    and the freeze gate keeps any one enemy frozen at most half the time. Frost lines only slow, under the shared
    rules for Slowed.
13. **Blight Battery** (Chem + Mortar). Flashpoint with Build-up: 2 seconds of a x4 poison at once, every 1.5
    seconds per pool, and Incendiary sets the rest off again. A Carpet into a Deluge lake with Toxic Cascade.
    *What stops it:* Flashpoint is once per pool every 1.5 seconds and bomblets do not trigger it. Toxic Cascade is
    12 bursts per shell, each capped at 3 times the Mortar's own hit, through the death queue.
14. **Lancet** (Chem + Lance). The strongest in this catalogue. Venom Slug puts full poison on a whole line; with
    Build-up it grows to x4, and with Catalyst every following lance shot sets off what is left of it at 1.5 times,
    on every enemy of the line, from five tiles away or (Long Watch) from anywhere.
    *What stops it:* Venom Slug's poison lasts a fixed 4 seconds (Long Rot does not lengthen it), so what Catalyst
    can set off is bounded. Build-up needs 6 seconds of unbroken poison to reach x4. Vial pools ignore Deluge and
    count toward the board's 32 pools. Carriers stay inside the Chem's limits. It is still the first pair I would
    measure: Catalyst with any poison was strong before, and this pair puts both halves on one machine. The knobs
    are `poison_share` and `duration` of Venom Slug.
15. **Bracket** (Mortar + Lance). Line Barrage with Heavy Payload: four shells per third lance shot at 1.8 times
    the damage, while the Mortar's slower fire rate costs the lance nothing. Fire Mission with Artillery.
    *What stops it:* Fire Mission takes the longer of the two ranges, not their product: Artillery does not stretch
    it past the Lance's range. The rank-1 burst deals the Mortar's normal damage (no Heavy Payload). Line Barrage
    is the first design's rule and does take Heavy Payload: I recommend giving it the same sentence as the burst
    (see the suspects below). Its shells do not count for the Mortar's counters.

Rules all 45 keep, which carry most of the weight above. (a) Every freeze goes through the one freeze gate, so no
enemy is frozen more than half the time, bosses never, and nothing at the live cap. (b) No node moves an enemy at
all. (c) Extra hits are side hits and stay inside the 48 hits of one shot; nothing a node adds can trigger itself.
(d) A shell, strike or shot that one weapon fires on its partner's clock deals that weapon's NORMAL damage: Heavy
Payload, Thunderclap, Arc Welder, Heavy Slug and Deluge do not multiply it, or the pair would be the way to get
those tiers without their price. (e) Every "at once", "free" and "every hit" effect has a limit per second written
in its rule.

### 2. Nodes I suspect are too strong

- **Venom Slug** (Chem + Lance 1). Full poison on a whole line from five tiles, for 2 points, and Catalyst then
  detonates it. The first thing to measure. Knobs: `poison_share` 1 to 0.6, `duration` 4 to 3.
- **Slipstream** (Gun + Lance 1). For a bare pair it about doubles what the lance does to its line. Knob: `damage`
  0.6 to 0.4.
- **Canister Shells** (Gun + Mortar 2). It carries Shred, Firestorm and Ricochet into every blast. If it measures
  high: `max_hits` 12 to 8, or let canister hits set statuses but not bounce.
- **Frost Shells** (Cryo + Mortar 1). An area freeze at three tiles for 2 points; the Cryo's own Flash Freeze costs
  1 point but only works round the machine. Knob: `every` 3 to 4.
- **Superconductor** (Arc + Cryo 3), because of my change to rank 1: the chain now chills its own next targets, so
  the 24 free hits are reached outside the cold field too. Knob: `max_hits` 24 to 16.
- **Storm Cells** (Arc + Chem 3) with Pandemic's six walking clouds. Knobs: `max_per_s` 8 to 6, `damage` 0.6 to
  0.5.
- **Crooked Lance** (Arc + Lance 3) with Momentum, and **Belt-Fed Lance** (Gun + Lance 3) with Starburst: both
  multiply a lance path's showpiece. Knobs: `falloff` 0.8 to 0.7; `max_shots` 12 to 8.
- **Mad Minute** (Gun + Mortar 3) on a very fast gun: 30 grenades in 3 seconds. Knob: `max_per_s` 10 to 6.
- **Dosed Rounds** (Gun + Chem 1) with the Chem's Acid Bath: the armour of everything the gun can see is gone. That
  is the tier doing its job at a longer range; if it is too much, the dose should only strip armour at full
  strength (5 hits).
- **Line Barrage** (Mortar + Lance 3, first design) with Heavy Payload, as said above.

### 3. Nodes I suspect are too weak

- **Ice Rounds** (Gun + Cryo 1) against a big swarm: one frozen enemy every second or so is little until the gun
  has Double or Triple Shot. It is good against a few tough enemies. Knob: `every` 6 to 4.
- **Dirty Shells** (Chem + Mortar 1, first design): 30% for 3 seconds, and the pools overwrite it. I would try 50%.
- **Hot Reload** (Gun + Lance 2) on a gun without crit items: a gun has 10% crit at grade IV, which is about 10 to
  35% more lance shots. If it measures low, count every 4th gun hit instead of crits.
- **Far Strike** (Arc + Lance 2) on a machine that stands in the thick of the swarm: its Arc already has targets,
  so the node only widens the choice. It is strong for a machine that stands far back.
- **Frost Line** (Cryo + Lance 2) on a board where the beam crosses the lane only once, and **Boil-Off** (Arc +
  Chem 2) against thin waves: both add area, and area is worth little when there is little to cover.
- **Spill** (Gun + Chem 2): small pools for 2 seconds. Knobs: `life` 2 to 3, `radius` 0.6 to 0.8.

### 4. Where the catalogue repeats itself

- Nine of the 45 nodes are "every Nth shot" (Dynamo Barrel, Ice Rounds, Grenade Belt, Belt-Fed Lance, Frost Shells,
  Storm Seed, Frost Gate, Outbreak Shot, Line Barrage). They are cheap and easy to read, but a machine that also
  owns counting tiers (Barrage, Carpet, Skyfall) carries several rings of pips. The machine should show two at
  most.
- The four pairs with Cryo all start with "the partner's hits carry the cold". That is what you asked for with
  Mortar + Cryo, and each delivers it differently (a round, a bolt, a blast, a slug), but the Cryo's own showpiece
  tier Shared Chill also lets nearby weapons slow on hit. The difference: the fusions freeze, Shared Chill exposes
  and reaches the neighbours. A machine can own both and they add up.
- Rank 2 of Gun + Cryo (Glass Targets) and of Cryo + Mortar (Icebreaker) are the same formula: more damage to
  Slowed, double to Frozen. The Arc's Static Charge tier has it too. Glass Targets adds the kill reload to be more
  than a number.
- Poison from a partner's hits comes three times (Dosed Rounds, Dirty Shells, Venom Slug), at three strengths. The
  Chem's tiers ride on all three, which is the point, and also why Venom Slug is the first suspect.
- Nothing here has been simulated. Every number comes from the weapons' base values and from reasoning about rates,
  not from the lane harness.

### 5. What the character sheet shows for every node

Every owned node appears as an effect line under the hybrid's name (the sheet's combinations section already does
this with the card line). On top of that every node has at least one number line of its own in the section of the
weapon it changes, so the window that opens on a tap can show a before and an after. No node of the 45 is hard to
show: none needs more than two lines.

| Pair | Rank | Node | The sheet shows |
|---|---|---|---|
| Gun + Arc | 1 | Live Rounds | Gun: new line "Arc per hit: 40% of the hit, to 1 more enemy". |
|  | 2 | Charge Feed | Arc: new line "Charge store: +4% per gun hit, up to +120% on the next strike". |
|  | 3 | Dynamo Barrel | Gun: new line "Free lightning chain: every 12th shot", with the seconds that comes to at this fire rate. |
| Gun + Cryo | 1 | Ice Rounds | Gun: new line "Ice round: every 6th shot", with the seconds, "freezes 1.5 s, chills 0.8 tiles" at the Cryo's slow. |
|  | 2 | Glass Targets | Gun: two new lines, "Against Frozen: x2" and "Against Slowed: +30%". |
|  | 3 | Creeping Frost | Gun: new line "Freeze passed on: up to 6 a second, within 1.2 tiles". |
| Gun + Chem | 1 | Dosed Rounds | Gun: new line "Dose per hit: 20% of the Chem's poison", with the number, "full after 5 hits, lasts 3 s". |
|  | 2 | Spill | Gun: new line "Spill pool on a Poisoned kill", with its radius, "2 s, up to 5". |
|  | 3 | Feeding Frenzy | Gun: the line "Shots per second" shows its span (for example "6.1 to 11.6/s"), and a new line "Frenzy: +3% per Poisoned enemy in range, up to +90%". |
| Gun + Mortar | 1 | Grenade Belt | Gun: new line "Grenade: every 5th shot", with grenades per second, "60% of a shell" with the number, and its radius. |
|  | 2 | Canister Shells | Mortar: new line "Canister: 60% of a gun hit to up to 12 enemies per blast", with the number. |
|  | 3 | Mad Minute | Machine: new line "Mad Minute: 3 s in every 12 s: all gun shots are grenades, Mortar fires x2". |
| Gun + Lance | 1 | Slipstream | Gun: new line "Slipstream: 1 s after each lance shot, 60% of a hit to everything on the beam". |
|  | 2 | Hot Reload | Lance: the line "Shots per second" shows its span (for example "0.53 to 1.06/s"), and a new line "Reload cut per gun crit: 0.2 s". |
|  | 3 | Belt-Fed Lance | Lance: new line "Full auto: every 5th shot, 1 s of shots at the gun's rate", with the count, "40% each". |
| Arc + Cryo | 1 | Rime Charge | Arc: new line "Slow on strike", with the Cryo's own value, "for 1.6 s". Cryo: new line "Pulses Charge for 2 s". |
|  | 2 | Cold Snap | Arc: new line "Freezes the first enemy of a strike if it is Slowed: 1.5 s". |
|  | 3 | Superconductor | Arc: the line "Enemies per strike" rises (for example "up to 8" becomes "up to 24"). |
| Arc + Chem | 1 | Live Pools | Chem: new line "Lightning shared in a pool: 50% of the strike to everyone in it". |
|  | 2 | Boil-Off | Chem: new line "Boiled pool", with its radius (for example "1.55 tiles"), "at least 3 s". |
|  | 3 | Storm Cells | Chem: new line "Pool lightning: 60% of a strike", with the number, "once a second per pool, 1 jump". |
| Arc + Mortar | 1 | Thunder Shells | Mortar: new line "Arcs per blast", with the count (the Arc's jumps), "50% of a strike each" with the number. |
|  | 2 | Afterclap | Arc: new line "Shell after each strike: 60% of a shell", with the number, "at most one per 1.5 s". |
|  | 3 | Storm Seed | Mortar: new line "Storm: every 4th shell, 3 s, 4 strikes a second at 60% of a strike". |
| Arc + Lance | 1 | Live Rail | Lance: new line "Arcs off the line: up to 8 per shot, 40% of a strike each", with the number. |
|  | 2 | Far Strike | Arc: new line "Reach through the lance", with the lance's range ("5.0 tiles, for 3 s after its shot"). |
|  | 3 | Crooked Lance | Lance: new line "Turns per shot", with the count, "3 tiles each, 80% then 64%". |
| Cryo + Chem | 1 | Slush | Chem: new line "Slow in pools", with the Cryo's value and half of it for clouds (for example "36%, clouds 18%"). |
|  | 2 | Shock Dose | Cryo: new line "Poison squeezed per pulse: 1 s of it", with the damage at this Chem's poison. |
|  | 3 | Black Ice | Chem: new line "Pools freeze: every 6 s, for 1.5 s". |
| Cryo + Mortar | 1 | Frost Shells | Mortar: two new lines, "Slow on blast", with the Cryo's value, "for 1.6 s", and "Frost shell: every 3rd", with the seconds, "freezes 1.5 s". |
|  | 2 | Icebreaker | Mortar: two new lines, "Against Slowed: +40%" and "Against Frozen: x2". |
|  | 3 | Icefall | Mortar: new line "Ice burst: 50% of a shell within 0.7 tiles, up to 6 per shell", with the number. |
| Cryo + Lance | 1 | Cold Bore | Lance: two new lines, "Freezes the first enemy of each shot: 1.5 s" and "Slow on the line", with the Cryo's value, "for 2 s". |
|  | 2 | Frost Line | Lance: new line "Frost line: 3 s", with the slow, "up to 3 lines". |
|  | 3 | Frost Gate | Lance: new line "Frost gate: every 4th shot", with the seconds, "3 s, freezes 1.5 s". |
| Chem + Mortar | 1 | Dirty Shells | Mortar: new line "Poison on blast: 30% of the Chem's poison for 3 s", with the number. |
|  | 2 | Flashpoint | Mortar: new line "Shell into a pool: 2 s of poison at once, then Burning for 2 s". |
|  | 3 | Toxic Cascade | Mortar: new line "Poisoned kills burst: 10% of max health within 1 tile, up to 12 per shell". |
| Chem + Lance | 1 | Venom Slug | Lance: new line "Poison on the line", with the Chem's poison per second, "for 4 s". |
|  | 2 | Vial Round | Lance: new line "Pool on the first enemy hit", with the pool's radius and life. Chem: new line "Pools also land at the lance's range", with that range. |
|  | 3 | Outbreak Shot | Lance: new line "Outbreak: every 3rd shot", with the seconds, "4 carriers for 5 s". |
| Mortar + Lance | 1 | Ranging Shot | Lance: new line "Burst on the first enemy hit: 75% of a shell", with the number and the radius. Mortar: new line "Against ranged enemies: +25%". |
|  | 2 | Fire Mission | Mortar: the line "Range" changes (without tiers, "3.0 tiles" becomes "5.0 tiles"). |
|  | 3 | Line Barrage | Lance: new line "Barrage: every 3rd shot", with the seconds, "4 shells at 75%". |

Three of these are spans rather than one number, because the effect depends on the fight: Feeding Frenzy and Hot
Reload change a fire rate between two bounds, and Mad Minute is a window in time. The sheet shows the span ("6.1 to
11.6/s") and the rule in one line; the board shows the live value (the spinning barrels, the lance's reload arc, a
ring over the machine during the Mad Minute).

### 6. What the simulation needs

| Hook row of the build plan, section 4 | Nodes | Which |
|---|---|---|
| Free rows: stats, statuses on hit, extra hits through the existing hooks, counters and timers, kills, zones and landings | 40 | all others |
| A small change inside one family's own code | 3 | Superconductor (Arc + Cryo 3); Far Strike (Arc + Lance 2); Outbreak Shot (Chem + Lance 3) |
| The new cross-module hook (siblingShot) | 2 | Dynamo Barrel (Gun + Arc 3); Line Barrage (Mortar + Lance 3) |

Both nodes that need the new hook are the first design's. None of my 30 new nodes needs it. Two of them need a
small change in a family file: Far Strike uses the same "a chain can start on a given enemy" entry that Dynamo
Barrel needs anyway, and Outbreak Shot needs the Chem's carrier code to be callable without the Patient Zero tier.

One assumption sits under the free count, and the implementer should check it first. Five nodes land a shell or a
pool that belongs to the partner weapon: Grenade Belt, Afterclap and Ranging Shot (a small shell of the Mortar),
Vial Round and Spill (a pool of the Chem). I counted them as free because `ctx.lob` and `ctx.zone` take the owning
module as an argument, so a hook on one module can launch for its sibling, tagged like a bomblet so that it starts
no bomblets and moves no counters (the first design counts on the same thing as the cheap way to build Line
Barrage). If that is not enough, these five move to the cross-module row and nothing else about them changes.
Canister Shells is the mirror case: it calls `ctx.hurt` with the sibling gun as the source and lets the gun's hit
hooks run, which the context allows today.

Cost per step: every extra hit is one spatial query per trigger, and every trigger is limited per second (24 arcs,
6 freezes, 4 grenades, 8 pool strikes, 12 canister hits per blast and so on). No node keeps a list per enemy. Two
keep a short list per machine (Far Strike: 6 ids for 3 seconds; the slipstream: two points and a time). Poison
doses are read from the enemy's existing poison value.

