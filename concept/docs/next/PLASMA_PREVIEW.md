# Plasma: a preview of a possible seventh gun

A proposal for the owner, who asked: "we can add a plasma gun or not. Make me an artifact how this will look like.
Also including the variations." Nothing here is built and nothing in the game has changed. Every number is
**proposed, not measured**. On 12 December 2026 the owner decided to keep six guns and drop the Plasma column; this
page does not change that decision, it shows what a yes would mean.

The same content as data, for the page builder: `data/plasma.json`. The page is part of the website (https://flndr.github.io/td/preview/plasma/), built from `src/site/preview/plasma/` (see `concept/docs/PREVIEWS.md`).

Two words used below:

- **Band** (rhythm band): the range of shots a second a gun always stays inside, whatever is bought. Fire rate bought
  beyond the top becomes damage per shot at the same worth.
- **Reference hit**: one standard Gunner bullet of the wave. Armour is counted in these: None 0, Low 1, Medium 4,
  High 8 bullets taken off every hit, and a hit always keeps at least a quarter of itself.

## 1. What it is

**The Plasma gun cracks a shield open, keeps it from coming back, and leaves glowing plasma on the lane for whatever
walks in next.**

It fires medium shots of energy, about two a second, that fly visibly to where the target will be. Shields take
x2.5 damage from them, the most of any gun. A shot that breaks a shield leaves the enemy **Disrupted**: its shield
cannot regrow for 2 seconds, whoever hits it next. So Plasma opens shields for the whole board: the towers further
along the lane find the enemy bare.

**What it is for:** shielded enemies (Sentinels, Guardians, shielded elites and bosses) and, through its fields,
dense groups and hidden Phantoms.

**What it is bad at:** heavy armour. A plasma shot is worth about six standard bullets and High armour takes eight off
every hit, so a plain shot keeps only the floor of a quarter. Fast enemies also run through its fields before the
fields do much.

**A word:** Plasma fires "shots", not "bolts". Bolt is the Arc's word in the game's texts. The artist can still draw
glowing bolts.

### How it differs from the six

| Gun | Rhythm | Shields | Its job | Against Plasma |
|---|---|---|---|---|
| Gunner | 12 to 30 shots a second | x1 | A hose of small bullets: swarms, runners | Many tiny hits; never opens a shield for anyone else |
| Arc | 2.5 to 4 bolts a second | x2 | Today's crowd and shield gun: lightning that jumps to five more | The Arc spreads shield damage over a crowd and needs neighbours. Plasma puts more into one shield, keeps it down after the enemy has gone, and needs no neighbours |
| Cannon | 0.8 to 1.2 shells a second | x1 | Heavy shells with a blast: armour, crowds | A blast is one instant bang. A plasma field is weaker per second but lies there for seconds and catches what walks in later: hidden Phantoms, Splitlings, Drones |
| Missile Launcher | 0.5 to 0.8 salvos of 2 | x1 | Guided missiles, long range, a small blast | Missiles home and reach far; plasma shots fly straight and the gun stays at medium range |
| Railgun | 0.5 to 0.75 slugs a second | x0.5 | One enormous slug through a line: armour, bosses | The exact opposite: half as good on shields, great on armour. The two pair well |
| Beam | continuous, no band | x2 | A steady beam that builds focus: high health, bosses | The Beam grows on one enemy and melts health. Plasma has no ramp; its gift is the shield kept down and the ground it leaves |
| **Plasma** | **1.6 to 2.4 shots a second** | **x2.5** | **Opens shields and keeps them down; fields on the lane** | |

### The bands, in the game's format

| | Band `{ min, max }` | Unit |
|---|---|---|
| Plasma (plain) | `{ min: 1.6, max: 2.4 }` | shots a second |
| Plasma Lance | `{ min: 0.9, max: 1.35 }` | shots a second |
| Plasma Field | `{ min: 0.6, max: 0.9 }` | orbs a second |
| Plasma Storm | the gun's, `{ min: 1.6, max: 2.4 }` | fans of 5 shots a second |

1.6 to 2.4 sits in the gap between the Cannon (0.8 to 1.2) and the Arc (2.5 to 4): no other gun's band covers it.
Two Arc forms come near (Heavy Arc 1.75 to 2.8, Arc Network 1.9 to 3), as forms may.

## 2. Plasma against the 13 enemies (the owner's Plasma column)

The grades are the owner's own. Each comes from a mechanic of the gun, never from a bonus against a named enemy.

| Enemy | Grade | Which mechanic gives it |
|---|---|---|
| Grunt | + | Plain medium damage at medium range (384 a second at level 1, the Cannon's figure). |
| Swarm | + | Not the plain shot, which is overkill on a tiny enemy. The Storm's fan of five shots with small blasts, and fields, which hurt every enemy that walks in however many there are. |
| Runner | + | Shots fly at 7 tiles a second, aimed at where the target will be; a Runner keeps a steady speed, so the aim is right, and it falls to one or two shots. The Lance and the Field are worse here. |
| Juggernaut | + | No armour, a lot of health: steady damage and the Lance's heavy shots. Not ++: no growing focus like the Beam, no enormous hits like the Railgun. |
| Bulwark | ~ | High armour leaves a plain shot only the floor of a quarter. Two forms make it workable: the Lance's heavy shot keeps about 70%, and a field's damage ignores armour, as all lasting damage does in the game's rules. |
| Sentinel | ++ | Shields x2.5 (the Lance x3, the game's cap), and a broken shield stays down 2 s (Lance 4 s) instead of coming back after 1 s, so it is still down at the next towers. |
| Revenant | + | Steady damage outpaces its 8% a second repair on one target. Disrupted does nothing to repair, so not ++. |
| Phantom | + | A field on the lane keeps hurting a hidden Phantom, and shots in flight still land. A Phantom hides for 2 s; a Plasma Field lies 3 s, so one laid while it was visible covers the whole hidden part. |
| Splitter | + | Fields lie under the target, and the 3 Splitlings appear where their parent died: inside the field. |
| Carrier | + | Low armour costs a shot only a sixth; its 10 Drones appear in the field it died in, and the Storm's fan sweeps them. |
| Broodmother | + | Steady damage on the mother; her Hatchlings walk through the fields she leaves behind. |
| Medic | + | It stands in its group and a field reaches it with the rest (the owner's "area damage that also reaches the Medic"). |
| Guardian | + | Its shield goes at x2.5 and stays down. Its Medium armour then costs a plain shot two thirds, so the health needs the Lance (keeps about 85%) or a field. |

## 3. The gun in the game's shape

The same shape as the six: a root, four lanes of 10 steps (1 point each), three forms at level 12 (3 points, one per
tower), three upgrades per form (3 ranks of 1 point), a second weapon from level 8 (2 points) with a lane of 5 steps,
two synergies at level 20 (3 points, one may be owned) with a bar of 5 steps each. No screen needs a new layout.

### Base numbers at level 1 (proposed, not measured)

| Number | Value | Note |
|---|---|---|
| Damage | 240 | 6 Gunner bullets, half a Cannon shell |
| Fire rate | 1.6 a second | band 1.6 to 2.4 |
| Range | 14 (3.5 tiles) | the Beam's |
| Crit | 5%, x2 | as every gun |
| Against shields (`shieldMult`) | x2.5 | Arc and Beam x2, Railgun x0.5, the rest x1; a tower's total stays between 0.5 and 3 |
| Armour ignored (`armourPen`) | 0 | no special rule: the size of the hit does the work |
| Wind-up | none | |
| Shot speed | 7 tiles a second | a missile flies 3.5 |
| Shield kept down (Disrupted) | 2 s | |
| Direct damage a second | 384 | |
| Delivery | `projectile` | no new kind: straight shots aimed at where the target will be; they can miss a target that turns or speeds up |
| Noun / adds | "Plasma" / "Plasma" | Rapid Plasma, Plasma Rounds |
| Default targeting | Shielded | falls back to First |
| Colour | magenta: core #FFF0FB, main #FF5FD2, deep #C0148C | used by no gun and no element; purple stays the colour of second weapons |

**How the numbers were derived.** The six guns at level 1, direct damage a second on one target: Gunner 480 (nothing
else), Beam 250 growing to 625, Railgun 715 (but one slug in two seconds, a glow before the first, pierce), Cannon
384 (plus a blast), Missile 340 (plus a blast and homing), Arc 325 (plus 5 jumps). A gun with nothing extra sits near
480; a gun with something extra for crowds sits at 325 to 384. Plasma's extra counts only against shields and it has
no area before its Spread lane, so it takes the Cannon's 384: 240 a shot, 1.6 a second.

**How armour treats it.** Like any hit, with nothing ignored. 240 is about 6 reference hits, so Low armour costs a
shot a sixth, Medium two thirds, High all but the floor of a quarter. That is exactly the weakness the owner asked
for, and it comes out of the size of the hit. Field damage ignores armour, as all lasting damage does (a settled rule
of the game, not a Plasma rule).

**The root**, "Plasma Projector": *Plasma shots: 240 damage, 1.6 a second, range 14; shields take x2.5, and a shield
they break stays down 2 s.*

**The three paths** (`PATHS.plasma`): Heavy Plasma to `lance` (Plasma Lance), Containment to `field` (Plasma Field),
Flurry to `storm` (Plasma Storm).

### The four lanes

| Lane | What a step does | Full (10 steps) |
|---|---|---|
| Speed | Fire rate +5%, damage +5% (a slow gun, like the Cannon, Railgun, Missile and Arc) | 2.4 shots a second, the band's top; damage +50% |
| Power | Damage +14% | +140% |
| Reach | Range +4% | 4.9 tiles |
| Spread | Each attack leaves a plasma field under its target (half a tile in radius, 1.5 s): +5% of the shot a second per step. The first step switches it on. On the Field form the same steps make the big fields hotter | 50% of the shot a second |

A tower's fields do not add up on one enemy: the strongest counts (see choice 3).

### The plain gun, as the player sees it

A round glowing shot 0.18 tile across, a white core in a magenta glow, a short tail of 0.3 tile, flying straight at
7 tiles a second, about two a second: slower than any bullet and easy to follow by eye. A small magenta flash on a
hit. On a shield the ring flashes; when it breaks, the enemy carries a dim, broken magenta ring that flickers for the
2 s its shield is kept down. With the Spread lane, every hit leaves a flat magenta disc on the ground that shimmers
and fades.

### The three forms

#### Plasma Lance (`lance`): one heavy shot, shields shatter and stay down

*Keystone:* One heavy shot: damage x4.6, 0.9 shots a second, range +25%; shields take x3 and stay down 4 s.
*Best against:* shields, bosses. *Price:* 0.9 shots a second; a slow shot (5 tiles a second).

| Number | Value |
|---|---|
| Rate | 0.9 a second (x0.5625), own band 0.9 to 1.35 |
| Damage | 1,104 a shot (x4.6); 994 a second on one target |
| Range | 4.4 tiles (+25%) |
| Shields | x3 (+0.5, at the cap); kept down 4 s (+2) |
| Shot speed | 5 tiles a second |
| Armour | keeps about 70% against High, 85% against Medium |

| Upgrade (3 ranks) | What it does |
|---|---|
| Long Disruption | A shield the lance breaks stays down 1 / 2 / 3 s longer |
| Melting Point | Lance shots strip 10 / 20 / 30% of their target's armour for 4 s, against every tower (the Railgun's armour strip, reused) |
| Shield Blast | A shield the lance breaks blasts: 25 / 50 / 75% of the full shield to every enemy within 1 tile |

Good against Sentinels, Guardians, shielded elites and bosses, Juggernauts, Medics. Weak against swarms (a heavy shot
on a tiny enemy is wasted), dense groups, Phantoms.

*The look:* the muzzle gathers a white-magenta glow for 0.25 s. The shot is an elongated bolt 0.45 tile long and 0.22
wide, white-hot core, magenta edge, deep magenta halo, flying at 5 tiles a second with a fading trail 0.8 tile long.
On impact, a flash 0.6 tile across and a thin ring widening to 1 tile in 0.25 s. A broken shield falls apart into 6 to
8 shards; the enemy carries the flickering broken ring for 4 s. With Shield Blast the shards burst out as a ring 2
tiles across.

#### Plasma Field (`field`): orbs that burst into plasma lying on the lane

*Keystone:* Lobs a slow orb that bursts into a plasma field 1.5 tiles across for 3 s: 80% of the shot a second to
every enemy in it; 0.6 orbs a second, damage x1.5. *Best against:* crowds, hidden enemies. *Price:* 0.6 orbs a
second; fast enemies run through.

| Number | Value |
|---|---|
| Rate | 0.6 orbs a second (x0.375), own band 0.6 to 0.9 |
| Orb | 360 damage to the enemy it lands on (x1.5) |
| Field | 0.75 tile radius, 3 s, 288 a second to each enemy in it |
| On the lane | about 2 fields at once (the fight allows 8 per tower) |
| Range | 4 tiles (+15%); orb 3 tiles a second, lobbed |
| What a crossing costs | a Grunt about 550 plus the orb; a Runner about 220 |

| Upgrade (3 ranks) | What it does |
|---|---|
| Wide Field | Field radius +10 / 20 / 30% |
| Long Field | Fields last 0.5 / 1 / 1.5 s longer |
| Clinging Plasma | Enemies that leave a field keep taking its damage for 0.5 / 1 / 1.5 s: the answer to fast enemies running through (the Beam's Scorch, reused) |

Good against Phantoms, dense groups, Splitters and Carriers (their offspring appear inside the field), Medics in a
group, Bulwarks (field damage ignores armour). Weak against Runners, a single enemy on an empty lane, and Sentinels
(lasting damage hurts a shield but does not stop it regrowing).

*The look:* a ball 0.3 tile across, white core and magenta glow, pulsing three times a second, lobbed in an arc that
peaks 0.6 tile high and covers 3 tiles a second: visibly slow. On landing a quick ring runs out to the edge, then a
flat disc 1.5 tiles across lies on the lane for 3 s: deep magenta at 45% opacity, a bright rim, a slow swirl, small
sparks bubbling up. Enemies in it glow magenta at their feet. In its last half second the rim flickers, then it fades.

#### Plasma Storm (`storm`): a fan of small shots at close range

*Keystone:* A fan of 5 small shots, 40 degrees wide, 1.6 fans a second: each 108 damage, blasting 40% within 0.4 tile;
range -25%. *Best against:* crowds. *Price:* range -25%; damage per shot -55%.

| Number | Value |
|---|---|
| Rate | 1.6 fans a second, the gun's band: 8 to 12 shots a second |
| Fan | 5 shots, 10 degrees apart, 40 degrees wide |
| Damage | 108 a shot (x0.45); 864 a second if all five strike |
| Blast | 40% of the shot within 0.4 tile |
| Range | 2.6 tiles, the shortest after the Arc's |
| Shot speed | 9 tiles a second |

| Upgrade (3 ranks) | What it does |
|---|---|
| Wider Fan | 1 / 2 / 3 more shots in every fan |
| Wide Blasts | Blast radius +20 / 40 / 60% |
| Tight Fan | The fan narrows to 30 / 20 / 10 degrees, so more of it strikes one big enemy |

Good against swarms, Splitters, Carriers and their offspring, Runners at close range, shielded groups. Weak against
every armoured enemy (small hits), anything beyond 2.6 tiles, a small enemy alone.

*The look:* a wide muzzle flash, then five small shots leave together in a fan, each 0.1 tile across, a lighter
pink-magenta with a white core and a tail of 0.15 tile, at 9 tiles a second. Each pops on the first enemy it meets in
a small blast 0.8 tile across that flashes for 0.12 s and leaves a few sparks. Shots that meet nobody fade at the end
of their range. It reads as a quick crackle of fans, about two a second.

### Plasma as another gun's second weapon

| | |
|---|---|
| Adds | **Plasma** |
| Signature | Hits leave small fields of plasma under their target that hit shields hardest. |
| Gateway | Plasma Mastery, 2 points, level 8 |
| A lent field | half a tile in radius, 1.5 s, 30% of the hit that made it a second, x2.5 to shields whatever the tower's own multiplier; at most one every 0.5 s per tower |
| Its lane (5 steps) | Plasma fields 36, 42, 48, 54, 60% of the hit a second |

Each pairing's gateway says which hits leave a field; where a gateway is about something else (the Gunner's plasma
round, the Beam's riding field) its lane strengthens that, as the other guns' pairing lanes do.

## 4. The twelve pairings

Names follow the game's rule, "what the second weapon adds" + "what the tower fires". The six single-target
synergies with Plasma as second weapon form one family, "Disruptor ..." (as the Boosted Bolt, Boosted Rounds and
Boosted Discharge do). The three marked ★ are the most fun.

**Plasma first, another gun as its second weapon**

| Pairing | What it gives | Synergies (crowds / one big enemy) |
|---|---|---|
| Plasma + Gunner: **Rapid Plasma** | The gun fires salvos of plasma shots that grow while it keeps firing. | Split Salvo: salvos +1 shot, each at a different enemy / Hammer Shot: every 5th shot is x3 and keeps a shield down 2 s longer |
| Plasma + Cannon: **Explosive Plasma** | Shots explode around their target, and every field ends in one last explosion as it fades. | Field Detonation: a fading field explodes for 250% of its damage a second / Shaped Plasma: explosions also hit the target, +60% |
| Plasma + Missile: **Homing Plasma** | Shots and orbs steer onto their target and turn to a new one when it dies, so fast enemies cannot step out of the way. | Creeping Field: fields drift toward the nearest enemy / Pursuit Shot: a kill flies on to the toughest enemy, twice at most |
| Plasma + Railgun: **Piercing Plasma** | Shots pierce their target and leave a line of plasma through the enemies behind it. | Plasma Line: 4 more pierced, the line stays lit 2 s / Breach Shot: the shot stops inside its target, +50%, its field rides on it |
| ★ Plasma + Arc: **Charged Plasma** | Hits charge enemies, and fields charge every enemy standing in them, so a field full of enemies goes off as jumping lightning. | Live Field: fields charge 3 times as fast, discharges jump only inside the field / Capacitor Shot: every 4th shot fills the charge at once |
| Plasma + Beam: **Lock-on Plasma** | The longer the gun stays on one enemy, the harder every shot hits it and the longer its shield stays down. | Passed Lock: a kill passes 70% of the Lock on and leaves a field / Deep Lock: at full Lock +60%, and the shield cannot come back |

**Another gun first, Plasma as its second weapon**

| Pairing | What it gives | Synergies (crowds / one big enemy) |
|---|---|---|
| Gunner + Plasma: **Plasma Rounds** | Every few bullets a plasma round hits a shield hard and leaves a small field of plasma under its target. | Plasma Belt: every 4th bullet, wider fields / Disruptor Round: rounds x5, a broken shield stays down 3 s |
| Cannon + Plasma: **Plasma Shells** | Every shell leaves its crater full of plasma for a moment. | Crater Field: craters last 3 s, 50% wider / Molten Core: the field rides on the target for 3 s at double strength |
| Missile + Plasma: **Plasma Missiles** | Every missile leaves a field of plasma where it strikes. | Plasma Carpet: a salvo's fields join into one strip / Disruptor Warhead: shields stay down 3 s, Disrupted enemies take +25% |
| ★ Railgun + Plasma: **Plasma Slugs** | The slug is sheathed in plasma: it hits shields at full damage instead of half, and every enemy it pierces is left standing in a small field. | Plasma Wake: the whole line stays filled with plasma for 2 s / Disruptor Slug: shields x2, a broken shield stays down 4 s |
| Arc + Plasma: **Plasma Bolts** | The last enemy of each chain is left standing in a field of plasma; longer chains, wider fields. | Field Chain: every enemy on the chain gets a small field / Disruptor Bolt: spare jumps return and keep the shield down longer |
| ★ Beam + Plasma: **Plasma Beam** | The enemy the beam burns drips plasma: a field travels with it and hurts the enemies walking beside it. | Plasma Trail: the target drops a field every 0.5 s / Disruptor Beam: at full focus the shield cannot come back |

Why these three:

- **Charged Plasma**: a field becomes a crackling trap. Enemies fill with charge as they walk through it and go off one
  after another, the lightning jumping only inside the glowing disc.
- **Plasma Slugs**: it mends the Railgun's one hole (half damage to shields), and every slug draws a glowing line
  across the lane that the enemies have to walk through.
- **Plasma Beam**: the Beam finally hurts the escort. Its target becomes a walking torch, and with Plasma Trail it
  paints a glowing path down the lane.

## 5. The eight elements on Plasma

No new element code. The game already gives each part of an attack a share of the tower's element: the main target 1,
a second projectile 0.5, an explosion 0.35, a weapon's zone 0.4. Plasma's shots are main targets, the other shots of a
fan are second projectiles, the Storm's blasts are explosions, every field tick is a zone. So the owner's sentence
"persistent plasma areas continuously apply toxicity" is simply true, for every element.

| Element | On Plasma | Plain | Lance | Field | Storm |
|---|---|---|---|---|---|
| Fire | Fields warm every enemy in them | ordinary Heat | Heat flares fast on one enemy: Chain Combustion explodes on the target | with Scorched Earth, ground fire and plasma lie on one spot | ★ the fan heats a whole crowd; Chain Combustion sets off one explosion after another |
| Frost | Keeps fast enemies inside the fields | ordinary Chill | fills Chill fast; Crystalline Rupture makes a frozen target take the impact harder | ★ the owner's own "Frost Plasma with Permafrost": the field chills all in it, they die into frozen ground, slowed enemies stay in the plasma | Absolute Zero novas freeze the packed group |
| Poison | Every field tick poisons everyone in it | Infection spreads it on deaths | big shots pile it up: Toxic Rupture | with Toxic Wasteland the dead leave pools inside the field | the fan poisons a crowd; Pandemic carries it on |
| Corrosion | The honest fix for Plasma's armour weakness | Armour Dissolution stops the 240 shots falling to the floor against Bulwarks | with Melting Point: the anti-armour Plasma | with Acid Wasteland the field strips armour for the towers behind | helps the Storm's small shots most |
| Electricity | The weakest match: its gift is shield damage, and Plasma is already near the cap of x3 | the shield bonus is mostly lost | only Critical Overload's blasts add | Lightning Field beside the plasma fills Voltage fast | Supercharge jolts run through the crowd |
| Gravity | The owner's "Gravity Plasma": every enemy in a field builds Pressure, and the pull gathers the crowd at the struck enemy, who stands in the field | Attraction Waves around the target | Gravitational Collapse implodes one enemy among its neighbours | ★ with Singularity the crowd is drawn into the plasma and held there | Compression implosions in the hit group |
| Radiation | More damage taken from every tower, less healing | marks the target for the board | Critical Mass on the one big enemy | Nuclear Fallout cuts healing for Medics and Revenants walking through | Contagion spreads through the crowd |
| Void | Break the shield, then let Decay take the health | Decay on the target | with Oblivion: open a boss's shield, then strike its health | Endless Rift leaves rifts inside the field | Void Collapse in a packed crowd |

**The showpieces:** Frost Plasma Field with Permafrost (the owner's own example), Gravity Plasma Field with
Singularity (the owner's "gravitational fields"), and Fire Plasma Storm with Chain Combustion. Worth a mention: the
Corrosion Plasma Lance, which turns the shield gun into an armour gun too.

## 6. What adding it would take

| What | Size | Note |
|---|---|---|
| Ids and the contract | Small | Plasma into `WEAPON_IDS` and `PATHS`, out of `LATER_WEAPONS`. Sixteen tables keyed by weapon then need a Plasma entry (targeting, colours, portraits, sound, renderer, balance); the compiler lists every one |
| The weapon's data | Medium | `src/rpg/data/weapons/plasma.ts`, about 600 lines like the others (458 to 677) |
| The fight's mechanics | Large | `src/rpg/sim/mechanics/plasma` (the others: 822 to 1,141 lines). **4 new mechanics**: Disrupted (a hook in the shield rule, in the core), the field as the gun's own attack (its stacking rule, its own shield multiplier), the fan, Shield Blast. **Reused**: the Cannon's aim and lobbed shell, the fight's zones (circle, line, riding on an enemy), the Missile's blast, the Railgun's armour strip, the Beam's Scorch, salvos, Lock, charge, homing, pierce |
| The twelve pairings | Large, the biggest item | 6 in the Plasma file, one added to each other gun's file with its fight code (about 60 lines of data, 80 to 150 of mechanics each). 12 lanes, 24 synergies, 24 bars; the game goes from 30 pairings to 42. The lint already refuses a gun with a pairing missing |
| Elements | Small | No element code. The coverage test gains a seventh weapon; the book's "Gravitational Firestorm" gets back its Frost Plasma |
| Texts and the design book | Small to medium | Weapon chapter and pairings come from the data. By hand: "Six guns, six rhythms", "The six weapons", the 6 x 6 pairing table, the owner's table with its Plasma column, the words list below |
| The screens | Small | Two layouts assume six: the dock's tray (`game.css`, `.rg-tray`, `repeat(6, ...)`) and the second-weapon row (`build.css`, `.rb-seconds`, `repeat(5, ...)`). The roster shows Plasma as "later" today. Everything else reads `WEAPON_IDS` |
| Effects and sound | Medium | Four shots, the orb, the field, the fan, the blasts, the Disrupted mark, a new colour and glow sprite; four firing sounds and a field hum |
| Art: 4 Plasma heads | about 9 min, 1.4 MB | measured 2.0 to 2.6 min and 350 KB a head (`art/rpg/README.md` section 4) |
| Art: 6 second weapons on each Plasma head | about 55 min, 7.7 MB | 24 hardware sets |
| Art: Plasma hardware on the 24 existing heads | about 55 min, 7.7 MB | 24 more sets, built only from the hard points |
| Art: portraits | about 45 min, 5.4 MB | 4 head layers and 48 hardware layers |
| Art in all | about 2.7 h of baking, 22 MB | the roster grows from about 62 to 84 MB on disk; a tower on the board still loads 0.4 to 0.6 MB |
| Saves | None | the format does not change; old saves load as before |
| Tests | Medium to large | `tests/rpg_sim_plasma.test.ts` (the others 857 to 975 lines); the walk over every build and the data lint take Plasma in by themselves; each other gun gains tests for its pairing with Plasma |
| Balance tables | Medium, mostly machine time | the owner's table gets its Plasma column back (13 cells, each a bot test); bot and element benches gain a seventh gun; the pairing matrix grows from 30 to 42 measured cells |
| **In all** | **about one gun built from scratch** | roughly 2,500 to 3,000 new lines of data, fight code and tests, plus 2.7 hours of baking |

**What it would not need:** no new node kind, tree shape or point cost; no new element or element code; no new enemy
and no change to armour or shield numbers (only the Disrupted hook); no new delivery kind; no change to saves; no
change to the six guns' own numbers, lanes or forms (each only gains one pairing); no new art pipeline.

### Words (one word, one meaning)

| Word | How Plasma uses it |
|---|---|
| bolt | The Arc's. Plasma's texts say "shot". |
| Lance | Already in two pairings (Lance Emitters; the Arc and Railgun's lances, straight piercing jumps). Plasma Lance is a third use; all three mean a straight, concentrated strike, so it can stand. The lead rules. |
| Field | Electricity's Static Field and Lightning Field: an area on the ground that keeps working. Plasma uses it in exactly that meaning. |
| Storm | Thunderstorm, Storm Front, Bolt Storm, Firestorm: many strikes at once. Same plain meaning. |
| blast | The Cannon's and the Missile's word for damage around an impact; the Storm reuses it. |
| Disrupted | New, one meaning: a shield that cannot regrow for a while. "Disruptor" names the synergies built on it. |
| overcharged | Not used: Overcharge is the Beam's Pulsed Laser mechanic. The Lance fires a "heavy shot". |
| Heavy | Heavy Plasma means what Heavy Fire, Heavy Shells and Heavy Current mean: fewer, harder hits. |
| Hammer, Lock, charge, salvo, strip | In their existing meanings. |

## 7. Three open choices for the owner

**1. A seventh button in the dock, on a phone that shows six today?**
Options: one row of seven narrower buttons (about 46 px instead of 55 px on a 360 px phone); two rows (the board
shrinks); a scrolling row; six plus a "More" button.
*Recommendation:* one row of seven at the same height, so the board never moves and every gun stays one tap away;
check that the names fit on a 360 px phone first.

**2. Does Plasma take over the shield role from the Arc, or share it?**
Options: share (the Arc stays the crowd shield gun at x2 on many shields, Plasma opens one shield and keeps it down);
take over (the Arc drops to x1.5); Plasma only keeps shields down, at no more than x2.
*Recommendation:* share it, with no Arc number changed: the two do different jobs, so the owner's Arc and Beam
decision stays as it is.

**3. Do plasma fields stack on one enemy?**
Options: all fields add up; the strongest field of each tower counts, at most two towers at once; only the strongest
field counts, whoever made it.
*Recommendation:* the strongest of each tower, up to two towers, the same limit the elements' ground zones already use,
so two Plasma towers help each other but fields cannot pile up without limit.
