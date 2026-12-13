// The towers' 3D models for the stage (part of the stage chunk only: it pulls in three.js and art/rpg/).
// A tower is the shared base (art/rpg/base.js) and a turning part: the head of the weapon module's HEADS[spec] and
// a second weapon's build(hp) at the pivot, scaled by the module's SCALE (as art/rpg/tower.js assemble()). Many
// small meshes are merged into one per material, made once per combination and shared by every tower of it.
import * as THREE from 'three';
// @ts-ignore: plain ES module of the tower art, no declarations
import { base as makeBase, PIVOT as PIVOT_JS } from '../../../art/rpg/base.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Gunner from '../../../art/rpg/weapons/gunner.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Cannon from '../../../art/rpg/weapons/cannon.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Missile from '../../../art/rpg/weapons/missile.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Railgun from '../../../art/rpg/weapons/railgun.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Arc from '../../../art/rpg/weapons/arc.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Beam from '../../../art/rpg/weapons/beam.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Plasma from '../../../art/rpg/weapons/plasma.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecGunner from '../../../art/rpg/secondary/gunner.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecCannon from '../../../art/rpg/secondary/cannon.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecMissile from '../../../art/rpg/secondary/missile.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecRailgun from '../../../art/rpg/secondary/railgun.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecArc from '../../../art/rpg/secondary/arc.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecBeam from '../../../art/rpg/secondary/beam.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecPlasma from '../../../art/rpg/secondary/plasma.js';
import type { TowerKind } from './index';
import { kindKey } from './index';
import { rowGlows, rowOf, towerMaterial } from './palette';

interface HeadBuild { head: THREE.Group; muzzles: THREE.Object3D[]; hp: unknown }
interface WeaponModule { SCALE?: number; HEADS: Record<string, { name: string; build(): HeadBuild }> }
interface SecondaryModule { NAME: string; build(hp: unknown): THREE.Group }
export const WEAPONS = { gunner: Gunner, cannon: Cannon, missile: Missile, railgun: Railgun, arc: Arc, beam: Beam, plasma: Plasma } as unknown as Record<string, WeaponModule>;
export const SECONDS = { gunner: SecGunner, cannon: SecCannon, missile: SecMissile, railgun: SecRailgun, arc: SecArc, beam: SecBeam, plasma: SecPlasma } as unknown as Record<string, SecondaryModule>;
/** The head's pivot on the base (tiles). */
export const PIVOT = PIVOT_JS as [number, number, number];

/** The layer of the shadow's own meshes: drawn by the sun's shadow camera only (the light rig sets its
 *  layers to 0 and this one), never by a scene's camera. */
export const SHADOW_LAYER = 2;
/** Parts smaller than this (tiles, their largest side) cast no shadow. */
export const MIN_CASTER = 0.03;
/** Parts smaller than this (tiles, their largest side) are left out at the far detail, unless they glow. */
export const FAR_SMALL = 0.04;
/** Parts with more triangles than this cast the shadow of their box at the shadow detail 'boxes'. */
const BOX_OVER = 12;
const casterMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

/** Parts smaller than this are left out at the least detail too, unless they glow. */
export const LEAST_SMALL = 0.08;
export type TowerDetail = 'full' | 'far' | 'least';
/** A drawn geometry's vertex counts per detail: the parts are ordered glowing first, then by size, so each
 *  detail is the start of the geometry. */
export interface Detail { full: number; far: number; least: number }
/** The shadow geometry's two forms: every casting part as it is, or the larger ones by their boxes. */
export interface CasterForms { full: THREE.BufferAttribute; boxes: THREE.BufferAttribute }

let detail: TowerDetail = 'full', shadowForm: 'full' | 'boxes' = 'boxes';
const drawn = new Set<THREE.BufferGeometry>(), casters = new Set<THREE.BufferGeometry>();
/** How much of every tower is drawn: 'full' (near, the seat), 'far' (the overview: parts under FAR_SMALL that do
 *  not glow left out) or 'least' (under LEAST_SMALL left out). For every tower at once (the geometry is shared);
 *  costs nothing to switch. */
export function setTowerDetail(d: TowerDetail): void {
  detail = d;
  for (const g of drawn) { const c = (g.userData.detail as Detail)[d]; g.setDrawRange(0, c); }
}
export function towerDetail(): TowerDetail { return detail; }
/** The towers' shadow: 'boxes' (default: larger parts by their boxes, a tenth of the triangles) or 'full'. */
export function setShadowDetail(d: 'full' | 'boxes'): void {
  shadowForm = d;
  for (const g of casters) { const f = g.userData.forms as CasterForms; g.setAttribute('position', f[d]); g.setDrawRange(0, f[d].count); g.computeBoundingSphere(); }
}
export function shadowDetail(): 'full' | 'boxes' { return shadowForm; }

const BOX_TRIS = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];

/** The parts of a group as one drawn mesh with the towers' one material (palette.ts), each vertex carrying its
 *  material's row, written straight into one array (no copies of each small geometry). Parts that glow or are
 *  larger come first, so each lower detail is a shorter draw range. A mirrored part (negative scale)
 *  has its triangles turned round. Also the shadow's own geometry and the corners of every part's box. */
function merged(group: THREE.Object3D): { meshes: THREE.Mesh[]; corners: Float32Array; caster: THREE.Mesh | null } {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  interface Part { geo: THREE.BufferGeometry; mx: THREE.Matrix4; nm: THREE.Matrix3; flip: boolean; count: number; size: number; row: number; cast: boolean; box: THREE.Box3 }
  const parts: Part[] = [];
  const corners: number[] = [], corner = new THREE.Vector3(), span = new THREE.Box3(), sz = new THREE.Vector3();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry || Array.isArray(m.material) || m.visible === false) return;
    let geo = m.geometry;
    if (!geo.attributes.position) return;
    if (!geo.attributes.normal) { geo = geo.clone(); geo.computeVertexNormals(); }
    const mx = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const count = geo.index ? geo.index.count : geo.attributes.position.count;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    span.makeEmpty();
    for (let c = 0; c < 8; c++) {
      corner.set(c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z).applyMatrix4(mx);
      corners.push(corner.x, corner.y, corner.z);
      span.expandByPoint(corner);
    }
    span.getSize(sz);
    const size = Math.max(sz.x, sz.y, sz.z);
    const row = rowOf(m.material as THREE.Material);
    parts.push({ geo, mx, nm: new THREE.Matrix3().getNormalMatrix(mx), flip: mx.determinant() < 0, count: count - (count % 3), size, row, cast: !m.userData.noShadow, box: bb });
  });
  const rank = (p: Part): number => (rowGlows(p.row) ? Infinity : p.size);
  parts.sort((a, b) => rank(b) - rank(a));
  let verts = 0, far = 0, least = 0;
  for (const p of parts) { verts += p.count; if (rank(p) >= FAR_SMALL) far += p.count; if (rank(p) >= LEAST_SMALL) least += p.count; }
  const P = new Float32Array(verts * 3), N = new Float32Array(verts * 3), M = new Float32Array(verts);
  let w = 0;
  for (const part of parts) {
    const pos = part.geo.attributes.position as THREE.BufferAttribute, nor = part.geo.attributes.normal as THREE.BufferAttribute;
    const idx = part.geo.index ? part.geo.index.array : null;
    const e = part.mx.elements, n = part.nm.elements;
    for (let k = 0; k < part.count; k++) {
      const kk = part.flip ? k - (k % 3) + [0, 2, 1][k % 3] : k;
      const i = idx ? idx[kk] : kk;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      P[w * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      P[w * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      P[w * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = nor.getX(i), bb = nor.getY(i), c = nor.getZ(i);
      let nx = n[0] * a + n[3] * bb + n[6] * c, ny = n[1] * a + n[4] * bb + n[7] * c, nz = n[2] * a + n[5] * bb + n[8] * c;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      N[w * 3] = nx; N[w * 3 + 1] = ny; N[w * 3 + 2] = nz;
      M[w] = part.row;
      w++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('mati', new THREE.BufferAttribute(M, 1));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  const counts: Detail = { full: verts, far, least };
  geo.userData.detail = counts;
  geo.setDrawRange(0, counts[detail]);
  drawn.add(geo);
  const mesh = new THREE.Mesh(geo, towerMaterial);
  mesh.castShadow = false; mesh.receiveShadow = true;

  // the shadow's own geometry (positions only), both forms; parts under MIN_CASTER cast nothing
  let nf = 0, nb = 0;
  for (const p of parts) if (p.cast && p.size >= MIN_CASTER) { nf += p.count; nb += p.count / 3 > BOX_OVER ? 36 : p.count; }
  let caster: THREE.Mesh | null = null;
  if (nf) {
    const F = new Float32Array(nf * 3), B = new Float32Array(nb * 3);
    let wf = 0, wb = 0;
    const c8 = new Float32Array(24);
    for (const part of parts) {
      if (!part.cast || part.size < MIN_CASTER) continue;
      const pos = part.geo.attributes.position as THREE.BufferAttribute, idx = part.geo.index ? part.geo.index.array : null, e = part.mx.elements;
      const put = (out: Float32Array, at: number, x: number, y: number, z: number): void => {
        out[at] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[at + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[at + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      };
      for (let k = 0; k < part.count; k++) { const i = idx ? idx[k] : k; put(F, wf, pos.getX(i), pos.getY(i), pos.getZ(i)); wf += 3; }
      if (part.count / 3 > BOX_OVER) {
        const bb = part.box;
        for (let c = 0; c < 8; c++) put(c8, c * 3, c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z);
        for (const t of BOX_TRIS) { B[wb++] = c8[t * 3]; B[wb++] = c8[t * 3 + 1]; B[wb++] = c8[t * 3 + 2]; }
      } else {
        for (let k = 0; k < part.count; k++) { const i = idx ? idx[k] : k; put(B, wb, pos.getX(i), pos.getY(i), pos.getZ(i)); wb += 3; }
      }
    }
    const forms: CasterForms = { full: new THREE.BufferAttribute(F, 3), boxes: new THREE.BufferAttribute(B, 3) };
    const cg = new THREE.BufferGeometry();
    cg.userData.forms = forms;
    cg.setAttribute('position', forms[shadowForm]);
    cg.computeBoundingSphere();
    casters.add(cg);
    caster = new THREE.Mesh(cg, casterMaterial);
    caster.castShadow = true; caster.receiveShadow = false;
    caster.layers.set(SHADOW_LAYER);
  }
  return { meshes: [mesh], corners: new Float32Array(corners), caster };
}

/** Points that hold the extremes of a set of points (the corners of every part's box) in every direction (the support points along 114 directions):
 *  the box at any yaw and the top are taken from these. */
function supportPoints(arr: Float32Array): Float32Array {
  // 16 azimuths at 6 heights and straight up and down: a box at any yaw is off by under 2 % of the reach
  const D: number[] = [];
  for (const el of [-62, -38, -14, 14, 38, 62]) for (let i = 0; i < 16; i++) {
    const e = (el * Math.PI) / 180, a = (i * Math.PI) / 8 + (el > 0 ? Math.PI / 16 : 0);
    D.push(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
  }
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; D.push(Math.cos(a), 0, Math.sin(a)); }
  D.push(0, 1, 0, 0, -1, 0);
  const dirs = new Float64Array(D), N = dirs.length / 3;
  const best = new Float64Array(N).fill(-Infinity), at = new Float32Array(N * 3);
  {
    for (let k = 0; k < arr.length; k += 3) {
      const x = arr[k], y = arr[k + 1], z = arr[k + 2];
      for (let i = 0, j = 0; i < N; i++, j += 3) {
        const s = x * dirs[j] + y * dirs[j + 1] + z * dirs[j + 2];
        if (s > best[i]) { best[i] = s; at[j] = x; at[j + 1] = y; at[j + 2] = z; }
      }
    }
  }
  const seen = new Set<string>(), pts: number[] = [];
  for (let i = 0; i < N; i++) {
    if (best[i] === -Infinity) continue;
    const key = `${at[i * 3]},${at[i * 3 + 1]},${at[i * 3 + 2]}`;
    if (seen.has(key)) continue;
    seen.add(key); pts.push(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
  }
  return new Float32Array(pts);
}

/** One combination, built once. */
export interface Model {
  key: string;
  /** Base meshes (tower space: origin = tile centre on the ground). Each part list ends with its shadow's own
   *  mesh (on SHADOW_LAYER) when it casts one. */
  base: THREE.Mesh[];
  /** Turning meshes (turn space: origin = the pivot, nose +Z, SCALE applied). */
  turn: THREE.Mesh[];
  /** Muzzles in turn space, [x, y, z] per barrel. */
  muzzles: Float32Array;
  /** Support points: base in tower space, turn in turn space. */
  baseHull: Float32Array;
  turnHull: Float32Array;
  /** Radius around the pivot that holds the whole tower at any yaw (tiles, growth 1). */
  radius: number;
  /** Milliseconds it took to build. */
  ms: number;
  /** Triangles drawn by a camera, and by the sun's shadow pass (the caster meshes, on SHADOW_LAYER). */
  triangles: number;
  /** Triangles at the far detail, and of the shadow in its 'boxes' (shadowTriangles) and 'full' forms. */
  farTriangles: number;
  leastTriangles: number;
  shadowTriangles: number;
  shadowFull: number;
}

let baseShared: { meshes: THREE.Mesh[]; hull: Float32Array } | null = null;
function sharedBase(): { meshes: THREE.Mesh[]; hull: Float32Array } {
  if (!baseShared) {
    const m = merged(makeBase() as THREE.Group);
    baseShared = { meshes: m.caster ? [...m.meshes, m.caster] : m.meshes, hull: supportPoints(m.corners) };
  }
  return baseShared;
}

const models = new Map<string, Model>();
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** The model of a combination (built on first call; throws when the art has no such head). spec must be
 *  'plain' or a head of the weapon module (headSpec() of src/rpg/art.ts gives it). */
export function modelOf(k: TowerKind): Model {
  const key = kindKey(k);
  let m = models.get(key);
  if (m) return m;
  const t0 = now();
  const W = WEAPONS[k.weapon];
  if (!W) throw new Error(`no model for weapon ${k.weapon}`);
  const H = W.HEADS[k.spec || 'plain'] ?? W.HEADS.plain;
  if (!H) throw new Error(`no head ${k.weapon}/${k.spec}`);
  const h = H.build();
  const g = new THREE.Group();
  g.add(h.head);
  const sec = k.secondary && k.secondary !== k.weapon ? k.secondary : null;
  if (sec) {
    const S = SECONDS[sec];
    if (!S) throw new Error(`no model for second weapon ${sec}`);
    g.add(S.build(h.hp));
  }
  for (const ch of [...g.children]) ch.scale.setScalar(W.SCALE ?? 1);
  g.updateMatrixWorld(true);
  const muzzles = new Float32Array(h.muzzles.length * 3);
  const v = new THREE.Vector3();
  h.muzzles.forEach((o, i) => { o.getWorldPosition(v); muzzles[i * 3] = v.x; muzzles[i * 3 + 1] = v.y; muzzles[i * 3 + 2] = v.z; });
  const mg = merged(g), turn = mg.caster ? [...mg.meshes, mg.caster] : mg.meshes;
  // the art's own geometries are no longer needed (the merged copies hold everything)
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) me.geometry.dispose(); });
  const b = sharedBase();
  const turnHull = supportPoints(mg.corners);
  let radius = 0;
  for (let i = 0; i < turnHull.length; i += 3) radius = Math.max(radius, Math.hypot(turnHull[i], turnHull[i + 1], turnHull[i + 2]));
  for (let i = 0; i < b.hull.length; i += 3) radius = Math.max(radius, Math.hypot(b.hull[i], b.hull[i + 1] - PIVOT[1], b.hull[i + 2]));
  let triangles = 0;
  let shadowTriangles = 0;
  let farTriangles = 0, leastTriangles = 0, shadowFull = 0;
  for (const me of [...b.meshes, ...turn]) {
    if (me.layers.mask === 1 << SHADOW_LAYER) {
      const f = me.geometry.userData.forms as CasterForms;
      shadowTriangles += f.boxes.count / 3; shadowFull += f.full.count / 3;
    } else { const d = me.geometry.userData.detail as Detail; triangles += d.full / 3; farTriangles += d.far / 3; leastTriangles += d.least / 3; }
  }
  m = { key, base: b.meshes, turn, muzzles, baseHull: b.hull, turnHull, radius, ms: now() - t0, triangles, farTriangles, leastTriangles, shadowTriangles, shadowFull };
  models.set(key, m);
  return m;
}

/** The models built so far. */
export function builtModels(): IterableIterator<Model> { return models.values(); }

/** Every combination the art has: weapon x head x (no second weapon, each other second weapon). */
export function allKinds(): TowerKind[] {
  const out: TowerKind[] = [];
  for (const [weapon, W] of Object.entries(WEAPONS)) for (const spec of Object.keys(W.HEADS)) {
    out.push({ weapon: weapon as TowerKind['weapon'], spec, secondary: null });
    for (const sec of Object.keys(SECONDS)) if (sec !== weapon) out.push({ weapon: weapon as TowerKind['weapon'], spec, secondary: sec as TowerKind['weapon'] });
  }
  return out;
}

/** Frees every model's geometry (the one material stays: palette.ts). */
export function disposeModels(): void {
  for (const m of models.values()) for (const me of m.turn) { drawn.delete(me.geometry); casters.delete(me.geometry); me.geometry.dispose(); }
  models.clear();
  if (baseShared) { for (const me of baseShared.meshes) { drawn.delete(me.geometry); casters.delete(me.geometry); me.geometry.dispose(); } baseShared = null; }
}
