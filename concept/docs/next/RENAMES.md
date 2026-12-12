# BFG: renames of 12 December 2026 (one word, one thing)

The owner decided that a word means one thing in the whole game, and that where an old upgrade's name collides with
a name of the element specification, the old upgrade is renamed (`../BFG_OWNER_DECISIONS.md`, "May existing
upgrades change name or rule"; `ELEMENTS_BUILD.md`, "The lead's decisions after the owner's answers"). These are those
renames. Only names and texts changed: no number, no behaviour, no id of a node, mechanic or stat, so saves and the
bots' builds keep working. The ids still carry the old words (`p:arc/high-voltage`, `arc.overload`, `beam.focus` ...).

The words the elements own from now on: Overload, Voltage, Static, Chain Reaction, Pressure, Heat, Volatile (an enemy
modifier), Singularity, Critical Mass, Contagion, Fallout, Decay, Chill, Toxicity, Corrosion, Contamination, Rupture,
Rift, Collapse, Pandemic, Firestorm, Permafrost.

## The renames

| Where | Old name | New name | Why | Candidates not taken |
|---|---|---|---|---|
| Arc, form (node `p:arc/high-voltage`, mechanic `arc.highVoltage`, the Arc's line) | High Voltage | Heavy Arc | Voltage is Electricity's meter now; this form fires fewer, heavier bolts, the way Heavy Fire and Heavy Artillery hit harder on the other guns. | Thunderbolt (a well-known move of other games), Lightning Strike ("Strike" is the Orbital Strike's word) |
| Arc, the path to that form (`PATHS.arc` `voltage`) | Voltage | Heavy Current | The path leads to the Heavy Arc, and Voltage is Electricity's meter. | Heavy Bolts (a Beam pairing's bar), Heavy (too bare) |
| Arc, upgrade of the Heavy Arc (node `p:arc/overload`, mechanic `arc.overload`) | Overload | Boosted Bolt | Overload is an Electricity branch now; every fifth bolt is boosted: much more damage, and it stuns. | Surge Bolt ("Surge" is the Missile's Reload Surge, a volley), Overcurrent (a word few players know), Spike Bolt ("Spike" is the Kinetic Spike) |
| Arc, its labels (`arc.overloadEvery`, `arc.overloadMult`) | Bolts per overload; Overload damage | Bolts per boost; Boost damage | They are the numbers of the Boosted Bolt. | |
| Gunner and Arc (Charged Rounds), synergy (`x:gunner+arc/overload-rounds`, mechanic `gunner+arc.overload`) | Overload Rounds | Boosted Rounds | Same family as the Boosted Bolt: every eighth shot is a boosted round. | Surge Rounds, Overcurrent Rounds |
| Gunner and Arc, its bar (`x:gunner+arc/overload-power`) | Overload Power | Boost Power | The bar makes the boosted rounds hit harder. | Boosted Power |
| Gunner and Arc, labels | Shots per overload round; Overload round damage; Overload jumps | Shots per boosted round; Boosted round damage; Boosted round jumps | The numbers of the Boosted Rounds. | |
| Beam and Arc (Charged Beam), synergy (`x:beam+arc/overload-discharge`, mechanic `beam+arc.discharge`) | Overload Discharge | Boosted Discharge | The third of the old Overload family: at full focus the target lets out one big discharge. | Focus Discharge (says it well but leaves the family), Surge Discharge |
| Arc, mechanic of the Arc Network (`arc.link`) | Static Link | Arc Link | Static belongs to Electricity's Static Field; these are the links the Arc Network draws between enemies. | Live Link, Current Link |
| Missile and Arc (Charged Missiles), bar of the Thunderhead (`x:missile+arc/static-charge`) | Static Charge | Quick Sparks | Static belongs to Electricity; the bar makes the flying storm's sparks come sooner. | Spark Rate, Rapid Sparks ("Rapid" is what the Gunner adds as a second weapon) |
| Cannon mastery, mechanic (`cannon.volatile`) | Volatile | Death Explosion | Volatile will be an enemy modifier; every enemy this tower kills explodes, as its number "Death explosion" already said. | Death Blast, Explosive Deaths |
| Cannon mastery, mechanic (`cannon.chainReaction`) | Chain Reaction | Domino Blasts | Chain Reaction is an Electricity branch, and "chain" is the Arc's word; an enemy killed by an explosion explodes in turn, like falling dominoes. | Chain Explosion, Knock-on Blasts |
| Cannon mastery, label (`cannon.chainLinks`) | Chain reaction links | Domino blasts per attack | The number of the Domino Blasts. | |
| Beam, its growing damage on one target (mechanic `beam.focus`) | Heat | Focus | Heat is Fire's meter; the beam grows stronger the longer it stays focused on one enemy. The path to the Focused Laser was already called Focus and Deep Focus already raised its cap, so the word now means one thing. | Glow (fits Afterglow but does not say the damage grows), Intensity (Fire's Flame Intensity and Radiation Intensity) |
| Beam, labels (`beam.focusRate`, `focusMax`, `focusKeep`, `focusCrit`) | Heat build; Heat cap; Heat kept on a new target; Crit at full heat | Focus build; Focus cap; Focus kept on a new target; Crit at full focus | The numbers of the Focus. Every Beam text, form, tradeoff and pairing that said heat says focus. | |
| Beam and Missile (Homing Beam), bar (`x:beam+missile/kept-heat`) and its label | Kept Heat; Heat kept on a kill | Kept Focus; Focus kept on a kill | A kill keeps part of the beam's focus for the next enemy. | Carried Focus (an old name of the Beam's history) |
| Beam and Arc, label (`beam+arc.dischargeFocus`) | Heat left after a discharge | Focus left after a discharge | The Beam's word is focus. | |
| Cannon and Beam (Lock-on Shells), bar (`x:cannon+beam/lance-heat`) | Lance Heat | Lance Burn | Heat is Fire's; the bar makes the lance emitters burn harder, and "burning" is the game's word for fire damage over time. | Hotter Lances, Searing Lances ("Searing" is Fire's) |
| Beam mastery, left-over mechanic (`beam.lockHeat`) | Lock Heat | Lock Burn | Heat is Fire's; at full Lock it sets the target burning (its numbers were already "Lock burn"). | Lock Fire, Lock Scorch ("Scorch" is the Sweeping Laser's) |
| Beam mastery, left-over mechanic (`beam.splitFocus`) | Split Focus | Split Lock | Focus is now the Beam's growing damage; this one holds the Lock on several enemies. | Shared Lock, Multi-Lock |
| Beam mastery, left-over mechanic (`beam.overfocus`) | Overfocus | Hard Lock | Same reason: it is more damage at full Lock, not more focus. | Lock Damage, Locked Fury |
| Beam and Cannon (Explosive Beam), synergy (`x:beam+cannon/critical-pressure`, mechanic `beam+cannon.criticalPressure`) | Critical Pressure | Critical Strain | Pressure is Gravity's meter; the beam builds strain in the enemy it burns until it explodes. | Critical Tension, Critical Build-up ("Build-up" is the Short Fuse's word) |
| Beam and Cannon, synergy (`x:beam+cannon/pressure-cascade`, mechanic `beam+cannon.chainRupture`) | Pressure Cascade | Strain Cascade | Explosions pass strain on to every enemy they hit. | Tension Cascade |
| Beam and Cannon, bar (`x:beam+cannon/rising-pressure`) | Rising Pressure | Rising Strain | Each explosion on the same enemy grows. | Rising Tension |
| Beam and Cannon, bar (`x:beam+cannon/chain-pressure`) | Chain Pressure | Spreading Strain | More strain spreads to the enemies around; "chain" is the Arc's word. | Chain Strain, Passed Strain |
| Beam and Cannon, labels (`beam+cannon.spreadPressure`, `residualPressure`) | Pressure passed on; Pressure kept | Strain passed on; Strain kept | The numbers of the strain. | |

Texts that changed with them (no name): the Explosive Beam's pairing text and mechanic ("builds strain", "fills its
strain"); the Short Fuse ("a Beam's strain before it explodes": it said "pressure before a rupture", and Rupture is
Poison's word); the Beam's line ("A steady beam that builds focus on one enemy"); the roles of the Railgun and Gunner
pairing and the Arc and Gunner pairing ("Steady damage" for "Steady pressure").

## Removed

- **Singularity Lens** (`beam.singularity`, a Beam mastery mechanic: a target switch kept no Lock). Nothing granted it
  since the lanes rebuild, no test used it, and Singularity is Gravity's keystone. Removed from the data
  (`src/rpg/data/weapons/beam.ts`) and the fight code (`src/rpg/sim/mechanics/beam/lock.ts`, and the check for it in
  the Gunner and Beam pairing's Rolling Lock, `src/rpg/sim/mechanics/gunner/beam.ts`, which could never be true). The
  game plays exactly as before.

## Looked at and left alone

- **Thermal Rupture**: the Beam and Cannon synergy has been the Explosive Beam in the game since the lanes rebuild; the
  name lived only in old documents and in fight-code comments (those now say Explosive Beam). Its ids keep "rupture"
  (`beam+cannon.rupture`, `chainRupture`, `ruptureTime`, `ruptureGrowth`).
- **Ids with old words**: `p:arc/high-voltage`, `arc.highVoltage`, `arc.hvStunned`, `p:arc/overload`,
  `arc.overload*`, `gunner+arc.overload*`, `x:gunner+arc/overload-rounds`, `x:beam+arc/overload-discharge`,
  `x:missile+arc/static-charge`, `cannon.volatile`, `cannon.chainReaction`, `cannon.chainLinks`, the
  `beam+cannon` pressure ids, `x:beam+missile/kept-heat`, `x:cannon+beam/lance-heat`, `beam.lockHeat`, and the
  drawings' glyph keys `heat` and `overload`: saves, tests and bots read them; players never see them.
- **"Tesla"**: only in the ids `p:arc/tesla-network` and `arc.teslaNetwork`; the player sees the Arc Network.
- **"fire" for shooting** (Fire rate, Rapid Fire, Heavy Fire, Plunging Fire, Ripple Fire, Spread Fire, Swarm Fire,
  Glancing Fire): the element Fire is a noun, "fire" the verb of every gun; changing it would rename the whole game.
  For the lead and the owner.
- **"hot" and "thermal"** (Hot Spot, Hot Meltdown, Hotter Burn, Hotter Line, "white-hot", Thermal Execution beside
  Fire's Thermal Potency): adjectives in their plain meaning, burning hot; not the meter Heat.
- **"burning"**, the Arc's **charge, discharge, jump, chain, lightning**, and **Shock**: the lead's decisions (Electricity's
  Lightning Field shares "lightning" with Chain Lightning; Electricity's Supercharge shares "charge" with the Arc).
- **"Exposed"** (the Beam's Exposed beside Corrosion's Exposed Structure): one meaning, the target takes more damage.
- **"Mass"** (the Railgun's Mass Driver and its path Mass, beside Radiation's Critical Mass), **"Ground"** (the
  Railgun and Arc pairing's Ground Fault, Ground Power and "Ground discharge per link", beside Electricity's Ground
  Jolt), **"Endless"** and **"blast"**: plain words in their plain meaning; listed for the lead.
- **"Focal"** (Focal Tether, Focal Lock, Focal Point): a focal point, one point where everything meets; not the Beam's
  growing focus.
- **"Lance"** is used by two pairings (the Cannon and Beam's lance emitters, the Arc and Railgun's lances); older than
  this list and not an element word.
- **Other left-overs nothing grants**: `cannon.volatile`, `cannon.chainReaction` (now Death Explosion and Domino
  Blasts), `beam.overfocus`, `beam.lockMark`, `beam.lockHeat`, `beam.splitFocus`: renamed, not removed (only the
  Singularity Lens was to go); the lead may remove them.
- **"Sparks"**: the Arc's homing sparks, Death Spark and Quick Sparks beside the planned offspring of the Volatile
  modifier, "Sparks" (`../BFG_OWNER_DECISIONS.md`): a clash to come, for the lead when the enemies are built.
- **The earlier games** (`src/abilities`, `src/mastery`, `src/game.ts` and their tests, the built pages in `dist-*` and
  `site-out`): not BFG's tower RPG; untouched.
- **Old design records** (`TOWER_RPG_DATAFIX.md`, `TOWER_RPG_BALANCE.md`, `TOWER_RPG_EDIT.md`, `TOWER_RPG_LANES.md`,
  `TOWER_RPG_DESIGN.md`): history is not rewritten; each table that lists these names has a line "Renamed on 12
  December 2026".
