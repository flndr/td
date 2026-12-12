# Screens: how the next update looks on the phone

The SCREENS agent's report for the design round (2026-12-12). Mock-ups, not the game: static pages that link
unchanged copies of the game's style sheets (`game.css`, `screens.css`, `build.css`) and reuse its markup and class
names (copied from the running game), plus one new sheet `css/mock.css` for what is new. The board in every
picture is a real screenshot of today's game in a fight (taken from a build of the current source), so sizes are
the game's own. Nothing in the game was changed.

- **Mock-ups and pictures:** `/tmp/claude-0/s/158573741181/scratchpad/next/ui/` (`ui-<n>-<name>.html`, each shot at
  390 x 590 and 360 x 520, deviceScaleFactor 2: `ui-<n>-<name>-390.png`, `-360.png`; 21 pages, 42 pictures, every
  one looked at). Checked by script: no button under 44 px, no text under 11 px in anything new, nothing cut at the
  sides (exceptions are the game's own: the Build screen's 40 px tabs and 10.5 px labels, and the panel's numbers
  line that the game already ellipsises at 360).
- **Marks:** `marks.svg.json` in the same folder (48 marks), drawn in `marks.js` (the same source feeds the pages).
- **Data:** `concept/docs/next/data/screens.json` (pictures, the preview's rules, targeting groups and defaults per
  weapon, the enemy card, the element step, what the screens need from the fight, the words).
- **Tools** (to re-make everything): `_tools/pages-*.cjs` write the pages, `_tools/shoot.cjs` shoots and checks
  them, `_tools/make-json.cjs` writes the marks file.

Aligned with the other reports of the round as they appeared: the element set, words and colours of **ELEMENTS**
(Burn, Corrosion, Frost, Static, Plasma; level 16; pick + bar of 5; change for free), the waves, bosses, debuts and
count rule of **WAVES** (Aegis at 40, Phantom first at 46, Elite from 70, "~25"), the `WavePreview` and targeting
modes of **ENGINE** (Hunt modes fall back to First in the same scan). COMBAT's numbers were not out: every number
on an enemy card is a placeholder of the right size.

## The one rule behind all six

**The dock changes, the board never does.** Today the dock under the board is one fixed height (109 px) and shows
either the bar + tray or a tower's panel. Everything new that a player reads during a fight lives in that same box:
the wave panel, the enemy card, the target picker. Nothing new covers the board, the lane's entry or the gate;
nothing opens by itself; everything closes with the X in the same corner, with a tap on the board, or by itself
when it no longer matters. Two taps at most to anything.

## 1. The wave preview

**What it is.** The bar above the tray (today "Next: wave 12 · 9s" and a line of counts) keeps its place, height
and the Call now button. Its text column becomes one button:

- Line 1: **"Next: Siege"** (the formation; "Next: Boss wave") and **one chip: the defence that matters most**,
  as its mark and one word: ARMOUR, SHIELDS, CLOAKED, HEALERS, MANY SMALL, FAST, REPAIRS, PROTECTED, SPAWNERS,
  BIG HEALTH. The wave number and the timer are already in the HUD ("Wave 15 / next in 12s") and are not repeated.
- Line 2: **one mark and a count per group**, largest threat first; counts exact under 20, then "~25" (the WAVES
  rule). Enhanced, Elite and Champion groups come last in a gold frame: tier mark, archetype mark, count, the
  modifier marks. The boss comes first in a red frame with its name.
- **A new archetype** says NEW, and its rule in a few words takes the rest of the line ("hides 2 s in 6 · blasts
  still hit"), because that is the one thing the player cannot know yet.

**One tap: the wave panel**, in the dock in place of the tray (`ui-1c`, `ui-1d`): the formation and the key chip,
one line of advice for that defence ("Shields refill 3 s after the last hit: keep firing"; for a boss its rule:
"Shield up 14 s, down 6 s: save big hits for the gap"), then one tile per group (mark and count over the name;
elites show their modifier marks; the gold of the wave last). A tap on a tile shows that enemy's card (the type,
without live bars). It closes with X, a tap on the board, or when the wave starts.

Pictures: `ui-1a` (the whole screen, an early wave), `ui-1b` (the bar of six waves: Column of Swarm and Grunts,
Siege, Convoy, an Energy Assault with Elite Revenants that are Hardened and Energized, the Aegis boss wave, the
Phantom's first wave), `ui-1c` (panel, elite wave), `ui-1d` (panel, boss wave).

**Why.** At 360 px the text column has about 220 px: about 30 characters of 12 px text. The WAVES report's two
lines of up to 56 characters ("~25 Sentinels, 18 Revenants · 2 Reinforced · shield") do not fit; marks with
numbers do, and they are read faster in a fight. The one word that is not a mark is the key defence, because the
point of the preview is the question "what do I change before this wave?", and one word answers it. The rest of
WAVES's line 2 is all here, as marks; their full list (every group with tier, modifiers and offspring) is the panel.

**Rejected.** Two text lines (do not fit at 360, slow to read); a sheet over the board for the details (covers the
gate during the most hectic seconds); opening the preview by itself between waves (the game's rule: a sheet opens
only from a tap); a strip of marks without the key word (needs a legend in the player's head); repeating the timer
(the HUD has it, and every character counts here).

**The key-defence rule** (`screens.json` `preview.keyDefence`): the defence that carries the largest share of the
wave's threat (ENGINE's `WavePreview.defences`, weighted by the threat of the groups that have it); a boss wave
takes its boss's defence. Many small: Swarm and offspring over half the bodies and at least 40. Fast: Runners
carry 40% of the threat. Big health: nothing else, Juggernauts carry 40%. Ties in the order cloak, shield, armour,
heal, aura, regen, spawn, fast, crowd, bulk.

## 2. The enemy card

**What it is** (`ui-2a`): a tap on an enemy marks it on the board with a turning white bracket and a caret (a
selected tower has a full cyan ring, so the two are never confused) and puts its card in the dock in place of the
tray. The card, in the dock's 101 px:

- the enemy's picture (the game's sprite; a mark where no art exists yet) with its tier as frames (one for
  Enhanced, two for Elite, three for Champion and boss: a count, not a colour);
- **name, tier, family** ("Bulwark ◆◆ ELITE Heavy");
- **shield bar over health bar**, each with its mark and "now/max" (the shield bar striped, so it is not only blue);
  a boss's bar has a tick at each phase threshold;
- one row of framed marks: **armour number, speed %** (of a Grunt), the **modifiers**, then the **effects on it**
  as solid chips with a bar that runs down with their time (Burning, Corroded, Chilled, Static, In plasma, Stunned,
  Slowed, Marked, Exposed, Armour cut);
- **its rule in one line**: the ability ("Heals 3 near it by 5% every 2 s · not itself"), what it releases ("On
  death: 8 Swarm, slow, where it falls"), what is left ("Drops a Swarm every 3 s · 5 of 12 left"), the boss's clock
  ("Open 4 s more · then shielded for 14 s"), or what its defence means ("Armour: every hit loses 60, at most 75%").

**How it goes away:** X (the same corner as the tower panel's), a tap on the board away from enemies, selecting a
tower, or by itself: when the enemy dies or leaks the card says "Sentinel destroyed" / "reached the gate" for about
a second, then the tray comes back (`ui-2c`). **A tap on the card** opens the details (`ui-2d`): a sheet under the
HUD, at most 82% of the space below it, light scrim, the top of the board still in view; every line in words
("Armour 60 (80 − 20 corroded): every hit loses 60, at most 75%"; "Hardened: armour +30"; "Burning 120 a second ·
2.1 s left"). Its button: "Back to the fight".

Pictures: `ui-2a` (an Elite Bulwark, Hardened and Energized, burning, corroded and slowed), `ui-2b` (Medic, a hidden
Phantom, Carrier, Sentinel with its shield nearly down), `ui-2c` (the Aegis, an Enhanced Regenerative Broodmother,
the card after its enemy died), `ui-2d` (details).

**Rejected.** A tooltip over the enemy (it moves, the finger covers it, it covers the lane); the card at the top of
the board (covers the lane's entry); a card that pauses the fight (it is a glance; the details can); modifier and
effect names in the card itself (do not fit at 360: the marks plus the details carry them).

**Tapping enemies.** Enemies are small and fast: a tap on the lane takes the nearest enemy within 24 px of the
finger (pads are never on the lane, so a tap on a pad stays a tower tap). In a swarm it may take the wrong one; a
second tap takes the next nearest. To be tried in the game.

## 3. Targeting

**What it is.** Ten modes as **two rows of five, in the dock** (`ui-3b`): a tap on Target turns the tower's panel
into the picker; a tap on a mode sets it and turns the picker back into the panel. Two taps, every mode in sight.

| row | label | modes (word on the button) | mark |
|---|---|---|---|
| Order ("where") | general rules | First, Last, Near, Strong, Weak | new marks: a line of dots with the front, back one ringed; a pad in a range ring; a full and an almost empty health bar |
| Hunt ("else First") | a kind first, First when none is in range | Support, Shield, Armour, Fast, Crowd (area weapons only) | the marks of the Medic, the shield, armour, the Runner, the Swarm |

The two groups answer two questions a player actually asks: *in which order* do I take them, and *is there one
kind I want dead first*. The label "else First" states the fallback (the specification's section 7; ENGINE does it
in the same scan). The current mode has a tick and is lit; **the weapon's own pick** has a small star (its default,
`ui-3c`).

**The panel** (`ui-3a`): the Target button shows the mode's own mark and word instead of today's generic target
icon. A Hunt mode with nothing to hunt in range says "none · First" above its word and dims its mark, so a player
sees why a Railgun on Support is shooting a Grunt (`ui-3c`).

**Defaults per weapon** (recommendation): Gunner First, Cannon Crowd, Missile Crowd, Railgun Strong, Arc First,
Beam Strong. Today every tower starts on First.

**Rejected.** Today's button that cycles through the modes (up to nine taps to reach one, unreadable at ten); a list
sheet (covers the board, needs scrolling at 360); a long press (nobody finds it); two settings per tower, an order
plus a priority (more power, two decisions; the fallback to First does the same job with one); a mode badge on every
tower on the board (noise; the panel shows it).

## 4. The element step

**Where.** On the Build screen right after the form and its three upgrades, before the second weapon (`ui-4a`), as
the ELEMENTS report places it: "ELEMENT · LEVEL 16 · one thing on every hit · 2 points".

**Before the pick:** one row of five buttons in the shape of the second weapon's row: the element's mark in its
colour, its name, its best word in capitals (REPAIR, ARMOUR, SPEED, SHIELDS, CROWDS), the price ("2 points", "from
level 16"). Five fit at 360 (names at 12 px; "Corrosion" is the longest and fits). If the set grows to six, the
row becomes two rows of three (drawn and checked in an earlier version of `ui-4a`; the CSS keeps `.rb-els.is-6`).

**The sheet** (`ui-4b`): the form sheet's parts, in the element's colour: on top **a switch between all five**
(compare without closing; the tower's current element is marked "yours"), the tower's picture with the element's
badge, the tag "An element for the Cannon", the name, its sentence (the ELEMENTS words), chips ("Best against
armour", "Useless without armour", "Then a bar of 5"), the numbers before and after in the form sheet's table, and
Back + "Add Corrosion · 2 ★". With another element owned the button says "Change to Static · free" (`ui-4e`).

**After the pick** (`ui-4c`): with a bar (the ELEMENTS choice): the second weapon's bar row in the element's colour,
five pips, the step line ("Full corrosion: armour −38%"), "What it does" opens the sheet. Without a bar: one row like
the chosen form (mark in a ring, name, best word, its sentence). Both are drawn so the row works either way.

**On the tower** (`ui-4d`): on the board, a 17 px badge at the tower's lower left (its level badge stays at the lower
right): the mark in a dark disc ringed in the element colour. On the panel: the same badge on the tower's picture
and the mark after the form's name ("Cannon · Siege Cannon" and the drop). Shots and hit sparks take the element's tint
(ELEMENTS, art).

**Rejected.** The element inside the form's sheet (two choices in one sheet); a tab of its own (the Build screen is
one screen on purpose); colour only on the tower (the rule against colour alone; the badge carries the shape).

## 5. Marks

48 marks in one colour (`currentColor`), 24 x 24, the family of the game's `glyph.tsx` with heavier strokes (2.1) and
solid bodies so they hold at 14 px (`ui-5a`, `ui-5b`; the strip at the bottom of `ui-5a` is all 48 at 14 px).

- **Archetypes (13): solid silhouettes.** Grunt a figure; Swarm three dots; Runner a dart with speed lines;
  Juggernaut a big block; Bulwark three stacked plates; Sentinel a figure under a dome; Revenant a core inside a
  turning arrow; Phantom a see-through ghost; Splitter a disc split in two; Carrier a box with three in it;
  Broodmother a big body with two small behind; Medic a cross; Guardian a roof over three.
- **Defences (5): open lines.** Health a heart (solid, it is the base), Armour two plates (the game's own armour
  glyph shape, which players already know from Armour-Piercing and Armour Crack), Shield a hexagon, Regeneration a
  pulse line, Cloak an eye struck through.
- **Modifiers (8).** One rule: **a modifier that adds a defence is that defence's mark with a small solid
  up-triangle** (Reinforced = heart ▲, Accelerated = speed gauge ▲, Hardened = plates ▲, Energized = hexagon ▲,
  Regenerative = pulse ▲); Resistant = hourglass with a down-triangle (effects last less); Unstoppable = an arrow
  through a broken bar; Volatile = a cracked shell with three pieces flying.
- **Tiers: counted.** Enhanced one diamond, Elite two, Champion a crown; Boss a horned head. On the enemy: frames
  (one, two, three) on the card, rings at its feet and the tier mark at its health bar on the board.
- **Elements:** Burn a flame, Corrosion a drop over a pitted plate, Frost a six-arm crystal, Static a bolt in a
  broken ring, Plasma a pool with heat rising (the ELEMENTS shapes). Spares: Shock (a bolt; the brief's working name)
  and Poison (a flask; left out by ELEMENTS). The element marks double as the effects they leave.
- **Other effects:** Stunned (stars over a halo), Slowed (an anchor), Marked (a target), Exposed (a broken hexagon
  with "!"), Armour cut (plates with a crack).
- **Targeting:** First, Last, Near, Strongest, Weakest, and a speed gauge for the card's speed number.

**Where WAVES drew other modifier icons** (E: Reinforced a square block, Resistant a diamond, Accelerated a double
chevron, Regenerative a plus in a circle): those collide with marks the screen needs elsewhere (the diamond is the
tier count, the double chevron is the Speed lane, the plus is the Medic). The ▲ rule keeps a modifier next to the
defence it adds, so a player learns 5 defences and one sign instead of 8 new shapes. The body changes WAVES
describes for the art stay as they are.

## 6. What else section 14 needs

- **The boss line** (`ui-6a`): the HUD's existing champion/boss line gains the phase's defence mark and "2/3", and
  ticks on its bar at the phase thresholds. When the boss changes, the message line says it ("The Aegis is open
  for 6 s: hit it now", `ui-6b`).
- **"Why" lines** (`ui-6b`), the specification's "players must understand why their defences are effective or
  ineffective": after a wave, at most one line, only when one cause took over a quarter of one tower's damage
  ("Wave 16 cleared · armour took 41% of the Gunner's damage", a button to that tower), or shields kept refilling
  ("shields refilled 9 times: hit them without a pause"). A leak names who got through ("Leak! 3 Runners reached the
  gate: −6"). The tower panel's numbers line can say what it lost in the last wave ("lost: armour 41% · overkill 6%").
- **The enemy on the board** (`ui-6c`, at twice the size): the over-head tag: the tier mark left of the health bar;
  the shield as a striped bar over the health bar; armour as a plated, outlined health bar (so a Bulwark reads as
  armoured even at full health); a hidden enemy see-through with a dashed outline and the cloak mark at its bar;
  a Medic's heal pulse as a dashed ring. Elite rings at the feet. The rest (Guardian aura, Carrier's pods, the
  Revenant's repair pulse) is the art agents' work; the tag is the screen's part.
- **A new enemy** is introduced by the preview, not by a pop-up: NEW and its rule on the bar (`ui-1b`), its card on
  a tap.

## What the screens need from the fight

| what | how often |
|---|---|
| `WavePreview` (ENGINE: formation, groups with tiers and modifiers, offspring, defences, boss, gold) plus the key defence, `firstSeen` per group and the new archetype's one-line rule | once per wave (cached); the bar reads it every render |
| `enemyAt(x, y, radius)` | on a tap |
| `EnemyView` with arch, tier, mods, health and shield now/max, armour now (after shred and Corrosion) and base, speed now and base, status bits **and time left per status**, cloak and the time to its next change, phase index, count, thresholds and time to the next change, offspring left, the one-line rule | 10 times a second while a card is open |
| events: death and leak of the selected enemy, cloak, phase | as they happen |
| `modes(tower)`, the weapon's default mode, `TowerView.huntMatch` (a Hunt mode has its kind in range) | panel render; `huntMatch` 4 times a second |
| `TowerBuild.element`, its bar rank, the before/after lines for the sheet | Build screen render |
| per tower per wave: damage lost to armour, to shields that refilled, to protection, overkill; shield refills; leaks by archetype | at the wave's end |

## Words

Plain words, the number with its unit, British spelling (the "Wording" rules of `TOWER_RPG_LANES.md`).

- Preview: "Next: <formation>", "Next: Boss wave", NEW; key words Armour, Shields, Cloaked, Healers, Many small,
  Fast, Repairs, Protected, Spawners, Big health; counts "12", "~25"; "Call now".
- Card: Health, Shield, Armour, Speed (as "% of a Grunt"); tiers Enhanced, Elite, Champion, Boss; families
  Standard, Heavy, Energy, Spawner, Support; effects Burning, Corroded, Chilled, Static, In plasma, Stunned, Slowed,
  Marked, Exposed, Armour cut; "On death:", "Heals", "Hidden", "Drops", "<Name> destroyed", "reached the gate",
  "Back to the fight".
- Targeting: Target; Order (where): First, Last, Near, Strong, Weak; Hunt (else First): Support, Shield, Armour,
  Fast, Crowd; "none · First", "Hunting".
- Elements: "Element · level 16", "one thing on every hit · 2 points", "An element for the <weapon>", "Add <name> ·
  2 ★", "Change to <name> · free", "yours", best words Repair, Armour, Speed, Shields, Crowds.

## What I decided

1. Everything read in a fight lives in the dock, which keeps its height: the wave panel, the enemy card and the
   target picker replace the tray or the panel; nothing new covers the board.
2. The preview is marks with counts plus one key-defence word; the details are one tap away in the dock.
3. The enemy card is the dock's 101 px: name, two bars, one row of marks, one line; the words are one more tap away.
4. Ten targeting modes as Order and Hunt, five each, two taps; Hunt falls back to First; a default per weapon.
5. The element row follows the second weapon's pattern (row of five, sheet, bar); a sheet with a switch between the
   elements; a badge at each tower's lower left.
6. 48 marks with three rules: bodies solid, defences open, a modifier is its defence plus ▲; tiers counted.

## What I am unsure of

- **Tapping a moving enemy** in a swarm at speed 2x: the 24 px rule and "a second tap takes the next" need the
  real game. If it fails, the card could also open from the wave panel's tiles only (type, not the live enemy).
- **The 5-element row at 360 px** is at its limit (12 px names); a sixth element means two rows.
- **The key-defence rule** is my estimate of what matters; it needs WAVES's generated waves run through it to see
  that it picks the right word (a Convoy says HEALERS, not BIG HEALTH).
- **The board look** (`ui-6c`): the over-head tag is drawn over the game's sprites at twice the size; at real size
  in a crowd of 400, the tier marks and plated bars may be too much; a renderer test is needed.
- **Numbers on the cards** are placeholders (COMBAT's numbers were not out); the shapes of the lines are the design.
- The boss card uses today's Harvester sprite; the Aegis and the new archetypes need the art agents' stills (none
  were in `next/art/` during this round, so the cards use marks).

## Questions only the owner can answer

1. **Does the enemy details sheet hold the fight**, like the Build screen does? *Recommend: yes for the details sheet
   (reading takes seconds), no for the card in the dock and the wave panel (glances).*
2. **New default targeting per weapon** (Cannon and Missile on Crowd, Railgun and Beam on Strong; today all First)?
   *Recommend: yes; a player who never opens the picker gets the sensible choice.*
3. **Should Hunt modes fall back to First, or to the weapon's own pick?** *Recommend: First, always (one rule, and
   the button says "else First").*
4. **"Why" lines after waves**: every wave, or only when one cause takes over a quarter of a tower's damage?
   *Recommend: only then, at most one a wave; otherwise they become noise.*
5. **Show modifier icons over every modified enemy on the board** (WAVES) **or only the tier mark** (here)?
   *Recommend: only the tier mark on the board; the modifiers on the card and in the preview. Three icons over each
   of 30 elites is unreadable on a phone.*
6. **The timer and the wave number leave the bar** (they are in the HUD). *Recommend: yes; the bar's space goes to
   what is coming.*
7. **If Plasma becomes a seventh weapon** (the brief's open question): the tray has six slots of about 55 px at 360; a
   seventh makes them about 47 px (still above 44 px; the names at 11.5 px still fit, "Railgun" is the longest); the
   element row loses Plasma and keeps four (the four-column version of the row is in the CSS).
