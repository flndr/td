# BFG: the plan for the next update (the lead's settlement)

Written by the lead after the design round and its review (`next/REVIEW.md`). The owner sees the same content as a page: the artifact "BFG next update plan" (https://claude.ai/artifact/PNoksfiwgFyvj3WiJNQ4KZ). Sources: the owner's two specifications (`BFG_ENEMY_SYSTEM_OWNER_SPEC.md`, `BFG_ELEMENTS_OWNER_SPEC.md`), the reports in `next/`, the data in `next/data/` (`plan.json` is this document as data, `plan-overrides.json` the settled texts that replace report values, `elements-owner-trees.json` the eight trees read from the owner's specification). The page's generator is kept as `next/preview-build.ts.txt`.

**State.** Two different states. The element system is being built right now, as you asked. Everything else on this page (enemies, waves, bosses, the changes to the six guns) is a plan: nothing of it is in the game until you say so. Ten decisions at the end are yours.

## The plan in five lines

- **13 enemies instead of 7.** Five families, each enemy asks one clear question of your defence. Seven are today's enemies with sharper rules, six are new. All have concept models already.
- **Six guns that feel different.** From 12 small bullets a second (Gunner) to one huge slug every two seconds (Railgun). Armour becomes a real wall, shields a real second health bar, so the choice of gun matters.
- **Elements: eight, each with its own tree.** Fire, Frost, Poison, Corrosion, Electricity, Gravity, Radiation, Void. One per tower after the form, 16 nodes in three branches, combinations between towers come from the fight itself. In work now.
- **A campaign of 100 waves.** Seven phases, 13 formations, a new enemy always alone first, stronger versions later, a boss every tenth wave. Endless mode after wave 100.
- **Fair by rule.** No enemy ever touches your towers, nothing is immune, nothing fast is released near your base, nothing spawns from something spawned. Tested, not promised.

## Settled by the lead

Where the reports disagreed, these values now hold. They are mine to set; say so if one looks wrong.

| Subject | Value |
|---|---|
| Armour | None 0, Low 1, Medium 4, High 8 (in hits of a standard bullet). Bulwark High, Guardian Medium, Carrier and Broodmother Low, Juggernaut none |
| Shields | back 1 s after the last hit, 50% a second; Sentinel's shield as large as its health, Guardian's half |
| Repair | Revenant 8% a second; Medic 10% a second to the 4 most hurt within 1.5 tiles; all repair capped at 10% a second; Medics never heal bosses |
| Protection | Guardian and Overlord 30%, never added up |
| Young | Splitter 3 at 30% health; Carrier 10 at 10%; Broodmother 2 every 4 s, 12 at most, at 10%; all walk at 80% of a Grunt; they pay nothing, the parent pays for all |
| Phantom | 3 s visible, 2 s hidden, the whole group in one rhythm |
| Railgun | its rails glow for half a second only after a pause; a Railgun that keeps finding targets fires every two seconds |
| Stronger versions | Reinforced from wave 19 (replaces today's random elites), the other modifiers from 52, Elite (two modifiers) from 71, Champion (three) from 90; shown by marks, not by new bodies |
| Limits | 450 enemies alive at most, 30 places of it kept free for young |
| Boss art | 8 facings, states as overlays, one boss in memory at a time |

Everything else the review lists under "What the lead can decide alone" is taken as recommended there (REVIEW.md section E).

## How enemies defend themselves

- **Armour.** Takes a fixed bite out of every hit, so many small hits lose most and one big hit loses little. A hit always keeps at least a quarter. Beams meet it four times a second; fire, pools and other lasting damage ignore it.
- **Shield.** A second bar over the health. Comes back one second after the last hit, half a second later it is half full: keep the pressure on. Arc and Beam do double damage to it, the Railgun half.
- **Repair.** Revenants repair themselves, Medics repair four others. All repair together is capped at 10% of an enemy's health a second, so it can always be out-damaged.
- **Cloak.** Phantoms are visible 3 seconds (the last 0.6 as a warning) and hidden 2. Nothing aims at a hidden enemy; blasts, fire, pools and shots already flying still hit.
- **Protection.** A Guardian takes 30% off the damage of the enemies around it. Two Guardians do not add up: the strongest counts.
- **Young.** Splitters break into 3, Carriers release 10 on death, Broodmothers lay 2 every 4 seconds (12 at most). Young are slow, appear behind the parent, never spawn themselves, and the blast that killed the parent does not hit them.

Fixed for all of them: enemies never disable, damage, weaken or re-aim a tower; every defence leaves at least 12.5% of a hit; every repair has a cap; status effects on tough enemies get shorter, never zero.

## Elements

This part is your second specification and is being built now. A tower takes one element after its form (from level 14). The pick is free and gives the element's base effect; its tree is paid from element points of their own (one at every even level from 14 to 40, 14 in all), so an element never competes with lanes, form and second weapon. A branch is bought in order and ends in a keystone; 14 points are one whole branch, or two keystones by the shortest way, never all three. Tap an element for its three branches.

- **The weapon delivers, the element decides.** How strongly a tower applies its element depends on its share of damage, not on how often it fires: a Gunner and a Railgun fill the same meter in about the same time.
- **Combinations come from the fight.** There are no written reactions. Gravity pulls enemies together, so a Poison pool or a Fire blast catches more of them; Corrosion strips armour for everyone; Frost keeps them inside Electricity's chains.
- **Bounded on purpose.** Every chain, spread and explosion has a counter and a limit; one enemy holds one state per element, shared by at most four towers; Gravity moves enemies only along the lane and never forward.

Build decisions: `next/ELEMENTS_BUILD.md`.

## Order of work

Elements first, because you asked for them next; they are built on today's enemies and get re-measured when the new enemies arrive. After that the order puts the largest balance move early and alone, so its effect is visible before new enemies blur it.

1. **Elements (in work now)** (running): foundation and Poison as the pilot; then the other seven elements, the screens and the effects in parallel; bots that pick elements, balance, stress test at 450 enemies.
2. **One table of truth** (small, needs your decisions 1, 2 and 10): every settled number of this page in one data file; the weapon model and the wave generator run again on it.
3. **Split the fight code** (medium, invisible to you): today's one large file becomes parts for damage, targeting, abilities, spawning; bots must play exactly as before.
4. **Sharper guns on today's enemies** (large: the biggest balance move): the three ladders, real armour, shields that come back fast, the Railgun's wind-up, targeting choices; all 18 forms and 60 synergies measured again.
5. **The first six enemies and the wave generator** (large): Grunt, Swarm, Runner, Bulwark, Sentinel, Juggernaut; wave bar and enemy card; a measurement on a real phone.
6. **The other seven enemies** (large): Splitter, Revenant, Carrier, Medic, Broodmother, Guardian, Phantom; their game art baked from the concept models.
7. **Stronger versions and all formations** (medium): 8 modifiers, Enhanced, Elite, Champion; the 100 waves calibrated formation by formation with bots.
8. **Bosses and the end of the campaign** (large (art memory is the limit)): Leviathan, Aegis, Hive, Overlord, Colossus; the wave-100 win screen and endless mode.
9. **Book and website** (small each time): every chapter generated from the game's own data, after each step, not only at the end.

### What could go wrong

- The new armour and the new fire rates move every form, second weapon and synergy at once: 215 mechanics and 60 synergies were tuned to today's rhythm. This is weeks of re-tuning, which is why it gets its own step and is measured per build.
- Wave difficulty rests on computed threat costs nobody has played. One wrong cost makes a formation a wall or a walkover, so each formation is calibrated with bots before it joins the mix.
- The phone. About 60 things to recognise by wave 100 instead of 19 today, and five bosses whose pictures must fit in memory one at a time. If a first playtest says "too much to read", the list of cuts is ready: no formation names on the bar, one word for all young, fewer targeting choices.

## Decisions that are the owner's

Ten questions only you can answer, most important first. The green option is what I would do; if you say nothing about a question, I take the green one.

1. **Should armour become a real wall?** A heavily plated enemy would shrug off three quarters of every small bullet. A plain machine gun or lightning barely scratches it; you need a big gun, an armour-piercing form, or Corrosion. Everything else is sized on this answer.
   - (recommended) **Strong armour**: As planned on this page. Guns differ because armour punishes small hits.
   - **Light armour as today**: Simpler, but the six guns stay close to each other whatever their fire rate.
2. **Should the six guns become much more different, forms included?** Some forms change character with it: Hypervelocity fires one line a second through the whole lane instead of like a machine gun, the Pulsed Laser stutters twice a second, the Seeker Battery loses a quarter of its strength.
   - (recommended) **Yes, as proposed**: Base guns and forms move to the new ladders; second weapons and synergies are re-tuned after.
   - **Only the base guns**: Forms keep today's rhythm; less re-tuning, less difference.
   - **Keep today's**: No change to weapons; armour and shields would then have to stay mild.
3. **Your enemy table lists "Arc / Beam" as one tower and "Plasma" as a sixth. The game has Arc and Beam as two guns and no Plasma. Keep it that way?** Your element specification also says "six existing base weapon types" and names Plasma only in one table.
   - (recommended) **Keep the six guns of the game**: Gunner, Cannon, Missile Launcher, Railgun, Arc, Beam. No Plasma; pools on the ground come from the elements.
   - **Add Plasma as a seventh gun**: A new weapon with three forms, 5 pairings and 10 synergies more: a large job of its own.
4. **May some existing upgrades change their rule or name?** The Sniper's "+50% against champions and bosses" would become "+50% against enemies with a lot of health" (Champion becomes a tier of any enemy). A few words would mean two things once the elements exist, for example "Static" and "Shock", which today's upgrades already use.
   - (recommended) **Yes, where it avoids two meanings for one word**: Each change is listed in the book.
   - **Keep every existing upgrade exactly as it is**: Elements get other names where they collide.
5. **When can a tower change its element?** Changing is free and gives the element points back.
   - (recommended) **Between waves only**: The same freedom to answer the next wave's preview, without fiddling in the middle of a fight.
   - **At any time**: Also during a wave.
   - **Never**: Only by selling the tower and starting over.
6. **How many targeting choices on the phone?** Today there are five. Each gun starts on a sensible one either way (Cannon and Missile on Crowd, Railgun and Beam on Strongest).
   - (recommended) **Nine**: First, Last, Strongest, Weakest, Fastest, Support, Shielded, Armoured from your list, plus Crowd for the area guns; "Near" goes.
   - **Ten in two rows of five**: As in the mock-up: keeps "Near".
   - **Only your eight**: "Crowd" goes too; area guns aim at the first enemy.
7. **Is a run a campaign of 100 waves?** The same designed waves for everyone, a win screen at 100, and a good first run should be able to win.
   - (recommended) **Yes, with endless mode after the win**: Wave 100 is the goal; whoever wants goes on.
   - **Endless from the start**: Wave 100 is only a milestone.
   - **New random waves every run**: More variety, but waves cannot be calibrated one by one.
8. **Does today's boss, the Harvester, stay?**
   - (recommended) **As mini-boss on waves 10, 30, 50, 70, 90**: Between the five new bosses; later ones carry modifiers.
   - **Only the five new bosses**: Each comes twice.
   - **Retire it**: A boss only every twentieth wave.
9. **Can the biggest swarm waves be about 400 tougher enemies instead of 1,000?** Your specification mentions swarms of a thousand. The fight itself could compute them; a phone cannot draw them.
   - (recommended) **Yes**: At most 450 alive at once; a swarm wave is many, not a thousand.
   - **Try for more**: Needs a different way of drawing crowds; a project of its own.
10. **Do you accept the computed table of guns against enemies where it differs from yours?** At most two or three "++" in a row; Arc and Beam become the best answer to Runners; the Arc is weak against plating; Cannon and Missile are only so-so against a lone Juggernaut.
   - (recommended) **Accept the computed table**: Guns keep the characters of this page; the table follows from them.
   - **Keep your table**: The guns are tuned until the table matches yours.
