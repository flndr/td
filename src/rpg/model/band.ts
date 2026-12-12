// The rhythm band of a gun (concept/docs/next/ENEMIES_BUILD.md, "The six guns"; COMBAT.md section 2): the final
// shots a second of the main weapon stay inside [min, max], whatever lanes, forms, second weapons, synergies,
// elements or temporary effects are bought or active. Fire rate beyond the band is not lost: it becomes damage per
// shot at the same worth (rate x damage kept); a rate below the band is raised to it and the damage per shot falls
// by as much.
//
// ONE function does it, for both readers:
// - the sheet (src/rpg/model/engine.ts computeStats): the bought fire rate is clamped, the damage per shot carries
//   the rest, and the sheet keeps the band and the bought rate (BAND_KEYS) so screens can say what happened and the
//   fight can clamp again;
// - the fight (src/rpg/sim/fight.ts, where a tower fires): the sheet's rate times this tick's live multipliers
//   (wind-up, spin, barrage ...) is clamped the same way, and the rest goes into this tick's live damage.
// Pure: no data import; the band comes from the WeaponDef and the owned form's NodeDef (`band`).
import type { RhythmBand } from '../contract';

/** Keys the sheet's stats carry for a gun with a band: its band, and the fire rate bought before the clamp. They are
 *  not stats of the catalogue (no node can modify them), like `dps`. */
export const BAND_KEYS = { min: 'rate.min', max: 'rate.max', bought: 'rate.bought' } as const;

/** Clamps a fire rate to a band. `damage` is the factor the damage per shot takes so that rate x damage is kept
 *  (1 inside the band). No band: unchanged. */
export function inBand(rate: number, band: RhythmBand | null | undefined): { rate: number; damage: number } {
  if (!band || !(rate > 0)) return { rate, damage: 1 };
  const r = Math.min(band.max, Math.max(band.min, rate));
  return { rate: r, damage: rate / r };
}

/** The band a sheet's stats carry (BAND_KEYS), or null. */
export function bandOfStats(stats: Readonly<Record<string, number>>): RhythmBand | null {
  const min = stats[BAND_KEYS.min], max = stats[BAND_KEYS.max];
  return min > 0 && max >= min ? { min, max } : null;
}

/** The fight's use: the sheet's fire rate x this tick's live multiplier, clamped to the sheet's band. Returns the
 *  rate to fire at and the factor the shot's damage takes. */
export function liveRhythm(stats: Readonly<Record<string, number>>, liveRate: number): { rate: number; damage: number } {
  return inBand((stats.rate ?? 1) * liveRate, bandOfStats(stats));
}

/** Plain words for the sheet's fire-rate line when the band cut in (empty when it did not). */
export function bandNote(stats: Readonly<Record<string, number>>): string {
  const band = bandOfStats(stats);
  const bought = stats[BAND_KEYS.bought];
  if (!band || !(bought > 0)) return '';
  const pct = (x: number) => Math.round(x * 100);
  if (bought > band.max + 1e-9) return `its fastest; the fire rate bought beyond it adds ${pct(bought / band.max - 1)}% damage per shot`;
  if (bought < band.min - 1e-9) return `its slowest; damage per shot ${pct(bought / band.min - 1)}% for the fire rate below it`;
  return '';
}
