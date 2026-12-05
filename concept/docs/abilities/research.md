# Tower abilities: outside view (research)

Author: outside-view researcher. Inputs read: ABILITIES.md, AGES.md, BRIEF.md, `PERKS` in /home/user/td/src/config.ts.

## How this was researched, and how far to trust it

- **No page could be opened.** Every fetch failed at DNS in this environment (tried bloons.fandom.com, www.bloonswiki.com, www.gamedeveloper.com; the tool reports these hosts are outside the session's allowed network). Everything below comes from **search-engine excerpts** of the cited pages, not from reading the pages. Treat every citation as "seen in a search excerpt of this URL".
- Where a claim rests only on my own knowledge of the game and no excerpt confirmed it, it is marked **unverified (memory)**.
- Where sources disagreed, I say so.

Volume arithmetic for this game (my own, from AGES.md): a Stone-Age family has 5 age steps (Stone to Future), Marksman and Rally 4, Plague 3, Storm 2. Distinct (family, age-step) decision points per run: 4x5 + 2x4 + 3 + 2 = **33**. Picks if every tower is pushed: up to 40 x 5 = **200**. Realistic busy run (my guess): 20-30 towers advanced on average 2-3 times = **50-90 ability picks**, on top of perk picks on every level-up. This gap between 33 distinct decisions and up to 200 interruptions is the core of the recommendation.

---

## 1. How well-regarded games let the player specialise one tower or unit

### a. Branching paths where choosing one limits another: Bloons TD 6
- Mechanism: every tower has three upgrade paths of five tiers each. A tower can use only two of the three paths; one path may go to tier 5 (or 3, 4), the other is then capped at tier 2. Players write builds as three digits, e.g. 0-2-5 (path 1 none, path 2 at tier 2, path 3 at tier 5). Source: https://www.bloonswiki.com/Bloons_TD_6_(mobile), https://steamcommunity.com/app/960090/discussions/0/3280321473013637593 (forum restatement), https://bloons.fandom.com/wiki/File:302DartMonkeyCrosspathImage.jpg.
- Only one of each tier-5 upgrade may exist on the board at a time (with a few named exceptions). Source: https://www.bloonswiki.com/Crossbow_Master_(BTD6).
- Some towers break the rule as "crosspath hybrids"; Paragons merge maxed towers. Source: https://bloons.fandom.com/wiki/File:302DartMonkeyCrosspathImage.jpg (excerpt).
- What players say: some mid/late upgrades "fall off" as enemies get tougher (named: M.O.A.R. Glaives, Bloontonium Reactor, Crossbow Master); there are recurring "worst upgrades that need a buff" threads; and players argue low tiers exist mainly as stepping stones. Sources: https://steamcommunity.com/app/960090/discussions/0/3485249057149532997, https://steamcommunity.com/app/960090/discussions/0/3485249057162787877 (player opinion, older patches).
- Take-away: fixed, learnable paths produce a shared vocabulary ("0-2-5") and planning, at the price of a known meta and some dead options. The crosspath rule is powerful but needs explaining; it is the part new players stumble on (my judgement; the excerpts only show that it confuses forum posters enough to ask).

### b. Fixed choice of two specialisations at the top tier: Kingdom Rush
- Mechanism: in Kingdom Rush (2011) each of four tower types has three linear levels, then a choice between two level-4 towers, each of which then has its own purchasable skills. Example artillery: "500mm Big Bertha" (slow, 3.5 s reload, big blast) vs "Tesla x104" (2.2 s, chain lightning); barracks: Holy Order (armoured healing paladins) vs Barbarian Mead Hall (only barracks unit with a ranged attack, can hit flyers). Sources: https://www.Wikipedia.org/wiki/Kingdom_Rush, https://kingdomrushtd.fandom.com/wiki/Artillery_Towers, https://kingdomrushtd.fandom.com/wiki/Barbarian_Mead_Hall.
- Frontiers and Origins kept the two-way branch; Vengeance dropped it, which some players regret. No developer reason was found. Ironhide later wrote that in past games "a tower's in-game upgrade path could only hold so much". Sources: https://steamcommunity.com/app/1367550/discussions/0/2966147052008017656, https://www.ironhidegames.com/News/Details/502.
- Take-away: two clearly different flavours, each with a strong identity and different visuals, is the cleanest, most beloved form of tower specialisation. Two options are enough when they really differ.

### c. Choice from a menu at a building upgrade: Thronefall
- Mechanism: when a tower reaches level 3 the player picks one of four upgrades (a fan wiki says four; a patch note says the level-2 step also sets targeting priority). Sources: https://throne-fall.github.io/game-content/buildings/tower.html, https://steamdb.info/patchnotes/13789489. Details unverified (sources conflict on what happens at level 2).
- Take-away: a fixed menu at a building's upgrade moment, the closest existing analogue to our "age step plus pick".

### d. Random draws per run or per weapon: Hades (Daedalus Hammer), Archero, Rogue Tower
- Hades: a Daedalus Hammer offers three random modifications for the current weapon; the player takes one. Normally about two hammers per run. Offers cannot be rerolled (unlike boons). Some hammer upgrades are mutually exclusive with others. The Anvil of Fates (shop item) removes one hammer upgrade at random and grants two new random ones. Sources: https://maxroll.gg/hades-2/guides/hades-2-daedalus-hammer-upgrades, https://hades.fandom.com/wiki/Daedalus_Hammer, https://hades.fandom.com/wiki/Anvil_of_Fates, https://hades.wiki.fextralife.com/Daedalus+Hammer. (Two per run in Hades 1 is stated by one source; another says "about two"; partly unverified.)
- Archero (mobile): each level-up offers three random skills; one guide complained that originally "you are only given the names of the skills and the description will only appear after you have chosen". Source: https://www.levelwinner.com/archero-ultimate-guide-tips-hints-strategies-to-dominate-your-enemies/. A run-start "Glory" talent lets you pick one of three random skills before the run. Same source.
- Rogue Tower: random upgrade and unlock cards during a run, "over 400 unique cards and upgrades", cards build or upgrade towers. Whether a card targets one tower or all was not confirmed. A community mod adds banishing cards, i.e. players wanted control over the pool. Sources: https://store.steampowered.com/app/1843760/Rogue_Tower, https://thunderstore.io/c/rogue-tower/p/AgusBut/BanishCards/.
- Take-away: random per-unit draws work when there are few such events per run (Hades: ~2) and each is a highlight. Nobody found does random per-unit draws dozens of times per run.

### e. Evolutions that need a combination of picks: Vampire Survivors, Survivor.io, Hades duo boons, Teamfight Tactics
- Vampire Survivors: a weapon at max level (8) plus a specific passive item (sources disagree whether the passive needs level 1 or max), then a chest from an elite/boss, turns the weapon into its evolved form. Some evolutions need several passives. A banished weapon can no longer evolve. Sources: https://vampire-survivors.fandom.com/wiki/Evolution, https://www.pcgamer.com/au/vampire-survivors-evolve-weapons-evolutions-guide, https://steamcommunity.com/app/1794680/discussions/0/3201496916541636054. The whole community leans on external evolution charts (many guide sites exist for exactly this: https://twinfinite.net/2022/10/vampire-survivors-evolution-chart/), which is itself evidence that the in-game explanation is not enough for many players.
- Survivor.io (mobile clone): evolutions pair an active skill with a passive ("Durian level 5 + fuel level 1 unlocks Caltrops"); evolved items have a different card outline. Source: https://www.bluestacks.com:443/blog/game-guides/survivor-io/sio-skills-evolution-guide-en.html, https://www.allclash.com/survivor-io-evo-skill-guide-tier-list/.
- Hades duo boons: offered only if you hold a qualifying boon from each of two gods. In Hades II you can view duo requirements in-game after an unlock ("Insight"). Sources: https://www.fandomspot.com/hades-best-duo-boons/, https://dotesports.com/hades/guides/best-duo-boons-in-hades-2-ranked.
- TFT augments: a "pick 1 of 3" with one reroll per individual augment card (introduced Set 9 so players can "compare augments to each other rather than rerolling the entire selection"). Source: https://teamfighttactics.leagueoflegends.com/en-gb/news/game-updates/runeterra-reforged-mechanics-overview. (TFT item recipes, two components to one item, three items per champion: unverified (memory), the search did not confirm.)
- Take-away: combination rewards are the most memorable moments in these games, and the most common complaint is not knowing the recipe. Games that show the requirement in-game (Hades II Insight) fare better than games that leave it to wikis.

### f. Units that accumulate several small traits: Monster Train, Darkest Dungeon, XCOM 2
- Monster Train 2: each unit has two upgrade slots by default (an artifact can add more); "stones" bought at the Merchant of Steel add effects such as +14 attack, Multistrike 1, Quick; once applied, permanent. Monster Train 1 had capacity-changing stones. Sources: https://www.destructoid.com/how-to-upgrade-units-in-monster-train-2/, https://bo3.gg/games/articles/how-to-upgrade-units-in-monster-train-2.
- Darkest Dungeon: each hero has up to 5 positive and 5 negative quirks, gained randomly; new ones replace old unless locked; up to 3 positives can be locked at a cost; negatives lock themselves over time. Darkest Dungeon II cut this to 3 quirks per hero. Sources: https://darkestdungeon.wiki.gg/wiki/Quirk, https://darkestdungeon.wiki.gg/wiki/Quirks_(Darkest_Dungeon_II), https://steamcommunity.com/app/262060/discussions/0/1640916564829995031.
- XCOM 2 (base game): at each promotion the soldier picks one of two class abilities ("Since XCOM: Enemy Unknown, progression has been a binary choice: which of these two skills do I want"). War of the Chosen added ability points to buy skipped abilities or random cross-class abilities. Sources: https://xcom.com/news/xcom-2-war-of-the-chosen-soldier-bonds-and-new-skills/amp, https://xcom.fandom.com/wiki/Soldier_(XCOM_2).
- Take-away: the sequel trimmed (DD2: 5+5 to 3) or kept slot counts low (MT2: 2). The XCOM "one of two per rank" over ~6 ranks is the closest analogue to "one ability per age over 5 ages", and it is famous for making each soldier feel personal.

---

## 2. Fixed choices versus random offers

| | Fixed menu (Kingdom Rush, BTD6, XCOM 2 base) | Random draw (Hades hammer, Archero, Vampire Survivors) |
|---|---|---|
| Learnability | High; players learn names and plan ahead | Lower; each offer must be read |
| Planning | Full; builds get names ("0-2-5") | Partial; you adapt to what comes |
| Replay value | Lower; a meta forms | Higher; each run differs |
| "Always pick the same one" | Real risk; known weak options die (BTD6 worst-upgrade threads above) | Masked by randomness |
| Feeling cheated | Never | Yes; hence rerolls, banishes, pity |
| Cost of many repetitions | Low: the 10th time takes a second | High: every offer is a fresh read |

Sources for the cells: section 1; the "players do an internal value calculation and pick whatever they perceive as biggest advantage" finding is from a replayability thesis: https://vbn.aau.dk/ws/files/551420363/REPLAY_AFTER_DEATH___Christian_Mohlenberg__Experience_Design_Thesis.pdf. The rest of the table is my synthesis.

Hybrids that exist:
- **Reroll, skip, banish**: Vampire Survivors offers Reroll (new set), Skip (take XP instead), Banish (remove an item from the pool for the run, up to a limit); "Seal" (meta upgrade) pre-banishes before a run. Sources: https://primagames.com/tips/how-banish-works-in-vampire-survivors-explained, https://primagames.com/tips/how-to-unlock-seal-in-vampire-survivors.
- **Per-card reroll**: TFT, one reroll per card (source above).
- **Lock**: Brotato lets you lock shop items for free; locked items survive rerolls and the next wave. Source: https://brotato.wiki.spellsandguns.com/Shop.
- **Pity rule**: Slay the Spire's rare-card offset starts at -5%, rises 1% per common card shown, resets on a rare, capped at +40%; base rare chance 3% (normal fights). Source: https://slay-the-spire.fandom.com/wiki/Card_Rewards, https://slaythespire.wiki.gg/wiki/Cards.
- **Guaranteed categories**: boss rewards in Slay the Spire always include rares (same source). Our own game already does this: a guaranteed epic perk pick on reaching a new tech level (AGES.md).
- **Banking**: Nova Drift lets you leave upgrade points unspent, and "Ataraxia" rewards unspent points; players use it to wait for rerolls. Source: https://pixeljam.itch.io/nova-drift/devlog/432409/enemies-20-part-2.
- **Fixed then random**: XCOM 2 War of the Chosen keeps the fixed two-way tree but adds a random cross-class column (source above).

---

## 3. How many options, how often

- **Three is the genre default** (Slay the Spire, Hades boons and hammers, Archero, TFT, Vampire Survivors 3-4, Brotato 4). Source for Brotato 4: https://brotato.wiki.spellsandguns.com/Upgrades; Slay the Spire: https://slay-the-spire.fandom.com/wiki/Card_Rewards. No source argued why three is optimal; it is convention.
- **Choice overload**: a Game Developer article says overload tends to begin above about seven options and hits newcomers hardest; remedies are fewer options, grouping into categories, or easing decisions for newcomers. Source: https://www.gamedeveloper.com/design/spoiled-for-choice-the-psychology-of-choice-overload-in-games-and-how-to-avoid-it (excerpt only).
- **Hick's law**: decision time grows logarithmically with the number of equally likely options; the commonly cited misreading is that fewer is always better; "the real villain is usually search and decision anxiety, not raw count". Source: https://lawsofux.com/hicks-law/ and the Yu-kai Chou piece https://yukaichou.com/gamification-analysis/hicks-law-choice-reaction-time-options/. My reading for us: reading cost, not option count, dominates; 90-character lines times three cards times 75 picks is the real load.
- **Interruptions**: player comments on survivor-likes complain about full-screen level-up pop-ups during combat and about clicking a menu option by accident when a pop-up appears mid-attack; one developer agreed the talent window should open only on player input. Others prefer Vampire Survivors-style pause-to-choose over timed shops. Sources: https://itch.io/post/8843536, https://itch.io/post/9956738, https://itch.io/post/6228623 (anecdotal, cannot tell which excerpt is which post). Nova Drift players say the upgrade screen "frequently takes you out of the game for several seconds" (source: https://steamcommunity.com/app/858210/discussions/0/600777519165081092, excerpt).
- **Ways games keep picks fast**:
  - Auto-pause on the pick (Vampire Survivors; liked, see above).
  - Defer to a natural break: Brotato collects all level-ups during a wave and presents them at the end of the wave. Source: https://brotato.wiki.spellsandguns.com/Experience (excerpt: "at the end of each wave you ... select the Upgrades you have earned from Leveling Up").
  - Bank and spend later: Nova Drift (above).
  - Auto-pick: Vampire Survivors has an "Always random" option for over-level weapon upgrades (player report: https://steamcommunity.com/app/1794680/discussions/0/4634860720019805325); Megabonk players wrote auto-upgrade mods with a priority list (https://thunderstore.io/c/megabonk/p/anro/AutoUpgrade/). Both are evidence the demand exists.
  - Player-opened window instead of a pop-up (itch.io developer reply above).

---

## 4. Ability design pitfalls

- **Number-only upgrades feel boring.** "Great core gameplay brought down by boring numerical upgrades like +10% damage, +10 HP" (player post, https://steamcommunity.com/app/2605790/discussions/0/4358997997658938531). A design guide says items should create "distinct, transformative builds" (https://bugnet.io/blog/how-to-design-a-roguelike-item-and-synergy-system). Our brief already forbids these; our run-wide PERKS are mostly number upgrades, which is fine because abilities are where behaviour changes.
- **Useless or trap options.** "A well-designed roguelike should have no useless items" (Patrick Casey, https://gamedeveloper.com/design/roguelike-item-and-monster-design-revisited). A "mechanic trap" is one "designed to look beneficial to the player but doesn't provide appropriate benefit" (https://gamedeveloper.com/design/kgd---avoiding-design-traps-in-game-mechanics). BTD6 has a standing "worst upgrades" discussion and upgrades that fall off late (section 1a).
- **Mandatory options / dominant picks.** Players run an internal value calculation and take whatever looks biggest (thesis above). With a fixed menu, any option that is strictly best will be taken every time and the other two become reading noise.
- **Trade-offs nobody takes.** No source found that measured this directly. My judgement from the thesis finding: players avoid a visible minus unless the plus is visibly larger and on-theme. "Half range, triple fire rate" works when the number on the card makes the net gain obvious.
- **Options that fall off with scaling.** BTD6 names upgrades that lose value as enemies get tougher (section 1a). Endless scaling to wave 151+ makes this our biggest balance risk: anything flat (flat damage, flat bonus hits) dies by the Modern age.
- **Synergies nobody finds.** Vampire Survivors evolutions are learned from external charts (section 1e); Archero originally hid the description until after picking (section 1d). Hades II added in-game requirement display for duo boons. Rule: if a combination matters, the card must say so.
- **Performance in swarm games.** Vampire Survivors players report late-game lag from projectile counts and screens going black from one build's effects; the developer added a "GPU lag fix" launch mode; players ask for per-weapon caps on displayed projectiles and toggles to hide effects; another dev wrote "way too many projectiles for any computer to handle". Sources: https://steamcommunity.com/app/1794680/discussions/0/4631482569784862180, https://vip-develop.gamepur.com/?p=454871, itch.io developer post (one of https://itch.io/post/9259108 / https://itch.io/post/6365176). For us: multishot x pierce x ricochet x 40 towers x 450 enemies multiplies; visual clutter also hides the warm/cool readability rule.
- **Too many slots / traits.** Darkest Dungeon II cut quirks from 5+5 to 3; Monster Train 2 keeps 2 slots (section 1f). More accumulated traits per unit is not automatically better; five per tower is at the high end and only works if each is visible and named.
- **Keyword soup.** Slay the Spire added small keyword icons to cards so players "could see at a glance if a card Exhausts, Retains ..." without reading (https://slaythespire.wiki.gg/wiki/Talk:Cards, developer changelog quoted there); StS2 underlines keywords with tooltips (https://metabot.gg/en/slay-the-spire-2/guides/keywords-terms-glossary).

---

## 5. The screen

What the sources support:
- **Touch has no hover.** Long-press tooltips should be an enhancement, never the only route to needed information; a control that already acts on tap needs a separate help affordance (an info button); about 0.5 s hold; a drag beyond a threshold cancels the hold. Sources: https://flook.co/blog/mobile-tooltip-best-practices, https://www.oracle.com/webfolder/ux/mobile/pattern/displaygesture.html, https://developers.meta.com/horizon/design/touch_bp/, https://smashingmagazine.com/2021/02/designing-tooltips-mobile-user-interfaces.
- **One-handed reach.** Hoober observed 49% one-handed, 36% cradled, 15% two-handed; thumb use dominates; reach is best in the lower-middle of the screen and worst at the top corners. Sources: https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php, https://smashingmagazine.com/2020/02/design-mobile-apps-one-hand-usage/.
- **Show the description before the choice** (Archero complaint above).
- **Keyword icons** so a card can be scanned without reading (Slay the Spire, above).
- **Distinct frame for special cards**: Survivor.io evolution cards have a different outline (source above); Hades uses rarity colour borders (common white, rare blue, epic purple, heroic red: https://www.dbltap.com/posts/hades-boon-rarity-guide-to-standard-and-special-boons-01ek30qqebzt).
- **Show combination requirements in-game** (Hades II Insight, above).
- **Accidental taps** when a pop-up appears under a finger (itch.io comments above), so no pick should be confirmed by the same tap that opened it.

From memory, unverified (no excerpt confirmed the layout):
- Hades boon cards show the icon left, name and rarity, one or two lines of text, and the key number; when a boon is upgraded the old value and new value are shown with an arrow. (Not confirmed by search; a Hades II mod "Improved Boon Info UI" exists that refines this, https://thunderstore.io/c/hades-ii/p/SMarBe/Improved_Boon_Info_UI/v/1.2.0/.)
- Vampire Survivors level-up cards show icon, name, level ("New!" or "Level 3"), one line of text; held items that would complete an evolution are indicated in the inventory and in the in-game collection after first discovery.
- Kingdom Rush shows a ring of round icons around the tapped tower; tapping an icon selects it and shows its description and price, a second tap on the same icon buys. The excerpt confirms "tap on any one of your towers and then on the appropriate upgrade icon" (https://www.gamezebo.com/walkthroughs/kingdom-rush-frontiers-walkthrough/); the tap-twice confirm is from memory.
- BTD6 opens a side panel with the three paths stacked as rows, each row showing the owned tiers as filled pips, the next upgrade's icon, name and price; locked paths are greyed with a lock. Landscape only on phones.

---

## Recommendations for this game

Legend: **[S]** follows from a source above; **[J]** my own judgement.

### (a) Fixed versus random, and how many options

1. **Fixed menu per family and age step, three options.** Each (family, age step) has the same three abilities in every run. [S] Fixed menus are learnable and plannable (Kingdom Rush, BTD6, XCOM 2); random per-unit draws only appear in games with ~2 such events per run (Hades). [J] With up to 200 picks, a random draw would force a fresh read every time; a fixed menu means the 2nd to 40th Shooter at the same age costs one glance. Randomness already lives in the run-wide perk pick, which stays.
2. **Three, not two or four.** [S] Three is the genre default and well under the ~7 overload threshold. [J] Two (Kingdom Rush) is enough only when both are big identities; with five steps, three gives each tower room to become "its own build" (AGES.md). Four does not fit a portrait sheet without scrolling.
3. **Shape of the menu per family** [J]:
   - Each age step offers three *different directions* (e.g. for the Shooter at Bronze: "spread", "pierce", "speed"), not three strengths of one idea.
   - At least one option per step should be a **rank-up of an earlier pick** where the family's list allows it ("Double Shot" at one age, "Triple Shot" offered at a later age only if Double Shot is owned). This is the cheap, legible way to get the brief's "double, then triple shot" and the absurd Future builds without a combination-recipe system.
   - The Future step should contain the family's showpiece (an evolution-like capstone) whose requirement is printed on the card ("Needs: Double Shot"). [S] Evolutions are the memorable moments but must be explained in-game (Vampire Survivors vs Hades II).
   - If a required earlier pick is missing, swap in a fallback so the player always sees exactly three cards. [J]
4. **No reroll, no banish, no pity** for abilities. [J] Those exist to soften randomness; a fixed menu has nothing to soften. One exception worth considering later: a "Respec" at a high price to swap one ability of a tower (analogue of the Anvil of Fates [S]), because a wrong pick on a tower you have poured gold into hurts more than in a 30-minute roguelite.

### (b) Keeping interruptions bearable with 40 towers

The key fact [J]: the age step is bought by the player with a tap; unlike a level-up it is never a surprise. So the pick should be *part of the purchase*, not a pop-up.

1. **Pick in the tower panel at the moment of advancing.** Tapping "Advance to Archer Tower" pauses the game and slides the pick sheet up from the bottom of the tower panel, where the thumb already is. [S] Pause-to-choose is liked; pop-ups that appear under a finger mid-action are disliked.
2. **"Remember for this family" default.** Each card shows a small "Last time" tag on whatever the player chose the last time they advanced this family to this age. A toggle on the sheet, "Always take this for <family> at <age>", turns later advances of that family at that age into a one-tap purchase with a toast ("Archer Tower: Double Shot"), no sheet. Settings can clear these. [S] demand for auto-pick exists (Vampire Survivors "Always random", Megabonk mods). [J] This caps real decisions at the 33 (family, age) points per run instead of up to 200.
3. **"Decide later" is allowed.** The tower advances immediately (gets its power step and new form); the ability socket shows a pulsing "!" and a small badge sits on the tower on the board. Tap the tower any time to pick. [S] banking/deferring (Nova Drift, Brotato end-of-wave) and the "let the player open the window" request. [J] Unpicked abilities cost nothing except the missing ability, so there is no penalty to postponing.
4. **Bulk advance.** When the player uses x10/Max on a tower and crosses an age step, stop at the age step (do not chain two age steps in one tap). [J] Avoids two stacked sheets and accidental skipping of a choice.
5. **Never stack modals.** If a level-up perk pick and an ability pick coincide, show the one the player triggered (the ability) first, then the perk; the perk sheet says "1 more pick" in its header. [J]
6. **Level-up perks: optional queue at end of wave.** Not in scope of this brief, but because ability picks add load, consider Brotato's rule for the run-wide perks: level-ups during a wave are collected and offered between waves (waves here are on a timer, so "between" = the short gap, or immediately if the player is already paused). Mark as a separate decision for the player. [S] Brotato; [J] for applying it here.
7. **Speed of the sheet itself**: open in under 200 ms, no reveal animation longer than that, cards readable without scrolling, confirm in the same thumb area every time. [J]

### (c) Rules the ability list should follow

Each line notes its basis.

1. Each of the three options at an age step changes *behaviour or placement*; none is a pure stat bump. [S] boring-number complaints; brief.
2. Within one step, the three cards point in three different directions, so that none is strictly dominant for every tower; it should depend on where the tower stands or what it already owns. [S] players take the perceived biggest advantage; dominant options kill fixed menus.
3. No trap trade-offs: the plus must be visibly larger than the minus, in the same unit, on the card (e.g. "Range 0.5x, fire rate 3x"). [J] from the trap-option sources.
4. Scale with the tower, never flat: express effects as multiples of the tower's own damage, rate, range, or as counts (targets, jumps, shells), so nothing falls off by wave 150. [S] BTD6 fall-off.
5. Names hold across forms: a mechanical name ("Twin Shot", "Pierce", "Cluster") rather than an object ("Double Arrow"), or an explicit per-form name table. [J] from brief.
6. Card text: name 1-3 words, one sentence of at most ~70 characters (the brief says 90; 70 fits two lines at 15 px on 390 px with an icon), plus one numbers line. [J]
7. Any combination must be printed on both cards: the enabler says "Leads to: Triple Shot (Industrial)", the capstone says "Needs: Double Shot". No hidden recipes. [S] Vampire Survivors vs Hades II.
8. Every ability has one keyword tag from a small fixed set (e.g. Multi, Pierce, Area, Slow, Chain, Status, Range, Economy, Boss) with an icon, reused across families. [S] Slay the Spire keyword icons; grouping reduces overload.
9. Visible on the board: each ability adds one readable mark (projectile shape, colour accent, an emblem pip on the tower base). Five picks = up to five pips under the age badge. [J] from brief.
10. Performance budget per ability, stated in the list: multiplying projectiles is capped by a per-tower projectile budget (e.g. multishot spreads damage across fewer visual projectiles beyond N; pierce/ricochet hit via one beam/segment test rather than spawning projectiles); split effects (cluster, chain) cap their children and share one fx pool. Visual effects degrade before the simulation does. [S] Vampire Survivors lag and clutter.
11. Mutually exclusive pairs are explicit and rare. If two abilities cannot coexist, the second card is replaced by the fallback rather than shown greyed. [S] Hades hammer exclusivity; [J] for the handling.
12. Five sockets per tower at most, and families that start later (Plague, Storm) get their best options earlier so they are not weaker in total. [S] slot trimming in DD2/MT2 for the "don't go higher"; [J] for the rest.

### (d) Layouts for a 390 x 844 portrait screen

Assumptions: safe areas take ~47 px top and ~34 px bottom; the board is roughly the upper 560 px; the existing tower panel slides up from the bottom. Touch targets at least 44 px. [S] thumb reach favours the lower-middle; [J] for exact sizes.

**1. Ability pick sheet (opens on "Advance to <form>")**

```
y=0   ┌───────────────────────────────────┐
      │ board (dimmed 40%, NOT hidden)    │  the advancing tower stays lit,
      │   the tower is centred if needed; │  with its range ring; preview
      │   preview of the selected card    │  plays on it (see below)
      │   plays here                      │
y≈330 ├───────────────────────────────────┤
      │ ◄ Archer Tower  BRONZE  ·  pick 2/5 │ header 44 px: new form name, age
      │ Owned: [◎Pierce]                  │ chip, which pick; owned row 32 px
      ├───────────────────────────────────┤
      │ [icon48] Double Shot     [MULTI]  │ card 1, 104 px tall, full width
      │ Fires two arrows at two targets.  │ one sentence
      │ Targets 1 → 2   Dmg/arrow 100%    │ numbers line, before → after
      │ Leads to: Triple Shot (Industrial)│ combo line (only if any)
      ├───────────────────────────────────┤
      │ card 2  (same layout)  [Last time]│ "Last time" tag if applicable
      ├───────────────────────────────────┤
      │ card 3                            │
      ├───────────────────────────────────┤
      │ ☐ Always take this for Shooter    │ 44 px row, appears after a card
      │   at Bronze                       │ is selected
      │ [Decide later]   [ Take Double Shot ]│ 56 px; confirm = right 60%
y≈810 └───────────────────────────────────┘
```

- Cards are stacked full-width rows, not three side-by-side cards. [J] 390 / 3 = 130 px per card is too narrow for a sentence plus numbers; rows also keep everything in the thumb zone.
- First tap selects (card gets the role-colour border and expands nothing); the confirm button at the bottom names the ability. Never confirm on the first tap. [S] accidental taps.
- Numbers line uses the tower's *actual* current values: "Range 3.2 → 1.6 tiles, Rate 1.8 → 5.4/s". [J] comparing with what the tower has is the main thing a player needs.
- Combo line: "Works with: Pierce ✓" (green tick if owned on this tower), "Leads to: X (Age)", or "Needs: Y" on a capstone. [S] in-game recipes.
- Info button (i, 44 px) at the card's right edge opens the full entry (same as the reference page). Long-press the card does the same, as an extra. [S] long-press never the only route.
- Preview: selecting a card plays a 1.5 s loop on the real tower above: new projectile pattern / range ring change / a ghost cluster burst against the nearest enemies, simulated visually only (game stays paused). Cheap version: the range ring animates from old to new radius and an icon-sized demo loop plays in the card's icon slot. [J]
- "Decide later" leaves the socket pending (see b.3). [S]/[J] as above.
- Header back arrow closes without advancing only if the gold has not been spent yet; recommended: spend on "Advance", so the sheet only ever offers "Take" or "Decide later". [J]

**2. Tower panel: ability display**

```
┌───────────────────────────────────┐
│ [form art] Archer Tower  [BRONZE] │ existing header
│ Dmg 42  Rate 1.8/s  Range 3.2     │
│ Age pips ●●●○○  next: Advance ... │ existing track buttons below
│ ABILITIES                         │
│ (◎)(◉)(!)( ⌂ )( ⌂ )               │ five 44 px sockets in one row:
│  Pierce  Double  pick  Ind.  Mod. │ owned = icon in role colour,
└───────────────────────────────────┘ pending = pulsing "!", future = age emblem, dim
```

- One row of five round sockets, one per age step, labelled with a 10-11 px short name under each. [J]
- Tap a socket: a 1-line strip expands under the row ("Double Shot: fires two arrows. Leads to Triple Shot.") with an (i) for the full page; tap again to collapse. [S] tap for detail on touch.
- A pending socket "!" opens the pick sheet. A future socket shows which three options await at that age (tap: "At Industrial: choose Triple Shot, Volley or Overwatch") so the player can plan. [S] planning benefit of fixed menus.
- On the board, the same owned icons appear as tiny pips under the age badge, so a player scanning 40 towers sees which are specialised. [J]

**3. In-game reference page ("Abilities", from the pause menu and from every (i))**

```
┌───────────────────────────────────┐
│ Abilities                    [ ✕ ]│ 44 px header
│ (Shoot)(Bomb)(Snare)(Treas)(Mark)…│ family tabs: icon chips, horizontal scroll,
│                                   │ role colour; opens on the family you came from
│ BRONZE                            │ section per age step
│ [Double Shot][ Pierce ][  Rush  ] │ 3 tiles, 118 x 96: icon, name, tag
│ MEDIEVAL                          │
│ [   ...   ][   ...   ][   ...   ] │
│ ...                               │
│ FUTURE                            │
│ [Triple Shot ★][ ... ][ ... ]     │ capstones marked ★, "Needs:" visible
├───────────────────────────────────┤
│ Tag legend: MULTI PIERCE AREA ... │ sticky footer, tap a tag to filter
└───────────────────────────────────┘
```

- The grid *is* the plan: rows = ages, columns = the fixed three. Tiles of abilities this tower (if opened from a tower) owns are filled; others outlined. [J]
- Tap a tile: full-screen-width bottom sheet with name, tag, the one sentence, a longer paragraph (up to 3 lines) with exact rules and rank effects, numbers at the current tower's values if opened from a tower, "Combines with" chips that are themselves tappable, and the looping preview. [S] in-game recipes; [J] layout.
- Show every ability from the start (no silhouettes). [J] The player wants a power fantasy, not a discovery puzzle; planning needs the full menu.
- The (i) on any pick card deep-links to that tile. [J]

### What I would flag to the lead

- The biggest risk is volume, and the cheapest fix is the fixed menu plus "Always take this", which turns up to 200 interruptions into at most 33 real decisions per run. [J] built on [S].
- Two items need a decision by the player, not the designers: whether level-up perks should be queued to wave gaps (b.6), and whether a paid respec exists (a.4).
- Nothing in this file could be read at the source; it rests on search excerpts. If the network allowlist is widened (bloons.fandom.com, gamedeveloper.com, kingdomrushtd.fandom.com, hades.fandom.com, vampire-survivors.fandom.com), the memory-only UI descriptions in section 5 should be checked.
