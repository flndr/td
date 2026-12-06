// The mechanic registry: how an implementer declares a mechanic, its per-enemy tags and its shot flags, and the
// coverage report (which mechanic ids of the data are implemented, which stats no code reads).
// Owner: the combat architect. Implementers use defineMechanic, defineTag, shotFlag and units; nothing else.
import { RANGE_UNITS_PER_TILE, type StatId } from '../contract';
import { PAIRS, WEAPONS } from '../data';
import type { Coverage, MechanicImpl, ShotFlag, Tag, TagDef } from './contract';

/** Sheet distance (range units) to tiles. */
export function units(rangeUnits: number): number { return rangeUnits / RANGE_UNITS_PER_TILE; }

/** Declares one mechanic. Returns it unchanged (the type check is the point); put it in your folder's MECHANICS. */
export function defineMechanic<S = undefined>(impl: MechanicImpl<S>): MechanicImpl<S> { return impl; }

/* ---------- tags ---------- */

const tagDefs: TagDef[] = [];
const tagById = new Map<string, Tag>();

/** Declares a per-enemy tag (module level, once). The same id twice gives the same handle if the definitions
 *  agree, and throws if they do not: shared tags (Arc charge, Lock) should be imported from the owning weapon's
 *  folder (mechanics/<weapon>/tags.ts) rather than declared twice. */
export function defineTag(def: TagDef): Tag {
  const had = tagById.get(def.id);
  if (had) {
    const old = tagDefs[had.key];
    if (old.perTower !== def.perTower || old.max !== def.max || (old.role ?? 'none') !== (def.role ?? 'none') || old.view !== def.view || (old.keep ?? 4) !== (def.keep ?? 4)) {
      throw new Error(`rpg fight: tag '${def.id}' declared twice with different definitions`);
    }
    return had;
  }
  const tag: Tag = { id: def.id, key: tagDefs.length };
  tagDefs.push({ ...def });
  tagById.set(def.id, tag);
  return tag;
}
/** The definition behind a handle (the core reads it). */
export function tagDef(tag: Tag): TagDef { return tagDefs[tag.key]; }
export function tagDefByKey(key: number): TagDef { return tagDefs[key]; }

/* ---------- shot flags ---------- */

const flags = new Map<string, ShotFlag>();

/** Declares a special-round flag (module level). The same name gives the same flag. At most 64 in the game. */
export function shotFlag(id: string): ShotFlag {
  const had = flags.get(id);
  if (had) return had;
  const n = flags.size;
  if (n >= 64) throw new Error(`rpg fight: more than 64 shot flags (at '${id}')`);
  const f: ShotFlag = { id, bit: 1 << (n & 31), word: n < 32 ? 0 : 1 };
  flags.set(id, f);
  return f;
}

/* ---------- the registry ---------- */

export interface Registry {
  byId: ReadonlyMap<string, MechanicImpl<any>>;
}

export function buildRegistry(list: readonly MechanicImpl<any>[]): Registry {
  const byId = new Map<string, MechanicImpl<any>>();
  for (const m of list) {
    if (byId.has(m.id)) throw new Error(`rpg fight: mechanic '${m.id}' implemented twice`);
    byId.set(m.id, m);
  }
  return { byId };
}

/* ---------- coverage ---------- */

/** Stats the core itself reads from every sheet (fight.ts). */
export const CORE_READS: readonly StatId[] = ['damage', 'rate', 'range', 'crit', 'critMult', 'missile.speed'];

/** Every mechanic id in the data with its owner ('p:gunner', 's:arc', 'gunner+arc'), in data order. */
export function dataMechanics(): { id: string; owner: string }[] {
  const out: { id: string; owner: string }[] = [];
  const seen = new Set<string>();
  const add = (id: string, owner: string) => { if (!seen.has(id)) { seen.add(id); out.push({ id, owner }); } };
  for (const w of Object.values(WEAPONS)) {
    for (const m of w.mechanics) add(m.id, `p:${w.id}`);
    for (const m of w.secondary.mechanics) add(m.id, `s:${w.id}`);
  }
  for (const p of Object.values(PAIRS)) if (p) for (const m of p.mechanics) add(m.id, p.id);
  return out;
}

/** Every stat id declared in the data. */
export function dataStats(): string[] {
  const out = new Set<string>();
  for (const w of Object.values(WEAPONS)) {
    for (const id of Object.keys(w.base)) out.add(id);
    for (const s of w.stats) out.add(s.id);
    for (const s of w.secondary.stats) out.add(s.id);
  }
  for (const p of Object.values(PAIRS)) if (p) for (const s of p.stats) out.add(s.id);
  return [...out];
}

/** Which mechanic ids of the data `impls` implements, and which stat ids no code reads. `sources` are the texts
 *  of the mechanic files (a tool or test reads them from src/rpg/sim/mechanics/**): a stat counts as read when
 *  its id appears there as a quoted literal ('arc.jumps'). Write stat ids whole, never built from pieces. */
export function coverage(impls: readonly MechanicImpl<any>[], sources: readonly string[] = []): Coverage {
  const have = new Set(impls.map((m) => m.id));
  const data = dataMechanics();
  const known = new Set(data.map((m) => m.id));
  const mechanics = data.map((m) => ({ ...m, implemented: have.has(m.id) }));
  const read = new Set<string>(CORE_READS);
  const text = sources.join('\n');
  for (const id of dataStats()) {
    if (read.has(id)) continue;
    const esc = id.replace(/[.+]/g, (c) => '\\' + c);
    if (new RegExp(`['"\`]${esc}['"\`]`).test(text)) read.add(id);
  }
  return {
    mechanics,
    implemented: mechanics.filter((m) => m.implemented).length,
    total: mechanics.length,
    unknown: [...have].filter((id) => !known.has(id) && !id.startsWith('example.')),
    unreadStats: dataStats().filter((id) => !read.has(id)),
  };
}
