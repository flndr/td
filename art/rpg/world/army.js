// The enemy army of the tower RPG as it is BAKED: one entry per id of the enemy system (concept/docs/next/
// ENEMIES_BUILD.md, "Ids"), each naming the model that draws it. Read by bakeunits.js (in the bake page) and, for
// the ids and facings only, by bake.ts. Models live in units.js (the first army) and next/*.js (the design round's
// concept models, made bake-ready by their owners). A model from next/ is imported only when that id is baked.
//
// Entry: { name (player-facing), size (render window half-width in tiles), frames (walk frames per facing),
//          stride (tiles per walk cycle), facings (8; 16 only for juggernaut, carrier, broodmother), and either
//          build (phase => Group) or mod + fn (+ args): a module under art/rpg/world/ and its export }.
// Budget (ENEMIES_BUILD.md, "Art memory"): 8 facings for every unit and offspring, 16 only for juggernaut,
// carrier and broodmother; bosses 8 facings, about 35 MB decoded each at most.
import { trooper, drone, hoverBike, walker, harvester } from './units.js';

export const ARCHETYPES = ['grunt', 'swarm', 'runner', 'juggernaut', 'bulwark', 'sentinel', 'revenant', 'phantom', 'splitter', 'carrier', 'broodmother', 'medic', 'guardian'];
export const OFFSPRING = ['splitling', 'drone', 'hatchling', 'spark'];
export const BOSSES = ['harvester', 'leviathan', 'aegis', 'hive', 'overlord', 'colossus'];
/** Today's kinds of the fight -> the new ids (kept as aliases in src/rpg/art/world.ts until fight and view moved). */
export const ALIAS = { mite: 'grunt', swarmling: 'swarm', brute: 'bulwark', shield: 'sentinel', healer: 'medic', boss: 'harvester' };
/** Old kinds whose art is not an id any more: `champion` is a tier now; its Walker atlas stays for the old renderer. */
export const LEGACY = ['champion'];

const HE = './next/heavy-energy.js';
export const ARMY = {
  // standard
  grunt: { name: 'Grunt', build: trooper, frames: 4, stride: 0.42, size: 0.27, facings: 8 },
  swarm: { name: 'Swarm', build: drone, frames: 4, stride: 0.36, size: 0.2, facings: 8 },
  runner: { name: 'Runner', build: hoverBike, frames: 1, stride: 1, size: 0.3, facings: 8 },
  // heavy
  juggernaut: { name: 'Juggernaut', mod: HE, fn: 'juggernaut', frames: 4, stride: 0.5, size: 0.46, facings: 16 },
  bulwark: { name: 'Bulwark', mod: HE, fn: 'bulwarkNext', frames: 4, stride: 0.44, size: 0.36, facings: 8 },
  // energy
  sentinel: { name: 'Sentinel', mod: HE, fn: 'sentinel', args: [{ pane: 'blue' }], frames: 4, stride: 0.4, size: 0.3, facings: 8 },
  revenant: { name: 'Revenant', mod: HE, fn: 'revenant', frames: 4, stride: 0.42, size: 0.3, facings: 8 },
  phantom: { name: 'Phantom', mod: HE, fn: 'phantom', frames: 4, stride: 0.6, size: 0.3, facings: 8 },
  // spawners, supports and offspring: ART-B's registry ART_B (baked by its own bakeB, see bake.ts BAKER)
  ...Object.fromEntries(['splitter', 'splitling', 'carrier', 'drone', 'broodmother', 'hatchling', 'guardian', 'spark', 'brood-egg']
    .map((id) => [id, { mod: './next/spawner-support.js', reg: 'ART_B', key: id }])),
  // the Drone touched the bottom of its window in bakeB at size 0.13: baked with bakeKind (bake.ts --plain) at 0.17
  drone: { mod: './next/spawner-support.js', reg: 'ART_B', key: 'drone', over: { size: 0.17 } },
  // support
  medic: { name: 'Medic', mod: HE, fn: 'medicNext', frames: 4, stride: 0.42, size: 0.27, facings: 8 },
  // the old champion kind (a tier now): the Walker, kept for the renderer until it draws tiers
  champion: { name: 'Walker', build: walker, frames: 4, stride: 0.7, size: 0.55, facings: 16, legacy: true },
  // bosses
  harvester: { name: 'Harvester', build: harvester, frames: 4, stride: 1.1, size: 0.95, facings: 8, boss: true, ss: 2 },
};

/** Resolve an id (or an old kind name) to its entry with a build function (imports next/ models on demand). */
export async function spec(id) {
  const key = ALIAS[id] ?? id;
  const e = ARMY[key];
  if (!e) throw new Error(`no model for "${id}": ids with models: ${Object.keys(ARMY).join(' ')}`);
  if (e.build) return { id: key, ...e };
  const m = await import(new URL(e.mod, import.meta.url).href);
  if (e.reg) { const r = m[e.reg]?.[e.key]; if (!r) throw new Error(`${e.mod} ${e.reg} has no ${e.key}`); return { id: key, ...r, ...(e.over ?? {}) }; }
  const f = m[e.fn];
  if (typeof f !== 'function') throw new Error(`${e.mod} has no export ${e.fn}`);
  const args = e.args ?? [];
  return { id: key, ...e, build: (phase) => f(phase, ...args) };
}
