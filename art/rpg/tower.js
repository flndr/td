// Tower assembly: base + head (+ secondary hardware) for any weapon, spec and secondary.
// The registry below is the one place a new weapon or secondary is listed.
import * as R from './kit.js';
import { base, PIVOT } from './base.js';
const { K } = R;

/** Weapon id -> module path (exports HEADS: { plain, <path ids>... : { name, build() } }). */
export const WEAPON_MODULES = {
  gunner: './weapons/gunner.js',
  beam: './weapons/beam.js',
  cannon: './weapons/cannon.js',
  arc: './weapons/arc.js',
  missile: './weapons/missile.js',
  railgun: './weapons/railgun.js',
  plasma: './weapons/plasma.js',
};
/** Secondary id -> module path (exports NAME and build(hp)). */
export const SECONDARY_MODULES = {
  arc: './secondary/arc.js',
  railgun: './secondary/railgun.js',
  cannon: './secondary/cannon.js',
  missile: './secondary/missile.js',
  gunner: './secondary/gunner.js',
  beam: './secondary/beam.js',
  plasma: './secondary/plasma.js',
};

const cache = new Map();
async function load(path) {
  if (!cache.has(path)) cache.set(path, await import(path + '?' + Date.now()));
  return cache.get(path);
}
export async function weaponModule(w) { if (!WEAPON_MODULES[w]) throw new Error('no art module for weapon ' + w); return load(WEAPON_MODULES[w]); }
export async function secondaryModule(s) { if (!SECONDARY_MODULES[s]) throw new Error('no art module for secondary ' + s); return load(SECONDARY_MODULES[s]); }

/**
 * Build one tower. Returns { root, base, turn, head, hw, muzzles }: turn is the Group at the pivot whose
 * rotation.y aims everything above the collar (head and hardware); hw is null without a secondary.
 */
export async function assemble(weapon, spec = 'plain', secondary = null, o = {}) {
  const W = await weaponModule(weapon);
  const H = W.HEADS[spec];
  if (!H) throw new Error(`no head ${weapon}/${spec}`);
  const h = H.build();
  const turn = K.group(h.head);
  let hw = null;
  if (secondary) { const S = await secondaryModule(secondary); hw = S.build(h.hp); turn.add(hw); }
  turn.position.set(...PIVOT);
  // the head and its hardware are modelled at a comfortable size and scaled as one (W.SCALE)
  for (const c of [...turn.children]) c.scale.setScalar(W.SCALE ?? 1);
  const b = o.noBase ? K.group() : base();
  const root = K.group(b, turn);
  return { root, base: b, turn, head: h.head, hw, muzzles: h.muzzles, hp: h.hp };
}
