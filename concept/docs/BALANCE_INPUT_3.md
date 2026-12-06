# Input for the third balance pass

Collected by the lead after the second pass (see `SIM_REPORT.md`, "Second pass"). First what the family agents report after making the module changes that pass asked for; the brief with targets is added at the top once all have reported.

## From the family agents

### Snare
- Shatter's burst is capped as specified (`min(maxHp x share, PCT_HIT_MUL x ownHit)`); tests cover the cap; no other Snare effect scales with enemy health.
- Data fix needed: the Shatter tier's `rule` text still says "bursts for 10% of its max health" with no cap. Suggested: "...one that dies frozen bursts for 10% of its max health, at most 3x this Snare's own hit, to enemies within 0.9 tiles...", with template values if `rule` supports them.

### Shooter
- The module needed no change for the retuned numbers; Focus Fire's bonus is now clamped to exactly its cap.
- ONE FALSE CARD: Firestorm's player line says "At full spin it fires at triple speed"; full spin is now x(1 + `windup_max`) = x2.6. The line must read its speed from the data (for example `{{1+windup_max}}x as fast`). The Shooter test for it is marked `test.failing` so the suite stays green while the line is wrong: once the line is fixed in `abilities.json`, that test turns red and must be changed back to a plain test (tell the Shooter agent or do it as part of the data fix if it is a one-word change in the test).
- Hailstorm's full path at x9.2 (target 5 to 8): on a single target it multiplies Spray's rate x2, Wind-Up/Firestorm spin x2.6, Focus Fire's damage x2.6, plus Shred and burn. Suggested: Firestorm's `windup_max` 1.6 to 1.2 (full spin x2.2), which should bring the path to about 7.8; if not enough, `burn_share` 0.4 to 0.3.

### Treasury
- Siege Crew: the target takes the full shot; the other enemies in the blast split `per x blast_share` (0.6, from the data) with no crowd falloff; extra hits stop at the hit cap. The volley target buffer is sized from the data (12 shots fit). Volley tracers cycle through the core's 9 tracer slots.
- No change was needed for the new peg (the module reads `ctx.hpPerGold` when a volley fires), the panel's payout split, or the cards: all Treasury cards are true.

### Plague
- Wither is capped per tick at `PCT_HIT_MUL x ownHit(t)` (scaled to the 0.25 s tick); no other Plague effect does percent-of-health damage.
- Acid Bath now also applies the shared Exposed status (+15%, total cap +50%) while an enemy is poisoned by an Acid Bath tower. DATA NEEDED: `plague.corrosion.1` -> `numbers.exposed` = 0.15 (the module uses 0.15 as a default until it exists). Card line (80 characters): "Poisoned enemies lose all armour, take 15% more damage; shields stop recharging." Card numbers: "Poisoned: armour 0, +15% damage taken". Rule text: add "...and Exposed +15% (shared status)". Use template values.
- All Plague cards are true, including the fixed Pandemic card.
- What a full path is worth against a tier-less Future Plague alone in real waves (3 seeds): at wave 60 / wave 120: Carrier 4-0-0 x1.1 / x2.1; Flood 0-4-0 x4.2 / x3.9; Corrosion 0-0-4 x1.0 / x6.5; The Fog 2-0-2 x1.0 / x6.4; mixed 1-1-2 x1.1 / x7.4. Wave 60 understates the paths (a tier-less Future Plague already kills nearly everything that reaches it). The Carrier path is clearly the weakest (x2): Pandemic chains drift up the lane out of range; a larger jump range or more carriers would help more than extra time per jump.

### Storm
- The two `falloff` numbers are now read (share of damage lost per jump; the smallest among owned tiers wins; 0 today means no falloff, as before). The card "No falloff; up to ..." and Thunderclap's "no falloff" are still typed text: if either number becomes non-zero the lines must change.
- All 9 cards are true; Fork's card now uses `min(hit_cap, 1 + t_split x chain)`.
- What a full path is worth against a tier-less Storm with the same upgrades (Storm on the entrance-weighted best tile, a Future Shooter beside it, real waves topped up to 200 enemies, 40 s, 3 seeds):
  - Damage: wave 132: Fork x8.3, Thunder x3.3, Static x1.7; wave 70: x8.3, x3.4, x1.8; wave 40: x3.4, x0.55, x2.3.
  - Kills at wave 70 (tier-less: 0): Fork 499, Thunder 36, Static 0. Leaks at wave 70 (tier-less: 1,227): Fork 1,032, Thunder 1,194, Static 1,229.
  - Kills at wave 40 (tier-less: 2,640): Fork 8,910, Thunder 1,485, Static 6,506. Leaks at wave 40 (tier-less: 0): Fork 0, Thunder 177, Static 0.
- WHY STORM ADDS NO WAVES: from wave 70 up a tier-less Storm kills nothing at all; its damage is spread over the chain as small slices of each enemy's health and changes almost no outcome. Damage share flatters it: much of it goes to enemies that leak anyway. Permanent upgrades raise damage per hit enough that some chained enemies die, which is why it measures 0.37 times par without upgrades and 2.04 with.
- Thunder is now a loss against swarms: fire rate x0.33 with damage only x2 kills about half as many as a tier-less Storm at wave 40 and lets 177 leak where the tier-less one lets none. Thunderclap would need about x3 to break even on a single target. Static multiplies hits x6.5 but damage per hit is x0.3, mostly eaten by armour: Arc Welder's x0.3 loses too much on late enemies.
- The measuring script: /tmp/claude-0/s/158573741181/scratchpad/storm_worth.ts (not in the repository).

### Rally
- The panel's live multiplier (`familyView(R).liveMul`) now reports what gets through the x10 cap (a Future Kingmaker with a boss near shows x1, not x2). New card variables from the family's card-variables hook: `champ_boost` (Champion boost after the cap, at most +900%), `crescendo_boost`, `ascend_mul` (the part of Ascend's x2 left under the cap), `boost_cap` (10).
- True cards: Volley Call, Shock Ring, Rout, Grand Volley, Spotter, Broadcast, Lookout, Relay, Combined Arms, Call to Arms. Cards that can promise more than the cap delivers: Champion (with Power upgrades it passes +900%), Crescendo, and Mentor "x3.5", Ascend "x2", Hold the Line "x2" on a champion that is already capped.
- Wording proposed for `abilities.json` (each fits 80 characters):
  - `rally.banner.1`: `Champion: +{buffDmg%}% -> +{champ_boost%}%`
  - `rally.drums.3`: `Boost +{buffDmg%}% -> up to +{crescendo_boost%}%`
  - `rally.banner.2`: `Stone tower next to Future Rally: x{1+5*t_per_age_gap} (damage at most x{boost_cap})`
  - `rally.banner.4`: `Boss near: boost x{t_boost_mul} (damage at most x{boost_cap})`
  - `rally.banner.5`: `Champion damage x{t_power_mul} (all boosts at most x{boost_cap})` (or `Champion damage x{ascend_mul}`)
- Lead's worry for the pass: with the cap, three Banner tiers (Mentor, Hold the Line, Ascend) can add little or nothing on a capped champion. A pick must never be worth nothing: either raise the cap for the champion only, or change what those tiers give once the cap is reached (for example fire rate, range or a second champion).

