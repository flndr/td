// Helpers for family modules. Owner: architect / simulation core.
import type { TowerId } from '../types';
import { FAMILY_ABILITIES, TIERS, type TierId } from '../data/abilities';
import type { FamilyHooks, FamilyModule, TierHooks, TierImpl } from './api';

/** One tier's implementation. `id` must be a tier of the family being defined (checked by defineFamily). */
export function tier(id: TierId, hooks: TierHooks, opts: { listensDeaths?: boolean } = {}): TierImpl {
  return { id, hooks, listensDeaths: opts.listensDeaths };
}

/** Declares a family module: its three paths (A, B, C) in tier order, plus optional family-level hooks.
 *  Throws at load time if the tiers do not match src/data/abilities.ts exactly. */
export function defineFamily(
  family: TowerId,
  paths: { A: TierImpl[]; B: TierImpl[]; C: TierImpl[] },
  fam: FamilyHooks = {},
): FamilyModule {
  const def = FAMILY_ABILITIES[family];
  const list = [paths.A, paths.B, paths.C] as const;
  list.forEach((p, pi) => {
    const want = def.paths[pi].tiers;
    if (p.length !== want.length) throw new Error(`${family} path ${'ABC'[pi]}: ${p.length} tiers, expected ${want.length}`);
    p.forEach((t, k) => {
      if (t.id !== want[k]) throw new Error(`${family} path ${'ABC'[pi]} tier ${k + 1}: got ${t.id}, expected ${want[k]}`);
      if (TIERS[t.id].family !== family) throw new Error(`${t.id} is not a ${family} tier`);
    });
  });
  return { family, paths: list, ...fam };
}

/** Number of a tier (from the generated data) as a number; throws if missing, so typos fail at load time. */
export function num(id: TierId, key: string): number {
  const v = TIERS[id].numbers[key];
  if (typeof v !== 'number') throw new Error(`${id}: numbers.${key} is not a number`);
  return v;
}
