// The registry: all eight family modules, and buildHooks() which turns a tower's owned tiers into its hook
// table. Owner: architect / simulation core. Ability agents never edit this file: they only edit their family
// module, which is already registered here.
import type { TowerId } from '../types';
import { TIERS, type TierId } from '../data/abilities';
import {
  EMPTY_HOOKS, HOOK_NAMES, SYN_FIRE, SYN_PAYOUT_WATCH, type FamilyModule, type SimTower, type SynergyImpl, type TierImpl, type TowerHooks,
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

// ---- synergies (mastery rework): the merge point ----
// Stage 3 fills src/abilities/synergies.ts and registers its list here; until then no synergy has an effect and
// an owned synergy node costs nothing at any call site.
const SYNERGY = new Map<string, SynergyImpl[]>();
/** Registers synergy effects (several impls may share a node id, one per module they change). Returns a
 *  function that takes exactly these registrations out again (tests). Hook tables already built are not
 *  rebuilt: register before machines buy the nodes, or rebuild (the game does on buy and refund). */
export function registerSynergies(list: readonly SynergyImpl[]): () => void {
  for (const s of list) {
    const cur = SYNERGY.get(s.id);
    if (cur) cur.push(s); else SYNERGY.set(s.id, [s]);
  }
  return () => {
    for (const s of list) {
      const cur = SYNERGY.get(s.id);
      if (!cur) continue;
      const i = cur.indexOf(s);
      if (i >= 0) cur.splice(i, 1);
      if (!cur.length) SYNERGY.delete(s.id);
    }
  };
}

/** The node ids that have at least one registered effect (the tree lists the others as "no effect yet"). */
export function synergyIds(): string[] { return [...SYNERGY.keys()]; }
/** The registered effects of one node (the game calls their `picked` on a purchase and `sold` on a refund). */
export function synergyImpls(id: string): readonly SynergyImpl[] { return SYNERGY.get(id) ?? NO_IMPLS; }
const NO_IMPLS: readonly SynergyImpl[] = [];

/**
 * Builds the hook table for a tower from its family and paths, then, for a machine's module, the hooks of the
 * machine's synergy nodes that name this module's mastery (SynergyImpl.on), in the order the nodes were bought.
 * Call whenever t.paths or the machine's synergy nodes change (pick, change, buy, refund) and at build.
 * Allocates the arrays (not hot); returns EMPTY_HOOKS for a tower with no tiers and no synergy effect, so a
 * tower without abilities costs nothing at any call site.
 */
export function buildHooks(t: Pick<SimTower, 'type' | 'paths' | 'host'>): TowerHooks {
  const m = FAMILY_MODULES[t.type];
  const nodes = SYNERGY.size > 0 && t.host ? t.host.nodes : null;
  let h: TowerHooks | null = null;
  const merge = (hooks: Record<string, unknown>, listens: boolean | undefined): void => {
    if (!h) h = { ...(EMPTY_HOOKS as TowerHooks) };
    if (listens) h.listensDeaths = true;
    const rec = h as unknown as Record<string, unknown[] | null>;
    for (const name of HOOK_NAMES) {
      const fn = hooks[name];
      if (!fn) continue;
      (rec[name] ??= []).push(fn);
    }
  };
  for (let p = 0; p < 3; p++) {
    for (let k = 0; k < t.paths[p] && k < m.paths[p].length; k++) {
      const impl = m.paths[p][k];
      merge(impl.hooks as Record<string, unknown>, impl.listensDeaths);
    }
  }
  const tiers = h !== null;
  if (nodes) {
    for (let i = 0; i < nodes.length; i++) {
      const list = SYNERGY.get(nodes[i]);
      if (!list) continue;
      for (const s of list) {
        if (s.on !== t.type) continue;
        merge(s.hooks as Record<string, unknown>, s.listensDeaths);
        if (s.flags) (h as unknown as TowerHooks).flags |= s.flags;
        if (s.hooks.payout && s.flags && s.flags & SYN_PAYOUT_WATCH) (h as unknown as TowerHooks).watchers++;
      }
    }
  }
  if (!h) return EMPTY_HOOKS as TowerHooks;
  // the family's own fire function replaces the core's only for a tower that owns a tier (as before), or
  // for a module whose synergy node reaches into the family's fire code (SYN_FIRE)
  (h as TowerHooks).fire = tiers || ((h as TowerHooks).flags & SYN_FIRE) !== 0 ? m.fire ?? null : null;
  return h;
}
