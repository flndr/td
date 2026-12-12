// The campaign's waves (WAVES). One entry for the fight: `campaignWave(n)` gives wave n's WaveSpec, the same for
// everyone (the campaign seed), 1 to 100 the designed campaign, past 100 endless from the same generator.
// Waves are made in order and cached (a wave's formation depends on the two before it), so asking for wave 140
// makes 1 to 140 once; that takes milliseconds.
import { CAMPAIGN_SEED, CAMPAIGN_WAVES } from '../../data/waves';
import { makeWaveSpec, type GenState } from './generate';
import type { WaveSpec } from './spec';

export type * from './spec';
export { CAMPAIGN_WAVES } from '../../data/waves';

const runs = new Map<number, { st: GenState; waves: WaveSpec[] }>();

/** Forgets every made wave (CONFIG calls it after a configuration changed the waves' data: the next campaignWave()
 *  makes them again from the data as it is then). Changes nothing else. */
export function clearCampaignCache(): void { runs.clear(); }

/** Wave n (1-based) of the run made with `seed` (default: the campaign's). */
export function campaignWave(n: number, seed: number = CAMPAIGN_SEED): WaveSpec {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`campaignWave: wave ${n}`);
  let run = runs.get(seed);
  if (!run) { run = { st: { prev: null, prev2: null }, waves: [] }; runs.set(seed, run); }
  while (run.waves.length < n) {
    const w = run.waves.length + 1;
    const spec = makeWaveSpec(w, seed, run.st);
    run.st = { prev: spec.formation, prev2: run.st.prev };
    run.waves.push(spec);
  }
  return run.waves[n - 1];
}

/** Waves 1 to n (copies of the cached array's head). */
export function campaignWaves(n: number = CAMPAIGN_WAVES, seed: number = CAMPAIGN_SEED): readonly WaveSpec[] {
  campaignWave(n, seed);
  return runs.get(seed)!.waves.slice(0, n);
}

/** True once wave n is past the campaign (endless). */
export const isEndless = (n: number) => n > CAMPAIGN_WAVES;
