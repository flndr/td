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
| pulse | LOW | 50 | - | -49.5 | -48.7 -> -49.5 | 0.0 -> 0.0 | -33.1 | 0.02 | 1607 | 0% | 0% -> 0% | 0% -> 0% | 0.01 | 1e-4 |
| kill | LOW | 55 | - | -46.5 | -44.1 -> -46.5 | 0.1 -> 0.1 | -31.7 | 0.02 | 865 | 0% | 1% -> 1% | 0% -> 0% | 0.01 | 1e-4 |
| crit | LOW | 90 | 493 | -47.5 | -44.1 -> -47.5 | 0.0 -> 0.0 | -34.1 | 0.03 | 2466 | 0% | 0% -> 0% | 2% -> 2% | 0.00 | 7e-5 |
| hit | LOW | 80 | - | -55.5 | -61.7 -> -55.2 | 0.0 -> 0.0 | -33.8 | 0.01 | 4282 | 0% | 13% -> 13% | 8% -> 7% | 0.38 | -4e-6 |
| nova_fire | MID | 80 | - | -39.5 | -49.6 -> -39.1 | 20.2 -> 8.8 | -20.0 | 0.12 | 224 | 8% | 0% -> 0% | 0% -> 0% | 0.00 | -2e-4 |
| nova_hit | MID | 150 | - | -36.5 | -36.7 -> -36.8 | 11.5 -> 7.6 | -20.1 | 0.19 | 398 | 65% | 0% -> 0% | 0% -> 0% | 0.12 | -2e-4 |
| cryo | MID | 120 | - | -41.5 | -35.5 -> -41.5 | -0.0 -> 0.0 | -29.2 | 0.13 | 3457 | 0% | 16% -> 19% | 32% -> 14% | 0.10 | -1e-8 |
| tesla | MID | 70 | - | -41.5 | -45.3 -> -42.1 | 2.1 -> 2.1 | -28.9 | 0.06 | 1699 | 20% | 2% -> 3% | 3% -> 1% | 0.26 | -4e-4 |
| lance | MID | 90 | - | -41.5 | -33.0 -> -41.5 | 0.1 -> 0.1 | -31.6 | 0.13 | 1448 | 0% | 0% -> 0% | 1% -> 1% | 0.09 | 1e-5 |
| venom | MID | 70 | 4 | -41.5 | -37.8 -> -41.7 | 1.3 -> 1.5 | -28.9 | 0.05 | 418 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -5e-7 |
| mint | MID | 100 | - | -34.5 | -26.3 -> -34.5 | 0.0 -> 0.0 | -23.8 | 0.14 | 2084 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 1e-5 |
| kill_big | MID | 120 | - | -37.5 | -37.9 -> -36.9 | 3.9 -> 3.8 | -22.1 | 0.10 | 733 | 15% | 0% -> 0% | 2% -> 1% | 0.14 | 4e-5 |
| boss_spawn | HIGH | 400 | 2 | -20.5 | -26.7 -> -20.0 | 13.8 -> 9.0 | -3.4 | 0.73 | 200 | 66% | 0% -> 0% | 0% -> 0% | 0.00 | -3e-4 |
| boss_die | HIGH | 300 | 2 | -19.5 | -24.0 -> -20.4 | 6.3 -> 2.9 | -7.2 | 0.68 | 1303 | 21% | 0% -> 1% | 1% -> 2% | 0.34 | -4e-4 |
| leak | HIGH | 400 | 40 | -27.5 | -25.9 -> -27.5 | 0.3 -> 0.3 | -16.1 | 0.16 | 884 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 3e-5 |
| wave | HIGH | 300 | 2 | -29.5 | -31.3 -> -28.7 | 0.9 -> 0.2 | -16.9 | 0.30 | 1012 | 0% | 1% -> 1% | 0% -> 0% | 0.19 | 2e-7 |
| bonus | HIGH | 150 | 2 | -26.5 | -24.0 -> -26.5 | 0.0 -> 0.0 | -15.1 | 0.20 | 1814 | 0% | 1% -> 1% | 0% -> 1% | 0.00 | 1e-4 |
| gameover | HIGH | 1000 | 1 | -20.5 | -19.7 -> -20.5 | 2.5 -> 2.4 | -9.2 | 1.04 | 376 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 5e-6 |
| place | HIGH | 60 | - | -32.5 | -43.8 -> -34.0 | 12.8 -> 6.0 | -16.1 | 0.08 | 309 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -6e-7 |
| upgrade | HIGH | 60 | - | -33.5 | -35.1 -> -33.5 | 0.4 -> 0.4 | -22.3 | 0.08 | 702 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 6e-6 |
| evolve | HIGH | 150 | - | -24.5 | -23.3 -> -25.2 | 0.0 -> 0.0 | -11.4 | 0.39 | 1351 | 0% | 0% -> 0% | 2% -> 2% | 0.00 | 3e-5 |
| sell | HIGH | 80 | - | -29.5 | -25.1 -> -29.5 | 0.1 -> 0.1 | -19.4 | 0.14 | 1004 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 6e-5 |
| error | HIGH | 120 | - | -33.5 | -40.7 -> -33.5 | 11.2 -> 6.6 | -18.0 | 0.12 | 397 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 4e-6 |
| ui | HIGH | 40 | - | -43.5 | -45.2 -> -43.5 | 0.1 -> 0.1 | -27.2 | 0.01 | 1114 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-4 |
| levelup | HIGH | 300 | 2 | -22.5 | -21.2 -> -23.1 | 0.0 -> 0.0 | -12.2 | 0.40 | 1008 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 3e-5 |
| perk | HIGH | 150 | - | -26.5 | -25.6 -> -26.5 | 0.5 -> 0.4 | -18.6 | 0.25 | 699 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-6 |
| shooter_stone | LOW | 60 | - | -49.5 | -50.0 -> -49.4 | 4.8 -> 5.0 | -30.5 | 0.06 | 407 | 1% | 0% -> 0% | 0% -> 0% | 0.03 | 7e-5 |
| shooter_bronze | LOW | 55 | - | -49.5 | -56.8 -> -49.8 | 10.1 -> 4.4 | -31.0 | 0.03 | 342 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -1e-4 |
| shooter_medieval | LOW | 55 | - | -49.5 | -56.0 -> -49.1 | 6.4 -> 5.5 | -29.3 | 0.02 | 322 | 0% | 0% -> 0% | 0% -> 0% | 0.02 | 2e-5 |
| shooter_industrial | LOW | 60 | 43 | -49.5 | -52.5 -> -50.7 | 4.7 -> 5.3 | -28.8 | 0.06 | 755 | 43% | 2% -> 2% | 1% -> 1% | 0.35 | 6e-4 |
| shooter_modern | LOW | 60 | 6 | -49.5 | -49.7 -> -49.6 | 4.0 -> 3.1 | -26.1 | 0.05 | 1170 | 23% | 1% -> 1% | 4% -> 2% | 0.24 | 9e-5 |
| shooter_future | LOW | 50 | 23 | -49.5 | -48.4 -> -49.5 | 0.0 -> 0.0 | -34.3 | 0.02 | 1728 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 1e-4 |
| bombard_stone | MID | 90 | - | -39.5 | -43.0 -> -40.1 | 2.7 -> 0.7 | -26.1 | 0.10 | 1079 | 3% | 1% -> 1% | 1% -> 1% | 0.13 | -3e-4 |
| bombard_bronze | MID | 90 | - | -39.5 | -49.6 -> -38.2 | 17.5 -> 9.3 | -16.8 | 0.08 | 171 | 66% | 0% -> 0% | 0% -> 0% | 0.00 | -7e-4 |
| bombard_medieval | MID | 100 | 3 | -39.5 | -39.6 -> -38.5 | 11.8 -> 5.0 | -24.3 | 0.25 | 415 | 50% | 0% -> 0% | 0% -> 0% | 0.12 | 2e-5 |
| bombard_industrial | MID | 90 | - | -39.5 | -36.4 -> -39.2 | 10.1 -> 5.7 | -24.7 | 0.15 | 506 | 56% | 0% -> 0% | 0% -> 1% | 0.13 | -3e-4 |
| bombard_modern | MID | 100 | 1 | -39.5 | -36.1 -> -39.4 | 12.0 -> 7.6 | -23.8 | 0.21 | 329 | 68% | 0% -> 0% | 0% -> 0% | 0.09 | -4e-4 |
| bombard_future | MID | 180 | 159 | -39.5 | -30.2 -> -39.9 | 9.7 -> 7.2 | -22.2 | 0.17 | 372 | 24% | 0% -> 0% | 0% -> 0% | 0.06 | -2e-4 |
| bombard_hit_stone | MID | 150 | - | -36.5 | -52.9 -> -37.6 | 21.7 -> 10.7 | -16.4 | 0.09 | 168 | 79% | 0% -> 0% | 0% -> 0% | 0.01 | -1e-3 |
| bombard_hit_bronze | MID | 150 | - | -36.5 | -45.2 -> -35.2 | 15.6 -> 8.8 | -15.5 | 0.13 | 338 | 66% | 0% -> 0% | 0% -> 0% | 0.09 | -2e-4 |
| bombard_hit_medieval | MID | 150 | 3 | -36.5 | -39.3 -> -36.5 | 11.6 -> 7.2 | -18.9 | 0.17 | 380 | 66% | 0% -> 0% | 0% -> 0% | 0.08 | -9e-4 |
| bombard_hit_industrial | MID | 150 | - | -36.5 | -34.4 -> -35.8 | 9.5 -> 5.4 | -20.3 | 0.19 | 652 | 56% | 0% -> 0% | 0% -> 1% | 0.19 | -2e-4 |
| bombard_hit_modern | MID | 150 | 2 | -36.5 | -31.2 -> -37.1 | 8.8 -> 5.2 | -23.5 | 0.25 | 818 | 53% | 0% -> 1% | 0% -> 2% | 0.33 | -3e-6 |
| bombard_hit_future | MID | 150 | 88 | -36.5 | -31.2 -> -36.9 | 7.3 -> 7.1 | -23.2 | 0.22 | 513 | 1% | 1% -> 1% | 0% -> 0% | 0.56 | -1e-5 |
| snare_stone | MID | 120 | 4 | -41.5 | -41.2 -> -41.5 | 10.2 -> 3.9 | -26.0 | 0.14 | 342 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 1e-5 |
| snare_bronze | MID | 120 | 5 | -41.5 | -40.5 -> -41.8 | 0.1 -> 0.1 | -30.3 | 0.20 | 1123 | 0% | 2% -> 1% | 1% -> 1% | 0.15 | -1e-5 |
| snare_medieval | MID | 120 | 6 | -41.5 | -39.7 -> -41.5 | 0.2 -> 0.2 | -26.6 | 0.11 | 2069 | 1% | 2% -> 1% | 31% -> 1% | 0.14 | 2e-4 |
| snare_industrial | MID | 120 | 17 | -41.5 | -39.0 -> -41.5 | 0.1 -> 0.1 | -29.3 | 0.16 | 944 | 0% | 0% -> 0% | 1% -> 1% | 0.01 | 6e-6 |
| snare_modern | MID | 120 | 44 | -41.5 | -34.5 -> -41.5 | 0.0 -> 0.0 | -27.8 | 0.08 | 4502 | 0% | 68% -> 21% | 2% -> 7% | 0.60 | -7e-7 |
| snare_future | MID | 120 | 135 | -41.5 | -28.5 -> -41.5 | 0.6 -> 0.6 | -30.9 | 0.09 | 643 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 4e-6 |
| treasury_stone | MID | 100 | 1 | -34.5 | -34.6 -> -34.5 | 0.1 -> 0.1 | -21.5 | 0.16 | 861 | 0% | 0% -> 0% | 1% -> 1% | 0.01 | 2e-5 |
| treasury_bronze | MID | 100 | - | -34.5 | -35.0 -> -34.5 | 0.2 -> 0.1 | -20.2 | 0.11 | 2056 | 0% | 1% -> 0% | 76% -> 12% | 0.01 | 2e-4 |
| treasury_medieval | MID | 100 | - | -34.5 | -29.0 -> -35.1 | 0.0 -> 0.0 | -24.2 | 0.21 | 2100 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-5 |
| treasury_industrial | MID | 150 | - | -34.5 | -35.1 -> -34.9 | 0.0 -> 0.0 | -22.0 | 0.39 | 1534 | 0% | 1% -> 0% | 36% -> 0% | 0.00 | 8e-6 |
| treasury_modern | MID | 100 | - | -34.5 | -27.1 -> -34.5 | 0.0 -> 0.0 | -22.7 | 0.18 | 2554 | 0% | 15% -> 5% | 79% -> 13% | 0.00 | 8e-5 |
| treasury_future | MID | 100 | 1 | -34.5 | -29.4 -> -34.5 | -0.0 -> 0.0 | -22.6 | 0.20 | 1903 | 0% | 0% -> 0% | 54% -> 0% | 0.00 | 1e-5 |
| marksman_bronze | MID | 90 | 2 | -41.5 | -48.8 -> -41.4 | 13.3 -> 5.5 | -24.3 | 0.10 | 506 | 6% | 0% -> 0% | 0% -> 0% | 0.10 | -2e-4 |
| marksman_medieval | MID | 90 | 4 | -41.5 | -41.5 -> -41.4 | 6.5 -> 5.5 | -24.2 | 0.07 | 539 | 0% | 2% -> 1% | 0% -> 0% | 0.10 | 2e-4 |
| marksman_industrial | MID | 90 | 10 | -41.5 | -42.0 -> -41.3 | 2.3 -> 1.2 | -22.5 | 0.14 | 1598 | 3% | 1% -> 1% | 3% -> 1% | 0.20 | -5e-5 |
| marksman_modern | MID | 100 | 19 | -41.5 | -40.3 -> -42.0 | 11.0 -> 6.2 | -25.2 | 0.25 | 512 | 50% | 0% -> 0% | 0% -> 0% | 0.07 | 1e-4 |
| marksman_future | MID | 150 | 112 | -41.5 | -29.8 -> -41.9 | 0.0 -> 0.1 | -28.9 | 0.12 | 1797 | 0% | 7% -> 2% | 2% -> 1% | 0.15 | 5e-5 |
| rally_bronze | MID | 200 | 1 | -37.5 | -48.1 -> -36.9 | 25.6 -> 8.5 | -18.1 | 0.23 | 213 | 49% | 0% -> 0% | 0% -> 0% | 0.00 | -6e-5 |
| rally_medieval | MID | 300 | 2 | -37.5 | -25.1 -> -37.5 | 0.3 -> 0.3 | -29.8 | 0.31 | 774 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 8e-6 |
| rally_industrial | MID | 300 | 4 | -37.5 | -37.2 -> -37.1 | 0.1 -> 0.1 | -23.4 | 0.42 | 1048 | 0% | 0% -> 0% | 3% -> 3% | 0.00 | 3e-5 |
| rally_modern | MID | 300 | 6 | -37.5 | -28.2 -> -37.5 | 0.0 -> 0.0 | -33.4 | 0.24 | 1403 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-6 |
| rally_future | MID | 200 | 18 | -37.5 | -33.2 -> -37.5 | 0.0 -> 0.0 | -25.3 | 0.22 | 1495 | 0% | 0% -> 0% | 20% -> 0% | 0.00 | 2e-5 |
| plague_medieval | MID | 120 | 3 | -41.5 | -33.9 -> -42.2 | 1.1 -> 1.1 | -26.9 | 0.17 | 459 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -2e-5 |
| plague_industrial | MID | 100 | 3 | -41.5 | -46.6 -> -41.3 | 7.0 -> 2.7 | -26.8 | 0.04 | 369 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -1e-4 |
| plague_modern | MID | 120 | 21 | -41.5 | -39.1 -> -41.5 | 0.3 -> 0.3 | -29.0 | 0.11 | 3744 | 4% | 15% -> 15% | 5% -> 3% | 0.64 | -3e-5 |
| plague_future | MID | 180 | 73 | -41.5 | -40.3 -> -41.7 | 4.3 -> 4.6 | -26.9 | 0.10 | 408 | 0% | 1% -> 0% | 0% -> 0% | 0.02 | -1e-5 |
| plague_hit_medieval | MID | 120 | 19 | -43.5 | -44.9 -> -43.5 | 2.4 -> 2.4 | -28.3 | 0.07 | 976 | 0% | 1% -> 1% | 1% -> 2% | 0.12 | -3e-5 |
| plague_hit_industrial | MID | 120 | 4 | -43.5 | -42.3 -> -41.8 | 0.3 -> 0.0 | -30.2 | 0.07 | 2333 | 0% | 1% -> 3% | 30% -> 4% | 0.24 | 1e-6 |
| plague_hit_modern | MID | 180 | 21 | -43.5 | -39.2 -> -43.7 | 0.0 -> 0.0 | -31.5 | 0.08 | 3677 | 0% | 56% -> 14% | 3% -> 4% | 0.59 | 3e-6 |
| plague_hit_future | MID | 180 | 59 | -43.5 | -43.8 -> -43.7 | 4.0 -> 4.1 | -29.1 | 0.12 | 517 | 0% | 0% -> 0% | 0% -> 0% | 0.08 | 7e-6 |
| storm_industrial | MID | 70 | 29 | -41.5 | -47.0 -> -41.3 | 5.9 -> 5.7 | -23.1 | 0.08 | 995 | 57% | 2% -> 2% | 1% -> 2% | 0.37 | -6e-4 |
| storm_modern | MID | 70 | - | -41.5 | -44.4 -> -41.3 | 4.7 -> 3.2 | -27.5 | 0.09 | 1889 | 26% | 3% -> 4% | 4% -> 4% | 0.44 | -6e-4 |
| storm_future | MID | 70 | - | -41.5 | -41.4 -> -42.1 | 0.4 -> 0.6 | -27.7 | 0.07 | 2270 | 0% | 21% -> 4% | 19% -> 2% | 0.20 | 3e-5 |
| hit_dry | LOW | 80 | - | -55.5 | -62.6 -> -53.9 | 2.2 -> 1.8 | -35.7 | 0.01 | 1636 | 0% | 3% -> 2% | 3% -> 2% | 0.15 | 4e-5 |
| hit_energy | LOW | 80 | - | -55.5 | -57.8 -> -55.5 | 0.1 -> 0.1 | -38.4 | 0.01 | 2765 | 0% | 11% -> 12% | 1% -> 1% | 0.03 | 2e-4 |
| death_stone | LOW | 55 | 311 | -46.5 | -47.7 -> -46.5 | 3.2 -> 3.1 | -29.8 | 0.02 | 324 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -2e-4 |
| death_bronze | LOW | 55 | 347 | -46.5 | -46.2 -> -47.1 | 1.5 -> 0.7 | -30.5 | 0.02 | 516 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 8e-5 |
| death_medieval | LOW | 55 | 287 | -46.5 | -45.3 -> -46.0 | 0.9 -> 0.8 | -29.7 | 0.02 | 473 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-4 |
| death_industrial | LOW | 55 | 308 | -46.5 | -46.7 -> -46.5 | 0.4 -> 0.4 | -32.2 | 0.02 | 767 | 0% | 1% -> 1% | 0% -> 0% | 0.02 | 1e-4 |
| death_modern | LOW | 55 | 508 | -46.5 | -44.8 -> -46.3 | 0.3 -> 0.1 | -30.8 | 0.02 | 988 | 0% | 1% -> 1% | 0% -> 0% | 0.05 | 1e-4 |
| death_future | LOW | 55 | 479 | -46.5 | -47.4 -> -46.5 | 0.1 -> 0.1 | -30.3 | 0.02 | 1187 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-4 |
| death_big_stone | MID | 120 | 28 | -37.5 | -47.6 -> -36.5 | 17.5 -> 7.0 | -19.0 | 0.13 | 272 | 3% | 0% -> 0% | 0% -> 0% | 0.00 | -5e-4 |
| death_big_bronze | MID | 120 | 60 | -37.5 | -44.9 -> -38.4 | 14.7 -> 7.6 | -20.7 | 0.13 | 312 | 16% | 0% -> 0% | 0% -> 0% | 0.05 | 1e-4 |
| death_big_medieval | MID | 120 | 32 | -37.5 | -39.4 -> -37.7 | 8.0 -> 4.3 | -22.3 | 0.13 | 1117 | 40% | 0% -> 0% | 7% -> 15% | 0.09 | -2e-5 |
| death_big_industrial | MID | 120 | 62 | -37.5 | -35.8 -> -37.1 | 3.4 -> 3.3 | -23.9 | 0.13 | 886 | 7% | 0% -> 0% | 1% -> 1% | 0.15 | -8e-5 |
| death_big_modern | MID | 120 | 41 | -37.5 | -35.5 -> -37.3 | 8.7 -> 4.7 | -23.3 | 0.16 | 759 | 57% | 0% -> 0% | 1% -> 2% | 0.27 | -3e-4 |
| death_big_future | MID | 120 | 69 | -37.5 | -33.0 -> -37.3 | 2.9 -> 3.3 | -26.2 | 0.16 | 706 | 0% | 1% -> 1% | 1% -> 1% | 0.11 | 1e-5 |
| boss_stone | HIGH | 400 | 1 | -20.5 | -27.0 -> -20.4 | 9.8 -> 8.2 | -3.6 | 0.83 | 188 | 66% | 0% -> 0% | 0% -> 0% | 0.00 | -1e-3 |
| boss_bronze | HIGH | 400 | 1 | -20.5 | -24.1 -> -20.4 | 8.3 -> 7.7 | -4.2 | 0.70 | 256 | 47% | 0% -> 0% | 0% -> 0% | 0.00 | -2e-3 |
| boss_medieval | HIGH | 400 | 1 | -20.5 | -31.4 -> -20.8 | 13.4 -> 9.0 | -4.3 | 0.73 | 175 | 69% | 0% -> 0% | 0% -> 0% | 0.00 | 2e-4 |
| boss_industrial | HIGH | 400 | 1 | -20.5 | -20.1 -> -21.0 | 0.7 -> 0.7 | -12.4 | 0.79 | 601 | 0% | 0% -> 0% | 0% -> 0% | 0.01 | -4e-6 |
| boss_modern | HIGH | 400 | 1 | -20.5 | -29.6 -> -20.8 | 15.2 -> 10.1 | -3.4 | 0.82 | 175 | 77% | 0% -> 0% | 0% -> 0% | 0.03 | -8e-5 |
| boss_future | HIGH | 400 | - | -20.5 | -29.9 -> -20.1 | 18.3 -> 9.9 | -2.7 | 0.86 | 221 | 61% | 0% -> 0% | 0% -> 0% | 0.00 | -3e-4 |
| advance_bronze | HIGH | 150 | 2 | -24.5 | -22.9 -> -24.8 | 0.1 -> 0.1 | -13.7 | 0.36 | 830 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -3e-5 |
| advance_medieval | HIGH | 150 | 2 | -24.0 | -23.9 -> -24.4 | 0.1 -> 0.1 | -13.1 | 0.37 | 922 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | -5e-5 |
| advance_industrial | HIGH | 150 | 2 | -23.5 | -20.6 -> -23.9 | 0.0 -> 0.0 | -13.6 | 0.36 | 1120 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | -2e-5 |
| advance_modern | HIGH | 150 | 2 | -23.0 | -26.2 -> -23.4 | 0.0 -> 0.0 | -13.1 | 0.37 | 1375 | 1% | 0% -> 0% | 3% -> 3% | 0.01 | -6e-5 |
| advance_future | HIGH | 150 | 2 | -22.5 | -21.9 -> -22.9 | 0.0 -> 0.0 | -12.3 | 0.44 | 1532 | 0% | 0% -> 0% | 21% -> 22% | 0.00 | -2e-5 |
| ability | HIGH | 500 | 9 | -27.5 | -26.4 -> -27.5 | 0.0 -> 0.0 | -18.0 | 0.26 | 1369 | 0% | 0% -> 0% | 1% -> 1% | 0.00 | 3e-5 |
| ability_big | HIGH | 1500 | 139 | -22.5 | -17.3 -> -22.9 | 0.0 -> 0.0 | -14.6 | 0.56 | 1286 | 1% | 0% -> 0% | 0% -> 0% | 0.02 | -4e-6 |
| tech_level | HIGH | 300 | 1 | -20.5 | -18.9 -> -20.9 | 0.1 -> 0.1 | -11.4 | 0.67 | 1023 | 0% | 0% -> 0% | 0% -> 0% | 0.00 | 7e-6 |
| world_age | HIGH | 1500 | 1 | -15.5 | -17.9 -> -15.0 | 4.4 -> 4.2 | -2.6 | 1.38 | 471 | 39% | 1% -> 1% | 0% -> 0% | 0.13 | -3e-4 |
| proc | MID | 150 | - | -39.5 | new -> -39.5 | - -> 0.0 | -25.3 | 0.07 | 1348 | 0% | - -> 0% | - -> 1% | 0.00 | 4e-5 |
| proc_big | MID | 400 | - | -34.5 | new -> -34.5 | - -> 0.1 | -23.5 | 0.18 | 1018 | 1% | - -> 0% | - -> 0% | 0.02 | -2e-5 |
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
| events | -33.5, -29.5, -26.5, -27.5, -22.5, -24.5, -20.5, -19.5 |
| tower advance | -24.5, -24.0, -23.5, -23.0, -22.5 |
| boss spawns | -20.5 |
| world age (biggest) | -15.5 |

## Worst-case mix per world age

The densest 3 game seconds of each age in the bot run (= 1 real second at 3x speed), every request replayed at its
time through the real engine (rate limits, groups, voice budgets, ducking, compressor). Spectrograms: `mixfinal/mix-age*.png`.

| age | game time s | requests | played | peak dBFS | L | Lph | RMS | flatness | clipped samples |
|---|---|---|---|---|---|---|---|---|---|
| stone | 187 | 346 | 28 | -4.4 | -17.9 | -23.6 | -23.9 | 0.095 | 0 |
| bronze | 258 | 402 | 35 | -6.3 | -18.1 | -22.2 | -26.0 | 0.179 | 0 |
| medieval | 755 | 397 | 55 | -7.1 | -19.1 | -22.0 | -24.9 | 0.122 | 0 |
| industrial | 1142 | 497 | 52 | -3.3 | -10.9 | -19.3 | -18.2 | 0.024 | 0 |
| modern | 1481 | 853 | 51 | -10.4 | -19.8 | -22.3 | -25.8 | 0.104 | 0 |
| future | 1689 | 1561 | 57 | -9.8 | -19.5 | -21.1 | -24.7 | 0.130 | 0 |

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
| shooter | c407 d58 f0.03 L-49 | c342 d32 f0.00 L-50 | c322 d24 f0.02 L-49 | c755 d59 f0.35 L-51 | c1170 d48 f0.24 L-50 | c1728 d18 f0.00 L-49 | 0.90 0.44 2.23 0.81 1.84 |
| bombard | c1079 d95 f0.13 L-40 | c171 d76 f0.00 L-38 | c415 d249 f0.12 L-38 | c506 d145 f0.13 L-39 | c329 d205 f0.09 L-39 | c372 d168 f0.06 L-40 | 2.72 2.19 0.83 0.81 0.36 |
| bombard_hit | c168 d92 f0.01 L-38 | c338 d129 f0.09 L-35 | c380 d174 f0.08 L-36 | c652 d192 f0.19 L-36 | c818 d252 f0.33 L-37 | c513 d219 f0.56 L-37 | 1.17 0.47 0.91 0.77 1.16 |
| snare | c342 d138 f0.00 L-42 | c1123 d202 f0.15 L-42 | c2069 d107 f0.14 L-42 | c944 d156 f0.01 L-41 | c4502 d83 f0.60 L-41 | c643 d85 f0.00 L-42 | 1.90 1.28 1.35 3.40 3.70 |
| treasury | c861 d163 f0.01 L-34 | c2056 d113 f0.01 L-35 | c2100 d208 f0.00 L-35 | c1534 d388 f0.00 L-35 | c2554 d178 f0.00 L-35 | c1903 d197 f0.00 L-34 | 1.36 0.89 1.01 1.35 0.45 |
| marksman | - | c506 d97 f0.10 L-41 | c539 d65 f0.10 L-41 | c1598 d140 f0.20 L-41 | c512 d255 f0.07 L-42 | c1797 d120 f0.15 L-42 | 0.57 1.96 1.93 2.14 |
| rally | - | c213 d229 f0.00 L-37 | c774 d311 f0.00 L-38 | c1048 d418 f0.00 L-37 | c1403 d236 f0.00 L-37 | c1495 d225 f0.00 L-38 | 1.92 0.61 0.93 0.12 |
| plague | - | - | c459 d169 f0.00 L-42 | c369 d38 f0.00 L-41 | c3744 d113 f0.64 L-42 | c408 d102 f0.02 L-42 | 2.19 4.49 4.04 |
| plague_hit | - | - | c976 d67 f0.12 L-44 | c2333 d71 f0.24 L-42 | c3677 d84 f0.59 L-44 | c517 d116 f0.08 L-44 | 1.34 1.58 3.52 |
| storm | - | - | - | c995 d80 f0.37 L-41 | c1889 d94 f0.44 L-41 | c2270 d70 f0.20 L-42 | 1.00 1.09 |
| death | c324 d24 f0.00 L-46 | c516 d22 f0.00 L-47 | c473 d21 f0.00 L-46 | c767 d23 f0.02 L-46 | c988 d18 f0.05 L-46 | c1187 d23 f0.00 L-46 | 0.68 0.15 0.71 0.51 0.48 |
| death_big | c272 d131 f0.00 L-37 | c312 d127 f0.05 L-38 | c1117 d129 f0.09 L-38 | c886 d132 f0.15 L-37 | c759 d162 f0.27 L-37 | c706 d156 f0.11 L-37 | 0.26 1.85 0.42 0.59 0.65 |
| boss | c188 d827 f0.00 L-20 | c256 d696 f0.00 L-20 | c175 d730 f0.00 L-21 | c601 d790 f0.01 L-21 | c175 d819 f0.03 L-21 | c221 d863 f0.00 L-20 | 0.51 0.55 1.78 1.79 0.36 |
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
