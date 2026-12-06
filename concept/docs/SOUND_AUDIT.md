# Sound audit (src/audio.ts), by measurement

Nobody has listened to these. Every number below comes from rendering the sound offline
(OfflineAudioContext in headless Chromium) through the game's own chain: per-sound gain, bed/master gain,
DynamicsCompressor, destination. Mono, 44.1 kHz. Scripts: `audit.cjs` (single sounds), `mix.cjs` (worst-case mixes),
`pileup.cjs`, `iphone.cjs` (gesture/lifecycle on the real build), `analyze.js` (measurements), all in this folder.

## How to read the columns

- **peak**: sample peak after the compressor, dBFS.
- **L**: loudness, the loudest 50 ms RMS window, dBFS, full band.
- **Lph**: the same after a 300 Hz, 24 dB/octave highpass: roughly what a phone speaker can play. **This is the
  level the sounds are balanced on.** Target = the level I set for the sound's group (frequent sounds far below events).
- **bass loss** = L - Lph: how much of the sound a phone cannot reproduce. Above about 6 dB it is mostly bass.
- **dur**: time from first to last sample above -60 dBFS.
- **cent**: spectral centroid (brightness), Hz. **<150** / **>6k**: share of energy below 150 Hz / above 6 kHz.
- **tonal hi**: share of all energy in the single strongest narrow peak above 2.5 kHz (a pure high tone; what a
  small speaker turns into a whistle). Over 25% is flagged.
- **flat**: spectral flatness 300 Hz to 8 kHz (0 = pure tones, 1 = white noise).
- **DC**: mean sample value. **end**: none of the sounds is cut off: every layer ends with an exponential fade to
  -80 dB before its oscillator stops (by construction), and no render reached its buffer end.
- **peak req/s**: the most requests for this sound in one real second at 3x speed in a full bot run (mixed bot, all
  permanent upgrades, wave 1 to 159, reaching the Future age; `events.ts`). **gap**: the sound's minimum interval.

## Summary of what changed

- **Phone bass.** 32 low thumps now use a `thump()` voice (sine body plus a lowpassed square and triangles at 2x
  and 3x the pitch, so the pitch is heard through its harmonics), explosion noise no longer sweeps down below
  500 Hz, drone cutoffs were raised, and the lowest fundamentals were raised (ballista, bow, crossbow, drums, tar,
  error buzz, boss drones). Typical bass loss went from 10 to 26 dB down to 6 to 10 dB. Each sound now reaches its
  target level through a phone-like filter.
- **Levels.** Every sound's `vol` was set by measurement to a group target (table below), in several render and
  correct passes. Before, tower sounds of one role differed by up to 20 dB through a phone (rally_bronze -48, rally_modern -28), and two frequent sounds (`hit`, `hit_dry`) were close to inaudible (about -62 dBFS through a phone).
- **High whistles.** Coins, bell, chime, caltrops, vial shatter, uplink chirp, crystal lightning and the advance
  shimmer moved down from 2.6 to 4.8 kHz to 1.2 to 2.4 kHz, or became inharmonic and shorter. Nitrogen spray and
  the poison pool hiss moved out of the 6 to 16 kHz sizzle (from 68% and 56% of their energy above 6 kHz to almost none).
- **Length against rate.** Sounds the bot requests 50 to 150 times a second late in the run were shortened and given
  longer gaps: snare_future (0.30 to 0.16 s, gap unchanged at 120 ms), marksman_future (0.30 to 0.20 s, gap 100 to 150 ms),
  bombard_future (0.45 to 0.28 s, gap 110 to 180 ms), plague_future (gap 180), plague hits (gap 180), bombard impacts
  (gap 150 plus a shared 100 ms "boom" group), large deaths (gap 120 plus a shared 90 ms group), crit (gap 90),
  leak (gap 400: in a collapse the bot leaks 40 enemies in one second).
- **Mix engine.** Voice budgets per priority (frequent sounds at most 6, tower and impact sounds at most 10, 16 in
  total; events never dropped), and events of 0.3 s or longer duck the other sounds to 40% for their length so
  that a boss, level-up or world-age sound stands out over a full late wave. The compressor is firmer (threshold
  -12 dB, ratio 12) and the master gain is 0.42 (was 0.5), for headroom when many events coincide.
- **'ability'/'ability_big'** are played by the game both as pick fanfares and as in-combat ability triggers
  (treasury, rally, storm, snare); the bot run requested ability_big 6082 times (up to 139 per second).
  Their gaps are now 500 ms and 1.5 s and ability_big does not duck the mix. New short sounds `proc` / `proc_big` and
  `procSound(big)` in src/audio-map.ts are there for the ability modules to switch to (their owners must make that change).

## Single sounds: before -> after

| sound | prio | gap ms | peak req/s | target Lph | Lph before -> after | bass loss before -> after | peak after | dur s | cent Hz | <150 | >6k before -> after | tonal hi before -> after | flat | DC |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| pulse | LOW | 50 | - | -49.5 | -48.7 -> -49.5 | 0.0 -> 0.0 | -33.1 | 0.02 | 1598 | 0% | 0% -> 0% | 0% -> 0% | 0.01 | 1e-4 |
| kill | LOW | 55 | - | -46.5 | -44.1 -> -46.6 | 0.1 -> 0.1 | -32.0 | 0.02 | 846 | 0% | 1% -> 1% | 0% -> 0% | 0.01 | 9e-5 |
| crit | LOW | 90 | 493 | -47.5 | -44.1 -> -47.5 | 0.0 -> 0.0 | -34.2 | 0.03 | 2448 | 0% | 0% -> 0% | 2% -> 2% | 0.00 | 7e-5 |
| hit | LOW | 80 | - | -55.5 | -61.7 -> -54.2 | 0.0 -> 0.0 | -33.8 | 0.01 | 4090 | 0% | 13% -> 17% | 8% -> 8% | 0.45 | 4e-5 |
| nova_fire | MID | 80 | - | -39.5 | -49.6 -> -39.9 | 20.2 -> 9.5 | -21.1 | 0.12 | 207 | 25% | 0% -> 0% | 0% -> 0% | 0.00 | -3e-4 |
| nova_hit | MID | 150 | - | -36.5 | -36.7 -> -36.9 | 11.5 -> 7.7 | -20.1 | 0.18 | 358 | 65% | 0% -> 0% | 0% -> 0% | 0.11 | -5e-4 |
| cryo | MID | 120 | - | -41.5 | -35.5 -> -41.5 | -0.0 -> 0.0 | -31.0 | 0.13 | 3609 | 0% | 16% -> 22% | 32% -> 14% | 0.10 | 2e-7 |
| tesla | MID | 70 | - | -41.5 | -45.3 -> -41.5 | 2.1 -> 2.0 | -26.7 | 0.07 | 1670 | 19% | 2% -> 2% | 3% -> 3% | 0.23 | -4e-4 |
| lance | MID | 90 | - | -41.5 | -33.0 -> -41.5 | 0.1 -> 0.1 | -31.9 | 0.13 | 1464 | 0% | 0% -> 0% | 1% -> 1% | 0.10 | 1e-5 |
| venom | MID | 70 | 4 | -41.5 | -37.8 -> -41.8 | 1.3 -> 1.6 | -29.1 | 0.05 | 417 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -1e-5 |
| mint | MID | 100 | - | -34.5 | -26.3 -> -34.5 | 0.0 -> 0.0 | -23.8 | 0.14 | 2084 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 1e-5 |
| kill_big | MID | 120 | - | -37.5 | -37.9 -> -37.8 | 3.9 -> 3.9 | -22.3 | 0.10 | 724 | 14% | 0% -> 0% | 2% -> 1% | 0.14 | 2e-4 |
| boss_spawn | HIGH | 400 | 2 | -20.5 | -26.7 -> -20.1 | 13.8 -> 9.0 | -3.3 | 0.73 | 200 | 66% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-5 |
| boss_die | HIGH | 300 | 2 | -19.5 | -24.0 -> -20.2 | 6.3 -> 2.9 | -7.8 | 0.64 | 1282 | 22% | 0% -> 1% | 1% -> 2% | 0.34 | 1e-4 |
| leak | HIGH | 400 | 40 | -27.5 | -25.9 -> -27.5 | 0.3 -> 0.3 | -16.1 | 0.16 | 884 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 3e-5 |
| wave | HIGH | 300 | 2 | -29.5 | -31.3 -> -29.5 | 0.9 -> 0.1 | -19.3 | 0.31 | 1024 | 0% | 1% -> 1% | 0% -> 0% | 0.18 | 5e-7 |
| bonus | HIGH | 150 | 2 | -26.5 | -24.0 -> -26.5 | 0.0 -> 0.0 | -15.1 | 0.20 | 1814 | 0% | 1% -> 1% | 0% -> 1% | 0.00 | 1e-4 |
| gameover | HIGH | 1000 | 1 | -20.5 | -19.7 -> -20.5 | 2.5 -> 2.4 | -9.2 | 1.04 | 376 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 5e-6 |
| place | HIGH | 60 | - | -32.5 | -43.8 -> -33.9 | 12.8 -> 6.0 | -15.3 | 0.08 | 308 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -4e-4 |
| upgrade | HIGH | 60 | - | -33.5 | -35.1 -> -33.5 | 0.4 -> 0.4 | -22.3 | 0.08 | 702 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 6e-6 |
| evolve | HIGH | 150 | - | -24.5 | -23.3 -> -25.2 | 0.0 -> 0.0 | -11.4 | 0.39 | 1351 | 0% | 0% -> 0% | 2% -> 2% | 0.00 | 3e-5 |
| sell | HIGH | 80 | - | -29.5 | -25.1 -> -29.5 | 0.1 -> 0.1 | -19.4 | 0.14 | 1004 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 6e-5 |
| error | HIGH | 120 | - | -33.5 | -40.7 -> -33.5 | 11.2 -> 6.6 | -18.0 | 0.12 | 397 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 4e-6 |
| ui | HIGH | 40 | - | -43.5 | -45.2 -> -43.5 | 0.1 -> 0.1 | -27.2 | 0.01 | 1114 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-4 |
| levelup | HIGH | 300 | 2 | -22.5 | -21.2 -> -23.1 | 0.0 -> 0.0 | -12.2 | 0.40 | 1008 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 3e-5 |
| perk | HIGH | 150 | - | -26.5 | -25.6 -> -26.5 | 0.5 -> 0.4 | -18.6 | 0.25 | 699 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-6 |
| shooter_stone | LOW | 60 | - | -49.5 | -50.0 -> -48.2 | 4.8 -> 4.6 | -29.2 | 0.06 | 418 | 1% | 0% -> 0% | 0% -> 0% | 0.03 | 1e-4 |
| shooter_bronze | LOW | 55 | - | -49.5 | -56.8 -> -49.5 | 10.1 -> 4.9 | -29.9 | 0.03 | 327 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -2e-4 |
| shooter_medieval | LOW | 55 | - | -49.5 | -56.0 -> -49.5 | 6.4 -> 5.9 | -29.6 | 0.02 | 301 | 0% | 0% -> 0% | 0% -> 0% | 0.01 | 8e-5 |
| shooter_industrial | LOW | 60 | 43 | -49.5 | -52.5 -> -49.1 | 4.7 -> 4.4 | -26.1 | 0.06 | 912 | 38% | 2% -> 1% | 1% -> 2% | 0.31 | 6e-4 |
| shooter_modern | LOW | 60 | 6 | -49.5 | -49.7 -> -48.0 | 4.0 -> 2.7 | -23.9 | 0.05 | 1011 | 15% | 1% -> 0% | 4% -> 1% | 0.14 | 4e-4 |
| shooter_future | LOW | 50 | 23 | -49.5 | -48.4 -> -49.5 | 0.0 -> 0.0 | -34.3 | 0.02 | 1806 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 1e-4 |
| bombard_stone | MID | 90 | - | -39.5 | -43.0 -> -38.9 | 2.7 -> 0.4 | -27.3 | 0.09 | 1137 | 3% | 1% -> 1% | 1% -> 1% | 0.14 | -3e-4 |
| bombard_bronze | MID | 90 | - | -39.5 | -49.6 -> -39.4 | 17.5 -> 9.3 | -18.0 | 0.07 | 171 | 70% | 0% -> 0% | 0% -> 0% | 0.00 | -5e-4 |
| bombard_medieval | MID | 100 | 3 | -39.5 | -39.6 -> -38.7 | 11.8 -> 5.5 | -24.0 | 0.25 | 420 | 53% | 0% -> 0% | 0% -> 0% | 0.15 | 2e-5 |
| bombard_industrial | MID | 90 | - | -39.5 | -36.4 -> -39.5 | 10.1 -> 5.6 | -23.9 | 0.15 | 571 | 53% | 0% -> 0% | 0% -> 1% | 0.18 | -3e-4 |
| bombard_modern | MID | 100 | 1 | -39.5 | -36.1 -> -39.4 | 12.0 -> 7.1 | -24.2 | 0.21 | 354 | 63% | 0% -> 0% | 0% -> 0% | 0.09 | -7e-6 |
| bombard_future | MID | 180 | 159 | -39.5 | -30.2 -> -39.1 | 9.7 -> 6.5 | -22.2 | 0.17 | 406 | 18% | 0% -> 0% | 0% -> 0% | 0.06 | -2e-4 |
| bombard_hit_stone | MID | 150 | - | -36.5 | -52.9 -> -37.0 | 21.7 -> 10.5 | -15.0 | 0.09 | 178 | 78% | 0% -> 0% | 0% -> 0% | 0.01 | -9e-4 |
| bombard_hit_bronze | MID | 150 | - | -36.5 | -45.2 -> -37.3 | 15.6 -> 9.7 | -18.4 | 0.12 | 323 | 71% | 0% -> 0% | 0% -> 0% | 0.11 | -1e-3 |
| bombard_hit_medieval | MID | 150 | 3 | -36.5 | -39.3 -> -36.4 | 11.6 -> 7.4 | -18.8 | 0.17 | 367 | 63% | 0% -> 0% | 0% -> 0% | 0.07 | -8e-4 |
| bombard_hit_industrial | MID | 150 | - | -36.5 | -34.4 -> -36.5 | 9.5 -> 6.3 | -21.4 | 0.19 | 584 | 58% | 0% -> 0% | 0% -> 1% | 0.21 | -2e-4 |
| bombard_hit_modern | MID | 150 | 2 | -36.5 | -31.2 -> -36.4 | 8.8 -> 5.5 | -21.8 | 0.23 | 758 | 52% | 0% -> 0% | 0% -> 1% | 0.30 | -3e-4 |
| bombard_hit_future | MID | 150 | 88 | -36.5 | -31.2 -> -36.5 | 7.3 -> 6.6 | -22.6 | 0.21 | 539 | 1% | 1% -> 1% | 0% -> 0% | 0.53 | -7e-6 |
| snare_stone | MID | 120 | 4 | -41.5 | -41.2 -> -41.5 | 10.2 -> 3.8 | -26.0 | 0.14 | 344 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 8e-6 |
| snare_bronze | MID | 120 | 5 | -41.5 | -40.5 -> -41.0 | 0.1 -> 0.1 | -28.6 | 0.20 | 1068 | 0% | 2% -> 1% | 1% -> 1% | 0.14 | 6e-6 |
| snare_medieval | MID | 120 | 6 | -41.5 | -39.7 -> -41.7 | 0.2 -> 0.2 | -27.2 | 0.11 | 2230 | 1% | 2% -> 2% | 31% -> 2% | 0.17 | 2e-4 |
| snare_industrial | MID | 120 | 17 | -41.5 | -39.0 -> -41.5 | 0.1 -> 0.1 | -29.5 | 0.16 | 973 | 0% | 0% -> 0% | 1% -> 1% | 0.01 | 6e-6 |
| snare_modern | MID | 120 | 44 | -41.5 | -34.5 -> -41.2 | 0.0 -> 0.0 | -27.1 | 0.09 | 4449 | 0% | 68% -> 21% | 2% -> 4% | 0.58 | 4e-6 |
| snare_future | MID | 120 | 135 | -41.5 | -28.5 -> -41.5 | 0.6 -> 0.5 | -31.2 | 0.09 | 647 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-7 |
| treasury_stone | MID | 100 | 1 | -34.5 | -34.6 -> -34.5 | 0.1 -> 0.1 | -21.5 | 0.16 | 861 | 0% | 0% -> 0% | 1% -> 1% | 0.01 | 2e-5 |
| treasury_bronze | MID | 100 | - | -34.5 | -35.0 -> -34.5 | 0.2 -> 0.1 | -20.2 | 0.11 | 2056 | 0% | 1% -> 0% | 76% -> 12% | 0.01 | 2e-4 |
| treasury_medieval | MID | 100 | - | -34.5 | -29.0 -> -35.1 | 0.0 -> 0.0 | -24.2 | 0.21 | 2100 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-5 |
| treasury_industrial | MID | 150 | - | -34.5 | -35.1 -> -34.9 | 0.0 -> 0.0 | -22.0 | 0.39 | 1548 | 0% | 1% -> 0% | 36% -> 0% | 0.00 | 8e-6 |
| treasury_modern | MID | 100 | - | -34.5 | -27.1 -> -34.5 | 0.0 -> 0.0 | -22.7 | 0.18 | 2550 | 0% | 15% -> 5% | 79% -> 13% | 0.00 | 1e-4 |
| treasury_future | MID | 100 | 1 | -34.5 | -29.4 -> -34.5 | -0.0 -> 0.0 | -22.6 | 0.20 | 1903 | 0% | 0% -> 0% | 54% -> 0% | 0.00 | 1e-5 |
| marksman_bronze | MID | 90 | 2 | -41.5 | -48.8 -> -41.8 | 13.3 -> 5.8 | -24.3 | 0.10 | 466 | 6% | 0% -> 0% | 0% -> 0% | 0.10 | -2e-4 |
| marksman_medieval | MID | 90 | 4 | -41.5 | -41.5 -> -41.4 | 6.5 -> 5.5 | -24.6 | 0.07 | 548 | 0% | 2% -> 2% | 0% -> 0% | 0.12 | 2e-4 |
| marksman_industrial | MID | 90 | 10 | -41.5 | -42.0 -> -41.4 | 2.3 -> 1.2 | -23.4 | 0.14 | 1578 | 3% | 1% -> 1% | 3% -> 3% | 0.18 | 5e-5 |
| marksman_modern | MID | 100 | 19 | -41.5 | -40.3 -> -40.1 | 11.0 -> 5.6 | -25.1 | 0.27 | 554 | 48% | 0% -> 0% | 0% -> 0% | 0.07 | 5e-5 |
| marksman_future | MID | 150 | 112 | -41.5 | -29.8 -> -41.8 | 0.0 -> 0.0 | -29.0 | 0.12 | 1736 | 0% | 7% -> 2% | 2% -> 1% | 0.15 | 5e-5 |
| rally_bronze | MID | 200 | 1 | -37.5 | -48.1 -> -36.9 | 25.6 -> 8.4 | -18.5 | 0.23 | 216 | 49% | 0% -> 0% | 0% -> 0% | 0.00 | -1e-4 |
| rally_medieval | MID | 300 | 2 | -37.5 | -25.1 -> -37.5 | 0.3 -> 0.3 | -29.8 | 0.31 | 774 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 8e-6 |
| rally_industrial | MID | 300 | 4 | -37.5 | -37.2 -> -37.3 | 0.1 -> 0.1 | -22.5 | 0.42 | 1057 | 0% | 0% -> 0% | 3% -> 3% | 0.00 | 3e-5 |
| rally_modern | MID | 300 | 6 | -37.5 | -28.2 -> -37.5 | 0.0 -> 0.0 | -33.4 | 0.24 | 1403 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-6 |
| rally_future | MID | 200 | 18 | -37.5 | -33.2 -> -37.5 | 0.0 -> 0.0 | -25.3 | 0.22 | 1495 | 0% | 0% -> 0% | 20% -> 0% | 0.00 | 2e-5 |
| plague_medieval | MID | 120 | 3 | -41.5 | -33.9 -> -42.2 | 1.1 -> 1.1 | -27.0 | 0.17 | 460 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 5e-6 |
| plague_industrial | MID | 100 | 3 | -41.5 | -46.6 -> -41.0 | 7.0 -> 2.4 | -26.4 | 0.04 | 380 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -8e-5 |
| plague_modern | MID | 120 | 21 | -41.5 | -39.1 -> -41.3 | 0.3 -> 0.3 | -28.2 | 0.12 | 3834 | 4% | 15% -> 16% | 5% -> 4% | 0.64 | -2e-5 |
| plague_future | MID | 180 | 73 | -41.5 | -40.3 -> -41.7 | 4.3 -> 4.6 | -26.8 | 0.10 | 409 | 0% | 1% -> 0% | 0% -> 0% | 0.02 | -1e-5 |
| plague_hit_medieval | MID | 120 | 19 | -43.5 | -44.9 -> -43.7 | 2.4 -> 2.6 | -29.1 | 0.06 | 962 | 0% | 1% -> 2% | 1% -> 1% | 0.12 | -2e-5 |
| plague_hit_industrial | MID | 120 | 4 | -43.5 | -42.3 -> -44.6 | 0.3 -> 0.1 | -32.4 | 0.07 | 2553 | 0% | 1% -> 4% | 30% -> 5% | 0.38 | 4e-6 |
| plague_hit_modern | MID | 180 | 21 | -43.5 | -39.2 -> -43.3 | 0.0 -> 0.0 | -29.8 | 0.09 | 3693 | 0% | 56% -> 14% | 3% -> 7% | 0.51 | -4e-6 |
| plague_hit_future | MID | 180 | 59 | -43.5 | -43.8 -> -43.4 | 4.0 -> 3.9 | -29.5 | 0.11 | 543 | 0% | 0% -> 0% | 0% -> 0% | 0.09 | -3e-6 |
| storm_industrial | MID | 70 | 29 | -41.5 | -47.0 -> -41.0 | 5.9 -> 5.5 | -23.6 | 0.07 | 1023 | 55% | 2% -> 2% | 1% -> 3% | 0.36 | -7e-4 |
| storm_modern | MID | 70 | - | -41.5 | -44.4 -> -41.7 | 4.7 -> 3.3 | -27.5 | 0.09 | 1717 | 30% | 3% -> 4% | 4% -> 2% | 0.44 | -6e-4 |
| storm_future | MID | 70 | - | -41.5 | -41.4 -> -41.0 | 0.4 -> 0.6 | -27.8 | 0.07 | 2061 | 0% | 21% -> 3% | 19% -> 2% | 0.17 | 2e-5 |
| hit_dry | LOW | 80 | - | -55.5 | -62.6 -> -56.0 | 2.2 -> 2.4 | -37.9 | 0.01 | 1704 | 0% | 3% -> 2% | 3% -> 2% | 0.18 | -9e-6 |
| hit_energy | LOW | 80 | - | -55.5 | -57.8 -> -55.5 | 0.1 -> 0.1 | -38.0 | 0.01 | 2938 | 0% | 11% -> 14% | 1% -> 1% | 0.03 | 2e-4 |
| death_stone | LOW | 55 | 311 | -46.5 | -47.7 -> -46.1 | 3.2 -> 3.0 | -29.3 | 0.02 | 330 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -2e-4 |
| death_bronze | LOW | 55 | 347 | -46.5 | -46.2 -> -47.0 | 1.5 -> 0.7 | -30.8 | 0.02 | 522 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 8e-5 |
| death_medieval | LOW | 55 | 287 | -46.5 | -45.3 -> -45.8 | 0.9 -> 0.7 | -29.5 | 0.02 | 506 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-4 |
| death_industrial | LOW | 55 | 308 | -46.5 | -46.7 -> -46.5 | 0.4 -> 0.5 | -31.7 | 0.02 | 738 | 0% | 1% -> 1% | 0% -> 0% | 0.02 | 8e-5 |
| death_modern | LOW | 55 | 508 | -46.5 | -44.8 -> -46.2 | 0.3 -> 0.1 | -29.3 | 0.02 | 996 | 0% | 1% -> 1% | 0% -> 1% | 0.05 | 1e-4 |
| death_future | LOW | 55 | 479 | -46.5 | -47.4 -> -46.5 | 0.1 -> 0.1 | -30.3 | 0.02 | 1149 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-4 |
| death_big_stone | MID | 120 | 28 | -37.5 | -47.6 -> -36.4 | 17.5 -> 7.0 | -18.9 | 0.13 | 278 | 1% | 0% -> 0% | 0% -> 0% | 0.00 | -4e-4 |
| death_big_bronze | MID | 120 | 60 | -37.5 | -44.9 -> -36.2 | 14.7 -> 6.3 | -20.5 | 0.13 | 375 | 5% | 0% -> 0% | 0% -> 0% | 0.04 | -6e-4 |
| death_big_medieval | MID | 120 | 32 | -37.5 | -39.4 -> -37.6 | 8.0 -> 4.3 | -23.9 | 0.12 | 1075 | 44% | 0% -> 0% | 7% -> 13% | 0.09 | -4e-4 |
| death_big_industrial | MID | 120 | 62 | -37.5 | -35.8 -> -37.5 | 3.4 -> 3.8 | -22.7 | 0.13 | 763 | 11% | 0% -> 0% | 1% -> 1% | 0.14 | 4e-4 |
| death_big_modern | MID | 120 | 41 | -37.5 | -35.5 -> -37.5 | 8.7 -> 4.9 | -22.8 | 0.17 | 748 | 52% | 0% -> 0% | 1% -> 1% | 0.23 | -1e-4 |
| death_big_future | MID | 120 | 69 | -37.5 | -33.0 -> -37.4 | 2.9 -> 3.3 | -25.9 | 0.16 | 708 | 0% | 1% -> 1% | 1% -> 0% | 0.11 | 1e-5 |
| boss_stone | HIGH | 400 | 1 | -20.5 | -27.0 -> -20.5 | 9.8 -> 8.1 | -3.5 | 0.83 | 189 | 65% | 0% -> 0% | 0% -> 0% | 0.00 | -9e-4 |
| boss_bronze | HIGH | 400 | 1 | -20.5 | -24.1 -> -20.4 | 8.3 -> 7.7 | -4.2 | 0.70 | 256 | 47% | 0% -> 0% | 0% -> 0% | 0.00 | -2e-3 |
| boss_medieval | HIGH | 400 | 1 | -20.5 | -31.4 -> -21.0 | 13.4 -> 9.0 | -4.2 | 0.72 | 174 | 69% | 0% -> 0% | 0% -> 0% | 0.00 | -1e-4 |
| boss_industrial | HIGH | 400 | 1 | -20.5 | -20.1 -> -20.8 | 0.7 -> 0.7 | -13.0 | 0.79 | 597 | 0% | 0% -> 0% | 0% -> 0% | 0.01 | -4e-6 |
| boss_modern | HIGH | 400 | 1 | -20.5 | -29.6 -> -20.7 | 15.2 -> 10.2 | -3.6 | 0.84 | 172 | 77% | 0% -> 0% | 0% -> 0% | 0.03 | 1e-4 |
| boss_future | HIGH | 400 | - | -20.5 | -29.9 -> -20.1 | 18.3 -> 9.9 | -2.7 | 0.86 | 221 | 61% | 0% -> 0% | 0% -> 0% | 0.00 | -3e-4 |
| advance_bronze | HIGH | 150 | 2 | -24.5 | -22.9 -> -24.8 | 0.1 -> 0.1 | -13.7 | 0.36 | 830 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -3e-5 |
| advance_medieval | HIGH | 150 | 2 | -24.0 | -23.9 -> -24.4 | 0.1 -> 0.1 | -13.1 | 0.37 | 922 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -5e-5 |
| advance_industrial | HIGH | 150 | 2 | -23.5 | -20.6 -> -23.9 | 0.0 -> 0.0 | -13.6 | 0.36 | 1120 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | -2e-5 |
| advance_modern | HIGH | 150 | 2 | -23.0 | -26.2 -> -23.4 | 0.0 -> 0.0 | -13.1 | 0.37 | 1375 | 1% | 0% -> 0% | 3% -> 3% | 0.01 | -6e-5 |
| advance_future | HIGH | 150 | 2 | -22.5 | -21.9 -> -22.9 | 0.0 -> 0.0 | -12.3 | 0.44 | 1532 | 0% | 0% -> 0% | 21% -> 22% | 0.00 | -2e-5 |
| ability | HIGH | 500 | 9 | -27.5 | -26.4 -> -27.5 | 0.0 -> 0.0 | -18.0 | 0.26 | 1369 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 3e-5 |
| ability_big | HIGH | 1500 | 139 | -22.5 | -17.3 -> -22.9 | 0.0 -> 0.0 | -14.5 | 0.56 | 1286 | 1% | 0% -> 0% | 0% -> 0% | 0.02 | -4e-6 |
| tech_level | HIGH | 300 | 1 | -20.5 | -18.9 -> -20.9 | 0.1 -> 0.1 | -11.4 | 0.67 | 1023 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-6 |
| world_age | HIGH | 1500 | 1 | -15.5 | -17.9 -> -15.1 | 4.4 -> 4.4 | -2.5 | 1.38 | 468 | 39% | 1% -> 1% | 0% -> 0% | 0.13 | -3e-4 |
| proc | MID | 150 | - | -39.5 | new -> -39.5 | - -> 0.0 | -25.3 | 0.07 | 1402 | 0% | - -> 0% | - -> 1% | 0.00 | 4e-5 |
| proc_big | MID | 400 | - | -34.5 | new -> -34.5 | - -> 0.1 | -23.5 | 0.18 | 1010 | 1% | - -> 0% | - -> 0% | 0.02 | -2e-5 |
| mass_kill_small | HIGH | 250 | - | -37.5 | new -> -37.7 | - -> 0.1 | -24.7 | 0.07 | 986 | 0% | - -> 0% | - -> 0% | 0.02 | 1e-4 |
| mass_kill_mid | HIGH | 350 | - | -33.5 | new -> -33.6 | - -> 0.2 | -21.1 | 0.14 | 897 | 0% | - -> 0% | - -> 0% | 0.03 | 2e-4 |
| mass_kill_big | HIGH | 500 | - | -29.5 | new -> -29.6 | - -> 0.4 | -16.8 | 0.25 | 938 | 1% | - -> 1% | - -> 1% | 0.07 | 1e-4 |
| boss_die_stone | HIGH | 500 | - | -17.5 | new -> -18.1 | - -> 1.9 | -6.4 | 0.85 | 1610 | 17% | - -> 1% | - -> 2% | 0.40 | -2e-4 |
| boss_die_bronze | HIGH | 500 | - | -17.5 | new -> -18.1 | - -> 1.6 | -6.2 | 0.87 | 1359 | 25% | - -> 1% | - -> 1% | 0.40 | -6e-4 |
| boss_die_medieval | HIGH | 500 | - | -17.5 | new -> -18.2 | - -> 1.5 | -5.3 | 0.85 | 1294 | 14% | - -> 1% | - -> 1% | 0.31 | -4e-4 |
| boss_die_industrial | HIGH | 500 | - | -17.5 | new -> -18.4 | - -> 2.4 | -6.4 | 0.82 | 1208 | 7% | - -> 2% | - -> 1% | 0.25 | 2e-4 |
| boss_die_modern | HIGH | 500 | - | -17.5 | new -> -18.1 | - -> 1.6 | -4.3 | 0.87 | 1110 | 18% | - -> 1% | - -> 1% | 0.38 | -2e-3 |
| boss_die_future | HIGH | 500 | - | -17.5 | new -> -17.8 | - -> 0.8 | -6.4 | 0.89 | 1623 | 5% | - -> 1% | - -> 1% | 0.31 | -2e-4 |
| epic_queued | HIGH | 1000 | - | -31.5 | new -> -31.5 | - -> 0.0 | -21.0 | 0.24 | 1694 | 0% | - -> 0% | - -> 0% | 0.00 | 4e-6 |
| pick_ready | MID | 1000 | - | -33.5 | -30.1 -> -33.5 | 0.0 -> 0.0 | -24.8 | 0.18 | 1288 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 6e-6 |

Remaining flags after the fixes (all accepted, see notes):
- Bass loss 6 to 10.7 dB on booms, boss spawns, war drums and large deaths (bombard_hit_stone 10.7, boss_modern 10.1,
  boss_future 9.9 are the highest). They meet their phone-band target; on headphones or a laptop they will simply be
  bassier than the rest, which suits them. The unused neon `nova_fire` is at 9.0.
- DC offset below 0.003 everywhere (sawtooth drones); harmless, output stages are AC-coupled.
- Peak above -3 dBFS when alone: boss_future -2.7, world_age -2.6. No clipping.

Spectrograms (log frequency 50 Hz to 11 kHz), before and after: `before/spec-*.png`, `final/spec-*.png`
(boss_future, boss_modern, bombard_hit_stone, rally_bronze, snare_future, snare_modern, marksman_future,
treasury_modern, treasury_bronze; after only: bombard_bronze, world_age).

## Group targets (phone-band loudness, dBFS)

| group | target |
|---|---|
| shots (frequent) | -49.5 |
| small deaths (frequent) | -46.5 |
| single-target hits (frequent) | -55.5 |
| crit (frequent) | -47.5 |
| tower fire | -41.5 |
| poison impacts | -43.5 |
| bombard launch | -39.5 |
| bombard impacts | -36.5 |
| treasury payouts | -34.5 |
| rally pulses | -37.5 |
| large deaths | -37.5 |
| ability procs | -39.5, -34.5 |
| player actions | -43.5, -32.5, -33.5, -29.5, -26.5 |
| events | -33.5, -29.5, -26.5, -27.5, -22.5, -24.5, -20.5, -19.5, -31.5 |
| tower advance | -24.5, -24.0, -23.5, -23.0, -22.5 |
| boss spawns | -20.5 |
| world age (biggest) | -15.5 |
| mass kills | -37.5, -33.5, -29.5 |
| age boss deaths | -17.5 |

## Worst-case mix per world age

The densest 3 game seconds of each age in the bot run (= 1 real second at 3x speed), every request replayed at its
time through the real engine (rate limits, groups, voice budgets, ducking, compressor). Spectrograms: `mixfinal/mix-age*.png`.

| age | game time s | requests | played | peak dBFS | L | Lph | RMS | flatness | clipped samples |
|---|---|---|---|---|---|---|---|---|---|
| stone | 187 | 346 | 28 | -4.3 | -17.8 | -23.7 | -23.8 | 0.084 | 0 |
| bronze | 258 | 402 | 35 | -5.0 | -17.7 | -22.2 | -25.5 | 0.161 | 0 |
| medieval | 755 | 397 | 55 | -6.6 | -17.9 | -22.0 | -24.5 | 0.144 | 0 |
| industrial | 1142 | 497 | 52 | -3.3 | -11.0 | -19.4 | -18.3 | 0.023 | 0 |
| modern | 1481 | 853 | 51 | -10.3 | -19.5 | -22.4 | -25.7 | 0.106 | 0 |
| future | 1689 | 1561 | 57 | -10.0 | -19.5 | -21.0 | -24.7 | 0.131 | 0 |

What played, per sound (played / requested):

- stone: death_stone 9/311, crit 4/12, death_big_stone 5/11, snare_medieval 5/5, marksman_industrial 3/4, ability 1/2, rally_medieval 1/1
- bronze: death_bronze 11/342, death_big_bronze 5/24, crit 6/18, snare_industrial 6/11, marksman_industrial 5/5, ability 1/1, rally_industrial 1/1
- medieval: death_medieval 16/286, crit 10/37, snare_future 8/30, death_big_medieval 8/18, marksman_modern 8/16, rally_modern 2/5, ability 2/4, advance_modern 1/1
- industrial: death_industrial 12/297, crit 10/80, snare_future 8/39, ability_big 1/23, marksman_future 6/22, death_big_industrial 7/20, rally_future 4/11, boss_spawn 2/2, ability 1/2, levelup 1/1
- modern: death_modern 4/508, crit 9/92, snare_future 8/72, bombard_hit_future 4/38, plague_hit_future 5/36, marksman_future 6/29, ability_big 1/28, plague_future 4/22, rally_future 4/12, bombard_future 1/7, ability 2/6, shooter_future 2/2, venom 1/1
- future: crit 11/488, death_future 2/314, bombard_future 5/156, snare_future 7/129, ability_big 1/126, marksman_future 7/111, bombard_hit_future 6/73, plague_future 5/68, plague_hit_future 4/54, death_big_future 1/18, rally_future 4/17, ability 2/5, venom 2/2

Notes:
- No mix clips; peaks stay between -3 and -10 dBFS. Flatness stays between 0.02 and 0.18 (white noise measures
  about 0.56 here), so the dense mix keeps distinct tonal events rather than turning into a wash; see the spectrograms.
- Most requests are dropped by design. The biggest single cause is mass kills: in the modern window 447 enemies die
  in one 0.1 s tick, in the future window 266, and those collapse to one or two pops (per-name gap 55 ms,
  shared death group 35 ms). The game could play a dedicated "mass kill" sound for such ticks; there is none now.
- Synthetic pile-up (`pileup.cjs`): the densest future second plus world_age, boss_future, tech_level,
  advance_future, ability_big, levelup, leak, boss_die, gameover, bonus and wave all at the same instant: peak about
  -1 dBFS (varies by 0.7 dB between runs with the random noise), 0 clipped samples.

## Ages compared, per family (fire sound)

Features per age: c = centroid Hz, d = duration ms (-60 dB), f = flatness, L = phone loudness. "step" =
distance between neighbouring ages in (log2 centroid, log2 duration, 4 x flatness); below about 0.35 the two
measure as alike.

| family | stone | bronze | medieval | industrial | modern | future | steps |
|---|---|---|---|---|---|---|---|
| shooter | c418 d57 f0.03 L-48 | c327 d32 f0.00 L-49 | c301 d23 f0.01 L-50 | c912 d59 f0.31 L-49 | c1011 d46 f0.14 L-48 | c1806 d18 f0.00 L-49 | 0.90 0.51 2.43 0.80 1.68 |
| bombard | c1137 d93 f0.14 L-39 | c171 d72 f0.00 L-39 | c420 d254 f0.15 L-39 | c571 d149 f0.18 L-39 | c354 d206 f0.09 L-39 | c406 d166 f0.06 L-39 | 2.81 2.30 0.90 0.91 0.39 |
| bombard_hit | c178 d89 f0.01 L-37 | c323 d119 f0.11 L-37 | c367 d167 f0.07 L-36 | c584 d190 f0.21 L-37 | c758 d235 f0.30 L-36 | c539 d213 f0.53 L-37 | 1.03 0.55 0.89 0.60 1.07 |
| snare | c344 d138 f0.00 L-41 | c1068 d204 f0.14 L-41 | c2230 d107 f0.17 L-42 | c973 d156 f0.01 L-41 | c4449 d91 f0.58 L-41 | c647 d88 f0.00 L-41 | 1.82 1.42 1.47 3.27 3.62 |
| treasury | c861 d163 f0.01 L-34 | c2056 d113 f0.01 L-35 | c2100 d208 f0.00 L-35 | c1548 d389 f0.00 L-35 | c2550 d177 f0.00 L-35 | c1903 d197 f0.00 L-34 | 1.36 0.89 1.00 1.34 0.45 |
| marksman | - | c466 d102 f0.10 L-42 | c548 d66 f0.12 L-41 | c1578 d139 f0.18 L-41 | c554 d265 f0.07 L-40 | c1736 d120 f0.15 L-42 | 0.68 1.89 1.83 2.03 |
| rally | - | c216 d229 f0.00 L-37 | c774 d311 f0.00 L-38 | c1057 d420 f0.00 L-37 | c1403 d236 f0.00 L-37 | c1495 d225 f0.00 L-38 | 1.89 0.62 0.93 0.12 |
| plague | - | - | c460 d169 f0.00 L-42 | c380 d38 f0.00 L-41 | c3834 d116 f0.64 L-41 | c409 d101 f0.02 L-42 | 2.15 4.48 4.07 |
| plague_hit | - | - | c962 d64 f0.12 L-44 | c2553 d70 f0.38 L-45 | c3693 d91 f0.51 L-43 | c543 d115 f0.09 L-43 | 1.74 0.85 3.27 |
| storm | - | - | - | c1023 d74 f0.36 L-41 | c1717 d94 f0.44 L-42 | c2061 d69 f0.17 L-41 | 0.88 1.19 |
| death | c330 d23 f0.00 L-46 | c522 d22 f0.00 L-47 | c506 d22 f0.00 L-46 | c738 d23 f0.02 L-47 | c996 d17 f0.05 L-46 | c1149 d21 f0.00 L-46 | 0.66 0.05 0.55 0.60 0.42 |
| death_big | c278 d127 f0.00 L-36 | c375 d129 f0.04 L-36 | c1075 d122 f0.09 L-38 | c763 d127 f0.14 L-37 | c748 d175 f0.23 L-38 | c708 d161 f0.11 L-37 | 0.45 1.54 0.53 0.59 0.50 |
| boss | c189 d827 f0.00 L-20 | c256 d696 f0.00 L-20 | c174 d720 f0.00 L-21 | c597 d790 f0.01 L-21 | c172 d839 f0.03 L-21 | c221 d863 f0.00 L-20 | 0.51 0.56 1.78 1.80 0.37 |
| advance | - | c830 d363 f0.00 L-25 | c922 d367 f0.00 L-24 | c1120 d364 f0.00 L-24 | c1375 d365 f0.01 L-23 | c1532 d444 f0.00 L-23 | 0.15 0.28 0.30 0.32 |

Reading the age comparison:
- Most neighbouring ages measure clearly different (steps 0.5 to 4.4). The pairs that measure alike: rally modern/future
  (0.12: a steady radar ping and a rising chirp; this measure cannot see pitch direction, so ears must judge), death
  bronze/medieval (0.15: 20 ms pops, the medieval one has a small metal clink), bombard modern/future (0.36: both are
  dominated by the launch thump; the future one adds a rising charge and a buzzing beam hum), boss modern/future (0.35).
- "A step up" as measured: the material changes as designed. Stone to medieval sounds are dry and tonal (flatness near 0,
  low centroid); industrial and modern sounds are noisier and mechanical (flatness 0.2 to 0.6); future sounds return to
  clean tones with sweeps (flatness near 0, higher centroid). Brightness does not rise smoothly in every family (the bow
  and crossbow are darker than the sling, the howitzer is darker than the cannon), so the "step up" rests on character,
  not brightness. Only the advance fanfares are a strict ladder: centroid 830 -> 922 -> 1120 -> 1375 -> 1532 Hz and
  loudness -25 -> -24 -> -24 -> -23 -> -23 dB, with timbre triangle -> triangle -> square -> sawtooth -> sine plus shimmer.

## Integration: what the game plays

Taken from the source (src/game.ts, src/ui/shell.ts, src/abilities/*.ts) and confirmed by the bot run's event log.

Played: every `<family>_<age>` fire sound through `fireSound` (the core, plus shooter, bombard, snare, marksman and storm
abilities), `treasury_<age>` (`payoutSound`), `bombard_hit_<age>` and `plague_hit_<age>` (`impactSound`, bombard and plague
only), `death_<age>` / `death_big_<age>`, `boss_<age>` for age bosses, `advance_<age>`, `ability`, `ability_big`,
`tech_level`, `world_age`, `pick_ready`, and the classic `crit`, `bonus`, `wave`, `levelup`, `boss_spawn` (champions every
10 waves), `boss_die`, `leak`, `gameover`, `venom` (plague carrier cloud), `place`, `ui`, `sell`, `upgrade`, `perk`, `error`.
The rally ability lists its beat sounds by name (`rally_bronze` for the stone index too).

Defined but never played (14): `pulse`, `kill`, `hit`, `nova_fire`, `nova_hit`, `cryo`, `tesla`, `lance`, `mint`,
`kill_big`, `evolve` (the old neon names), `hit_dry`, `hit_energy` (impactSound returns them for shooter and marksman, but
the core only asks for bombard and plague impacts), and the new `proc`, `proc_big`.

Events and how they sound:
- World age change: `world_age` (played twice, by game.ts and by the shell; the 1.5 s gap makes it one).
- Age boss spawn: `boss_<age>` (game.ts, `bossSpawnSound`). Age boss death: only the generic `boss_die`; no per-age death.
- Tech level: `tech_level` (game.ts and shell; deduplicated by the 300 ms gap).
- Pick ready: `pick_ready` from the shell, only for picks from building or banked picks; an Advance pick plays the advance sound instead.
- Advance: `advance_<age>` (game.ts and shell, deduplicated by the 150 ms gap).
- Ability taken: `ability` / `ability_big` (game.ts and shell, deduplicated).
- Heirloom (new permanent upgrade): plays the generic shop `upgrade`, like every permanent upgrade. Nothing specific.
- Epic perk queued (`epic` event, from tech level or a Treasury Wonder): no sound of its own (the Wonder plays `ability_big`).
- `ctx.towerSound(t, name, opts)`: the opts reach `audio.play` unchanged (shooter's crit bounce uses vol 0.8 and rising
  pitch). Its 60 ms per-tower gate is in game time, so 20 ms of real time at 3x speed; the audio layer's own gaps
  (40 to 180 ms real time) are what actually limit repeats.

Things that need a change outside my files:
1. Treasury, rally, storm and snare abilities play `ability` / `ability_big` as in-combat triggers (up to 139 requests a
   second in the bot run). They should call `procSound(big)` from src/audio-map.ts instead, so the pick fanfares stay for
   picks. Until then the long gaps protect the mix, but a pick taken right after such a trigger can be silent (up to 0.5 s
   for `ability`, 1.5 s for `ability_big`).
2. Mass kills (hundreds of deaths in one tick) collapse to one pop; a dedicated sound would need a game call.
3. Optional: the shooter/marksman impacts (`impactSound` gives `hit_dry` / `hit` / `hit_energy`) are unused; plague's
   carrier cloud uses the neon `venom` rather than an age sound.

## iPhone behaviour checked without a phone

Real game build (vite build of the current tree into this folder's `app/`), Chromium with touch emulation at 390 x 844,
autoplay policy "user gesture required", AudioContext wrapped to log every call (`iphone.cjs`):
- Before the first tap (3 s on the start screen): no AudioContext created, no audio node created.
- First tap: the context is created inside the gesture (user activation active) and runs; the silent unlock buffer plays.
- Page hidden: `suspend()` is called, the state is "suspended", and no sound nodes are created while hidden.
- Page shown: `resume()` is called and the state is "running" again.
- A context suspended behind the game's back (what iOS does with "interrupted" after a call or Siri) is resumed by the
  next tap; still one context in total.
- No console or page errors.
Not checkable here: real WebKit/iOS behaviour (which gestures count as activation, the "interrupted" state itself, the
silent switch, old-iOS unlock), and the actual output of an iPhone speaker; the 300 Hz phone filter is an approximation.

## Added after the audit: mass kills, age boss deaths, epic queued

- `mass_kill_small` / `_mid` / `_big` (from `massKillSound(count, age)`: null below 12 deaths in one step, then 12-35,
  36-119, 120+). One set for all ages. HIGH priority so the cap never drops them, excluded from ducking, rate-limited
  per size (250 / 350 / 500 ms) and as a group (250 ms). Phone loudness -37.7 / -33.6 / -29.6 dBFS: above the single
  pops (about -46) and below the events (-17 to -27); bass loss under 0.5 dB, no high whistle, 0.07 / 0.14 / 0.25 s.
- `boss_die_<age>` (from `ageBossDeathSound(age)`): phone loudness about -18 dBFS (the generic `boss_die` is -20),
  0.8-0.9 s, ducks the mix. Built as an explosion with a falling sweep and noise tail, plus per-age material (rock and earth,
  splintering wood, timber crash, iron clang and steam, secondary explosions, collapsing energy shimmer); unlike
  `world_age`, which is a horn chord swelling up with an arpeggio.
- `epic_queued` (from `epicQueuedSound()`): rising three-note chime, -31.5 dBFS, 0.24 s, between `pick_ready` (-33.5)
  and `perk` (-26.5).
- Worst-case mixes with the mass-kill sounds added where the bot run had 12 or more deaths in one step
  (`MASS=1 node mix.cjs mixmass`): peaks -3.0 to -7.9 dBFS, no clipping, flatness 0.04-0.22; at most 3-4 mass-kill
  sounds per real second play (the rest are rate-limited), e.g. medieval 4 of 16 requests.
