# Input for the third balance pass

Collected by the lead after the second pass (see `SIM_REPORT.md`, "Second pass"). First what the family agents report after making the module changes that pass asked for; the brief with targets is added at the top once all have reported.

## From the family agents

### Snare
- Shatter's burst is capped as specified (`min(maxHp x share, PCT_HIT_MUL x ownHit)`); tests cover the cap; no other Snare effect scales with enemy health.
- Data fix needed: the Shatter tier's `rule` text still says "bursts for 10% of its max health" with no cap. Suggested: "...one that dies frozen bursts for 10% of its max health, at most 3x this Snare's own hit, to enemies within 0.9 tiles...", with template values if `rule` supports them.

