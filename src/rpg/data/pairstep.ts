// What a step of a pairing costs, and what it gives back.
//
// A tower has 40 points. A second weapon takes 15 of them (2 to fit it, 5 for its lane, 3 for a synergy, 5 for the
// synergy's bar): one and a half lanes that the tower does not get. Lanes multiply each other, so a tower that
// gave them up was left far behind in the middle of a run, whatever its pairing did (the lead's balance pass:
// single towers and whole boards, concept/docs/TOWER_RPG_BALANCE.md). So a step of a pairing's lane or of a
// synergy's bar is also a step for the tower: besides what it does for the pairing, it raises the tower's damage,
// multiplied with the lanes as one more lane would be. The weapon files write only the pairing's own effect;
// `paid` adds this part to the step's text and modifiers.
import type { RankDef } from '../contract';

/** Damage a step of a pairing's lane or of a synergy's bar adds, in percent. */
export const PAIR_STEP = 5;

/** The step function of a pairing's lane or bar with the tower's damage added. */
export const paid = (step: (r: number) => RankDef) => (r: number): RankDef => {
  const s = step(r);
  return {
    ...s,
    text: `${s.text}; damage +${PAIR_STEP * r}%`,
    mods: [...(s.mods ?? []), { stat: 'damage', op: 'mul', value: 1 + (PAIR_STEP * r) / 100 }],
  };
};
