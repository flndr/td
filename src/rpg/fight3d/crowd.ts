// The crowd: every enemy of the 3D fight drawn as instances (concept/docs/next/WORLD3D_PHASE0.md, "What the others
// read: CROWD"; WORLD3D_PLAN.md, section 3).
//
// One InstancedMesh per (kind, level of detail), whatever the pose: the poses of a kind share a vertex layout and
// come from a texture (foe-art.ts), the instance says which. Per instance: place, heading, size (tier), a lean
// while pulled or staggered, the pose, the hit flash, a tint (frozen, cloaked) and a fade drawn as a screen-door
// dither (cloak, warning blink, arrival, death), so everything stays opaque and needs no sorting. One more
// InstancedMesh draws a soft blob shadow under every enemy; enemies cast no shadow-map shadow.
//
// The dying are kept here: an id given last frame and missing now sinks and fades for DEATH_S where it was.
import * as THREE from 'three';
import { artIdOf, foeMaterial, FoeLibrary, foeSpec, poseOf, type FoeArt, type FoeLod } from './foe-art';

/** What the crowd reads of an enemy each frame. The fight's EnemyView (src/rpg/sim/contract.ts) fits as it is. */
export interface CrowdFoe {
  readonly id: number;
  /** Skipped when false. */
  readonly alive?: boolean;
  /** Board tiles: x east, y south (drawn at world x, z = y). */
  readonly x: number;
  readonly y: number;
  /** Unit heading on the board (the model's nose turns to it). */
  readonly hx: number;
  readonly hy: number;
  /** Distance for the walk cycle, tiles. */
  readonly walk: number;
  /** Old kind and the archetype id: the model is arch ?? the old kind's alias. */
  readonly kind: string;
  readonly arch?: string;
  /** Tier ('enhanced' | 'elite' | 'champion') or rank ('elite'): the size, TIER_SCALE [1, 1, 1.2, 1.35]. */
  readonly tier?: string;
  readonly rank?: string;
  /** 1 when hit, decaying to 0. */
  readonly flash: number;
  /** ST_* bits: ST_FROZEN, ST_HIDDEN, ST_WARN, ST_PULLED, ST_STAGGERED are read. */
  readonly status: number;
  /** 1 hidden (cloak). */
  readonly hidden?: number;
  /** The point it is pulled towards while ST_PULLED. */
  readonly pullX?: number;
  readonly pullY?: number;
}

export interface CrowdOptions {
  /** Shared pose library (one is made when absent). */
  library?: FoeLibrary;
  /** Levels of detail by size on screen (default true). */
  lod?: boolean;
  /** Blob shadows under the enemies (default true). */
  shadows?: boolean;
  /** Size factor of the models: one number or per id (default: the 2D view's, 1.6 most, bosses 1.7). */
  scale?: number | Record<string, number>;
  /** Milliseconds a frame update() may spend building poses (default 4). */
  buildMs?: number;
  /** At most this many enemies at full detail, the largest on screen first (default MAX_FULL). */
  maxFull?: number;
  /** Blend between walk poses instead of stepping (default false: the 2D view steps). */
  smooth?: boolean;
}

export interface CrowdFrame {
  /** Seconds, any clock (blinks, fades, sway). */
  now: number;
  /** Draw every enemy this many times (1, 2, 3), the extra ones beside it (default 1). */
  copies?: number;
  /** Height of the drawing buffer in pixels (for the levels of detail; default 1000). */
  viewH?: number;
}

export interface CrowdInfo {
  /** Enemies given and alive, instances drawn (copies and the dying included), the dying among them. */
  alive: number;
  drawn: number;
  dying: number;
  /** Instances outside the camera's view, not drawn. */
  culled: number;
  copies: number;
  /** Draw calls and triangles of the crowd (blob shadows included). */
  calls: number;
  triangles: number;
  /** Instances at each level of detail; stand-ins drawn while a kind is not built yet. */
  byLod: [number, number, number];
  standIns: number;
  /** Kinds built, kinds waiting. */
  kinds: number;
  pending: number;
  /** Milliseconds of update() in the last frame, and of building within it. */
  ms: number;
  buildMs: number;
  lod: boolean;
}

/* ------------------------------------------------------------------ rules (pure, tested) */

// the fight's status bits (src/rpg/sim/contract.ts), copied so this file needs nothing of the fight
export const ST_PULLED = 16384, ST_FROZEN = 8192, ST_HIDDEN = 32768, ST_WARN = 65536, ST_STAGGERED = 524288;
/** Size of a tier, as the 2D view (src/rpg/view/enemies.ts TIER_SCALE). */
export const TIER_SCALE = [1, 1, 1.2, 1.35] as const;
/** The 2D view's drawing size per kind (src/rpg/view/view.ts UNIT_SCALE), by model id. */
export const UNIT_SCALE: Readonly<Record<string, number>> = { grunt: 1.6, swarm: 1.6, runner: 1.6, bulwark: 1.55, sentinel: 1.6, splitter: 1.5, medic: 1.6 };
export const BOSS_IDS = new Set(['harvester', 'leviathan', 'aegis', 'hive', 'overlord', 'colossus']);
/** Seconds the dying sink and fade; seconds a newcomer fades in. */
export const DEATH_S = 0.4, BORN_S = 0.3;
/** Height of the model on screen (px) from which a level is used: full above LOD_PX[0], thinned above LOD_PX[1]. */
export const LOD_PX = [220, 40] as const;
/** Sideways distance of the extra copies, tiles. */
export const COPY_GAP = 0.3;
/** At most this many enemies at full detail (the seat looks into the crowd: the nearest keep their detail). */
export const MAX_FULL = 24;

/** The smallest size on screen still drawn at full detail when at most `max` of the sizes `px` (the first n) may
 *  be: LOD_PX[0], or higher when more than `max` reach it. `scratch` is reused (n entries at least). */
export function fullCutoff(px: Float32Array, n: number, max: number, scratch: Float32Array): number {
  let k = 0;
  for (let i = 0; i < n; i++) if (px[i] >= LOD_PX[0]) scratch[k++] = px[i];
  if (k <= max) return LOD_PX[0];
  const s = scratch.subarray(0, k).sort();
  return max <= 0 ? Infinity : s[k - max];
}

export function tierIndex(e: { readonly tier?: string; readonly rank?: string; readonly kind?: string }): number {
  const t = e.tier;
  if (t) return t === 'enhanced' ? 1 : t === 'elite' ? 2 : t === 'champion' ? 3 : 0;
  if (e.kind === 'champion') return 3;
  return e.rank === 'elite' ? 2 : 0;
}

/** The level of detail for a model `h` world units tall seen `px` pixels per world unit at its distance. */
export function lodFor(hPx: number, on: boolean): 0 | 1 | 2 {
  if (!on) return 0;
  return hPx >= LOD_PX[0] ? 0 : hPx >= LOD_PX[1] ? 1 : 2;
}

/** Pixels per world unit at distance `dist` in front of a camera, for a drawing buffer `viewH` px tall. */
export function pxPerUnit(camera: THREE.Camera, dist: number, viewH: number): number {
  const c = camera as THREE.PerspectiveCamera & THREE.OrthographicCamera;
  if (c.isPerspectiveCamera) return viewH / (2 * Math.tan((c.fov * Math.PI) / 360) * Math.max(1e-3, dist) / (c.zoom || 1));
  if (c.isOrthographicCamera) return (viewH * (c.zoom || 1)) / Math.max(1e-6, c.top - c.bottom);
  return viewH / Math.max(1e-3, dist);
}

/** Look of an instance: flash 0..1 (mixed toward white), fade 0..1 (1 gone), tint amount and colour. */
export interface FoeLook { flash: number; fade: number; tint: number; r: number; g: number; b: number }
const FROZEN = [0.62, 0.86, 1.0], CLOAK = [0.7, 0.85, 1.0];
/** The look of an enemy at `now` (seconds), `age` seconds after the crowd first saw it (Infinity: from the start),
 *  `dead` seconds after it went (-1: alive). As the 2D view: hidden at 0.15, the warning blink, newcomers fading in,
 *  frozen tinted ice blue and not flashing, a hit flash at half strength (0.28 for bosses and champions). */
export function lookOf(e: { readonly id: number; readonly status: number; readonly hidden?: number; readonly flash: number }, tier: number,
  now: number, age: number, dead: number, boss: boolean, out: FoeLook): FoeLook {
  let a = 1;
  const st = e.status | 0;
  out.tint = 0; out.r = 0; out.g = 0; out.b = 0;
  if (st & ST_HIDDEN || e.hidden === 1) { a = 0.15; out.tint = 0.35; out.r = CLOAK[0]; out.g = CLOAK[1]; out.b = CLOAK[2]; }
  else if (st & ST_WARN && !boss) a = 0.55 + 0.45 * Math.abs(Math.sin(now * 18 + e.id));
  if (age < BORN_S) a *= Math.max(0, age / BORN_S) * 0.8 + 0.2;
  if (dead >= 0) a *= Math.max(0, 1 - dead / DEATH_S);
  out.fade = Math.min(1, Math.max(0, 1 - a));
  if (st & ST_FROZEN) { out.tint = 0.6; out.r = FROZEN[0]; out.g = FROZEN[1]; out.b = FROZEN[2]; out.flash = 0; }
  else out.flash = e.flash > 0.05 && dead < 0 ? Math.min(1, e.flash) * (boss || tier === 3 ? 0.28 : 0.5) : 0;
  return out;
}

/* ------------------------------------------------------------------ bookkeeping of who is shown */

/** What the crowd keeps of an enemy between frames (copied, so the dying can be drawn after the fight dropped them). */
export interface Rec {
  id: number; art: string; tier: number;
  x: number; y: number; hx: number; hy: number; walk: number; flash: number; status: number; hidden: number;
  pullX: number; pullY: number; lean: number;
  /** Frame it was last given in; fight time it was first seen (-Infinity: there from the start); time it went (-1). */
  seen: number; born: number; died: number;
}

/** The living and the dying by id: pooled records, no allocation once warm. */
export class Roster {
  readonly recs = new Map<number, Rec>();
  private readonly pool: Rec[] = [];
  private frame = 0;
  private started = false;
  /** Begin a frame. */
  begin(): void { this.frame++; }
  /** An enemy given this frame: its record, refreshed. */
  see(e: CrowdFoe, now: number): Rec {
    let r = this.recs.get(e.id);
    if (!r || r.died >= 0) {
      if (r) this.recs.delete(e.id);
      r = this.pool.pop() ?? ({} as Rec);
      r.id = e.id; r.born = this.started ? now : -Infinity; r.died = -1; r.lean = 0;
      this.recs.set(e.id, r);
    }
    r.art = artIdOf(e); r.tier = tierIndex(e);
    r.x = e.x; r.y = e.y; r.hx = e.hx; r.hy = e.hy; r.walk = e.walk; r.flash = e.flash; r.status = e.status | 0;
    r.hidden = e.hidden ?? 0; r.pullX = e.pullX ?? e.x; r.pullY = e.pullY ?? e.y;
    r.seen = this.frame;
    return r;
  }
  /** End a frame: those not given start dying now; those dead longer than DEATH_S are dropped. */
  end(now: number): void {
    this.started = true;
    for (const r of this.recs.values()) {
      if (r.seen !== this.frame && r.died < 0) { r.died = now; r.flash = 0; }
      if (r.died >= 0 && now - r.died >= DEATH_S) { this.recs.delete(r.id); this.pool.push(r); }
    }
  }
}

/* ------------------------------------------------------------------ the batches */

interface Batch {
  key: string;
  mesh: THREE.InstancedMesh;
  pose: THREE.InstancedBufferAttribute;
  fx: THREE.InstancedBufferAttribute;
  tint: THREE.InstancedBufferAttribute;
  cap: number;
  n: number;
  tris: number;
  lod: number;
  frames: number;
  stride: number;
}

const _mat = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sph = new THREE.Sphere();
const _ax = new THREE.Vector3(), _cam = new THREE.Vector3(), _fwd = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _qId = new THREE.Quaternion();
const _look: FoeLook ={ flash: 0, fade: 0, tint: 0, r: 0, g: 0, b: 0 };

/** A simple stand-in (a red capsule 0.3 tall) for kinds not built yet, in the collapse's attributes. */
function standInGeometry(): THREE.BufferGeometry {
  const g = new THREE.CapsuleGeometry(0.07, 0.14, 3, 8).translate(0, 0.14, 0).toNonIndexed();
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3), emit = new Float32Array(n * 3), rm = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col[i * 3] = 0.3; col[i * 3 + 1] = 0.02; col[i * 3 + 2] = 0.02; rm[i * 2] = 0.5; rm[i * 2 + 1] = 0.3; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aEmit', new THREE.BufferAttribute(emit, 3));
  g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2));
  g.deleteAttribute('uv');
  return g;
}

const BLOB_VERT = /* glsl */`
attribute float iShade;
varying vec2 vUv; varying float vShade;
void main() {
  vUv = uv * 2.0 - 1.0; vShade = iShade;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const BLOB_FRAG = /* glsl */`
varying vec2 vUv; varying float vShade;
void main() {
  float d = dot(vUv, vUv);
  float a = (1.0 - smoothstep(0.15, 1.0, d)) * vShade;
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

export class Crowd {
  /** Add to the scene. Its origin is the board's (0, 0) corner: move it if the board is placed elsewhere. */
  readonly object = new THREE.Group();
  readonly library: FoeLibrary;
  readonly roster = new Roster();
  private readonly batches = new Map<string, Batch>();
  private readonly order: Batch[] = [];
  private readonly standIn: Batch;
  private readonly blobs: THREE.InstancedMesh;
  private blobShade: THREE.InstancedBufferAttribute;
  private blobCap = 0;
  private lod: boolean;
  private readonly shadows: boolean;
  private readonly scale: number | Record<string, number>;
  private readonly buildMs: number;
  private readonly smooth: boolean;
  private readonly maxFull: number;
  private px = new Float32Array(256);
  private pxTmp = new Float32Array(256);
  private last: CrowdInfo = { alive: 0, drawn: 0, dying: 0, culled: 0, copies: 1, calls: 0, triangles: 0, byLod: [0, 0, 0], standIns: 0, kinds: 0, pending: 0, ms: 0, buildMs: 0, lod: true };
  private readonly asked = new Set<string>();

  constructor(o: CrowdOptions = {}) {
    this.library = o.library ?? new FoeLibrary();
    this.lod = o.lod ?? true;
    this.shadows = o.shadows ?? true;
    this.scale = o.scale ?? UNIT_SCALE;
    this.buildMs = o.buildMs ?? 4;
    this.smooth = o.smooth ?? false;
    this.maxFull = o.maxFull ?? MAX_FULL;
    this.object.name = 'crowd';
    const sg = standInGeometry();
    this.standIn = this.makeBatch('stand-in', sg, null, 0, 1, 1, 64);
    const bg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const bm = new THREE.ShaderMaterial({ vertexShader: BLOB_VERT, fragmentShader: BLOB_FRAG, transparent: true, depthWrite: false });
    bm.polygonOffset = true; bm.polygonOffsetFactor = -1; bm.polygonOffsetUnits = -1;
    this.blobCap = 256;
    this.blobs = new THREE.InstancedMesh(bg, bm, this.blobCap);
    this.blobShade = new THREE.InstancedBufferAttribute(new Float32Array(this.blobCap), 1);
    this.blobShade.setUsage(THREE.DynamicDrawUsage);
    bg.setAttribute('iShade', this.blobShade);
    this.blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.blobs.frustumCulled = false; this.blobs.castShadow = false; this.blobs.receiveShadow = false;
    this.blobs.renderOrder = -1; this.blobs.count = 0; this.blobs.name = 'crowd-blobs';
    this.object.add(this.blobs);
  }

  /** Ask for kinds before they walk (ids or old kind names). */
  prepare(ids: Iterable<string>): void { this.library.need(ids); }

  /** Levels of detail on or off (off: every enemy at full detail). */
  thin(on: boolean): void { this.lod = on; }

  private unitScale(id: string): number {
    const s = this.scale;
    if (typeof s === 'number') return s;
    return s[id] ?? (BOSS_IDS.has(id) ? 1.7 : 1.6);
  }

  /** Height of an enemy's top in world units (aim at about 0.5 of it), as drawn. */
  topOf(e: CrowdFoe): number {
    const id = artIdOf(e);
    const a = this.library.get(id);
    return (a ? a.height : 0.3) * this.unitScale(foeSpec(id)?.id ?? id) * TIER_SCALE[tierIndex(e)];
  }

  private makeBatch(key: string, geo: THREE.BufferGeometry, lod: FoeLod | null, lodIx: number, frames: number, stride: number, cap: number): Batch {
    // a geometry of its own that shares the library's arrays; only the instance attributes are the batch's
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color', 'aEmit', 'aRM']) g.setAttribute(name, geo.getAttribute(name));
    const pose = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPose', pose); g.setAttribute('iFx', fx); g.setAttribute('iTint', tint);
    const mat = foeMaterial(lod);
    mat.userData.foe.uSmooth.value = this.smooth ? 1 : 0;
    const mesh = new THREE.InstancedMesh(g, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.count = 0; mesh.name = 'crowd-' + key;
    this.object.add(mesh);
    const b: Batch = { key, mesh, pose, fx, tint, cap, n: 0, tris: g.getAttribute('position').count / 3, lod: lodIx, frames, stride };
    this.batches.set(key, b); this.order.push(b);
    return b;
  }

  private grow(b: Batch): void {
    const cap = b.cap * 2;
    const old = b.mesh;
    const g = old.geometry;
    const pose = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const g2 = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color', 'aEmit', 'aRM']) g2.setAttribute(name, g.getAttribute(name));
    g2.setAttribute('iPose', pose); g2.setAttribute('iFx', fx); g2.setAttribute('iTint', tint);
    const mesh = new THREE.InstancedMesh(g2, old.material, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = old.name;
    (mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    pose.array.set(b.pose.array); fx.array.set(b.fx.array); tint.array.set(b.tint.array);
    this.object.remove(old);
    // only the instance buffers are dropped (the geometry's own attributes are shared with the library)
    old.dispose();
    this.object.add(mesh);
    b.mesh = mesh; b.pose = pose; b.fx = fx; b.tint = tint; b.cap = cap;
  }

  private batchOf(a: FoeArt, lod: number): Batch {
    const key = a.id + '|' + lod;
    return this.batches.get(key) ?? this.makeBatch(key, a.lods[lod].geometry, a.lods[lod], lod, a.lods[lod].poses, a.spec.stride, 32);
  }

  private growBlobs(): void {
    const cap = this.blobCap * 2;
    const old = this.blobs.instanceMatrix.array as Float32Array;
    this.blobs.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage);
    (this.blobs.instanceMatrix.array as Float32Array).set(old);
    const sh = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    (sh.array as Float32Array).set(this.blobShade.array as Float32Array);
    this.blobs.geometry.setAttribute('iShade', sh);
    this.blobShade = sh;
    this.blobCap = cap;
  }

  /** Each frame: the fight's enemies (alive or not; the gone ones sink and fade DEATH_S), the camera. */
  update(foes: ArrayLike<CrowdFoe> | Iterable<CrowdFoe>, camera: THREE.Camera, f: CrowdFrame): void {
    const t0 = performance.now();
    const now = f.now, copies = Math.max(1, Math.min(3, Math.round(f.copies ?? 1))), viewH = f.viewH ?? 1000;
    const R = this.roster;
    // who is there
    R.begin();
    let alive = 0;
    const list = foes as ArrayLike<CrowdFoe>;
    if (typeof list.length === 'number') { for (let i = 0; i < list.length; i++) { const e = list[i]; if (e && e.alive !== false) { this.seeOne(e, now); alive++; } } }
    else for (const e of foes as Iterable<CrowdFoe>) if (e && e.alive !== false) { this.seeOne(e, now); alive++; }
    R.end(now);
    // build what is missing
    let buildMs = 0;
    if (this.library.pending().length) buildMs = this.library.step(this.buildMs);
    // draw
    for (const b of this.order) b.n = 0;
    let blobN = 0, dying = 0, drawn = 0, standIns = 0;
    const byLod: [number, number, number] = [0, 0, 0];
    camera.updateMatrixWorld();
    _cam.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(_fwd);
    _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let culled = 0;
    this.object.updateMatrixWorld();
    const ox = this.object.matrixWorld.elements[12], oy = this.object.matrixWorld.elements[13], oz = this.object.matrixWorld.elements[14];
    // sizes on screen first, so that only the largest few get full detail
    if (this.px.length < R.recs.size * copies) { this.px = new Float32Array(R.recs.size * copies * 2); this.pxTmp = new Float32Array(this.px.length); }
    let np = 0;
    for (const r of R.recs.values()) {
      const a = this.library.get(r.art);
      const sid = foeSpec(r.art)?.id ?? r.art;
      const sc = this.unitScale(sid) * TIER_SCALE[r.tier], h = (a ? a.height : 0.3) * sc;
      const dist = (r.x + ox - _cam.x) * _fwd.x + (oy - _cam.y) * _fwd.y + (r.y + oz - _cam.z) * _fwd.z;
      _sph.center.set(r.x + ox, oy + h * 0.5, r.y + oz); _sph.radius = Math.max(h * 0.6, (a ? a.radius : 0.15) * sc * 1.1);
      this.px[np++] = dist > 0.01 && _frustum.intersectsSphere(_sph) ? h * pxPerUnit(camera, dist, viewH) : 0;
    }
    const cut = this.lod ? fullCutoff(this.px, np, Math.ceil(this.maxFull / copies), this.pxTmp) : 0;
    np = 0;
    for (const r of R.recs.values()) {
      const pxr = this.px[np++];
      const dead = r.died >= 0 ? now - r.died : -1;
      if (dead >= 0) dying++;
      const a = this.library.get(r.art);
      const spec = foeSpec(r.art);
      const boss = BOSS_IDS.has(spec?.id ?? r.art);
      const sc = this.unitScale(spec?.id ?? r.art) * TIER_SCALE[r.tier];
      const h = (a ? a.height : 0.3) * sc;
      lookOf(r, r.tier, now, r.born === -Infinity ? Infinity : now - r.born, dead, boss, _look);
      // heading and lean
      const yaw = Math.atan2(r.hx, r.hy);
      _q.setFromAxisAngle(_up, yaw);
      let lean = 0;
      if (dead < 0 && r.status & ST_PULLED) {
        const dx = r.pullX - r.x, dy = r.pullY - r.y, d = Math.hypot(dx, dy);
        if (d > 0.03) { lean = 0.34 * Math.min(1, 0.4 + d / 0.8) * (0.85 + 0.15 * Math.sin(now * 21 + r.id)); _ax.set(dy / d, 0, -dx / d); }
      }
      if (lean) { _q2.setFromAxisAngle(_ax, lean); _q.premultiply(_q2); }
      if (dead < 0 && r.status & ST_STAGGERED) { _ax.set(r.hx, 0, r.hy).normalize(); _q2.setFromAxisAngle(_ax, Math.sin(now * 9 + r.id) * 0.12); _q.premultiply(_q2); }
      const sink = dead >= 0 ? -(dead / DEATH_S) * 0.35 * h : 0;
      _s.setScalar(sc);
      const n = dead >= 0 ? 1 : copies;
      for (let c = 0; c < n; c++) {
        const side = c === 0 ? 0 : (c % 2 ? 1 : -1) * Math.ceil(c / 2) * COPY_GAP;
        const x = r.x - r.hy * side, z = r.y + r.hx * side;
        _p.set(x, sink, z);
        // not in view: neither drawn nor shadowed (the seat looks at a part of the lane)
        _sph.center.set(x + ox, oy + h * 0.5, z + oz); _sph.radius = Math.max(h * 0.6, ((a ? a.radius : 0.15) * sc) * 1.1);
        if (!_frustum.intersectsSphere(_sph)) { culled++; continue; }
        // level of detail from the size on screen
        const dist = Math.max(0.01, (x + ox - _cam.x) * _fwd.x + (oy - _cam.y) * _fwd.y + (z + oz - _cam.z) * _fwd.z);
        let lv = a ? lodFor(h * pxPerUnit(camera, dist, viewH), this.lod) : 0;
        if (lv === 0 && this.lod && pxr < cut) lv = 1;
        let b: Batch;
        if (a) { b = this.batchOf(a, lv); byLod[lv]++; } else { b = this.standIn; standIns++; }
        if (b.n >= b.cap) this.grow(b);
        const i = b.n++;
        _mat.compose(_p, _q, _s);
        _mat.toArray(b.mesh.instanceMatrix.array as Float32Array, i * 16);
        const walk = r.walk + c * 0.37;
        const fr = b.frames;
        let pose = 0;
        if (fr > 1) { pose = poseOf(walk, b.stride, fr); if (this.smooth) { const q = (walk / b.stride) * fr; pose += q - Math.floor(q); } }
        (b.pose.array as Float32Array)[i] = pose;
        const fx = b.fx.array as Float32Array;
        fx[i * 4] = _look.flash; fx[i * 4 + 1] = _look.fade; fx[i * 4 + 2] = _look.tint; fx[i * 4 + 3] = 0;
        const ti = b.tint.array as Float32Array;
        ti[i * 3] = _look.r; ti[i * 3 + 1] = _look.g; ti[i * 3 + 2] = _look.b;
        drawn++;
        // the blob shadow
        if (this.shadows && _look.fade < 0.95) {
          if (blobN >= this.blobCap) this.growBlobs();
          const rad = Math.max(0.12, (a ? a.radius : 0.12) * sc * 0.9) * 2.1;
          _s.set(rad, 1, rad);
          _p.set(x, 0.004, z);
          _mat.compose(_p, _qId, _s);
          _mat.toArray(this.blobs.instanceMatrix.array as Float32Array, blobN * 16);
          (this.blobShade.array as Float32Array)[blobN] = 0.5 * (1 - _look.fade);
          blobN++;
          _s.setScalar(sc);
        }
      }
    }
    // hand the counts to three
    let calls = 0, tris = 0;
    for (const b of this.order) {
      const m = b.mesh;
      m.count = b.n;
      m.visible = b.n > 0;
      if (!b.n) continue;
      calls++; tris += b.n * b.tris;
      upd(m.instanceMatrix, b.n * 16); upd(b.pose, b.n); upd(b.fx, b.n * 4); upd(b.tint, b.n * 3);
    }
    this.blobs.count = blobN;
    this.blobs.visible = blobN > 0;
    if (blobN) { calls++; tris += blobN * 2; upd(this.blobs.instanceMatrix, blobN * 16); upd(this.blobShade, blobN); }
    this.last = {
      alive, drawn, dying, culled, copies, calls, triangles: tris, byLod, standIns,
      kinds: this.library.built().length, pending: this.library.pending().length,
      ms: performance.now() - t0, buildMs, lod: this.lod,
    };
  }

  private seeOne(e: CrowdFoe, now: number): void {
    const r = this.roster.see(e, now);
    if (!this.asked.has(r.art)) { this.asked.add(r.art); this.library.need([r.art]); }
  }

  info(): CrowdInfo { return { ...this.last, byLod: [...this.last.byLod] as [number, number, number] }; }

  dispose(): void {
    for (const b of this.order) { this.object.remove(b.mesh); b.mesh.dispose(); (b.mesh.material as THREE.Material).dispose(); }
    this.order.length = 0; this.batches.clear();
    this.object.remove(this.blobs); this.blobs.geometry.dispose(); (this.blobs.material as THREE.Material).dispose(); this.blobs.dispose();
  }
}

function upd(a: THREE.BufferAttribute, n: number): void {
  a.clearUpdateRanges();
  a.addUpdateRange(0, n);
  a.needsUpdate = true;
}
