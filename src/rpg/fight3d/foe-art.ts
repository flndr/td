// The enemies' pose library for the 3D fight (concept/docs/next/WORLD3D_PLAN.md, section 3; WORLD3D_PHASE0.md,
// "What the others read: CROWD").
//
// A kind's model (art/rpg/world/...: dozens of small meshes in up to ten materials, all of them plain
// MeshStandardMaterial or MeshPhysicalMaterial with a procedural grime pattern and no texture) is built once per
// walk pose and COLLAPSED into one geometry for one material: every vertex carries its part's colour, emission
// (colour times intensity), roughness and metalness, read by a patched MeshStandardMaterial (foeMaterial()).
// The poses of a kind are built by the same code at another phase, so their parts come in the same order with the
// same vertex counts: they share ONE vertex layout, and the positions and normals of every pose go into a small
// float texture read in the vertex shader by vertex index. One instanced draw then shows a kind in every pose.
//
// Levels of detail: [0] the whole model; [1] and [2] made from pose 0 by meshoptimizer's edge collapse (the
// simplifier three ships) after welding each part on its own, so a collapse never joins two parts and the same
// triangle list holds for every pose (the parts move rigidly between poses); tiny parts are dropped first.
//
// Built on demand (FoeLibrary.need), one pose at a time (FoeLibrary.step(ms)), so a frame never waits long.
import * as THREE from 'three';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { ARMY, ALIAS, ARCHETYPES, OFFSPRING, BOSSES } from '../../../art/rpg/world/army.js';
// @ts-ignore: plain ES module of the enemy art, no declarations
import * as HE from '../../../art/rpg/world/next/heavy-energy.js';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { ART_B } from '../../../art/rpg/world/next/spawner-support.js';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { NEXT_BOSSES } from '../../../art/rpg/world/next/bosses.js';
// @ts-ignore: three ships no declarations for it
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

/* ------------------------------------------------------------------ the kinds */

/** One kind of enemy model: an id of art/rpg/world/army.js (archetype, offspring) or a boss id. */
export interface FoeSpec {
  id: string;
  name: string;
  /** Walk poses (4 for walkers, 1 or 2 for vehicles and small offspring). */
  frames: number;
  /** Tiles walked per walk cycle. */
  stride: number;
  /** The baked sprite window's half-width in tiles (a rough size). */
  size: number;
  boss: boolean;
  /** Builds the model at a walk phase in [0, 1): a Group, nose +Z, standing on y = 0, in tiles. */
  build(phase: number): THREE.Object3D;
}

type Builder = (phase: number) => THREE.Object3D;
interface ArmyEntry { name?: string; build?: Builder; mod?: string; fn?: string; args?: unknown[]; reg?: string; key?: string; over?: Record<string, number>; frames?: number; stride?: number; size?: number; boss?: boolean }
interface RegEntry { name: string; build: Builder; frames: number; stride: number; size: number }
const ARMY_T = ARMY as Record<string, ArmyEntry>;
const ALIAS_T = ALIAS as Record<string, string>;
const HE_T = HE as unknown as Record<string, (phase: number, ...a: unknown[]) => THREE.Object3D>;
const ART_B_T = ART_B as Record<string, RegEntry>;
const BOSS_T = NEXT_BOSSES as Record<string, RegEntry>;

/** Every id with a model, in the order the library builds them: archetypes, offspring, bosses. */
export const FOE_IDS: readonly string[] = [...(ARCHETYPES as string[]), ...(OFFSPRING as string[]), ...(BOSSES as string[])];

const specs = new Map<string, FoeSpec | null>();
/** The model of an id (or an old kind name: mite, swarmling, brute, shield, healer, boss, champion), null if none. */
export function foeSpec(id: string): FoeSpec | null {
  const key = ALIAS_T[id] ?? (id === 'champion' ? 'bulwark' : id);
  if (specs.has(key)) return specs.get(key)!;
  let s: FoeSpec | null = null;
  const e = ARMY_T[key];
  const isBoss = (BOSSES as string[]).includes(key);
  if (e && e.build) s = { id: key, name: e.name ?? key, frames: e.frames ?? 1, stride: e.stride ?? 1, size: e.size ?? 0.3, boss: isBoss, build: e.build };
  else if (e && e.reg === 'ART_B' && e.key && ART_B_T[e.key]) {
    const r = ART_B_T[e.key];
    s = { id: key, name: r.name, frames: r.frames, stride: r.stride, size: e.over?.size ?? r.size, boss: false, build: r.build };
  } else if (e && e.fn && typeof HE_T[e.fn] === 'function') {
    const f = HE_T[e.fn], args = e.args ?? [];
    s = { id: key, name: e.name ?? key, frames: e.frames ?? 1, stride: e.stride ?? 1, size: e.size ?? 0.3, boss: isBoss, build: (p) => f(p, ...args) };
  } else if (BOSS_T[key]) {
    const r = BOSS_T[key];
    s = { id: key, name: r.name, frames: r.frames, stride: r.stride, size: r.size, boss: true, build: r.build };
  }
  specs.set(key, s);
  return s;
}

/** The model id an enemy is drawn with: its arch, else its old kind's alias ('champion' is a Bulwark). */
export function artIdOf(e: { readonly arch?: string; readonly kind: string }): string {
  return e.arch ?? ALIAS_T[e.kind] ?? (e.kind === 'champion' ? 'bulwark' : e.kind);
}

/** The pose shown after `walk` tiles: floor(walk / stride * frames) mod frames, always in 0 .. frames - 1. */
export function poseOf(walk: number, stride: number, frames: number): number {
  if (frames <= 1 || !(stride > 0) || !Number.isFinite(walk)) return 0;
  const p = Math.floor((walk / stride) * frames) % frames;
  return p < 0 ? p + frames : p;
}

/* ------------------------------------------------------------------ the collapse */

/** What one material gives each vertex. */
interface Look { r: number; g: number; b: number; er: number; eg: number; eb: number; rough: number; metal: number; grime: number; dirt: THREE.Color; double: boolean }
const looks = new WeakMap<THREE.Material, Look>();
const DIRT = new THREE.Color(0x4e4232);

/** The values the art's procedural material holds in its shader closure (art/kit/materials.js inject()): read by
 *  calling its onBeforeCompile on a dummy shader. */
function grimeOf(m: THREE.Material): { grime: number; dirt: THREE.Color } {
  const sh = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '', defines: {} };
  try { (m.onBeforeCompile as unknown as (s: unknown, r: unknown) => void)(sh, null); } catch { /* not the art's material */ }
  const g = sh.uniforms.uGrime?.value, d = sh.uniforms.uDirt?.value;
  return { grime: typeof g === 'number' ? g : 0, dirt: d instanceof THREE.Color ? d : DIRT };
}

export function materialLook(m: THREE.Material): Look {
  let l = looks.get(m);
  if (l) return l;
  const s = m as THREE.MeshStandardMaterial & { clearcoat?: number };
  const c = s.color ?? new THREE.Color(1, 1, 1);
  const e = s.emissive ?? new THREE.Color(0, 0, 0), ei = s.emissiveIntensity ?? 1;
  const { grime, dirt } = grimeOf(m);
  // the pattern's weathering darkens a part by about grime * 0.07 on average (materials.js, "weathering")
  const k = 1 - grime * 0.07;
  // clear coat: a glossier look than the base roughness says
  const rough = Math.max(0.04, Math.min(1, (s.roughness ?? 0.6) * (s.clearcoat ? 1 - 0.5 * s.clearcoat : 1)));
  l = { r: c.r * k, g: c.g * k, b: c.b * k, er: e.r * ei, eg: e.g * ei, eb: e.b * ei, rough, metal: s.metalness ?? 0, grime, dirt, double: m.side === THREE.DoubleSide };
  looks.set(m, l);
  return l;
}

/** One mesh of a model in the model's own space: triangles as a flat list (3 vertices each). */
export interface Part {
  pos: Float32Array;
  nrm: Float32Array;
  look: Look;
  /** Vertex colours of the geometry, if it has them (multiplied in). */
  vcol: Float32Array | null;
  /** Radius of its bounding sphere, tiles. */
  radius: number;
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _inv = new THREE.Matrix4(), _v = new THREE.Vector3();

/** The visible meshes of a built model, in traversal order, in the model's own space. */
export function partsOf(root: THREE.Object3D): Part[] {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const out: Part[] = [];
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry as THREE.BufferGeometry;
    const P = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!P) return;
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const N = geo.getAttribute('normal') as THREE.BufferAttribute;
    const C = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    const idx = geo.index;
    _m.multiplyMatrices(_inv, mesh.matrixWorld);
    _n.getNormalMatrix(_m);
    const flip = _m.determinant() < 0;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = Array.isArray(mesh.material) && geo.groups.length ? geo.groups : [{ start: 0, count: idx ? idx.count : P.count, materialIndex: 0 }];
    for (const gr of groups) {
      const mat = mats[gr.materialIndex ?? 0];
      if (!mat || !mat.visible) continue;
      const end = Math.min(gr.start + gr.count, idx ? idx.count : P.count);
      const n = Math.floor((end - gr.start) / 3) * 3;
      if (n <= 0) continue;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), vcol = C ? new Float32Array(n * 3) : null;
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < n; i++) {
        // keep the front faces in front when the part is mirrored
        const j = flip ? (i - (i % 3)) + (2 - (i % 3)) : i;
        const vi = idx ? idx.getX(gr.start + j) : gr.start + j;
        _v.fromBufferAttribute(P, vi).applyMatrix4(_m);
        pos[i * 3] = _v.x; pos[i * 3 + 1] = _v.y; pos[i * 3 + 2] = _v.z;
        cx += _v.x; cy += _v.y; cz += _v.z;
        _v.fromBufferAttribute(N, vi).applyMatrix3(_n).normalize();
        nrm[i * 3] = _v.x; nrm[i * 3 + 1] = _v.y; nrm[i * 3 + 2] = _v.z;
        if (vcol && C) { vcol[i * 3] = C.getX(vi); vcol[i * 3 + 1] = C.getY(vi); vcol[i * 3 + 2] = C.getZ(vi); }
      }
      cx /= n; cy /= n; cz /= n;
      let r2 = 0;
      for (let i = 0; i < n; i++) { const dx = pos[i * 3] - cx, dy = pos[i * 3 + 1] - cy, dz = pos[i * 3 + 2] - cz; r2 = Math.max(r2, dx * dx + dy * dy + dz * dz); }
      out.push({ pos, nrm, look: materialLook(mat), vcol, radius: Math.sqrt(r2) });
    }
  });
  return out;
}

/** The layout key of a pose: the parts' vertex counts and looks. Two poses with the same key share a layout. */
export function layoutKey(parts: Part[]): string {
  return parts.map((p) => `${p.pos.length / 3}`).join(',');
}

/** Per-vertex attributes of the collapse for a list of (part, vertex) and the lit and dirty rule. */
function fillLook(parts: Part[], at: (i: number) => [number, number, number], count: number, partOf: Int32Array, vertOf: Int32Array):
  { color: Float32Array; emit: Float32Array; rm: Float32Array } {
  const color = new Float32Array(count * 3), emit = new Float32Array(count * 3), rm = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const p = parts[partOf[i]], l = p.look, v = vertOf[i];
    let r = l.r, g = l.g, b = l.b;
    if (p.vcol) { r *= p.vcol[v * 3]; g *= p.vcol[v * 3 + 1]; b *= p.vcol[v * 3 + 2]; }
    // dirt near the ground (materials.js: lowd = (1 - smoothstep(0, 0.1, y)) * grime, mixed 0.55)
    const y = at(i)[1];
    const t = Math.min(1, Math.max(0, y / 0.1)), low = (1 - t * t * (3 - 2 * t)) * l.grime * 0.55;
    if (low > 0) { r += (l.dirt.r - r) * low; g += (l.dirt.g - g) * low; b += (l.dirt.b - b) * low; }
    color[i * 3] = r; color[i * 3 + 1] = g; color[i * 3 + 2] = b;
    emit[i * 3] = l.er; emit[i * 3 + 1] = l.eg; emit[i * 3 + 2] = l.eb;
    rm[i * 2] = l.rough; rm[i * 2 + 1] = l.metal;
  }
  return { color, emit, rm };
}

/** A model collapsed into one geometry for the one shared material. */
export interface Collapsed {
  /** Non-indexed; attributes position, normal (vec3), color (vec3, linear), aEmit (vec3, linear, intensity
   *  folded in), aRM (vec2: roughness, metalness). */
  geometry: THREE.BufferGeometry;
  triangles: number;
  /** Meshes (parts) and distinct materials it was made from. */
  meshes: number;
  materials: number;
}

/** The whole-detail vertex list of a pose: every part's triangles, a double-sided part's twice (the back turned). */
function fullList(parts: Part[]): { count: number; partOf: Int32Array; vertOf: Int32Array; back: Uint8Array } {
  let count = 0;
  for (const p of parts) count += (p.pos.length / 3) * (p.look.double ? 2 : 1);
  const partOf = new Int32Array(count), vertOf = new Int32Array(count), back = new Uint8Array(count);
  let k = 0;
  parts.forEach((p, pi) => {
    const n = p.pos.length / 3;
    for (let i = 0; i < n; i++) { partOf[k] = pi; vertOf[k] = i; k++; }
    if (p.look.double) for (let i = 0; i < n; i++) { const j = (i - (i % 3)) + (2 - (i % 3)); partOf[k] = pi; vertOf[k] = j; back[k] = 1; k++; }
  });
  return { count, partOf, vertOf, back };
}

function geometryOf(pos: Float32Array, nrm: Float32Array, look: { color: Float32Array; emit: Float32Array; rm: Float32Array }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(look.color, 3));
  g.setAttribute('aEmit', new THREE.BufferAttribute(look.emit, 3));
  g.setAttribute('aRM', new THREE.BufferAttribute(look.rm, 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** Positions and normals of a vertex list in one pose. */
function placeList(parts: Part[], L: { count: number; partOf: Int32Array; vertOf: Int32Array; back: Uint8Array }): { pos: Float32Array; nrm: Float32Array } {
  const pos = new Float32Array(L.count * 3), nrm = new Float32Array(L.count * 3);
  for (let i = 0; i < L.count; i++) {
    const p = parts[L.partOf[i]], v = L.vertOf[i], s = L.back[i] ? -1 : 1;
    pos[i * 3] = p.pos[v * 3]; pos[i * 3 + 1] = p.pos[v * 3 + 1]; pos[i * 3 + 2] = p.pos[v * 3 + 2];
    nrm[i * 3] = s * p.nrm[v * 3]; nrm[i * 3 + 1] = s * p.nrm[v * 3 + 1]; nrm[i * 3 + 2] = s * p.nrm[v * 3 + 2];
  }
  return { pos, nrm };
}

/** Collapse a built model (any number of meshes and materials) into one geometry in the model's own space. */
export function collapse(root: THREE.Object3D): Collapsed {
  const parts = partsOf(root);
  const L = fullList(parts);
  const { pos, nrm } = placeList(parts, L);
  const look = fillLook(parts, (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], L.count, L.partOf, L.vertOf);
  return { geometry: geometryOf(pos, nrm, look), triangles: L.count / 3, meshes: parts.length, materials: new Set(parts.map((p) => p.look)).size };
}

/* ------------------------------------------------------------------ thinning (levels of detail) */

interface Simplifier {
  ready: Promise<void>;
  simplify(index: Uint32Array, pos: Float32Array, stride: number, target: number, error: number, flags?: string[]): [Uint32Array, number];
}
const MO = MeshoptSimplifier as Simplifier;
let moReady = false;
/** Resolves when the simplifier (WebAssembly) is ready; the library thins nothing before. */
export const foeArtReady: Promise<void> = MO.ready.then(() => { moReady = true; });

/** A thinned vertex list: triangles of pose 0's welded parts kept by the simplifier, as (part, vertex) of the
 *  original parts, so it can be placed in every pose with the parts' own normals. */
export interface Thin { count: number; partOf: Int32Array; vertOf: Int32Array; back: Uint8Array; /** welded vertex of each corner */ wid: Int32Array }

/** Thin a pose's parts to about `target` triangles: unlit parts smaller than minPart dropped, each part welded on
 *  its own by position (so the simplifier may move across hard edges), then meshoptimizer's edge collapse within `error` (a share
 *  of the model's size). The result refers to the parts' own vertices, valid in every pose of the layout. */
export function thin(parts: Part[], target: number, error: number, minPart: number): Thin {
  // weld: a representative vertex per position in each part; the lights apart from the rest
  const rep: number[] = [], repPart: number[] = [], posW: number[] = [], triLit: number[] = [], triDark: number[] = [];
  parts.forEach((p, pi) => {
    const lit = p.look.er + p.look.eg + p.look.eb > 0.05;
    // the lights tell what an enemy does (red army, blue shield, green repair): never dropped
    if (!lit && p.radius < minPart) return;
    const map = new Map<string, number>();
    const n = p.pos.length / 3, tri = lit ? triLit : triDark;
    for (let i = 0; i < n; i++) {
      const key = `${Math.round(p.pos[i * 3] * 1e5)},${Math.round(p.pos[i * 3 + 1] * 1e5)},${Math.round(p.pos[i * 3 + 2] * 1e5)}`;
      let w = map.get(key);
      if (w === undefined) { w = rep.length; map.set(key, w); rep.push(i); repPart.push(pi); posW.push(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); }
      tri.push(w);
    }
  });
  const pos = new Float32Array(posW);
  const clean = (tri: number[]): Uint32Array => {
    // drop the triangles welding made degenerate
    const keep: number[] = [];
    for (let i = 0; i < tri.length; i += 3) { const a = tri[i], b = tri[i + 1], c = tri[i + 2]; if (a !== b && b !== c && a !== c) keep.push(a, b, c); }
    return new Uint32Array(keep);
  };
  let lit = clean(triLit), dark = clean(triDark);
  // the lights get up to a quarter of the triangles, thinned without pruning (a small light stays a small light)
  const litT = Math.min(lit.length / 3, Math.max(24, Math.floor(target * 0.25)));
  if (moReady && lit.length / 3 > litT) lit = MO.simplify(lit, pos, 3, Math.max(3, litT * 3), error * 2)[0];
  const darkT = Math.max(12, target - lit.length / 3);
  if (moReady && dark.length / 3 > darkT) dark = MO.simplify(dark, pos, 3, Math.max(3, Math.floor(darkT) * 3), error, ['Prune'])[0];
  const index = new Uint32Array(lit.length + dark.length);
  index.set(dark, 0); index.set(lit, dark.length);
  let count = 0;
  for (let i = 0; i < index.length; i++) count += parts[repPart[index[i]]].look.double ? 2 : 1;
  const partOf = new Int32Array(count), vertOf = new Int32Array(count), back = new Uint8Array(count), wid = new Int32Array(count);
  let k = 0;
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) { const w = index[i + j]; partOf[k] = repPart[w]; vertOf[k] = rep[w]; wid[k] = w; k++; }
    if (parts[repPart[index[i]]].look.double) for (let j = 2; j >= 0; j--) { const w = index[i + j]; partOf[k] = repPart[w]; vertOf[k] = rep[w]; wid[k] = w; back[k] = 1; k++; }
  }
  return { count, partOf, vertOf, back, wid };
}

/** Positions and flat normals of a thinned list in one pose. */
/** Cosine of the crease angle: faces meeting at a sharper angle keep a hard edge in the thinned levels. */
export const CREASE_COS = Math.cos((50 * Math.PI) / 180);

/** Positions of a thinned list in one pose, with normals smoothed across the faces around each welded vertex that
 *  meet at less than the crease angle (round parts stay round, box edges stay hard). */
function placeThin(parts: Part[], L: Thin): { pos: Float32Array; nrm: Float32Array } {
  const pos = new Float32Array(L.count * 3), nrm = new Float32Array(L.count * 3);
  for (let i = 0; i < L.count; i++) {
    const p = parts[L.partOf[i]], v = L.vertOf[i];
    pos[i * 3] = p.pos[v * 3]; pos[i * 3 + 1] = p.pos[v * 3 + 1]; pos[i * 3 + 2] = p.pos[v * 3 + 2];
  }
  const T = L.count / 3, fn = new Float32Array(T * 3), fa = new Float32Array(T);
  for (let t = 0; t < T; t++) {
    const o = t * 9;
    const ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2];
    const vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1e-12;
    fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l; fa[t] = l;
  }
  // corners by welded vertex (a back face of a double-sided part has its own side: keyed apart)
  const by = new Map<number, number[]>();
  for (let i = 0; i < L.count; i++) { const key = L.wid[i] * 2 + L.back[i]; let a = by.get(key); if (!a) by.set(key, (a = [])); a.push(i); }
  for (const corners of by.values()) {
    for (const i of corners) {
      const t = (i / 3) | 0;
      let x = 0, y = 0, z = 0;
      for (const j of corners) {
        const u = (j / 3) | 0;
        if (fn[t * 3] * fn[u * 3] + fn[t * 3 + 1] * fn[u * 3 + 1] + fn[t * 3 + 2] * fn[u * 3 + 2] < CREASE_COS) continue;
        x += fn[u * 3] * fa[u]; y += fn[u * 3 + 1] * fa[u]; z += fn[u * 3 + 2] * fa[u];
      }
      const l = Math.hypot(x, y, z) || 1;
      nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
    }
  }
  return { pos, nrm };
}

/* ------------------------------------------------------------------ the poses in a texture */

/** Texels a row of the pose texture. */
export const POSE_TEX_W = 1024;

/** The pose texture: for pose p and vertex v, texel (p * V + v) * 2 holds the position, the next the normal
 *  (RGBA 32-bit float, read with texelFetch: no filtering, no drawing into it, so iPhones can use it). */
export function poseTexture(poses: { pos: Float32Array; nrm: Float32Array }[]): THREE.DataTexture {
  const V = poses[0].pos.length / 3, texels = poses.length * V * 2;
  const h = Math.max(1, Math.ceil(texels / POSE_TEX_W));
  const data = new Float32Array(POSE_TEX_W * h * 4);
  poses.forEach((p, pi) => {
    for (let v = 0; v < V; v++) {
      const o = ((pi * V + v) * 2) * 4;
      data[o] = p.pos[v * 3]; data[o + 1] = p.pos[v * 3 + 1]; data[o + 2] = p.pos[v * 3 + 2]; data[o + 3] = 1;
      data[o + 4] = p.nrm[v * 3]; data[o + 5] = p.nrm[v * 3 + 1]; data[o + 6] = p.nrm[v * 3 + 2]; data[o + 7] = 0;
    }
  });
  const t = new THREE.DataTexture(data, POSE_TEX_W, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ a kind ready to draw */

/** One level of detail of a kind: every pose shares the vertex layout of `geometry`. */
export interface FoeLod {
  /** Pose 0 (the attributes the material reads; positions and normals of every pose come from poseTex). */
  geometry: THREE.BufferGeometry;
  /** Positions and normals of all poses, read in the vertex shader by vertex index; null when the kind has one
   *  pose (or its poses do not share a layout: then pose 0 only, see FoeArt.posesShared). */
  poseTex: THREE.DataTexture | null;
  poses: number;
  vertices: number;
  triangles: number;
}

/** A kind ready to draw. */
export interface FoeArt {
  id: string;
  spec: FoeSpec;
  /** [0] full, [1] thinned, [2] far. */
  lods: FoeLod[];
  /** Top of the model (tiles, at scale 1) and its radius on the ground. */
  height: number;
  radius: number;
  /** Before the collapse, pose 0: triangles, meshes, materials. */
  source: { triangles: number; meshes: number; materials: number };
  /** False when the poses came out with different parts (then only pose 0 is drawn). */
  posesShared: boolean;
  /** Milliseconds it took to build (all poses, all levels). */
  buildMs: number;
}

/** Triangle targets of the thinned levels: [thinned, far] for an ordinary enemy and for a boss. */
export const THIN_TARGET = { foe: [700, 260], boss: [3000, 1000] } as const;
/** Triangle targets scale with the kind's size (spec.size / 0.3, within 0.45 .. 1.4): a Spark needs fewer than a Juggernaut. */
export function thinTarget(spec: { size: number; boss: boolean }, level: 0 | 1): number {
  const base = (spec.boss ? THIN_TARGET.boss : THIN_TARGET.foe)[level];
  return spec.boss ? base : Math.round(base * Math.min(1.4, Math.max(0.45, spec.size / 0.3)));
}
/** Smallest part kept at each thinned level (bounding radius in tiles; lit parts from half of it). */
export const THIN_MIN_PART = [0.008, 0.016] as const;
/** The simplifier's error limit at each thinned level (share of the model's size). */
export const THIN_ERROR = [0.03, 0.08] as const;

/** A kind being built pose by pose. */
interface Job { spec: FoeSpec; poses: Part[][]; lods: FoeLod[]; t: number }

/** One slice of a kind's build: the next pose, else the next level of detail, else the kind itself. Returns the
 *  kind when it is done. Each slice is a builder call or one level (the whole model's, or one simplification). */
function advance(job: Job): FoeArt | null {
  const t0 = performance.now();
  const { spec, poses, lods } = job;
  let done: FoeArt | null = null;
  if (poses.length < spec.frames) {
    const root = spec.build(poses.length / spec.frames);
    poses.push(partsOf(root));
    disposeTree(root);
  } else {
    const key0 = layoutKey(poses[0]);
    const shared = poses.every((p) => layoutKey(p) === key0);
    const use = shared ? poses : [poses[0]];
    if (lods.length === 0) {
      // the whole model
      const L0 = fullList(poses[0]);
      const placed = use.map((p) => placeList(p, L0));
      const lk = fillLook(poses[0], (i) => [placed[0].pos[i * 3], placed[0].pos[i * 3 + 1], placed[0].pos[i * 3 + 2]], L0.count, L0.partOf, L0.vertOf);
      lods.push({ geometry: geometryOf(placed[0].pos, placed[0].nrm, lk), poseTex: use.length > 1 ? poseTexture(placed) : null, poses: use.length, vertices: L0.count, triangles: L0.count / 3 });
    } else if (lods.length < 3) {
      // thinned and far
      const k = lods.length - 1;
      const T = thin(poses[0], thinTarget(spec, k as 0 | 1), THIN_ERROR[k], THIN_MIN_PART[k] * Math.max(1, spec.size / 0.3));
      const placed = use.map((p) => placeThin(p, T));
      const lk = fillLook(poses[0], (i) => [placed[0].pos[i * 3], placed[0].pos[i * 3 + 1], placed[0].pos[i * 3 + 2]], T.count, T.partOf, T.vertOf);
      lods.push({ geometry: geometryOf(placed[0].pos, placed[0].nrm, lk), poseTex: use.length > 1 ? poseTexture(placed) : null, poses: use.length, vertices: T.count, triangles: T.count / 3 });
    } else {
      const box = lods[0].geometry.boundingBox!;
      const radius = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z));
      const src = poses[0];
      done = {
        id: spec.id, spec, lods, height: box.max.y, radius,
        source: { triangles: src.reduce((a, p) => a + p.pos.length / 9, 0), meshes: src.length, materials: new Set(src.map((p) => p.look)).size },
        posesShared: shared, buildMs: 0,
      };
    }
  }
  job.t += performance.now() - t0;
  if (done) done.buildMs = job.t;
  return done;
}

function disposeTree(o: THREE.Object3D): void {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.geometry) m.geometry.dispose(); });
}

/** Builds kinds on demand, in slices of at most about a given time. */
export class FoeLibrary {
  private readonly arts = new Map<string, FoeArt>();
  private readonly queue: string[] = [];
  private job: Job | null = null;
  private readonly missing = new Set<string>();

  /** Ask for kinds (ids or old kind names); built later by step(). Unknown ids are ignored (drawn as stand-ins). */
  need(ids: Iterable<string>): void {
    for (const raw of ids) {
      const s = foeSpec(raw);
      if (!s) { this.missing.add(raw); continue; }
      if (this.arts.has(s.id) || this.queue.includes(s.id) || this.job?.spec.id === s.id) continue;
      this.queue.push(s.id);
    }
  }
  /** Build for at most about `ms` milliseconds (one pose at least, if anything waits); returns the ms spent. */
  step(ms: number): number {
    const t0 = performance.now();
    if (!moReady) return 0;
    for (;;) {
      if (!this.job) {
        const id = this.queue.shift();
        if (id === undefined) break;
        this.job = { spec: foeSpec(id)!, poses: [], lods: [], t: 0 };
      }
      const art = advance(this.job);
      if (art) { this.arts.set(art.id, art); this.job = null; }
      if (performance.now() - t0 >= ms) break;
    }
    return performance.now() - t0;
  }
  ready(id: string): boolean { const s = foeSpec(id); return !!s && this.arts.has(s.id); }
  get(id: string): FoeArt | null { const s = foeSpec(id); return s ? this.arts.get(s.id) ?? null : null; }
  /** Build a kind now, whole (needs foeArtReady for the thinned levels). */
  build(id: string): FoeArt | null {
    const s = foeSpec(id);
    if (!s) return null;
    const have = this.arts.get(s.id);
    if (have) return have;
    const qi = this.queue.indexOf(s.id);
    if (qi >= 0) this.queue.splice(qi, 1);
    const job: Job = this.job?.spec.id === s.id ? this.job : { spec: s, poses: [], lods: [], t: 0 };
    if (this.job === job) this.job = null;
    let a: FoeArt | null = null;
    while (!a) a = advance(job);
    this.arts.set(s.id, a);
    return a;
  }
  /** Ids asked for and not built yet. */
  pending(): string[] { return [...(this.job ? [this.job.spec.id] : []), ...this.queue]; }
  /** Kinds built. */
  built(): FoeArt[] { return [...this.arts.values()]; }
  dispose(): void {
    for (const a of this.arts.values()) for (const l of a.lods) { l.geometry.dispose(); l.poseTex?.dispose(); }
    this.arts.clear(); this.queue.length = 0; this.job = null;
  }
}

/* ------------------------------------------------------------------ the one material */

/** Per material (one per kind and level, all with ONE shader program): the pose texture and its size. */
export interface FoeUniforms { uPoseTex: { value: THREE.Texture | null }; uVerts: { value: number }; uPoses: { value: number }; uSmooth: { value: number } }

const VERT_HEAD = /* glsl */`
attribute vec3 aEmit;
attribute vec2 aRM;
#ifdef USE_INSTANCING
attribute float iPose;
attribute vec4 iFx;
attribute vec3 iTint;
#endif
uniform highp sampler2D uPoseTex;
uniform int uVerts;
uniform int uPoses;
uniform float uSmooth;
varying vec3 vEmit;
varying vec2 vRM;
varying vec4 vFx;
varying vec3 vTint;
vec4 foeTex(int pose, int k) {
  int i = (pose * uVerts + gl_VertexID) * 2 + k;
  int w = textureSize(uPoseTex, 0).x;
  return texelFetch(uPoseTex, ivec2(i % w, i / w), 0);
}
`;
const VERT_NORMAL = /* glsl */`
float fPose = 0.0;
#ifdef USE_INSTANCING
fPose = iPose;
vFx = iFx; vTint = iTint;
#else
vFx = vec4(0.0); vTint = vec3(0.0);
#endif
vEmit = aEmit; vRM = aRM;
int pA = 0; int pB = 0; float pF = 0.0;
if (uPoses > 1) {
  pA = int(floor(fPose)) % uPoses; pB = (pA + 1) % uPoses; pF = fract(fPose) * uSmooth;
}
vec3 objectNormal = normal;
if (uPoses > 1) objectNormal = normalize(mix(foeTex(pA, 1).xyz, foeTex(pB, 1).xyz, pF));
#ifdef USE_TANGENT
vec3 objectTangent = vec3( tangent.xyz );
#endif
`;
const VERT_BEGIN = /* glsl */`
vec3 transformed = vec3(position);
if (uPoses > 1) transformed = mix(foeTex(pA, 0).xyz, foeTex(pB, 0).xyz, pF);
`;
const FRAG_HEAD = /* glsl */`
varying vec3 vEmit;
varying vec2 vRM;
varying vec4 vFx;
varying vec3 vTint;
float foeBayer(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(b[i]) + 0.5) / 16.0;
}
`;

/** Shader program key shared by every enemy material. */
export const FOE_PROGRAM = 'foe-crowd-1';

/** A material for the collapse's attributes: the one shader every enemy is drawn with. Each kind and level gets its
 *  own instance (its pose texture is a uniform), all sharing one compiled program. Instance attributes (crowd.ts):
 *  iPose (pose index, its fraction blended when uSmooth is 1), iFx (flash 0..1, fade 0..1 where 1 is gone, tint
 *  amount, unused), iTint (rgb). */
export function foeMaterial(lod?: FoeLod | null): THREE.MeshStandardMaterial & { userData: { foe: FoeUniforms } } {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  const u: FoeUniforms = { uPoseTex: { value: lod?.poseTex ?? null }, uVerts: { value: lod?.vertices ?? 0 }, uPoses: { value: lod?.poseTex ? lod.poses : 0 }, uSmooth: { value: 0 } };
  m.userData.foe = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_BEGIN);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vFx.y > 0.001 && vFx.y >= 1.0 - foeBayer(gl_FragCoord.xy) * 0.999) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vTint, vFx.z);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = vEmit + vTint * vFx.z * 0.25;')
      .replace('#include <opaque_fragment>', '  outgoingLight = mix(outgoingLight, vec3(1.0), vFx.x);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => FOE_PROGRAM;
  return m as THREE.MeshStandardMaterial & { userData: { foe: FoeUniforms } };
}
