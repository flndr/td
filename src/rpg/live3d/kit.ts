// The tower kit for any three.js scene (part of the 3D chunk: pulls in three.js and art/rpg/). The scene is the
// caller's; this gives it towers and the light the baked pictures were made with.
//
// World convention (the 3D fight): one tile is one world unit in both ground directions (square tiles), x east,
// z south (the board's y), y up; a tower's foot (the centre of its ground tile) at y 0. Tile (c, r) has its centre
// at (c + 0.5, 0, r + 0.5).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { TowerKind } from './index';
import { SUN } from './math';
import { builtModels, modelOf, PIVOT, SHADOW_LAYER, type Model } from './models';
import { ghostMaterial } from './palette';
export { SHADOW_LAYER, MIN_CASTER, FAR_SMALL, LEAST_SMALL, type TowerDetail, setTowerDetail, towerDetail, setShadowDetail, shadowDetail } from './models';

export { allKinds, disposeModels } from './models';

/* ---------------------------------------------------------------- towers */

/** Options of aimAt. With dt the head turns and tips at most at these rates (radians a second); without dt it is
 *  put on the solution at once. */
export interface AimOptions {
  dt?: number;
  turnRate?: number;
  tipRate?: number;
  /** Tip limits, radians, positive is the nose down (defaults -0.3 up to 0.6 down, as the field preview). */
  tipUp?: number;
  tipDown?: number;
}
export const TURN_RATE = 3.4, TIP_RATE = 2.4, TIP_UP = 0.3, TIP_DOWN = 0.6;

/** One tower in the caller's scene. Geometry and the one material are shared by every tower; the handle owns only
 *  its groups. It works the same whether its parts are drawn by itself or by makeTowerBases / makeTowerHeads. */
export interface Tower3 {
  readonly kind: TowerKind;
  readonly key: string;
  /** Add this to your scene and place it: position = the foot (tile centre, y 0). Keep its rotation and scale at
   *  rest (aim, growth and lift are the handle's). */
  readonly object: THREE.Group;
  /** The turning group (head and second weapon), at the pivot: rotation (tip, turn, 0) in order YXZ. */
  readonly turn: THREE.Group;
  /** The base's meshes (makeTowerBases hides this group and draws it instanced). */
  readonly base: THREE.Group;
  /** The turning part's meshes, a child of turn at rest (makeTowerHeads hides it and draws it instanced). */
  readonly head: THREE.Group;
  /** True while it is a ghost (setGhost with a number). */
  readonly ghost: boolean;
  /** Barrels (muzzles) of this combination, in the art's fixed order. */
  readonly barrels: number;
  /** The current turn (the fight's angle on the ground: 0 east, +x; positive toward south, +z) and tip (radians,
   *  positive is the nose down). */
  readonly angle: number;
  readonly tip: number;
  /** Turn only, to the fight's angle on the ground; the tip stays. */
  setAim(angle: number): void;
  /** Turn and tip directly. */
  setTurn(angle: number, tip: number): void;
  /** Turns and tips the head so that the line through its muzzles passes through this world point (the tip solved
   *  from the muzzles' height above the pivot, the turn from their offset to the side). A point nearer than near()
   *  is aimed at as if it stood at that distance. Returns how far the head still is from the solution (radians,
   *  the larger of turn and tip); above zero for good when the point is beyond the tip's limits or too near. */
  aimAt(point: THREE.Vector3, o?: AimOptions): number;
  /** The barrel's direction in the world (unit length) at the current turn and tip. */
  barrelDirection(out?: THREE.Vector3): THREE.Vector3;
  /** True when the line from the muzzles' centre along the barrel passes within `within` radians of the point. */
  onTarget(point: THREE.Vector3, within?: number): boolean;
  /** Ground distance (world) from the tower's centre to its muzzles: nothing nearer can be shot at. */
  near(): number;
  /** Growth with level, 1 to 1.3: uniform scale about the foot. */
  setGrow(g: number): void;
  /** Whole tower raised by this many tiles (the selected tower); 0 to put it down. */
  setLift(y: number): void;
  /** Head and second weapon pushed back along the barrel by this many tiles (a shot's kick); 0 at rest. */
  setRecoil(d: number): void;
  /** A ghost (placing): drawn see-through at this opacity (shared by all ghosts), casting no shadow; null:
   *  solid again. */
  setGhost(alpha: number | null): void;
  /** World positions of the muzzles at the current turn, tip, growth, lift and recoil (into out). */
  muzzles(out?: THREE.Vector3[]): THREE.Vector3[];
  /** World box of what is drawn at the current pose (from the model's extreme points). box.max.y is the top. */
  box(out?: THREE.Box3): THREE.Box3;
  /** Removes it from its parent (the shared geometry stays for other towers). */
  dispose(): void;
}

/** Builds the models of these combinations now (milliseconds each; at the start of a fight), so makeTower never
 *  has to. Combinations whose art is missing are skipped (makeTower then throws for them). */
export function prepareTowers(kinds: readonly TowerKind[]): void {
  for (const k of kinds) { try { modelOf(k); } catch { /* reported by makeTower */ } }
}

export interface BuildStat { ms: number; triangles: number; farTriangles: number; leastTriangles: number; shadowTriangles: number; shadowFull: number; meshes: number; casters: number }
/** Per combination (kindKey): milliseconds to build, triangles drawn (full and far detail), shadow triangles
 *  ('boxes' and 'full'), drawn meshes and shadow meshes (each one draw call when drawn alone). */
export function buildStats(): Record<string, BuildStat> {
  return Object.fromEntries([...builtModels()].map((m) => {
    const drawn = [...m.base, ...m.turn].filter((x) => x.layers.mask !== 1 << SHADOW_LAYER).length;
    return [m.key, { ms: Math.round(m.ms * 100) / 100, triangles: m.triangles, farTriangles: m.farTriangles, leastTriangles: m.leastTriangles, shadowTriangles: m.shadowTriangles, shadowFull: m.shadowFull, meshes: drawn, casters: m.base.length + m.turn.length - drawn }];
  }));
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const step = (from: number, to: number, max: number): number => { const d = to - from; return Math.abs(d) <= max ? to : from + Math.sign(d) * max; };

/** A tower of a combination (spec: 'plain' or a head of the weapon, as headSpec() of src/rpg/art.ts gives).
 *  Throws when the art has no such weapon or second weapon. */
export function makeTower(kind: TowerKind): Tower3 {
  const model: Model = modelOf(kind);
  const object = new THREE.Group();
  object.name = `tower ${model.key}`;
  const inner = new THREE.Group();
  const turn = new THREE.Group();
  turn.rotation.order = 'YXZ';
  const head = new THREE.Group();
  turn.add(head);
  const baseGroup = new THREE.Group();
  inner.add(baseGroup, turn);
  object.add(inner);
  const meshes: THREE.Mesh[] = [], casters: THREE.Mesh[] = [];
  const copy = (m: THREE.Mesh, to: THREE.Group): void => {
    const c = new THREE.Mesh(m.geometry, m.material);
    c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.layers.mask = m.layers.mask;
    to.add(c);
    if (c.layers.mask === 1 << SHADOW_LAYER) casters.push(c); else meshes.push(c);
  };
  for (const m of model.base) copy(m, baseGroup);
  for (const m of model.turn) copy(m, head);
  const solid = meshes.map((m) => m.material as THREE.Material);
  // the muzzles' centre in turn space: its height above the pivot sets the tip, its offset to the side the turn
  const n = model.muzzles.length / 3;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += model.muzzles[i * 3] / n; cy += model.muzzles[i * 3 + 1] / n; cz += model.muzzles[i * 3 + 2] / n; }
  let yaw = Math.PI / 2, tip = 0, recoil = 0, ghost = false;
  const place = (): void => {
    turn.rotation.set(tip, yaw, 0);
    // recoil along the barrel: nose +Z after the tip and the turn
    const g = inner.scale.x || 1, k = recoil / g;
    const dx = Math.sin(yaw) * Math.cos(tip), dy = -Math.sin(tip), dz = Math.cos(yaw) * Math.cos(tip);
    turn.position.set(PIVOT[0] - dx * k, PIVOT[1] - dy * k, PIVOT[2] - dz * k);
  };
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(), q = new THREE.Vector3(), c0 = new THREE.Vector3();
  const centre = (out: THREE.Vector3): THREE.Vector3 => { object.updateWorldMatrix(true, true); return out.set(cx, cy, cz).applyMatrix4(turn.matrixWorld); };
  const handle: Tower3 = {
    kind: { ...kind }, key: model.key, object, turn, base: baseGroup, head, barrels: n,
    get ghost() { return ghost; },
    get angle() { return Math.atan2(Math.cos(yaw), Math.sin(yaw)); },
    get tip() { return tip; },
    // nose +Z turned to the ground direction (cos a, sin a) in x, z
    setAim(a) { yaw = Math.atan2(Math.cos(a), Math.sin(a)); place(); },
    setTurn(a, t) { yaw = Math.atan2(Math.cos(a), Math.sin(a)); tip = t; place(); },
    aimAt(point, o = {}) {
      // the point in the tower's own space (growth and lift undone), from the pivot
      object.updateWorldMatrix(true, true);
      q.copy(point).applyMatrix4(inv.copy(inner.matrixWorld).invert());
      const dx = q.x - PIVOT[0], dz = q.z - PIVOT[2], h = q.y - PIVOT[1];
      let dh = Math.hypot(dx, dz);
      const nearL = Math.hypot(cx, cz) + 0.02;
      const yaw0 = dh > 1e-6 ? Math.atan2(dx, dz) : yaw;
      if (dh < nearL) dh = nearL;
      const side = Math.max(-1, Math.min(1, cx / dh));
      const wantYaw = yaw0 - Math.asin(side);
      const d = Math.sqrt(Math.max(1e-8, dh * dh - cx * cx));
      const R = Math.max(1e-4, Math.hypot(d, h));
      const solved = Math.asin(Math.max(-1, Math.min(1, cy / R))) - Math.atan2(h, d);
      const wantTip = Math.max(-(o.tipUp ?? TIP_UP), Math.min(o.tipDown ?? TIP_DOWN, solved));
      if (o.dt === undefined) { yaw = wantYaw; tip = wantTip; }
      else {
        yaw = yaw + wrap(step(0, wrap(wantYaw - yaw), (o.turnRate ?? TURN_RATE) * o.dt));
        tip = step(tip, wantTip, (o.tipRate ?? TIP_RATE) * o.dt);
      }
      place();
      // against the solution itself: beyond the tip's limits (or too near) the head cannot get there
      const tooNear = Math.hypot(dx, dz) < nearL ? Math.atan2(nearL - Math.hypot(dx, dz), R) : 0;
      return Math.max(Math.abs(wrap(wantYaw - yaw)), Math.abs(solved - tip), tooNear);
    },
    barrelDirection(out = new THREE.Vector3()) {
      object.updateWorldMatrix(true, true);
      return out.set(0, 0, 1).transformDirection(turn.matrixWorld);
    },
    onTarget(point, within = 0.02) {
      centre(c0);
      handle.barrelDirection(v);
      q.copy(point).sub(c0);
      const l = q.length();
      if (l < 1e-6) return false;
      return Math.acos(Math.max(-1, Math.min(1, q.dot(v) / l))) <= within;
    },
    near() { return Math.hypot(cx, cz) * (inner.scale.x || 1); },
    setGrow(gr) { inner.scale.setScalar(gr > 0 ? gr : 1); place(); },
    setLift(y) { inner.position.y = y; },
    setRecoil(d) { recoil = d; place(); },
    setGhost(alpha) {
      ghost = alpha !== null;
      if (alpha !== null) ghostMaterial.opacity = alpha;
      meshes.forEach((m, i) => { m.material = alpha === null ? solid[i] : ghostMaterial; });
      for (const c of casters) c.visible = alpha === null;
    },
    muzzles(out = []) {
      object.updateWorldMatrix(true, true);
      for (let i = 0; i < n; i++) {
        const p = out[i] ?? (out[i] = new THREE.Vector3());
        p.set(model.muzzles[i * 3], model.muzzles[i * 3 + 1], model.muzzles[i * 3 + 2]).applyMatrix4(turn.matrixWorld);
      }
      out.length = n;
      return out;
    },
    box(out = new THREE.Box3()) {
      object.updateWorldMatrix(true, true);
      out.makeEmpty();
      const H = model.baseHull, T = model.turnHull;
      for (let i = 0; i < H.length; i += 3) out.expandByPoint(v.set(H[i], H[i + 1], H[i + 2]).applyMatrix4(inner.matrixWorld));
      for (let i = 0; i < T.length; i += 3) out.expandByPoint(v.set(T[i], T[i + 1], T[i + 2]).applyMatrix4(turn.matrixWorld));
      return out;
    },
    dispose() { object.removeFromParent(); },
  };
  place();
  return handle;
}

/** One instanced batch: a drawn mesh and its shadow mesh, grown when full. */
interface Batch { drawn: THREE.InstancedMesh; caster: THREE.InstancedMesh | null; cap: number }
function batchOf(meshes: readonly THREE.Mesh[], cap: number, into: THREE.Group, name: string): Batch {
  let drawn: THREE.InstancedMesh | null = null, caster: THREE.InstancedMesh | null = null;
  for (const m of meshes) {
    const im = new THREE.InstancedMesh(m.geometry, m.material as THREE.Material, cap);
    im.castShadow = m.castShadow; im.receiveShadow = m.receiveShadow; im.layers.mask = m.layers.mask;
    im.count = 0; im.name = name;
    into.add(im);
    if (im.layers.mask === 1 << SHADOW_LAYER) caster = im; else drawn = im;
  }
  if (!drawn) throw new Error('a tower part without a drawn mesh');
  return { drawn, caster, cap };
}
function grow(b: Batch, into: THREE.Group, name: string): Batch {
  const n = batchOf([b.drawn, ...(b.caster ? [b.caster] : [])], b.cap * 2, into, name);
  for (const [from, to] of [[b.drawn, n.drawn], [b.caster, n.caster]] as const) {
    if (!from || !to) continue;
    (to.instanceMatrix.array as Float32Array).set(from.instanceMatrix.array as Float32Array);
    from.removeFromParent(); from.dispose();
  }
  return n;
}
/** Bounding sphere of a batch from its instances' places and the part's own radius (for the cameras' culling). */
function bound(im: THREE.InstancedMesh, n: number): void {
  const geo = im.geometry;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const r0 = geo.boundingSphere!.radius, a = im.instanceMatrix.array as Float32Array;
  const s = im.boundingSphere ?? (im.boundingSphere = new THREE.Sphere());
  if (!n) { s.center.set(0, 0, 0); s.radius = 0; return; }
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, k = 1;
  for (let i = 0; i < n; i++) {
    const o = i * 16, x = a[o + 12], y = a[o + 13], z = a[o + 14];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    k = Math.max(k, Math.hypot(a[o], a[o + 1], a[o + 2]));
  }
  s.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  s.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + r0 * k + Math.hypot(...geo.boundingSphere!.center.toArray()) * k;
}

/** Instanced drawing of towers' parts: add `object` to the scene root once (keep it at rest) and call
 *  update(towers) each frame before rendering, after the towers were placed, aimed, grown and lifted. It hides
 *  each tower's own meshes and draws them here; a ghost keeps its own; a tower left out shows its own again. */
export interface TowerBatches {
  readonly object: THREE.Group;
  update(towers: readonly Tower3[]): void;
  /** Draw calls this batch set costs a camera pass (and the shadow pass) at the last update. */
  calls(): { drawn: number; shadow: number };
  dispose(): void;
}

/** Every tower's base (the same model for all): one draw call for all bases, one for their shadow. */
export function makeTowerBases(max = 64): TowerBatches {
  const probe = makeTower({ weapon: 'gunner', spec: 'plain', secondary: null });
  const object = new THREE.Group();
  object.name = 'tower bases';
  let b = batchOf(probe.base.children as THREE.Mesh[], max, object, 'tower bases');
  probe.dispose();
  let held: Tower3[] = [];
  return {
    object,
    update(towers) {
      for (const t of held) t.base.visible = true;
      held = [];
      let n = 0;
      for (const t of towers) {
        if (t.ghost) continue;
        if (n >= b.cap) b = grow(b, object, 'tower bases');
        t.base.visible = false;
        t.object.updateWorldMatrix(true, true);
        b.drawn.setMatrixAt(n, t.base.matrixWorld);
        b.caster?.setMatrixAt(n, t.base.matrixWorld);
        held.push(t);
        n++;
      }
      for (const im of [b.drawn, b.caster]) if (im) { im.count = n; im.instanceMatrix.needsUpdate = true; bound(im, n); }
    },
    calls() { return { drawn: b.drawn.count ? 1 : 0, shadow: b.caster && b.caster.count ? 1 : 0 }; },
    dispose() { for (const t of held) t.base.visible = true; held = []; object.removeFromParent(); b.drawn.dispose(); b.caster?.dispose(); },
  };
}

/** Every tower's turning part, one batch per combination: towers of the same combination in one draw call (and
 *  one for their shadow), each with its own turn, tip, recoil, growth and lift. */
export function makeTowerHeads(cap = 4): TowerBatches {
  const object = new THREE.Group();
  object.name = 'tower heads';
  const batches = new Map<string, Batch>();
  const counts = new Map<string, number>();
  let held: Tower3[] = [];
  return {
    object,
    update(towers) {
      for (const t of held) t.head.visible = true;
      held = [];
      counts.clear();
      for (const t of towers) {
        if (t.ghost) continue;
        let b = batches.get(t.key);
        if (!b) { b = batchOf(t.head.children as THREE.Mesh[], cap, object, `tower heads ${t.key}`); batches.set(t.key, b); }
        const n = counts.get(t.key) ?? 0;
        if (n >= b.cap) { b = grow(b, object, `tower heads ${t.key}`); batches.set(t.key, b); }
        t.head.visible = false;
        t.object.updateWorldMatrix(true, true);
        b.drawn.setMatrixAt(n, t.head.matrixWorld);
        b.caster?.setMatrixAt(n, t.head.matrixWorld);
        counts.set(t.key, n + 1);
        held.push(t);
      }
      for (const [key, b] of batches) {
        const n = counts.get(key) ?? 0;
        for (const im of [b.drawn, b.caster]) if (im) { im.count = n; im.instanceMatrix.needsUpdate = n > 0; im.visible = n > 0; if (n) bound(im, n); }
      }
    },
    calls() {
      let drawn = 0, shadow = 0;
      for (const b of batches.values()) { if (b.drawn.count) drawn++; if (b.caster?.count) shadow++; }
      return { drawn, shadow };
    },
    dispose() {
      for (const t of held) t.head.visible = true;
      held = [];
      object.removeFromParent();
      for (const b of batches.values()) { b.drawn.dispose(); b.caster?.dispose(); }
      batches.clear();
    },
  };
}

/* ---------------------------------------------------------------- light and the tone curve */

let toned = false;
/** The kit's own tone curve (art/kit/engine.js: the brightest channel through the curve and the colour scaled
 *  with it, a quarter per channel), so lit paint and light strips keep the colours of the baked pictures.
 *  Sets the renderer to it; exposure 0.65 is the towers' (art/rpg/render.js TOWER_LOOK). */
export function useKitTone(renderer: THREE.WebGLRenderer, exposure = 0.65): void {
  if (!toned) {
    toned = true;
    THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
      'vec3 CustomToneMapping( vec3 color ) { return color; }',
      `float kitTone( float x ) { x = max( 0.0, x ); return min( 1.0, ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ) ); }
  vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure;
    float m = max( max( color.r, color.g ), max( color.b, 1e-6 ) );
    return 0.75 * color * ( kitTone( m ) / m ) + 0.25 * vec3( kitTone( color.r ), kitTone( color.g ), kitTone( color.b ) );
  }`,
    );
  }
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

/** Direction toward the sun in the square world (x east, z south, y up): the bake's sun (art/kit/core.js SUN:
 *  46 degrees high, from the board's north-west), unit length. */
export function sunDirection(out = new THREE.Vector3()): THREE.Vector3 {
  const e = (SUN.elev * Math.PI) / 180, a = (SUN.az * Math.PI) / 180;
  // azimuth from board north (-z) toward board east (+x)
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
}

export interface LightRig {
  /** The sun: one directional light with a soft shadow map. */
  sun: THREE.DirectionalLight;
  /** The sky: a hemisphere light (cool above, dark below). */
  sky: THREE.HemisphereLight;
  /** Points the sun's shadow at a part of the ground: centre and radius in tiles (everything that casts or
   *  receives a shadow inside it). Call when the view moves far; the shadow map's size stays. */
  fit(center: THREE.Vector3, radius: number): void;
  /** The sun's shadow map drawn every frame (true, three.js's default) or only after moved() (false): a still
   *  board, or a frame where nothing turned or moved, then costs no shadow pass. */
  shadowEveryFrame(on: boolean): void;
  /** Something that casts a shadow turned or moved: draw the shadow map again (at once, or with shadowHz at the
   *  next update() that the rate allows). */
  moved(): void;
  /** With the option shadowHz: call once a frame before rendering (now: performance.now()). Draws the shadow
   *  map in this frame when something moved since it was last drawn and at least 1 / shadowHz seconds have
   *  passed. Returns true when it will be drawn. Without shadowHz it does nothing. */
  update(now: number): boolean;
  /** Times the shadow map was drawn (for the read-outs). */
  shadowDraws(): number;
  /** Takes the lights and the environment out of the scene and frees them. */
  dispose(): void;
}
export interface RigOptions {
  /** Shadow map px (square; default 2048, 1024 for "low"). */
  shadowSize?: number;
  /** Softness of the shadow's edge in shadow map texels (default 3). */
  softness?: number;
  /** Environment reflections' strength (the bake's 0.24). */
  env?: number;
  /** The area the sun's shadow first covers (default: the whole 10 x 14 board). */
  center?: THREE.Vector3;
  radius?: number;
  /** Shadow map drawn only when something moved (moved()) and at most this many times a second (update()).
   *  Absent: every frame, as three.js does by default. */
  shadowHz?: number;
  /** Direction toward the sun (default sunDirection(): the square world's). The stills use the kit's own. */
  sunDir?: THREE.Vector3;
}

/** The light of the baked pictures as one rig, added to the caller's scene: a sun with a soft shadow (the bake's
 *  direction and colour), a sky light, and the environment reflections (RoomEnvironment at 0.24). Sets the
 *  renderer's shadow map on (PCF) and the kit's tone curve. One shadowed light only: iPhones have 16 texture
 *  units a shader. */
export function addLightRig(scene: THREE.Scene, renderer: THREE.WebGLRenderer, o: RigOptions = {}): LightRig {
  useKitTone(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.environment = env;
  scene.environmentIntensity = o.env ?? 0.24;
  const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.94, 0.84), 3.1 * Math.PI);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = o.softness ?? 3;
  // the shadow pass draws layer 0 (anything of the caller's that casts) and the towers' own shadow meshes
  sun.shadow.camera.layers.set(0);
  sun.shadow.camera.layers.enable(SHADOW_LAYER);
  const size = o.shadowSize ?? 2048;
  sun.shadow.mapSize.set(size, size);
  const sky = new THREE.HemisphereLight(new THREE.Color(0.78, 0.86, 1.0), new THREE.Color(0.16, 0.17, 0.2), 2.0);
  scene.add(sun, sun.target, sky);
  const dir = (o.sunDir ?? sunDirection()).clone().normalize();
  const hz = o.shadowHz && o.shadowHz > 0 ? o.shadowHz : 0;
  let pending = true, last = -Infinity, draws = 0;
  if (hz) renderer.shadowMap.autoUpdate = false;
  const fit = (c: THREE.Vector3, r: number): void => {
    const sc = sun.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.1; sc.far = r * 4 + 4;
    sc.updateProjectionMatrix();
    sun.target.position.copy(c);
    sun.position.copy(c).addScaledVector(dir, r * 2 + 2);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
  };
  fit(o.center ?? new THREE.Vector3(5, 0, 7), o.radius ?? 9);
  return {
    sun, sky, fit,
    shadowEveryFrame(on) { renderer.shadowMap.autoUpdate = on; if (!on) renderer.shadowMap.needsUpdate = true; },
    moved() { if (hz) pending = true; else renderer.shadowMap.needsUpdate = true; },
    update(now) {
      if (!hz) { if (renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate) draws++; return renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate; }
      if (pending && now - last >= 1000 / hz - 1) { pending = false; last = now; renderer.shadowMap.needsUpdate = true; draws++; return true; }
      return false;
    },
    shadowDraws() { return draws; },
    dispose() {
      scene.remove(sun, sun.target, sky);
      sun.shadow.map?.dispose(); sun.dispose(); sky.dispose();
      if (scene.environment === env) scene.environment = null;
      env.dispose();
    },
  };
}

export { nextSharp, stageScale, SHARP_ON, SHARP_OFF } from './math';
/** The owner's rule "Sharpness only needed when zooming in": the renderer's pixel ratio for a device ratio, at
 *  most 2 at the normal view and the device's own (up to 3) once zoomed in (sharp: nextSharp() of math.ts with
 *  its two thresholds, so it does not flip back and forth). Change the drawing buffer only when this changes. */
export function pixelRatioFor(dpr: number, sharp: boolean): number {
  const d = Math.max(1, dpr || 1);
  return sharp ? Math.min(3, d) : Math.min(2, d);
}
