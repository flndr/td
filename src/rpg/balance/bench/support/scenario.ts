// Scenario generation for the support benchmarks (owner: SUPPORT): a defence (towers on fixed pads) against a
// composition, as a RUNNER scenario (src/rpg/balance/scenario/types.ts). Every comparison of this folder changes ONE
// thing between its arms (a mute, one tower, one pad's tower); everything else is the same scenario, so that the
// same seed gives the same luck.
//
// Browser-safe.
import type { BalanceScenario, LaneShape, TowerSpec } from '../../scenario/types';
import { composition } from './cases';
import type { CompositionRef, DefenceTower } from './types';

/** Pads in the order a defence takes them, per lane: the middle of the lane first, so every pad sees about the same
 *  stretch. Pad 0 is the subject's pad (the support tower, or the alternative put there instead). */
export const PADS: Readonly<Partial<Record<LaneShape, readonly [number, number][]>>> = {
  // 'straight' runs down column 4 from the top to the bottom of the board.
  straight: [[3, 7], [5, 7], [3, 9], [5, 9], [3, 5], [5, 5], [3, 11], [5, 11], [3, 3], [5, 3]],
  // 'bends' has legs on column 1, row 4, column 8 and row 9: the pads between them see three legs.
  bends: [[4, 6], [5, 7], [5, 6], [4, 7], [6, 6], [3, 7], [6, 7], [3, 6], [2, 6], [2, 7]],
};

export const LANES_WITH_PADS = Object.keys(PADS) as LaneShape[];

export function padsOf(lane: LaneShape): readonly [number, number][] {
  const p = PADS[lane];
  if (!p) throw new Error(`no pads stored for lane '${lane}' (support benchmarks run on ${LANES_WITH_PADS.join(', ')})`);
  return p;
}

/** One tower of a generated defence: on pad `pad`, possibly muted. */
export interface Placement {
  tower: DefenceTower;
  pad: number;
  mute?: string[];
}

/** Lower-case letters, digits and '-' (a scenario id). */
export const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'x';

/** The scenario of a defence against a composition: formation mode, the gate held (stop.defeat false) so every run
 *  lasts until its enemies are gone or the time is up, while the gate lost is still counted. */
export function defenceScenario(id: string, description: string, placements: readonly Placement[], compositionId: CompositionRef, lane: LaneShape, time: number): BalanceScenario {
  const comp = composition(compositionId);
  const pads = padsOf(lane);
  const towers: TowerSpec[] = placements.map((p) => {
    if (p.pad < 0 || p.pad >= pads.length) throw new Error(`pad ${p.pad} does not exist on lane '${lane}' (${pads.length} pads)`);
    return { build: p.tower.build, level: p.tower.level, at: [pads[p.pad][0], pads[p.pad][1]], ...(p.mute && p.mute.length ? { mute: [...p.mute] } : {}) };
  });
  const used = new Set(placements.map((p) => p.pad));
  if (used.size !== placements.length) throw new Error(`two towers on one pad in ${id}`);
  return {
    id: slug(id),
    description,
    mode: 'formation',
    tags: ['support'],
    board: { lane },
    wave: comp.wave,
    towers,
    enemies: comp.groups.map((g) => ({ ...g })),
    stop: { time, defeat: false, cleared: true },
  };
}
