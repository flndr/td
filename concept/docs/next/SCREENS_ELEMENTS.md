# Screens: the eight elements and their trees

The SCREENS agent's second report of the round (2026-12-12), for the owner's element specification
(`../BFG_ELEMENTS_OWNER_SPEC.md`) and the lead's decisions (`ELEMENTS_BUILD.md`). It replaces the element screens of
`SCREENS.md` section 4 (five elements with one bar each); everything else in that report stands.

- **Mock-ups and pictures:** `/tmp/claude-0/s/158573741181/scratchpad/next/ui/ui-7*-*.html` and `-390.png` /
  `-360.png` (17 pages, 34 pictures; every one looked at). They are built the same way as the first round: unchanged
  copies of `game.css`, `screens.css` and `build.css`, the game's markup and class names, and the new parts in
  `css/mock.css` (section 7). The script reports no new control under 44 px and no new text under 11 px. The
  remaining warnings are the game's own 40 px tabs, and screens that scroll as the Build screen does.
- **Marks:** `marks.svg.json` gains `elements8` (fire, frost, poison, corrosion, electricity, gravity, radiation,
  void), `meters8` (heat, chill, toxicity, corrosion, voltage, pressure, contamination, decay) and `nodes`
  (attribute, mechanic, keystone, elementPoint). All earlier marks are kept (`ui-7z`).
- **Data:** `data/screens-elements.json` lists the pictures, the eight elements as the screens show them, the track
  rules, sheets, panel, enemy statuses, what the screens need, and the words.
- **Re-make:** `_tools/pages-7.cjs` (pages), `_tools/el8.cjs` (the screen texts of the eight), `_tools/shoot.cjs`,
  `_tools/make-json.cjs`, `_tools/make-el-json.cjs`.

The element data did not exist yet (CORE is building it), so the node lines and numbers are placeholders of the right
length. Names are the specification's.

## The form of the tree: three tracks, like lanes

A tree is drawn **as three tracks of five steps**, one under the other, below a root card. It is not drawn as a node
map. The tracks are on a third tab of the tower screens (`ui-7e`, `ui-7f`):

- **Root card:** the element's mark in a ring, its name, "the root · owned", and its meter in one line ("Toxicity: up
  to 12 stacks, each hurts every second").
- **Points line:** "3 to spend · 9 of 12 spent" and the budget rule in four words, "one branch or two keystones".
- **A branch card:** its name, and its keystone's name at the right.
  - **The track** has five cells; the keystone cell is wider.
  - **A cell** shows the mark of its kind and its ranks as pips. Attribute and enhancement nodes share a page mark;
    a mechanic is a cog; a keystone is a gold keystone with "3 pts" until it is owned.
  - **A cell's state** shows in its look:
    - full: filled in the element's colour;
    - partly bought: outlined;
    - **can be bought now**: dashed and glowing;
    - locked: dark.
  - **One + button per branch** buys the next step along the track: the first node that is not at its top rank. That
    is the lane's "one tap, one step". When that step is a mechanic or a keystone, the button says **New** or
    **Key** and opens its sheet instead, because those change how the tower fights and deserve one look.
  - **One line under the track** names that next step and what it gives ("Toxic Capacity 3/3 · Most toxicity +12
    stacks").
- **A tap on any cell** opens that node's sheet, so a player can buy out of the + order, for example a mechanic after
  one rank of the attribute before it (the lead's rule).
- **Change element · free** and **Remove · free** are at the foot.

With this form, all three branches of a tree fit on a 360 x 520 screen without scrolling. Only the two foot buttons
are below the fold.

**Rejected:**
- **A node map** (root on top, three columns of five): needs names in boxes too small to read, or scrolling in two
  directions. It is the kind of tree the owner found too much in a fight.
- **Fifteen rows like the upgrade rows:** readable, but three screens long. A branch no longer reads as one thing,
  and you cannot see that the keystone is four steps away.
- **The tree inline in the Build tab:** the Build screen is already long, and the element has its own currency.
  Mixing the two pools on one screen invites mistakes.
- **A separate screen per branch:** hides the budget choice (one branch or two keystones), which is the main
  decision.

## 1. The element row on the Build screen

- **Before a choice** (`ui-7a`): a section "ELEMENT · LEVEL 14 · after the form · free" after the form's upgrades and
  before the second weapon. It holds one wide button, "Choose an element · ready", with the eight marks in their
  colours and the line "One per tower. Its own points: 1 now, then 1 every 2 levels." Before level 14 or without a
  form, the button is dimmed and says why ("from level 14", "take a form first").
- **After** (`ui-7b`): "ELEMENT · POISON" with "Open the tree", and one row:
  - the mark in a ring, the name, and **the branch it is furthest in** in capitals (TOXIC RUPTURE);
  - **its meter in one line** as it is now ("Toxicity: stacks to 20 · bursts at 20");
  - **element points to spend** (a gem in the element's colour with the number);
  - **three mini tracks** (branch name and five pips).
  
  A tap opens the Element tab.

## 2. Choosing

- **All eight on one screen** (`ui-7c`), on the Element tab: a 2 x 4 grid. Each card has the mark, the name, the
  tactical role in one or two words in the element's colour (Explosions, Control, Spreading, Armour, Shields,
  Grouping, Weakens, Boss killer), what it does in one short line ("Toxicity stacks up and eats health"), and "vs"
  with the archetype marks it is good against (the specification's natural counters). It fits at 360 x 520 without
  scrolling.
- **One element's page** (`ui-7d`), a sheet like today's form sheet:
  - the mark large in a ring, the tag "An element for the Cannon · <the specification's role>", the name, the base
    effect;
  - "Best against" with marks and names;
  - its **three branches, each with its keystone in one line** ("Infection → Pandemic: Poison jumps on at every death,
    weaker each time");
  - Back and **Take Poison · free**.
  
  Back returns to the eight; there is no switcher across eight elements (it would not fit at 44 px a button).

## 3. The tree

- **Poison at 9 of 12** (`ui-7e`): Toxic Rupture has 3/3, 2/3, owned, 2/3, and its keystone glows as buyable (3
  points free). Infection has 1/3, with Death Transmission open. Toxic Wasteland has nothing, and its first step is
  open. The Toxic Rupture card has the element's outline because it is the branch the tower is furthest in.
- **Gravity at its start** (`ui-7f`): level 14 and 1 point. Only the first cell of each branch is open; every + buys
  rank 1 of that branch's first node.

## 4. Node sheets

All three use today's form sheet, with a head that places the node: "GRAVITY · ATTRACTION · STEP 3 OF 5".

- **Attribute or enhancement** (`ui-7g`): Attraction Radius. Rank pips with the next one dashed, then the table
  **Current 2.5 / Upgraded 3.0 / Change +20%**, then "Enhancement · costs 1 element point" and **Upgrade · 1**.
- **Mechanic** (`ui-7h`): Death Transmission. **Current** and **After upgrade** are two boxes of plain words ("When a
  poisoned enemy dies, its toxicity dies with it." / "…40% of its toxicity jumps to up to 3 enemies within 1.5
  tiles."). **Unlock · 1**.
- **Keystone** (`ui-7i`): Singularity, with the specification's text as Current / After upgrade, numbers under it (pull
  lasts 0.4 s → 3 s, fields at once — → 1), a gold keystone mark and **Take Singularity · 3**.
- A locked node's button says why: "Needs Attraction Pulse first", or "Needs 3 element points".

## 5. One tap from the board

- **The level-up** uses today's message line in the panel's head, and the message is a button to the tower: "Cannon
  reached level 36: +1 element point. Tap a branch to spend it." (`ui-7j`).
- **The panel's row**, while element points are free:
  - **[gem 3 Poison · element points]**, which opens the Element tab;
  - then **one button per branch**, a mini track and the branch name. One tap is that branch's +. The panel's message
    line says what was bought and what is left ("Toxic Capacity 3/3 … · 2 element points left").
  - These buttons are the lanes' counterpart: the four lane buttons spend build points; these three spend element
    points.
- If the next step of a branch is a mechanic or keystone, its button opens the sheet instead (`ui-7k`, third row).
- **Level 14:** a white **Element ready** button with the element marks; one tap opens the eight (`ui-7k`, first row).
- **Both kinds of points free:** the gold build-points button stays first, then the element button and the branches
  (`ui-7k`, second row; the row scrolls sideways as today).
- Buying from the panel does not stop the fight. The Element tab and its sheets hold the fight, as the Build screen
  does today.

## 6. Statuses on enemies

- **The enemy card** (`ui-7l`) gets one more row, element chips under the defences. Each chip has the element's
  mark, the value as stacks ("14/20") or a meter ("85%"), and a fill bar along its bottom. When a threshold state is
  on (Frozen, Burning…), the chip turns solid. The card shows **the three fullest, then "+2"**; five do not fit at
  360. The modifiers stay in the defences row.
- **The details** (`ui-7m`) have one line per element in words, under "Elements on it · from 3 towers": "Toxicity 14
  of 20 stacks · 42 a second · bursts at 20", "Heat 85% · at 100% it burns", "Corrosion 40% · armour 80 → 48",
  "Pressure 30% · 9% slower", "Contamination 20% · takes +6% · heals −20%".
- **On the board** (`ui-7n`, at twice the size), the rule against too much over enemies in swarms:
  - when few are on screen: **only the fullest meter, as a thin line under the health bar** (in its colour);
  - **elites, champions, bosses and the tapped enemy**: up to 3 element marks over the bar;
  - **in a swarm** (more than about 40 enemies on screen) normal enemies get **colour only**: a tint at the feet and
    the renderer's effect, with no line and no mark;
  - full meters, explosions, pools, pulls and implosions are **effects, never words** over enemies (the VIEW agent
    draws them; the screens only need the rule).
- **Marks:** one per element, one per meter. Each meter mark is different from its element's: a thermometer for Heat,
  icicles for Chill, three drops for Toxicity stacks, a pitted plate for Corrosion, a battery for Voltage, arrows
  pressing on a line for Pressure, a dotted cloud for Contamination, a crumbling block for Decay.
- **Colours** follow the specification's section 25:
  - Fire #ff5a2a, Frost #5fd8ff, Poison #5fe05a, Corrosion #c8e02a, Electricity #fff07a, Gravity #a07bff,
    Radiation #ffa12a, Void #8a7bff;
  - Void is lightened from indigo/black so that it reads on the dark game;
  - Fire and Radiation, and Poison and Corrosion, are close in colour; their marks tell them apart, so colour is
    never the only sign.

## 7. Changing or removing

At the foot of the tree: **Change element · free** and **Remove · free**. Each opens a confirmation sheet (`ui-7o`,
`ui-7p`):
- **Change:** "Change Poison? The Poison tree is emptied and its 9 points come back. Then you choose one of the eight."
  Chips "9 element points back" and "The weapon's build stays as it is". Buttons **Keep Poison** / **Empty and
  choose**; the second opens the eight.
- **Remove:** "the tower fights without an element; its 9 points wait for the next element". Buttons **Keep Poison** /
  **Remove**.

In both, Keep sits on the left, where Back always is.

## What the screens need from the rules engine and the fight

| what | when |
|---|---|
| `ELEMENTS[id]`: name, colour, mark id, meter name, role, one line, good against, root line, three branches with their five nodes (name, kind, ranks, cost per rank, line per rank) and the keystone line | static |
| `TowerBuild.element`, the element node ranks, element points total / spent / free, and whether an element can be chosen (level 14 and a form) | each render of the panel and the screens |
| `offer(node)`: can it be bought, why not, cost; for attributes the lines before / after; for mechanics and keystones the "Current" and "After upgrade" texts | sheet render |
| commands: `chooseElement(id)`, `buy(node)`, `changeElement()` (empties, refunds), `removeElement()` | taps |
| `EnemyView`: per element its meter (0..1), stacks and max stacks, threshold state, time left, number of towers contributing | 10 times a second while a card is open |
| for the renderer: per enemy its fullest element and fill (bytes), and the number of enemies on screen (swarm rule) | every frame |
| the `levelUp` event saying an element point came with it | as it happens |

## Words

Plain words, British spelling, numbers with units (the "Wording" rules):
- **Choosing and the tab:** Element, Choose an element, Element ready, element points, to spend, one branch or two
  keystones, the root, step 3 of 5, Open the tree.
- **Node kinds:** Attribute, Enhancement, New mechanic, Keystone.
- **Sheets:** Current / Upgraded / Change, Current / After upgrade.
- **Buttons:** Upgrade · 1, Unlock · 1, Take <name> · 3, Take <element> · free, Change element · free, Remove · free,
  Keep <element>, Empty and choose, New, Key.
- **Meters:** Heat, Chill, Toxicity, Corrosion, Voltage, Pressure, Contamination, Decay.

## What I decided

1. The tree is three tracks of five cells under a root card, on a third tab named after the element.
2. A + per branch walks its track one rank at a time. Mechanics and keystones always get a look first, and a tap on a
   cell opens any node.
3. Element points have their own sign (a gem in the element's colour), kept apart from the gold star of build points
   everywhere: the head, the tab, the panel.
4. From the board, the panel gets one button per branch, the counterpart of the lane buttons.
5. On the board, element status is shown by what kind of enemy it is: a meter line when few, marks only on
   elites, bosses and the tapped enemy, colour only in swarms.
6. Changing and removing are free and confirmed in one sheet that says how many points come back.

## What I am unsure of

- **The + order.** It fills a node to its top rank before moving on. A player who wants the mechanic early must tap
  the cell, which costs one more tap. The alternative (+ goes to the furthest new node) skips ranks that are often
  worth buying; I kept the simple rule.
- **Branch names in panel buttons:** they fit up to "Displacement" at 11 px. A longer name ("Structural Failure",
  "Armor Dissolution") makes the button wider and the row scrolls. Short branch labels for the panel may be wanted.
- **"Armor" in the specification's names** ("Armor Dissolution") breaks the game's British spelling. I used the names
  as written, as the lead decided; the lead may rename.
- **The swarm threshold** (about 40 on screen) and the meter line under the bar are guesses until the renderer shows
  a real Flood.
- **The keystone mark** (a trapezoid) is readable but plain. The art agents may want to draw a better one.
- All numbers on the sheets and cards are placeholders until CORE's data exists.

## Questions for the owner

1. **Should the tree be its own tab ("Tower | Build | Poison"), or a long section inside Build?** *Recommend: its own
   tab. It has its own points, and three tracks fit on one phone screen there.*
2. **Should one tap on a branch button in the panel buy a rank during the fight without a confirmation?**
   *Recommend: yes for ranks; mechanics and keystones always open their sheet first.*
3. **In swarm waves, show nothing per enemy about elements except colour?** *Recommend: yes. Marks only on elites,
   bosses and the tapped enemy.*
4. **Is changing the element free at any time, even mid-wave?** *Recommend: yes, as the lead decided, with the
   confirmation sheet; the tree is emptied, so there is a real cost in time.*

## How it would be built (for the next step)

The design keeps to the game's patterns, so it can be built in `src/rpg/ui` and `src/rpg/game`:
- **The third tab:** `Tabs` in `ui/common.tsx`.
- **Build screen row:** a `<ElementRow />` after the form's upgrades in `ui/build.tsx`.
- **The Element tab:** a new `ui/element.tsx` with `<Root />`, `<Track />` (built from `BarRow`'s parts) and
  `NodeBody` sheets that reuse `ChoiceSheet` and `Lines`.
- **The panel buttons:** like `LaneButton` in `game/dock.tsx`, plus `READY.element`.
- **The enemy card's chip row:** one more row in the enemy card (the card itself is new, from `SCREENS.md`).
- **The board rule:** a flag for the renderer (VIEW's part).
