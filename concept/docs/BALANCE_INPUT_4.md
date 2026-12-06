# Input for the fourth balance pass

Collected by the lead. The starting point is the "Handover for the fourth pass" at the end of `SIM_REPORT.md`. This file adds what arrived after it: data keys and card wording the family agents need (the pass's agent owns `abilities.json`), and later rulings.

## Data and card changes requested by the family agents after the third pass

### Marksman
- `bigOnly` now narrows Line Up to boss candidates only when a boss is the favourite (Heartseeker prefers only bosses; Pin Down still shoves large enemies and bosses).
- Momentum: every hit adds `per_hit`, a kill adds `per_kill` on top, both up to `max`; the beam still thickens only at kills. DATA NEEDED: `marksman.lance.3` -> `numbers.per_hit` = 0.03 (the module uses 0.03 until the data has it).
- Momentum text now true: line "Each hit makes the shot 3% stronger and each kill 30%, for the rest of the way."; rule "Hits are applied in order along each line; every hit adds +3% and every kill +30% more damage to the hits after it on that line, up to +300%, applied after falloff." Use template values.

