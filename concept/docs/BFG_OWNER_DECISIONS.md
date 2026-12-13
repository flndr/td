# BFG: the owner's decisions of 12 December 2026

The lead asked the owner every open design question in one sitting (after the plan preview, artifact "BFG next
update plan"). These answers are binding and override the reports in `next/`, the review's recommendations and the
lead's own settlement wherever they differ. Questions and options as the owner saw them are in `next/data/plan.json`
(the first ten) and in this file.

## Elements (being built)

| Question | The owner's answer |
|---|---|
| How is an element's tree paid? | **Its own element points**: one at every even level from 14 to 40, 14 in all. Never from the points of lanes, form and second weapon. |
| How much of a tree may a level-40 tower own? | **One whole branch, or two keystones** (14 points). Never all three keystones. |
| When may a tower change or remove its element? | **Between waves only.** Free, the element points come back. Not while a wave is running. |
| From which level? | **Level 14**, after the form (level 12). |
| Element statuses on enemies in a swarm (200 to 400 on screen)? | **A thin meter line on each**: every affected enemy shows its fullest element as a thin coloured line under its health bar, plus the colour at its feet. Marks only on elites, bosses and the tapped enemy. (The owner did not accept "colour only".) |
| One tap on a branch button in the tower panel buys the next rank during the fight? | **No** (not picked). The panel shows the element and its free points and opens the tree; steps are bought in the tree screen. |
| Spelling of names from the element specification | **British, as the game writes** ("Armour Dissolution"). |

## Guns and armour (planned, next after the elements)

| Question | The owner's answer |
|---|---|
| Should armour become a real wall? | **Yes, strong armour**: None 0, Low 1, Medium 4, High 8 standard bullets off every hit, a hit always keeps a quarter. |
| Should the six guns become much more different, forms included? | **Yes, guns and all 18 forms** move to the new ladders of fire rate, damage per hit and range; second weapons and synergies are re-tuned after. |
| "Arc / Beam" as one tower and "Plasma" as a sixth (the enemy specification's table)? | **Keep the game's six guns**: Gunner, Cannon, Missile Launcher, Railgun, Arc, Beam. No Plasma weapon. |
| Which table of guns against enemies leads? | **The owner's table is the target.** The guns are tuned until the measured table matches it. (The lead had recommended the computed table.) |
| The owner's table has one column "Arc / Beam" for two guns | **Together they cover it**: where the column says ++ or +, at least one of the two reaches it; the Arc stays the crowd and shield gun, the Beam the single-target gun. The Plasma column is dropped. |
| **13 December 2026**, after the Plasma preview (`next/PLASMA_PREVIEW.md`): add the Plasma? (overtakes the 12 December answers above on "No Plasma weapon" and on dropping the Plasma column) | **"add the plasma"**: Plasma is the seventh gun, as proposed (Plasma Lance, Plasma Field, Plasma Storm; 21 forms, 42 pairings), and the owner's table has its Plasma column again. Taken with it, as the preview recommended: **seven dock buttons in one row** at the same height, so the board never moves; **the shield role is shared with the Arc**, no number of the Arc changes (the Arc stays the crowd shield gun, the Plasma opens one shield and keeps it down); **fields: the strongest field of each tower counts** on an enemy, from at most two towers at once. "**Lance**" stands (a straight, concentrated strike). The glow is the artist's **rose-pink** (`#ff3a8c`); second-weapon hardware stays purple. Nothing else changes; the numbers go in as proposed and are not tuned. |
| May existing upgrades change name or rule where a word would mean two things? | **Yes.** One word, one meaning; every change is listed in the book. (Examples: "Static", "Shock"; the Sniper's bonus against "champions and bosses" becomes one against enemies with a lot of health.) |

## Waves, bosses, enemies (planned)

| Question | The owner's answer |
|---|---|
| Is a run a campaign of 100 designed waves? | **Yes: 100 waves, then endless.** The same waves for everyone, a win screen at wave 100, a good first run should be able to win, endless play after it for whoever wants. |
| Today's boss, the Harvester | **Mini-boss on waves 10, 30, 50, 70, 90**; the five new bosses on 20 (Leviathan), 40 (Aegis), 60 (Hive), 80 (Overlord), 100 (Colossus). |
| From which wave do stronger versions appear? | **Reinforced from wave 19** (replaces today's random elites), the other seven modifiers from wave 52. |
| Swarms of 1,000 units? | **About 400 tougher enemies** at most; 450 alive at once stays the limit. |
| How many targeting choices? | **Nine**: First, Last, Strongest, Weakest, Fastest, Support, Shielded, Armoured, plus Crowd for the area guns. Today's "Near" goes. Each gun starts on a sensible one. |
| Simplifications for reading (pick any) | Accepted: **the wave bar names the defence** (ARMOUR, SHIELD, CROWD ...); formation names only in the wave panel and the book. NOT accepted: one word "young" for all offspring (each parent's offspring keeps its own name); merging the modifiers Resistant and Unstoppable (they stay two); colour only in swarms (see above). |
| The concept pictures of the 13 enemies and five bosses | **Yes, use them.** They become game art when their turn comes. |
| What is built right after the elements? | **Sharper guns and real armour**, on today's enemies first. |

## Small things

| Question | The owner's answer |
|---|---|
| App icon (browser tab, home screen) from the BFG logo | **Yes.** |
| Delete the earlier games' pages from the site | **Yes** (they were unlinked but still reachable). |

## What follows from the answers (the lead's reading)

- Offspring names, one per parent, since "young" for all was not accepted: Splitter: **Splitlings** ("Fragments" would collide with an old Gunner synergy's fragments); Carrier:
  **Drones**; Broodmother and the Hive: **Hatchlings**; the Volatile modifier: **Sparks**.
- "The owner's table is the target" replaces the review's settlement A2/owner question 10: in the step "Sharper
  guns", each cell of the owner's table is a test with bots (one tower of the weapon and its forms against a lane
  of the enemy); the ladders of fire rate and damage stay, and the numbers move until the cells match. Where a
  cell cannot be reached without breaking a gun's character, the lead reports that cell to the owner instead of
  bending the gun silently.
- Going live still needs the owner's "Publish" every time.
