# BFG: the plan for the next update (the lead's settlement)

Written by the lead after the design round and its review (`next/REVIEW.md`). The owner sees the same content as a page: the artifact "BFG next update plan" (https://claude.ai/artifact/PNoksfiwgFyvj3WiJNQ4KZ). Sources: the owner's two specifications (`BFG_ENEMY_SYSTEM_OWNER_SPEC.md`, `BFG_ELEMENTS_OWNER_SPEC.md`), the reports in `next/`, the data in `next/data/` (`plan.json` is this document as data, `plan-overrides.json` the settled texts that replace report values, `elements-owner-trees.json` the eight trees read from the owner's specification). The page's generator is kept as `next/preview-build.ts.txt`.

**State.** Two different states. The element system is being built right now. Everything else on this page (enemies, waves, bosses, the changes to the six guns) is a plan and not in the game yet. You answered all open questions on 12 December; they are listed at the end, and the page is updated to them. Next after the elements: sharper guns and real armour.

## The plan in five lines

- **13 enemies instead of 7.** Five families, each enemy asks one clear question of your defence. Seven are today's enemies with sharper rules, six are new. You approved the concept models; they become game art when their turn comes.
- **Six guns that feel different.** From 12 small bullets a second (Gunner) to one huge slug every two seconds (Railgun). Armour becomes a real wall, shields a real second health bar, so the choice of gun matters.
- **Elements: eight, each with its own tree.** Fire, Frost, Poison, Corrosion, Electricity, Gravity, Radiation, Void. One per tower from level 14, 16 steps in three branches, paid from element points of their own. Combinations between towers come from the fight itself. In work now.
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
| Offspring | Splitter: 3 Splitlings at 30% health; Carrier: 10 Drones at 10%; Broodmother: 2 Hatchlings every 4 s, 12 at most, at 10%; all walk at 80% of a Grunt; they pay nothing, the parent pays for all |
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
- **Offspring.** Splitters break into 3 Splitlings, Carriers release 10 Drones on death, Broodmothers lay 2 Hatchlings every 4 seconds (12 at most). Offspring are slow, appear behind the parent, never spawn themselves, and the blast that killed the parent does not hit them.

Fixed for all of them: enemies never disable, damage, weaken or re-aim a tower; every defence leaves at least 12.5% of a hit; every repair has a cap; status effects on tough enemies get shorter, never zero.

## Elements

This part is your second specification and is being built now. A tower takes one element after its form, from level 14. The pick is free and gives the element's base effect; its tree is paid from element points of their own (one at every even level from 14 to 40, 14 in all), so an element never competes with lanes, form and second weapon. A branch is bought in order and ends in a keystone; 14 points are one whole branch, or two keystones by the shortest way, never all three. The element can be changed or removed between waves, free. Tap an element for its three branches.

- **The weapon delivers, the element decides.** How strongly a tower applies its element depends on its share of damage, not on how often it fires: a Gunner and a Railgun fill the same meter in about the same time.
- **Combinations come from the fight.** There are no written reactions. Gravity pulls enemies together, so a Poison pool or a Fire blast catches more of them; Corrosion strips armour for everyone; Frost keeps them inside Electricity's chains.
- **Bounded on purpose.** Every chain, spread and explosion has a counter and a limit; one enemy holds one state per element, shared by at most four towers; Gravity moves enemies only along the lane and never forward.

Build decisions: `next/ELEMENTS_BUILD.md`.

## Order of work

Elements first; they are built on today's enemies and get re-measured when the new enemies arrive. Then sharper guns and real armour, as you decided: the largest balance move, early and alone, so its effect is visible before new enemies blur it.

1. **Elements (in work now)** (running): foundation and Poison as the pilot; then the other seven elements, the screens and the effects in parallel; bots that pick elements, balance, stress test at 450 enemies.
2. **One table of truth** (small): every settled number of this page and your gun table in one data file; the weapon model and the wave generator run again on it.
3. **Split the fight code** (medium, invisible to you): today's one large file becomes parts for damage, targeting, abilities, spawning; bots must play exactly as before.
4. **Sharper guns on today's enemies** (large: the biggest balance move): the three ladders, real armour, shields that come back fast, the Railgun's wind-up, nine targeting choices; tuned with bots until the measured table matches yours; all 18 forms and 60 synergies measured again.
5. **The first six enemies and the wave generator** (large): Grunt, Swarm, Runner, Bulwark, Sentinel, Juggernaut; wave bar and enemy card; a measurement on a real phone.
6. **The other seven enemies** (large): Splitter, Revenant, Carrier, Medic, Broodmother, Guardian, Phantom; their game art baked from the concept models.
7. **Stronger versions and all formations** (medium): 8 modifiers, Enhanced, Elite, Champion; the 100 waves calibrated formation by formation with bots.
8. **Bosses and the end of the campaign** (large (art memory is the limit)): Leviathan, Aegis, Hive, Overlord, Colossus; the wave-100 win screen and endless mode.
9. **Book and website** (small each time): every chapter generated from the game's own data, after each step, not only at the end.

### What could go wrong

- The new armour and the new fire rates move every form, second weapon and synergy at once: 215 mechanics and 60 synergies were tuned to today's rhythm. This is weeks of re-tuning, which is why it gets its own step and is measured per build.
- Wave difficulty rests on computed threat costs nobody has played. One wrong cost makes a formation a wall or a walkover, so each formation is calibrated with bots before it joins the mix.
- The phone. About 80 things to recognise by wave 100 instead of 19 today (you kept the offspring names and both status modifiers), and five bosses whose pictures must fit in memory one at a time. If a first playtest says "too much to read", the remaining cuts are the first lever.

## What the owner decided (12 December 2026; see also BFG_OWNER_DECISIONS.md)

You answered these on 12 December. Your choice is marked; where it is not the one I recommended, the plan above follows yours.

1. **Should armour become a real wall?** A heavily plated enemy shrugs off three quarters of every small bullet; you need a big gun, an armour-piercing form, or Corrosion.
   - (THE OWNER'S CHOICE) **Strong armour**: Guns differ because armour punishes small hits.
   - **Light armour as today**: Simpler, but the six guns stay close to each other.
2. **Should the six guns become much more different, forms included?**
   - (THE OWNER'S CHOICE) **Yes, guns and forms**: Base guns and all 18 forms move to the new ladders; second weapons and synergies are re-tuned after.
   - **Only the base guns**: Forms keep today's rhythm.
   - **Keep today's guns**: No change to weapons.
3. **"Arc / Beam" as one tower and "Plasma" as a sixth?**
   - (THE OWNER'S CHOICE) **Keep the game's six guns**: Gunner, Cannon, Missile Launcher, Railgun, Arc, Beam. No Plasma weapon.
   - **Add Plasma as a seventh gun**: A new weapon with three forms.
   - **Merge Arc and Beam, add Plasma**: Exactly the table's six.
4. **Which table of guns against enemies leads?**
   - (the lead had recommended this) **The computed table**: The table follows from the guns' characters.
   - (THE OWNER'S CHOICE) **Your table is the target**: The guns are tuned until the measured table matches yours.
5. **How do Arc and Beam follow the one "Arc / Beam" column?**
   - (THE OWNER'S CHOICE) **Together they cover it**: Where the column says ++ or +, at least one of the two reaches it.
   - **Both match the column**: Arc and Beam get the same strengths.
   - **Two separate columns from you**
6. **May existing upgrades change name or rule where a word would mean two things?**
   - (THE OWNER'S CHOICE) **Yes, change them**: One word, one meaning; every change is listed in the book.
   - **Keep old upgrades as they are**: New things get other names.
7. **How is an element's tree paid?**
   - (THE OWNER'S CHOICE) **Its own element points**: One at every even level from 14 to 40, 14 in all.
   - **The same build points**: Elements compete with lanes, form and second weapon.
8. **How much of its tree may a level-40 tower own?**
   - (THE OWNER'S CHOICE) **One branch or two keystones**: 14 points.
   - **One branch plus a keystone**: About 20 points.
   - **All but one keystone**: About 26 points.
9. **When may a tower change or remove its element?**
   - (THE OWNER'S CHOICE) **Between waves only**: Free, the points come back.
   - **At any time**
   - **Never**
10. **From which level can an element be taken?**
   - (THE OWNER'S CHOICE) **Level 14**: Two levels after the form.
   - **Level 12, with the form**
   - **Level 16**
11. **How do element statuses show in a swarm?**
   - (THE OWNER'S CHOICE) **A thin meter line on each enemy**: The fullest element as a line under the health bar, plus colour at the feet; marks on elites, bosses and the tapped enemy.
   - **A small mark on each**
   - **Colour only**
12. **One tap on the board buys an element step during the fight?**
   - (the lead had recommended this) **Yes**: The panel's branch buttons buy the next rank at once.
   - (THE OWNER'S CHOICE) **No**: The panel shows the free points and opens the tree; steps are bought there.
13. **Is a run a campaign of 100 designed waves?**
   - (THE OWNER'S CHOICE) **100 waves, then endless**: A win screen at 100, a good first run should be able to win.
   - **Endless from the start**
   - **New random waves every run**
14. **What happens to today's boss, the Harvester?**
   - (THE OWNER'S CHOICE) **Mini-boss on 10, 30, 50, 70, 90**: Between the five new bosses.
   - **Only the five new bosses**
   - **A boss only every 20 waves**
15. **From which wave do stronger versions appear?**
   - (THE OWNER'S CHOICE) **Reinforced from 19, the rest from 52**: Reinforced replaces today's random elites.
   - **All from wave 51**: As in your specification.
16. **Swarms of 1,000 units?**
   - (THE OWNER'S CHOICE) **About 400 tougher enemies**: At most 450 alive at once.
   - **Try for 1,000**
17. **How many targeting choices?**
   - (THE OWNER'S CHOICE) **Nine**: First, Last, Strongest, Weakest, Fastest, Support, Shielded, Armoured, plus Crowd for the area guns; "Near" goes.
   - **Ten**
   - **Only your eight**
18. **Which simplifications for reading do you accept?** You picked one of four.
   - (THE OWNER'S CHOICE) **The wave bar names the defence**: Formation names only in the wave panel and the book.
   - **All offspring are called "young"**: Not accepted: each parent's offspring keeps its own name.
   - **Merge Resistant and Unstoppable**: Not accepted: they stay two modifiers.
   - **Swarms show colour only**: Not accepted: see the meter line above.
19. **Are the concept pictures of enemies and bosses the right direction?**
   - (THE OWNER'S CHOICE) **Yes, use them**: They become game art when their turn comes.
   - **Enemies yes, bosses again**
   - **No**
20. **What is built right after the elements?**
   - (THE OWNER'S CHOICE) **Sharper guns and real armour**: On today's enemies first.
   - **The new enemies first**
   - **Stop after the elements**
21. **Small things** You picked three of four.
   - (THE OWNER'S CHOICE) **App icon from the logo**: Browser tab and home screen. In work.
   - (THE OWNER'S CHOICE) **Delete the earlier games' pages**: In work.
   - (THE OWNER'S CHOICE) **British spelling in step names**: "Armour Dissolution".
   - **One tap spends in the fight**: Not picked (see above).
