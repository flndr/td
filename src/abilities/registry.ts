// The registry: all eight family modules, and buildHooks() which turns a tower's owned tiers into its hook
// table. Owner: architect / simulation core. Ability agents never edit this file: they only edit their family
// module, which is already registered here.
import type { TowerId } from '../types';
import { TIERS, type TierId } from '../data/abilities';
import {
  EMPTY_HOOKS, HOOK_NAMES, type FamilyModule, type SimTower, type TierImpl, type TowerHooks,
} from './api';
import { shooter } from './shooter';
import { bombard } from './bombard';
import { snare } from './snare';
import { treasury } from './treasury';
import { marksman } from './marksman';
import { rally } from './rally';
import { plague } from './plague';
import { storm } from './storm';

export const FAMILY_MODULES: Readonly<Record<TowerId, FamilyModule>> = {
  shooter, bombard, snare, treasury, marksman, rally, plague, storm,
};

const IMPL = new Map<TierId, TierImpl>();
for (const m of Object.values(FAMILY_MODULES)) for (const p of m.paths) for (const t of p) IMPL.set(t.id, t);
if (IMPL.size !== Object.keys(TIERS).length) throw new Error(`registry: ${IMPL.size} tiers registered, expected ${Object.keys(TIERS).length}`);

export function tierImpl(id: TierId): TierImpl {
  const t = IMPL.get(id);
  if (!t) throw new Error('unknown tier ' + id);
  return t;
}

/** Tier ids a tower owns, in path order (A1..An, B1.., C1..). Allocates: not for hot loops. */
export function ownedTiers(type: TowerId, paths: readonly [number, number, number]): TierId[] {
  const m = FAMILY_MODULES[type];
  const out: TierId[] = [];
  for (let p = 0; p < 3; p++) for (let k = 0; k < paths[p] && k < m.paths[p].length; k++) out.push(m.paths[p][k].id);
  return out;
}

/** Whether a tower owns a tier (cheap; fine in hot code). */
export function hasTier(t: { type: TowerId; paths: readonly [number, number, number] }, id: TierId): boolean {
  const d = TIERS[id];
  return d.family === t.type && t.paths[d.path] >= d.tier;
}

/**
 * Builds the hook table for a tower from its family and paths. Call whenever t.paths changes (pick, change,
 * sell) and at build. Allocates the arrays (not hot); returns EMPTY_HOOKS for a tower with no tiers, so a
 * tower without abilities costs nothing at any call site.
 */
export function buildHooks(t: Pick<SimTower, 'type' | 'paths'>): TowerHooks {
  const m = FAMILY_MODULES[t.type];
  if (t.paths[0] + t.paths[1] + t.paths[2] === 0) return EMPTY_HOOKS as TowerHooks;
  const h: TowerHooks = { ...(EMPTY_HOOKS as TowerHooks) };
  const rec = h as unknown as Record<string, unknown[] | null>;
  for (let p = 0; p < 3; p++) {
    for (let k = 0; k < t.paths[p] && k < m.paths[p].length; k++) {
      const impl = m.paths[p][k];
      if (impl.listensDeaths) h.listensDeaths = true;
      const hooks = impl.hooks as Record<string, unknown>;
      for (const name of HOOK_NAMES) {
        const fn = hooks[name];
        if (!fn) continue;
        (rec[name] ??= []).push(fn);
      }
    }
  }
  h.fire = m.fire ?? null;
  return h;
}
