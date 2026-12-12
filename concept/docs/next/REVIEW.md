# REVIEW: where the seven reports disagree, and how to settle it

The REVIEW agent's report for the design round (2026-12-12). Read against `BRIEF.md`, the owner's specification
(`../BFG_ENEMY_SYSTEM_OWNER_SPEC.md`, "spec") and ENGINE, COMBAT, ELEMENTS, WAVES, SCREENS, ART_A, ART_B, ART_C with
their data. Nothing else was changed. Data: `data/review.json` (the same content). The one computation of my own
(WAVES' threat formula fed with COMBAT's numbers) is in `/tmp/claude-0/s/158573741181/scratchpad/next/review/threat.py`.

Where two reports agree and the owner's rules hold, nothing is said.

---------------------------------------------------------------------------------------------------------------

## A. Contradictions

Sorted by how much breaks if left open. "Settle" is my recommendation; "touches" names the reports or data that must
change.

### A1. The armour scale (breaks: every weapon number, every threat cost, every boss, two elements)

- COMBAT §3, §4, `combat.json formula.armourScale`: armour in reference hits None 0, Low 1, Medium 4, High 8 (today's
  brute 0.35). Bulwark 8, Guardian 4, Carrier 1, Broodmother 1, **Juggernaut 1**.
- WAVES §A.1, `waves.json archetypesAssumed`: Bulwark 0.5, Guardian 0.25, Carrier 0.1, Broodmother 0.1, Juggernaut 0.
  Hardened +0.3 (§A.2). Bosses: Leviathan plates 1.2 / 0.8 / 0.4, Colossus plated 1.0, Harvester 0.3 (§D).
- ENGINE §C4.5: composition cap `COMPOSE.armor` = **1.0 refHit**: COMBAT's Bulwark is eight times over it.
- SCREENS mock-up text: "Hardened: armour +30", "every hit loses 60".
- Spec §4: Juggernaut armour **None** ("no inherent heavy armor"). ELEMENTS §5: "Juggernaut: Corrosion weak (no armour)".

Why it matters: COMBAT's whole weapon redesign (24x fire-rate ladder, 36x hit ladder) only tells weapons apart because
armour is 20x stronger. On WAVES' scale the ladders do nothing against plating; on COMBAT's scale WAVES' Hardened, boss
plates and threat formula are wrong by an order of magnitude, and ENGINE's cap clips every Bulwark.

Settle: COMBAT's scale everywhere, because it is the only one measured against weapon hit sizes and the owner asked for
towers that feel different. Juggernaut armour 0 (the spec's table; it also gives the owner's "~" for the Gunner
without COMBAT's Low-1 patch). Hardened = +2 reference hits (a quarter of High). Boss armour in words: Leviathan
layers High / Medium / Low, Colossus plated = High, Harvester Low. ENGINE `COMPOSE.armor` = 10.

### A2. Threat costs (breaks: the generator, every wave's difficulty, rewards)

- Spec §11 (illustrative): Juggernaut 10, Bulwark 5, Guardian 5, Swarm 0.1.
- COMBAT §3 (model, computed): Juggernaut 3.47, Bulwark 3.36, Guardian 8.3, Swarm 0.29, Medic 4.1.
- WAVES §A.1 (formula `hp x speed^0.7 x (1+2a) x (1+1.4s) x special + support + offspring`, fitted to the 0.35
  armour scale): Juggernaut 5.9, Bulwark 3.5, Guardian 4.8, Swarm 0.12, Medic 2.5.
- WAVES' formula with COMBAT's own numbers (`threat.py`): **Bulwark 29.7, Guardian 25.3, Juggernaut 17.7**, Carrier
  7.7, Broodmother 8.4. The `(1 + 2a)` term explodes on COMBAT's scale.

Why it matters: the generator spends budget by these costs. Today's run is tuned; the plan ties Grunt health to
today's `waveHp`, so a wrong cost on one archetype makes its home formation 3 to 8 times too hard or too easy.

Settle: the generator reads COMBAT's computed costs as data (first-proposal column: Grunt 1, Swarm 0.3, Runner 2,
Juggernaut 3.5, Bulwark 3.5, Sentinel 3, Revenant 2.3, Phantom 2.5, Splitter 2.5, Carrier 5, Broodmother 5, Medic 4,
Guardian 7.5), re-run after A1/A8/A10 change three inputs. WAVES' formula stays only for modifier multipliers and
offspring; its armour and shield terms are dropped. Bots calibrate per formation before any wave past 20 ships.
Reason: COMBAT's costs come from the mechanics at the right armour scale; WAVES' formula was never fed those numbers.

### A3. Armour against beams and damage over time (breaks: Beam identity, Burn, Corrosion, Plasma)

- ENGINE §C4.3: continuous damage keeps `max(0.25, 1 - k x armourShare)`, k = 1 beam, 0.5 burns, fields, links.
- COMBAT §4: a beam meets armour **once per quarter second on that quarter second's damage** (flat cut, floor 25%);
  damage over time **ignores armour** as today; notes Burn becomes "a full answer to plating".
- ELEMENTS §4.1: Burn is 30% of each hit **before armour and shield**, and fire ignores armour; Plasma pools ignore
  armour.

The real break: ENGINE's formula divides by the reference hit, COMBAT's by the beam's own packet. On COMBAT's scale
`1 - 1 x 1` = 0, so ENGINE's rule floors **every Beam at 25% against Low armour** (Juggernaut, Carrier, Broodmother),
where COMBAT's packet of 4.3 to 10.7 reference hits keeps 77% to 91%. And with "fire from raw damage, ignoring
armour", a Gatling (hit about 2.4 reference hits, floored to 25% by High 8) gains x2.2 from Burn, while full Corrosion
(armour 8 -> 4) still leaves it on the floor: Burn, not Corrosion, becomes the plating answer, and ELEMENTS' "+55% on
a Gatling vs a Bulwark" was computed on today's 0.35 scale.

Settle: (1) beams: COMBAT's quarter-second packet per tower, flat armour, floor 25% (tick-rate independent, scale
correct); ENGINE's `CONT_ARMOR` goes. (2) Burning, zones, links, pools ignore armour, as today. (3) Element damage
(Burn's fire, Plasma's pools) is a share of the damage that **landed** (after armour and the shield multiplier), not
of the raw hit. Reason: one rule per kind, the spec's "explicit armour handling" is met, and Burn adds the same 30%
on everything so Corrosion keeps its job.

### A4. Corrosion cannot help the weapons that need it most (breaks: an element's reason to exist)

- ELEMENTS §6: "the Gatling is the best Corrosion user (loses most to armour)"; Corrosion -30% to -50% armour, shred
  cap 75% (§4.2).
- COMBAT §3: Gatling-size hits are 2.4 to 2.75 reference hits against High 8. Even at the 75% shred cap (armour 2) a
  2.4 hit keeps 0.4 / 2.4 = 17%, still under the 25% floor. Corrosion gives a Gatling nothing against a Bulwark.
  It does lift mid-size hits: an Arc bolt (8.9) goes from 25% to 55% at -50%.

Settle: keep Corrosion as a share of armour for all towers, rewrite its pitch as "lifts the board's mid-size hits
through plating" (Arc, Missile, blasts, Beam packets), drop the Gatling claim, and leave the Gunner's own answer to
plating to the Autocannon and Sniper forms (COMBAT §6.1). Measure it in the first element balance pass.

### A5. Cloaked enemies: who may aim at them (breaks: COMBAT's Phantom row, the spec rule)

- ENGINE §C6: no selection path acquires a cloaked enemy: tower pick, aim hooks, re-targets, **chain jumps**
  (`nextOf`), `ctx.launch` at a cloaked target becomes a shot at a point. Geometry (blasts, zones, lines, burns, shots
  in flight) still hits.
- COMBAT §2.1, §2.4: **Cannon and Missile may aim at a cloaked enemy** ("fire at a place"); Arc **jumps reach** cloaked
  enemies. COMBAT's Phantom row (Cannon ++ 1.96, Missile + 1.08, Arc + 1.22) depends on it.
- Spec §3.3: "Cannot be acquired as a direct target while cloaked"; the matrix credits the Cannon "through indirect
  area damage".

Settle: ENGINE's rule (one sentence for the player: "nothing aims at a hidden enemy; blasts, fire, pools and shots
already flying still hit"). COMBAT re-runs the Phantom row against WAVES' Ghost Wave (Phantoms mixed with Grunts, so
blasts aimed at Grunts catch them). Reason: it is the spec's literal rule and needs no per-weapon exception.

### A6. Shields (breaks: Sentinel, Energized, Static, the screens' advice text)

| | Delay after the last hit | Refill | Source |
|---|---|---|---|
| Today (`SHIELD`) | 3 s | 25%/s | ENGINE §A2 |
| COMBAT §4 | **1 s** | **50%/s** | all shields |
| WAVES Energized §A.2 | 3 s | 25%/s | modifier |
| WAVES Aegis / Colossus §D | 2 s | 15%/s / 20%/s | bosses |
| SCREENS §1 advice | "Shields refill 3 s after the last hit" | | mock-up |
| ELEMENTS Static §4.4 | no recharge at all while Static | | element |

Also: shield multiplier caps ENGINE 0.25 to 3, COMBAT 0.5 to 2; ELEMENTS' Static multiplies **on top** and outside
any cap (Arc x2 x Static +100% = x4). And ELEMENTS' "a shield blocks fire: while the shield is up the fire does
nothing" is a complete immunity of a shielded enemy to one damage kind (spec §1).

Settle: every ordinary shield (Sentinel, Guardian, Energized) recovers 1 s after the last hit at 50% a second (one
rule; it is what makes "keep the pressure on" mean anything); bosses keep their own numbers as phases; the total
shield multiplier (weapon x Static) is capped at x3; damage over time damages shields like any damage but does **not**
reset the recharge clock (so fire is not an immunity and Static keeps its job). SCREENS' advice text and WAVES'
Energized change to 1 s.

### A7. Support numbers: Medic, Guardian, Overlord, regeneration (breaks: threat, the 10%/s cap, Corrosion's target)

- Medic: COMBAT 4 targets, 2 tiles, 12% every 1 s; WAVES 4 targets, 1.5 tiles, 5% every 1 s, one Medic per target;
  SCREENS card "Heals 3 near it by 5% every 2 s"; WAVES' own enemy-card example "by 5% a second"; today radius 1.3.
- COMBAT §4 caps regeneration at 10%/s "on any enemy", yet its Medic heals 12%/s; with WAVES' Overlord (2%/s), a
  Regenerative modifier (1.5%/s) and a Revenant (8%/s) one enemy can get 22%/s of repair. Nothing caps healing.
- Guardian aura: COMBAT 35%, WAVES 25%, ENGINE `RESIST.aura` 0.3; Overlord aura 30% (WAVES).
- Overlord aura radius: WAVES 2.5 tiles; ART_C draws 1.45 tiles.
- Revenant: COMBAT 8%/s (the Railgun's ++ rests on it); WAVES 2%/s (its threat x1.5 and its wave-25 example).

Settle: one protection number, 30% (Guardian and Overlord, so "the strongest applies" never needs explaining); Guardian
radius 1.5, Overlord 2.5 (ART_C draws the real radius). Medic every 1 s, the 4 most hurt within 1.5 tiles (the same
radius as the Guardian), 10% of their health, never itself, never a boss. Revenant 8%/s. One cap on **all repair** an
enemy receives (regeneration + healing): 10% of its health a second; Burn stops all of it.

### A8. Offspring: how many, how strong, how fast, what they are called (breaks: threat, art bakes, screens)

| Parent | COMBAT | WAVES | ART_B / ART_C | SCREENS |
|---|---|---|---|---|
| Splitter | 3 Splitlings, 0.3 health, 0.64 t/s (0.8 Grunt) | 3 Fragments, 0.4, 0.8, 0.15 tile apart | 3 parts, 0 / 0.17 / 0.34 tile behind | |
| Carrier | **8** spawn, 0.1, 0.8 | **10** Drones, 0.1, **0.9** (faster than the 0.7 parent) | **10** Ticks (recommends fixed 10) | "On death: **8 Swarm**" |
| Broodmother | **2 every 2.5 s**, max 12, 0.1, 0.75 | **2 every 4 s**, max 12, 0.25, 0.8, 0.3 tile behind | **max 6**, one per lay, 0.45 tile behind | "a Swarm **every 3 s**, 5 of 12 left" |
| Hive | | 4 every 3 s (6 below half), max 80, 0.15, 0.8 | cells hold **Swarm drones** (Swarm walks at 1.2) | |
| Volatile | | 3 Sparks, 0.2, 0.7 | | |

Names: Splitling / Fragment / Splitter part; spawn / Drone / Tick / "Swarm"; Broodling / Hatchling; Spark (also
ELEMENTS' new "Spark Rate"); Hive drone. Five kinds of young, up to three names each.

Settle: Splitter 3 x 0.3; Carrier 10 x 0.1; Broodmother 2 every 4 s, max 12 (six cradles of two, so ART_B's model
holds), young 0.1; the Hive releases the Broodmother's young (one young type fewer, ART_C's cells show those, not
Swarm drones); Volatile 3 x 0.2. Every young walks at 0.8 of a Grunt and eases from its parent's speed (ENGINE §C7).
Player-facing word: "young" with the parent's name ("Carrier young"); ART's model names stay internal.

### A9. Weapon charge-up (breaks: ENGINE's core stat and an owner question that need not exist)

- ENGINE §C5.1: `charge` = seconds before **each** shot; `acquire` delay after each target change; owner question F3.4:
  is a charge kept when its target vanishes?
- COMBAT §2.4, `combat.json windUp`: only the Railgun, 0.5 s (Mass Driver 0.8 s), **only after a pause**; a Railgun
  that keeps finding targets fires every two seconds. No weapon uses an acquisition delay.

Settle: COMBAT's wind-up-after-idle as the core stat; drop `acquire`; drop the owner question (a warm Railgun never
loses a charge). Reason: COMBAT owns the weapon feel, and its version is easier to read.

### A10. Phantom cloak cycle (breaks: threat, art timing, preview text)

COMBAT 2.5 s visible / 2.5 s hidden; WAVES threat "hidden 40% of the time"; ART_A 3 s visible / 2 s hidden with a
0.6 s warning, 0.3 s fade, 0.4 s return; SCREENS "hides 2 s in 6"; ENGINE warning 0.6 s, hidden drawn at 35%
opacity; ART_A 15% with a dashed outline.

Settle: 3 s visible (the last 0.6 s is the warning) and 2 s hidden, whole group in one rhythm (COMBAT); hidden drawn
as ART_A draws it. Reason: 40% hidden matches WAVES' threat and ART_A's timing, and is the fairer cycle.

### A11. Condition elements assume every weapon hits once a second (breaks: ELEMENTS' "same 1.5 s on every weapon")

ELEMENTS §3: steps fill "in 1.5 s, up to 2 s", "all 18 forms hit at least once a second" (measured on today's data),
at most 2 steps per hit. COMBAT §2.3 moves Mass Driver, Heavy Artillery, plain Railgun to 0.5 a second and Cruise to
0.45 at level-1 equivalents: with 2 steps per hit, a slug fills in 4 s and the "Gatling and Railgun fill in the same
1.5 s" pitch is false. ELEMENTS' weapon table (§6) uses today's rates (Hypervelocity 11/s, Pulsed 1/s).

Settle: a hit adds 2 steps plus 2 for each second since that tower's last step on the enemy, with no per-hit cap
(max 5): every weapon fills on its second hit. ELEMENTS re-does §6 with COMBAT's rates.

### A12. Status resistance (breaks: Frost, Resistant, the "never immune" rule)

- ENGINE §C4.4: `statusFloor` 0.4 (up to 60% shorter), `slowMul` floor 0.4.
- COMBAT §4: status resistance at most 50%; COMBAT §4 and `combat.json formula.resistance` also list **the Resistant
  modifier as a proportional damage cut**: the spec (§9) says Resistant shortens status effects; WAVES, ELEMENTS and
  ENGINE read it so.
- ELEMENTS §11 asked COMBAT for 40% slow resistance on Juggernaut, Bulwark, Broodmother; COMBAT has none; today's
  `STATUS_RULE.large` slows at 1 (no reduction). ELEMENTS' tables still say "Frost weak: heavy, resists".

Settle: Resistant = statuses last half as long; Unstoppable = slows half as strong; cap 50% on top of today's boss
rule; no hidden per-archetype slow resistance (fix ELEMENTS' tables: Frost works on heavies). COMBAT's damage-resistance
line loses "the Resistant modifier".

### A13. Targeting modes (breaks: the picker, saves, COMBAT's table)

| | Count | Names / semantics |
|---|---|---|
| Spec §7 | 8 | First, Last, Strongest, Weakest, Fastest, Support, Shielded, Armored |
| Brief | 10 | today's 5 (first, last, strong, near, thickest) + Weakest, Fastest, Support, Shielded, Armored |
| ENGINE §C5, F3.1 | 10 in the engine, **show 9** (drop Near) | `fast` = plain score, highest current speed |
| SCREENS §3 | **show 10** in two rows (Order / Hunt) | Strong, Weak, Shield, Armour, Crowd; **Fast is a Hunt mode** (Runners, else First) |
| SCREENS defaults | per weapon: Cannon, Missile Crowd; Railgun, Beam Strong | COMBAT's table (§5.1) assumed First for all |

Settle: owner question 6 (count). Whatever the count: Fast is a plain rule (the fastest enemy now: there always is
one, no fallback needed); player words First, Last, Strongest, Weakest, Fastest, Support, Shielded, Armoured, Crowd;
ids stay as saved. Per-weapon defaults yes, and COMBAT's table is re-run with them.

### A14. The wave preview (breaks: the bar's layout, ENGINE's preview fields)

WAVES §G: two text lines up to 56 characters. SCREENS §1: at 360 px about 30 characters fit; marks + counts + one
key-defence word, "NEW" plus the newcomer's rule; formation name on line 1. ENGINE `WavePreview` has no key defence, no
"new" flag, no one-line rule, no tier counts per modifier for the marks.

Settle: SCREENS' bar (it is the one measured at 360 px); WAVES' generated strings become the panel text; ENGINE adds
`key`, `isNew` and `rule` to `WavePreview`.

### A15. Element step: level, model, swapping

ENGINE §D1: element node `requires: [{ level: 12 }]` and the form, exclusive group in `ranks`. ELEMENTS §7 and
SCREENS §4: level 16, pick 2 points + bar of 5, **change free at any time, the bar's steps move with it**. ENGINE's
exclusive group has no notion of moving ranks between elements; `replay()` must reproduce swaps.

Settle: level 16; ENGINE designs the swap as one command that moves the bar ranks (recorded in the build history so
replay holds).

### A16. Modifier and tier looks (breaks: art budget, readability)

WAVES §E: every modifier has a **body change** (riveted plates, hexagon shell, ram, glowing cracks ...) and an icon
(square, diamond, double chevron, plus in a circle); Elite +20% size, Champion +35%, crest and pennant; one modifier
icon over each enemy. SCREENS §5: those icons collide (diamond = tier count, double chevron = Speed lane, plus = Medic);
"a modifier is its defence's mark + ▲"; only the tier mark on the board (SCREENS question 5). No ART report draws any
modifier body change: 8 modifiers x 13 archetypes of rebakes was assumed by WAVES and planned by nobody.

Settle: SCREENS' marks; no per-modifier body changes (renderer outline + size for tiers only); modifiers on the card
and in the preview, the tier mark on the board.

### A17. Boss atlases and facings (breaks: phone memory)

ENGINE §C9: today's one boss atlas is about 34 MB decoded; five at that size about 170 MB; bosses at 8 facings or
ss 1.5, one decoded at a time. ART_C: 16 facings, baked states (Leviathan 4 states x 16 x 4 = 256 frames, about four
times today's atlas, about 135 MB decoded on its own; Hive, Aegis, Colossus 3 to 4 states), quoting file size (2 to
3 MB), not memory. ART_A: 8 facings for small units, 16 for big. ART_B: 16 facings for every unit including the 0.2-tile
young.

Settle: ENGINE's budget is binding: bosses 8 facings, states as overlays (ART_C already offers that option), at most
one boss decoded, a hard limit of about 35 MB decoded per boss; 16 facings only for Juggernaut, Carrier, Broodmother;
8 for everything else, young included.

### A18. Colours (breaks: "never by colour alone" and the element tints)

Frost `#8fd8ff` (ELEMENTS) against the shield blue `#5CB8FF`/`#BDEBFF` (ART_A) and ART_C's shield light `0x8fd4ff`:
practically the same colour. Corrosion `#a6e22e` against repair green `#62E36C`. Burn orange `#ff6a1a` against the
army's red lights `#FF2A12` and Volatile's "ticking orange core".

Settle: shields keep blue and repair keeps green (they are on the enemy's own body and bars); Frost moves to a near
white ice (for example `#e8f7ff`) and Corrosion to a rust or olive that is not the repair green; element tints are
always carried by their shape (crystal, drop).

### A19. Colossus phases

WAVES §D: four phases (plated, shielded, regenerating, then all three at half). ART_C: three model states. Settle:
three phases at 100/66/33% (readable, and the fourth needs a fourth bake or a mixed look nobody drew).

### A20. Rewards for young

ENGINE §C7: young pay no gold; experience split 2/3 parent, 1/3 young. WAVES §F: gold split by threat, each young pays
its small part, an unreleased young is paid on the mother's death. Settle: ENGINE's (both are farm-proof; the parent
paying all on death is one rule), with WAVES' total (the parent's gold covers its worst-case young).

### A21. The alive cap

ENGINE §C7: `limits.reserve` 40 places kept free **inside** `HARD_CAP` 450, children wait up to 2 s. WAVES §H: a
headroom of 50 **above** 450. Settle: ENGINE's (the phone limit stays 450); WAVES' worst-case peak of 420 leaves 30,
so the reserve is 30.

### A22. The Harvester's marker and Champion

ART_C: the Harvester as mini-boss with "the champion's gold marker ring". WAVES: the Harvester itself carries the
Enhanced / Elite / Champion tiers from 50; SCREENS: gold frame = tiers, crown = Champion. A gold ring would read as
"Champion" on a boss that sometimes is one. Settle: the Harvester uses the boss frame and bar; its tier marks show its
modifiers like any enemy.

### A23. Child speed at spawn

ENGINE §C7: a child starts at its parent's speed and eases to its own in 1 s. WAVES (Fragment note) and ART_B: "walks
at once at its own speed, no burst". A Broodmother (0.5) young walking 0.8 would jump +60% on birth. Settle: ENGINE's
ease (spec §8 rule 3).

### A24. Speed growth

WAVES §A.4: everyone's speed grows to x1.2 by wave 100 (today x1.4). COMBAT's model used today's growth (up to x1.4)
for the Runner and spawner rows. Settle: WAVES' 1.2; COMBAT re-runs (Runner row moves toward the slow weapons).

### A25. Existing masteries changed in kind

COMBAT §2.3 changes forms in kind, not only in number: Hypervelocity from 8.75 to 1 shot a second ("a machine gun" to
"one line a second"), Pulsed Laser from one heavy pulse to a stutter, Seeker cut 25%, the Railgun's new wind-up,
the Gatling's -30% against armour removed, the Sniper's bonus against "champions and bosses" (which, once Champion is
a tier, now silently covers any three-modifier enemy). ELEMENTS §9 makes every existing burn follow Burn's rules,
renames Static Link, Static Charge and Armour Crack and deletes ungranted mechanics. Spec §17: "existing tower and
mastery definitions are preserved"; "new masteries not without a separate decision". Settle: owner questions 2 and 3.

### A26. Smaller ones

- Elite tier from wave 70 (SCREENS) vs 71 (WAVES): 71.
- Elite = exactly two modifiers (WAVES) vs one or two (spec): two (a count the board can show).
- Modifiers from 19 (WAVES' Reinforced, replacing today's random x3 elites) vs the spec's phase table (modifiers from
  51): keep 19; say it to the owner in the preview.
- Bodies per wave at wave 1: WAVES 60 (counting young), today 20; ENGINE `perWave` curve not given: take WAVES'.
- SCREENS' enemy card lists Corroded and Armour cut (both are shred), Chilled and Slowed (Frost is a slow): one each.
- COMBAT §8 and §9 refer to "section 10" and "see 9" that do not exist / point elsewhere.
- ELEMENTS renames Static Charge to "Spark Rate" while WAVES names Volatile's young "Sparks": A8's "young" removes it.
- ENGINE's offspring id `spawnling` (placeholder) vs WAVES' and COMBAT's names: the data takes A8's ids.

### Number mismatches

| Quantity | Values | Use |
|---|---|---|
| Bulwark armour (reference hits) | COMBAT 8; WAVES 0.5; ENGINE cap 1.0 | 8 |
| Guardian armour | COMBAT 4; WAVES 0.25 | 4 |
| Carrier / Broodmother armour | COMBAT 1; WAVES 0.1 | 1 |
| Juggernaut armour | COMBAT 1; WAVES 0; spec None | 0 |
| Hardened | WAVES +0.3; SCREENS "+30" | +2 |
| Armour composition cap | ENGINE 1.0 | 10 |
| Boss armour | WAVES Leviathan 1.2/0.8/0.4, Colossus 1.0, Harvester 0.3 | High/Medium/Low; High; Low |
| Sentinel shield (of health) | COMBAT 1.0; WAVES 0.6 | 1.0 |
| Guardian shield | COMBAT 0.5; WAVES 0.3 | 0.5 |
| Shield delay / refill | COMBAT 1 s, 50%/s; today, SCREENS, WAVES Energized 3 s, 25%/s | 1 s, 50%/s |
| Shield multiplier range | ENGINE 0.25-3; COMBAT 0.5-2; ELEMENTS Static on top (to x4) | 0.5-3 in total |
| Revenant regeneration | COMBAT 8%/s; WAVES 2%/s | 8%/s |
| Repair cap | COMBAT 10%/s (regen only); none on healing | 10%/s all repair |
| Medic heal | COMBAT 12% /1 s, 4, 2 tiles; WAVES 5% /1 s, 4, 1.5; SCREENS 5% /2 s, 3; today 1.3 tiles | 10% /1 s, 4, 1.5 tiles |
| Guardian aura | COMBAT 35%; WAVES 25%; ENGINE 30% | 30% |
| Overlord aura radius | WAVES 2.5 tiles; ART_C 1.45 | 2.5 |
| Phantom cycle | COMBAT 2.5/2.5; WAVES 40% hidden; ART_A 3/2; SCREENS 4/2 | 3 visible (0.6 warning) / 2 hidden |
| Hidden opacity | ENGINE 35%; ART_A 15% + outline | ART_A |
| Splitter young health | COMBAT 0.3; WAVES 0.4 | 0.3 |
| Carrier young | COMBAT 8; WAVES 10; ART_B 10; SCREENS 8 | 10 |
| Carrier young speed (of Grunt) | COMBAT 0.8; WAVES 0.9 | 0.8 |
| Broodmother interval | COMBAT 2 / 2.5 s; WAVES 2 / 4 s; ART_B 1 per lay; SCREENS 1 / 3 s | 2 / 4 s |
| Broodmother maximum | COMBAT 12; WAVES 12; ART_B 6 | 12 (six cradles of two) |
| Broodmother young health | COMBAT 0.1; WAVES 0.25 | 0.1 |
| Hive young | WAVES 0.15 Hive drone; ART_C Swarm drone | the Broodmother's young, 0.1 |
| Status resistance cap | ENGINE 60% (floor 0.4); COMBAT 50%; Resistant 50% | 50% |
| Element unlock level | ELEMENTS 16; SCREENS 16; ENGINE 12 | 16 |
| Targeting modes shown | spec 8; ENGINE 9; SCREENS 10 | owner question 6 |
| Speed growth at wave 100 | today and COMBAT's model 1.4; WAVES 1.2 | 1.2 |
| Alive headroom for young | ENGINE 40 inside 450; WAVES 50 above 450 | 30 inside 450 |
| Colossus phases | WAVES 4; ART_C 3 | 3 |
| Boss facings | ENGINE 8; ART_C 16 | 8 |
| Small unit facings | ART_A 8; ART_B 16 | 8 |
| Elite tier from | WAVES 71; SCREENS 70 | 71 |
| Threat, Grunt / Swarm / Runner | spec 1 / 0.1 / 1.5; COMBAT 1 / 0.3 / 2; WAVES 1 / 0.12 / 1.2 | COMBAT |
| Threat, Juggernaut / Bulwark | spec 10 / 5; COMBAT 3.5 / 3.5; WAVES 5.9 / 3.5; WAVES' formula on COMBAT's numbers 17.7 / 29.7 | COMBAT (Juggernaut re-run at armour 0) |
| Threat, Sentinel / Revenant / Phantom | spec 4 / 4 / 2.5; COMBAT 3 / 2.3 / 2.5; WAVES 2.4 / 2.6 / 1.7 | COMBAT (Phantom re-run at 3/2) |
| Threat, Splitter / Carrier / Broodmother | spec 3 / 5 / 8; COMBAT 2.5 / 5 / 5; WAVES 2.3 / 3.7 / 5.5 | COMBAT (re-run with A8) |
| Threat, Medic / Guardian | spec 3 / 5; COMBAT 4 / 7.5; WAVES 2.5 / 4.8; formula on COMBAT 2.5 / 25.3 | COMBAT (re-run with A7) |

---------------------------------------------------------------------------------------------------------------

## B. The plan against the owner's rules

### Section 1 (design principles)

| Rule | Status | Where it is decided |
|---|---|---|
| Every archetype a distinct challenge | met | WAVES §B (one question per formation), COMBAT §6 (each row a different pattern) |
| Every base tower has strengths and weaknesses | met in the model | COMBAT §6: each weapon 1 to 3 ++, at least one -; the boards must confirm |
| No tower optimal against every enemy | cannot tell | COMBAT §6 says met for weapons; ELEMENTS' Burn from raw damage (A3) would make one element the answer to plating and health together; unmeasured |
| Masteries compensate or amplify | met | COMBAT §6.1 (Autocannon, Sniper, High Voltage, Pulsed, Hypervelocity turn a - into + or ++) |
| Difficulty through mechanics, not only health | met | WAVES §C.3 (dimensions rise in turn; health eased 36 to 58) |
| Abilities predictable and recognisable | not met until A10, A16, A19 settle | cycle, modifier looks and boss phases differ between reports |
| Never disable, damage, weaken or disrupt towers | met | every report; WAVES §D fairness list |
| No complete immunities | not met as written | ELEMENTS §4.1 "a shield blocks fire" (A6); ENGINE §C4.1 keeps 12.5% for hits otherwise |
| No fast enemies released near the end | met | all young at or under Grunt speed, behind the parent (ENGINE §C7, A8); Breakthrough's Runners are previewed, not released |
| Players keep control of their weapons | met | ENGINE §C5 (hold, 4 Hz re-judge), SCREENS §3; no enemy touches targeting |

### Section 8 (spawning)

| Rule | Status | Where |
|---|---|---|
| 1 never fast runners | met | ENGINE §C7 (`child` speed <= 1), WAVES offspring table |
| 2 normal or reduced speed | met | A8 (0.8) |
| 3 no immediate acceleration | met with ENGINE's ease | ENGINE §C7; not with WAVES / ART_B "own speed at once" (A23) |
| 4 at or behind the parent | met | ENGINE §C7, ART_B positions; today's splitter bug named by ENGINE and WAVES |
| 5 no invulnerability | met | ENGINE §B7 (test) |
| 6 no recursive spawning | met | ENGINE `En.child`, WAVES modifier rules |
| 7 configurable maxima | met | ENGINE ability params; numbers per A8 |
| 8 young in the threat budget | met | ENGINE §C9, WAVES §A.1, COMBAT §3 |
| 9 immediately targetable | met | ENGINE (next tick, 1/60 s) |
| 10 visible spawning | met | ART_B (burst, laying clip), ART_C (Hive bay), ENGINE `spawnChild` event |
| Killing blast does not hit the young | met | ENGINE §C7 (release after actions), tested |
| Rewards not farmable | met | ENGINE §C7 / WAVES §F (A20 picks one) |

### Section 17 (acceptance criteria)

| Criterion | Status | Where |
|---|---|---|
| All 13 archetypes supported | met | ENGINE §C1 |
| Attributes and abilities configurable | met | ENGINE §C1 data, `data/enemies.ts` |
| Defences interact consistently with tower mechanics | not met | A3, A5, A6: three reports disagree on armour, cloak and shields |
| Effectiveness from weapon characteristics | met, one exception open | COMBAT §2.4; the Sniper's "+50% against champions and bosses" is a named bonus until owner question 3 |
| Every base tower has strengths and weaknesses | met in the model | COMBAT §6 |
| No enemy interferes with towers | met | all |
| Spawners never produce fast runners | met | A8 |
| Recursive spawning prohibited | met | ENGINE §C7 |
| Spawning and support bounded | not met | spawning is bounded; healing is not (A7: up to 22%/s of repair) |
| No invulnerable combinations | met | ENGINE §C4.1 (12.5% minimum, unit test) once A1's cap is 10 |
| Threat budgets and formation templates | met | WAVES, ENGINE §C9 |
| Progression by archetypes, modifiers, composition | met | WAVES §C |
| Counts and effects manageable on mobile | cannot tell | simulation measured (ENGINE §A7); drawing and memory not; ART_C's atlases break ENGINE's budget (A17) |
| Existing tower and mastery definitions preserved | not met | A25 |
| No new masteries without a separate decision | not met | elements are the owner's decision; the Railgun wind-up and the new burn rules are not (A25) |

---------------------------------------------------------------------------------------------------------------

## C. Too much for a phone fight

What a player must recognise or decide, counted from WAVES' schedule with the other reports' additions. Today: 7 kinds,
a champion, a boss, 5 targeting modes, 5 status marks: about 19 things.

| By wave | Enemies + kinds of young | Formation names | Bosses | Modifiers | Tiers | Key words | Targeting | Elements | Effects on a card | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| 20 | 6 + 0 | 6 | 2 | 1 | 1 | 6 | 10 | 5 | 10 | **47** |
| 50 | 13 + 3 | 12 | 3 | 1 | 1 | 10 | 10 | 5 | 10 | **68** |
| 100 | 13 + 5 | 13 | 6 | 8 | 3 | 10 | 10 | 5 | 10 | **83** |

Rules on top of the names: about 12 element rules (Burn alone has four: 30% fire, no regeneration, healing -50%,
shields block fire; Static three), 3 new weapon rules (shield x2 / x0.5, wind-up, heat kept), boss rules (Overlord
three: aura, heal, half damage while 3 guards live; Colossus four phases).

What to cut or merge:

1. **Formation names off the bar.** The bar's line 1 shows the key-defence word only; the formation's name and
   question live in the panel and the book. A player needs "ARMOUR", not "Phalanx". (-13 names to learn)
2. **One word for all young**: "young" with the parent's name; ART's different models stay. (-4)
3. **Targeting: drop Near; Crowd only on area weapons**; defaults per weapon so most players never open the picker
   (owner question 6). (-1 to -2)
4. **Merge effect marks**: Corroded = Armour cut, Chilled = Slowed. (-2)
5. **Burn: one rule** "burning enemies cannot be repaired" (no regeneration, no healing); drop "healing -50%" and
   "shields block fire" (A6). (-2 rules)
6. **Overlord: two rules** (protects within 2.5 tiles; takes half damage while its guard lives, lines shown); its own
   2%/s heal goes, the Medics in its guard heal. **Colossus: three phases** (A19). (-2 rules)
7. **Modifier marks by the ▲ rule** (SCREENS): five defence marks plus one sign instead of eight new shapes.
8. **Element change between waves only** (free, but not mid-wave): the same answer to the preview without a decision
   during the fight.
9. Optional: Resistant and Unstoppable as one modifier ("effects half as long, slows half as strong"); the spec lists
   both, so only with the owner's yes.

After cuts 1 to 4: **37 by wave 20, 50 by wave 50, 62 by wave 100.** That is still three times today, but spread: by
wave 20 a player needs 6 enemies, 1 element choice and the targeting he already uses.

---------------------------------------------------------------------------------------------------------------

## D. Holes

Asked for by the owner, covered by nobody:
- **The game book.** The owner's first words: "First update the game book". No report plans `src/rpg/book/` (new
  archetypes, modifiers, formations, elements, the weapon table) or the website (`src/site/`) generated from it.
- **Second weapons and synergies under the new ladders.** COMBAT re-tuned six weapons and 18 forms; nobody checked
  the 30 pairings and 60 synergies tuned to today's rates (Rapid on a 0.5/s Railgun, Lock-on on salvos, Charged on a
  2.5/s Arc). `rpg-ratio.ts` must run after COMBAT's numbers.
- **The bots' choices.** WAVES' threat calibration, ELEMENTS' balance pass and COMBAT's board checks all need bot
  policies that pick elements and targeting modes; nobody designed them (ELEMENTS only names build keys).

Each assumed the other would do it:
- ELEMENTS asked COMBAT for slow resistance on heavies and for the aura as a share; COMBAT gave neither the first nor
  noticed the request (A12).
- ELEMENTS asked ENGINE for one pooled burn per tower per enemy, per-element shared steps with a per-tower timer,
  Static's recharge and cloak block, and the support elements' meter lines ("armour it removed gave +12,400"); ENGINE
  §D1 says "the parts exist" and plans none of these counters.
- SCREENS needs per-status time left, time to the next cloak or phase change, young left, `isNew`, the key defence,
  `huntMatch`, and per-tower losses (to armour, refilled shields, protection, overkill) for the "why" lines; ENGINE's
  `EnemyView` and meter have none of them.
- WAVES assumed art for every modifier's body change and for Champion crests; no ART agent drew any (A16).
- WAVES and COMBAT each said the other owns the final threat costs and should re-run with the other's numbers; nobody
  did (A2).
- ART_C left the Hive's young to "the combat designer"; COMBAT did not cover bosses; WAVES chose a sixth young type.
- ENGINE left offspring archetype names to WAVES and COMBAT (`spawnling`); they chose five different sets (A8).
- Element looks on the board (tower emblem, shot tints, pools, Static crackle): ELEMENTS and SCREENS describe them,
  no ART agent and no ENGINE phase owns them.
- Medics healing bosses (ENGINE F2) and the Overlord's guard healing it: open in ENGINE, assumed in WAVES.
- The "campaign won" screen and the choice to go on: ENGINE and WAVES agree on it, SCREENS drew nothing.
- Phone measurement of drawing: ENGINE asks for it in phase 1; nobody owns it.
- Spec §15 "configurable simulation update frequency": the tick is fixed at 1/60 s; nobody says whether that is
  accepted (it is frame-rate independent, which is the point).

---------------------------------------------------------------------------------------------------------------

## E. Decisions only the owner can make

Most important first. Questions in the words the owner will read on the phone; the recommendation is that of the
report that knows the subject best.

1. **Should armour become a real wall?** A heavily plated enemy would shrug off three quarters of every small bullet,
   so a plain machine gun or lightning barely scratches it and you need a big gun, an armour-piercing form, or the
   Corrosion element. *Options:* strong armour (recommended, COMBAT); light armour as today. Everything else is
   sized on this answer.
2. **Should the six guns become much more different?** The Gunner sprays 12 small bullets a second, the Railgun fires
   one huge slug every two seconds after its rails glow, the Arc becomes the shortest gun, the Missile the
   long-range one, the Beam heats up over three seconds. Some forms change character: Hypervelocity fires one line a
   second through the whole lane instead of like a machine gun; the Pulsed Laser stutters twice a second; the Seeker
   Battery loses a quarter of its strength. *Options:* yes, as proposed (recommended, COMBAT); only the base guns
   change, forms keep their rhythm; keep today's.
3. **May some existing upgrades change their rules or names?** Every burn in the game would follow the new fire rule
   (burning enemies cannot be repaired); the Sniper's "+50% against champions and bosses" becomes "+50% against
   enemies with a lot of health"; three upgrades are renamed so that "static" and "shock" mean one thing each.
   *Options:* yes (recommended, ELEMENTS and COMBAT); keep every existing upgrade exactly as it is.
4. **The elements: Burn, Corrosion, Frost, Static (electric) and Plasma, one per tower?** Plasma stays an element
   (pools on the ground), not a seventh gun; there is no Poison; the electric one is called Static because "shock"
   already means a stun in the game. *Options:* these five (recommended, ELEMENTS); Plasma as a seventh gun and four
   elements; add Poison.
5. **When can a tower take an element, and can it swap?** *Options:* from level 16, free to swap at any time
   (recommended, ELEMENTS); from level 16, free to swap between waves only; only by starting the tower over.
   (This review prefers between waves: no fiddling mid-fight.)
6. **How many targeting choices on the phone?** *Options:* the eight from your list, with "Crowd" added for the area
   guns and "Near" dropped (recommended, ENGINE); all ten in two rows of five (SCREENS). Either way each gun starts on
   a sensible default (Cannon and Missile on Crowd, Railgun and Beam on Strongest).
7. **Is the run a 100-wave campaign?** The same designed waves for everyone, a win screen at 100, endless mode as a
   choice after it, and a good first run should be able to win. *Options:* yes (recommended, WAVES and ENGINE);
   endless from the start with wave 100 as a milestone; a new random set of waves every run.
8. **Does today's boss, the Harvester, stay?** *Options:* as a mini-boss on waves 10, 30, 50, 70 and 90 between the
   five new bosses (recommended, WAVES and ART_C); only the five new bosses, each twice; retire it.
9. **Can the biggest swarm waves be about 400 tougher enemies instead of 1,000?** Phones cannot draw 1,000.
   *Options:* yes (recommended, ENGINE); fewer, bigger waves another way.
10. **Do you accept the computed table of guns against enemies where it differs from yours?** At most two or three
    "++" in a row; Arc and Beam become the best answer to Runners; the Arc is weak against plating; Cannon and
    Missile are only "so-so" against a lone Juggernaut; the Railgun hunts Medics and Guardians best when set to
    Support. *Options:* accept (recommended, COMBAT); keep your table and tune the guns until it matches.

### What the lead can decide alone (my recommendation)

- Armour against beams and burns: beams per quarter-second packet, burns and pools ignore armour, element damage from
  what landed (A3).
- Shields: 1 s and 50%/s for all ordinary shields; burning damages shields but does not reset their clock; total
  shield multiplier x3 (A6).
- Cloak: nothing aims at a hidden enemy, geometry still hits (A5).
- Threat costs: COMBAT's computed table as the generator's data, bots calibrate (A2).
- Support numbers: one protection 30%; Medic 10% of 4 within 1.5 tiles a second; Revenant 8%/s; all repair capped at
  10%/s; Medics never heal bosses (A7).
- Young: the A8 table, one player word "young".
- Phantom: 3 s visible / 2 s hidden (A10). Colossus: 3 phases (A19). Overlord: aura 2.5 tiles, no own heal.
- Railgun wind-up after a pause only; no acquisition delay (A9).
- Condition elements: no per-hit step cap (A11). Status resistance 50% cap, no hidden heavy resistance (A12).
- Preview: SCREENS' bar, WAVES' text in the panel (A14). Modifier marks: SCREENS' ▲ rule, no body changes (A16).
- Art budget: bosses 8 facings with overlays, one decoded, about 35 MB each; small units 8 facings (A17). Boss size:
  ART_C's (as the Harvester), within that budget.
- Colours: shields blue, repair green, the Bulwark grey plated, the Sentinel's pane blue (ART_A, ART_C); Frost and
  Corrosion tints moved off those colours (A18).
- Names: "Brood" for the formation, "Static", A26's small ones.
- Rewards: young pay nothing, the parent pays all (A20). Alive reserve 30 inside 450 (A21).
- The enemy details sheet pauses the fight; the card and the wave panel do not (SCREENS).
- "Why" lines: only when one cause took a quarter of a tower's damage, at most one a wave (SCREENS).
- Carrier load fixed at 10, Splitter always 3 parts (ART_B).
- Modifiers from wave 19 (Reinforced replaces today's random elites); show it in the preview page.

---------------------------------------------------------------------------------------------------------------

## F. Order of work, and what will go wrong

I disagree with ENGINE's order in two places: the owner's own two asks (tower identity, elements) are in no phase,
and balance is left to the end although every phase moves it.

0. **One table of truth** (before code): the settlements of section A written into one data file of enemy numbers,
   costs and young; COMBAT's model and WAVES' generator re-run on it.
1. **ENGINE phase 0** as written: split `fight.ts` with identical bots; contract types; ability framework; pipeline
   order (shield before armour), the beam packet rule, resistance; selection vs geometry.
2. **Tower identity alone, on today's enemies.** COMBAT's ladders, the armour scale on today's brute, shields at
   1 s, shield multipliers, wind-up, targeting modes and defaults. Measure with `profile`, `board` and `rpg-ratio.ts`
   (the 60 synergies). This is the largest balance move: make it visible before new enemies blur it.
3. **ENGINE phase 1** (core six archetypes, generator v1, preview) with bot calibration of their costs as each lands;
   a phone measurement of drawing here.
4. **ENGINE phase 2** (the other seven, young, support) with their art in parallel.
5. **Elements** (needs armour, shields, repair, cloak and young in the fight to mean anything).
6. **ENGINE phase 3** (modifiers, tiers, all formations, progression).
7. **ENGINE phase 4** (bosses, within the atlas budget) and the campaign-won screen.
8. **The book and the site** regenerated; balance passes after every step above, not only at the end.

The three things most likely to go wrong:

1. **The armour scale and the weapon ladders move every form, pairing and synergy at once.** 215 mechanics and 60
   synergies were tuned to today's rates; COMBAT's model is one tower on a straight lane and already shows slow
   weapons 14% to 27% weaker at wave 15. Expect weeks of re-tuning; land it behind a rules switch and measure boards
   per build before anything else changes.
2. **Wave difficulty from three unmeasured cost sets.** Every cost in the plan is a model or a guess; the run is
   tuned to today's health curve; the middle (36 to 70) gets four archetypes, four formations and seven modifiers.
   A wrong Bulwark or Guardian cost makes Siege or Phalanx a wall or a walkover. Calibrate one formation at a time
   with bots at a fixed budget before it enters the random mix.
3. **The phone: reading and memory.** 60 or more things to recognise, ten targeting modes, five elements with their
   own rules, colours that collide, and boss atlases planned at four times today's size. If the owner's first
   playtest says "too much to read", the cuts of section C are the first lever; the atlas budget of A17 is not
   optional.
