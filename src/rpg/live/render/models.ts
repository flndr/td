// Tower models for the renderer: the same assembly as art/rpg/tower.js assemble(), with the model modules
// imported by name so that Vite can bundle them (tower.js imports them by a computed path with a cache-busting
// query, which works in the bake page and in Vite's development server but not in a built bundle).
// Part of the renderer chunk only.
import { THREE, makeBase, PIVOT, project, yawForFacing } from './artlib';
import { pointPair } from './packing';
import type { LiveCombo, Offset } from './types';

interface HeadBuild { head: THREE.Group; muzzles: THREE.Object3D[]; hp: unknown }
interface WeaponModule { SCALE?: number; HEADS: Record<string, { name: string; build(): HeadBuild }> }
interface SecondaryModule { NAME: string; build(hp: unknown): THREE.Group }

// Every model module of art/rpg/tower.js (WEAPON_MODULES, SECONDARY_MODULES), each its own small chunk. What the
// device may render is decided by LIVE_SCOPE (common.ts), not here.
const WEAPONS: Record<string, () => Promise<unknown>> = {
  // @ts-ignore: plain ES module of the tower art, no declarations
  gunner: () => import('../../../../art/rpg/weapons/gunner.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  beam: () => import('../../../../art/rpg/weapons/beam.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  cannon: () => import('../../../../art/rpg/weapons/cannon.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  arc: () => import('../../../../art/rpg/weapons/arc.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  missile: () => import('../../../../art/rpg/weapons/missile.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  railgun: () => import('../../../../art/rpg/weapons/railgun.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  plasma: () => import('../../../../art/rpg/weapons/plasma.js'),
};
const SECONDARIES: Record<string, () => Promise<unknown>> = {
  // @ts-ignore: plain ES module of the tower art, no declarations
  arc: () => import('../../../../art/rpg/secondary/arc.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  railgun: () => import('../../../../art/rpg/secondary/railgun.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  cannon: () => import('../../../../art/rpg/secondary/cannon.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  missile: () => import('../../../../art/rpg/secondary/missile.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  gunner: () => import('../../../../art/rpg/secondary/gunner.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  beam: () => import('../../../../art/rpg/secondary/beam.js'),
  // @ts-ignore: plain ES module of the tower art, no declarations
  plasma: () => import('../../../../art/rpg/secondary/plasma.js'),
};

/** Fetches the model modules a combination needs (waiting on the network or the cache, not main-thread work). */
export async function preloadModules(c: LiveCombo): Promise<void> {
  const lw = WEAPONS[c.weapon];
  if (!lw) throw new Error(`no model module for weapon ${c.weapon}`);
  await lw();
  const sec = c.secondary && c.secondary !== c.weapon ? c.secondary : null;
  if (sec) { const ls = SECONDARIES[sec]; if (!ls) throw new Error(`no model module for second weapon ${sec}`); await ls(); }
}

/** One assembled tower. turn: the group at the pivot whose rotation.y aims head and hardware. */
export interface Tower {
  combo: LiveCombo;
  root: THREE.Group;
  base: THREE.Group;
  turn: THREE.Group;
  head: THREE.Group;
  hw: THREE.Group | null;
  muzzles: THREE.Object3D[];
}

export async function assembleTower(c: LiveCombo): Promise<Tower> {
  const lw = WEAPONS[c.weapon];
  if (!lw) throw new Error(`no model module for weapon ${c.weapon}`);
  const W = (await lw()) as WeaponModule;
  const H = W.HEADS[c.spec];
  if (!H) throw new Error(`no head ${c.weapon}/${c.spec}`);
  const h = H.build();
  const turn = new THREE.Group();
  turn.add(h.head);
  let hw: THREE.Group | null = null;
  const sec = c.secondary && c.secondary !== c.weapon ? c.secondary : null;
  if (sec) {
    const ls = SECONDARIES[sec];
    if (!ls) throw new Error(`no model module for second weapon ${sec}`);
    hw = ((await ls()) as SecondaryModule).build(h.hp);
    turn.add(hw);
  }
  turn.position.set(PIVOT[0], PIVOT[1], PIVOT[2]);
  for (const ch of [...turn.children]) ch.scale.setScalar(W.SCALE ?? 1);
  const base = makeBase();
  const root = new THREE.Group();
  root.add(base, turn);
  return { combo: c, root, base, turn, head: h.head, hw, muzzles: h.muzzles };
}

/** Frees the geometries of a tower (materials are the kit's shared cache and stay). */
export function disposeTower(t: Tower): void {
  t.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) m.geometry.dispose(); });
  t.root.removeFromParent();
}

/**
 * Screen window (tiles around the anchor) holding every mesh of root at every one of `facings` facings of turn
 * (or as it stands when turn is null), with the room the ground shadow needs: art/rpg/board.js windowFor(), at
 * any pixels a tile. The size is rounded up to a multiple of `step` px so few render-target sizes occur (the
 * kit keeps one set of render targets per size).
 */
export function windowFor(root: THREE.Object3D, turn: THREE.Object3D | null, ppt: number, facings = 16, margin = 0.08, step = 8): { x0: number; z0: number; w: number; h: number } {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const v = new THREE.Vector3();
  const n = turn ? facings : 1;
  const yaw0 = turn ? turn.rotation.y : 0;
  for (let i = 0; i < n; i++) {
    if (turn) turn.rotation.y = yawForFacing(i, facings);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.visible === false) return;
      const p = m.geometry.attributes.position;
      const st = Math.max(1, Math.floor(p.count / 400));
      for (let k = 0; k < p.count; k += st) {
        v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld);
        const q = project(v.x, v.y, v.z), g = project(v.x, 0, v.z);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x, g.x + 0.72 * v.y + 0.04);
        y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y, g.y + 0.55 * v.y + 0.04);
      }
    });
  }
  if (turn) { turn.rotation.y = yaw0; root.updateMatrixWorld(true); }
  const wx0 = Math.floor((x0 - margin) * ppt) / ppt, wy0 = Math.floor((y0 - margin) * ppt) / ppt;
  const W = Math.ceil(Math.ceil((x1 + margin) * ppt - wx0 * ppt - 1e-6) / step) * step;
  const H = Math.ceil(Math.ceil((y1 + margin) * ppt - wy0 * ppt - 1e-6) / step) * step;
  return { x0: wx0, z0: wy0, w: W / ppt, h: H / ppt };
}

/** Muzzle and ground points of the tower as it stands, px at ppt from the anchor. */
export function muzzlePoints(t: Tower, ppt: number): { muzzles: Offset[]; grounds: Offset[] } {
  t.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const muzzles: Offset[] = [], grounds: Offset[] = [];
  for (const m of t.muzzles) {
    m.getWorldPosition(v);
    const [p, q] = pointPair(v.x, v.y, v.z, ppt);
    muzzles.push(p); grounds.push(q);
  }
  return { muzzles, grounds };
}
