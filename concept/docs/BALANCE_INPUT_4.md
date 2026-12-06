# Input for the fourth balance pass

Collected by the lead. The starting point is the "Handover for the fourth pass" at the end of `SIM_REPORT.md`. This file adds what arrived after it: data keys and card wording the family agents need (the pass's agent owns `abilities.json`), and later rulings.

## Data and card changes requested by the family agents after the third pass

### Marksman
- `bigOnly` now narrows Line Up to boss candidates only when a boss is the favourite (Heartseeker prefers only bosses; Pin Down still shoves large enemies and bosses).
- Momentum: every hit adds `per_hit`, a kill adds `per_kill` on top, both up to `max`; the beam still thickens only at kills. DATA NEEDED: `marksman.lance.3` -> `numbers.per_hit` = 0.03 (the module uses 0.03 until the data has it).
- Momentum text now true: line "Each hit makes the shot 3% stronger and each kill 30%, for the rest of the way."; rule "Hits are applied in order along each line; every hit adds +3% and every kill +30% more damage to the hits after it on that line, up to +300%, applied after falloff." Use template values.

### Snare
- Shatter's slowed multiplier is in the module but DOES NOTHING IN PLAY until the core changes two lines. New export `shatterMul(e: SimEnemy, time: number): number` in `src/abilities/snare.ts`: `damage_mul` for a flagged frozen enemy, `slowed_mul` for a flagged slowed one (bosses included: they are never frozen, but one slowed by this Snare in its field now gets it), otherwise 1.
- CORE CHANGE NEEDED in `src/game.ts`, in `hurt()` (about line 1484) and `dot()` (about line 1545): replace `if (e.eflags & EF_SHATTER && time < e.frozenUntil) dmg *= SHATTER_MUL;` with `dmg *= shatterMul(e, time);`. Then enable the Snare test parked as `test.todo` (real game: hits on slowed enemies multiplied through the core).
- DATA NEEDED: `snare.frost.3` -> `numbers.slowed_mul` = 1.25 (module default until then). Card "Frozen enemies take x{t_damage_mul}, slowed x{t_slowed_mul}"; line "Enemies it slows take more damage, frozen ones double, and burst on death."; rule adds "enemies slowed by this Snare inside its field take x1.25 from every source while slowed" (template values).

### Plague
- Carrier clouds poison at `t.s.dmg x poison_mul`. DATA NEEDED: `plague.carrier.1` -> `numbers.poison_mul` = 2 (module default until then). Rule: "full strength" is no longer true; "...gives 2x this tower's poison to every enemy it touches...". Card numbers "Up to {t_max_per_tower} walking clouds at {t_poison_mul}x poison".
- A latent fault fixed: Patient Zero could fall short of Pandemic's raised cap.
- Full path against a tier-less Future Plague alone (wave 120, 60 s, 3 seeds): Carrier 4-0-0 x3.8 (was x2.1); Flood 0-4-0 x3.6; Corrosion 0-0-4 x6.6; The Fog 2-0-2 x6.7; mixed 1-1-2 x7.0. If Carrier needs more: a larger Pandemic jump range.
- Its real-wave tests now set enemy health themselves (re-run starting at waves 5, 30 and 120: all pass).

### Rally
- Card variables and the panel's live multiplier use the champion cap (x25, `BOOST_CAP_CHAMPION`) where the receiver is the champion; `boost_cap` is the champion cap on a Rally that owns Champion and the general cap otherwise; new variable `boost_cap_champion`. The panel uses the boost the Rally actually gives its champion, Mentor included (Hold the Line shows its full x2 on a same-age champion and x1 on a Stone Age Kingmaker already past x25).
- All Rally cards are true; Champion reaches +772% at Future without upgrades, well under the cap. No data change requested.
- Its real-wave tests no longer depend on wave toughness.

## Summary for the fourth pass's first hour
1. Core: use `shatterMul(e, time)` in `hurt()` and `dot()`; enable the parked Snare test.
2. Data, as template values: `marksman.lance.3.per_hit` = 0.03 with the Momentum line and rule; `snare.frost.3.slowed_mul` = 1.25 with the Shatter card, line and rule; `plague.carrier.1.poison_mul` = 2 with the Patient Zero rule and card.
3. Then the handover's open problems, using the Tower Lab's straight-lane harness to set each family's worth per age.

