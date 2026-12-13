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
export { SHADOW_LAYER, MIN_CASTER } from './models';

export { allKinds, disposeModels } from './models';

/* ---------------------------------------------------------------- towers */

/** One tower in the caller's scene. Geometry and materials are shared by every tower of its kind; the handle
 *  owns only its groups (and the ghost's materials while it is a ghost). */
export interface Tower3 {
  readonly kind: TowerKind;
  readonly key: string;
  /** Add this to your scene and place it: position = the foot (tile centre, y 0). Its rotation stays yours;
   *  the aim below turns the head only. */
  readonly object: THREE.Group;
  /** The turning group (head and second weapon), at the pivot. */
  readonly turn: THREE.Group;
  /** The base's meshes (a child at the tower's own scale and lift). makeTowerBases() hides it and draws it
   *  instanced. */
  readonly base: THREE.Group;
  /** True while it is a ghost (setGhost with a number). */
  readonly ghost: boolean;
  /** Barrels (muzzles) of this combination, in the art's fixed order. */
  readonly barrels: number;
  /** Aim: radians on the ground, 0 = east (+x), positive toward south (+z): the fight's angle with board y as z
   *  (the same numbers as TowerView.angle). The head turns to exactly this angle. */
  setAim(angle: number): void;
  /** Growth with level, 1 to 1.3: uniform scale about the foot. */
  setGrow(g: number): void;
  /** Whole tower raised by this many tiles (the selected tower); 0 to put it down. */
  setLift(y: number): void;
  /** Head and second weapon pushed back along the aim by this many tiles (a shot's kick); 0 at rest. */
  setRecoil(d: number): void;
  /** A ghost (placing): drawn see-through at this opacity, casting no shadow; null: solid again. */
  setGhost(alpha: number | null): void;
  /** World positions of the muzzles at the current aim, growth, lift and recoil (into out, made if absent). The
   *  object's world matrix is brought up to date first. */
  muzzles(out?: THREE.Vector3[]): THREE.Vector3[];
  /** World box of what is drawn at the current aim (from the model's extreme points; tight to about a hundredth
   *  of a tile). box.max.y is the top. */
  box(out?: THREE.Box3): THREE.Box3;
  /** Removes it from its parent and frees its own materials (the shared geometry stays for other towers). */
  dispose(): void;
}

/** Builds the models of these combinations now (milliseconds each; at the start of a fight), so makeTower never
 *  has to. Combinations whose art is missing are skipped (makeTower then throws for them). */
export function prepareTowers(kinds: readonly TowerKind[]): void {
  for (const k of kinds) { try { modelOf(k); } catch { /* reported by makeTower */ } }
}

/** Milliseconds each combination took to build, and its triangles and draw calls (meshes), by kindKey. */
export function buildStats(): Record<string, { ms: number; triangles: number; shadowTriangles: number; meshes: number; casters: number }> {
  return Object.fromEntries([...builtModels()].map((m) => {
    const drawn = [...m.base, ...m.turn].filter((x) => x.layers.mask !== 1 << SHADOW_LAYER).length;
    return [m.key, { ms: Math.round(m.ms * 100) / 100, triangles: m.triangles, shadowTriangles: m.shadowTriangles, meshes: drawn, casters: m.base.length + m.turn.length - drawn }];
  }));
}

const ghostMats = new Map<string, THREE.Material>();
function ghostOf(m: THREE.Material): THREE.Material {
  let g = ghostMats.get(m.uuid);
  if (!g) {
    g = m.clone();
    g.onBeforeCompile = m.onBeforeCompile;
    g.customProgramCacheKey = m.customProgramCacheKey;
    g.transparent = true; g.depthWrite = false;
    ghostMats.set(m.uuid, g);
  }
  return g;
}

/** A tower of a combination (spec: 'plain' or a head of the weapon, as headSpec() of src/rpg/art.ts gives).
 *  Throws when the art has no such weapon or second weapon. */
export function makeTower(kind: TowerKind): Tower3 {
  const model: Model = modelOf(kind);
  const object = new THREE.Group();
  object.name = `tower ${model.key}`;
  const inner = new THREE.Group();
  const turn = new THREE.Group();
  turn.position.set(PIVOT[0], PIVOT[1], PIVOT[2]);
  const meshes: THREE.Mesh[] = [];
  const copy = (m: THREE.Mesh, to: THREE.Group): void => {
    const c = new THREE.Mesh(m.geometry, m.material);
    c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.layers.mask = m.layers.mask;
    to.add(c);
    if (c.layers.mask === 1 << SHADOW_LAYER) casters.push(c); else meshes.push(c);
  };
  const casters: THREE.Mesh[] = [];
  const baseGroup = new THREE.Group();
  inner.add(baseGroup);
  for (const m of model.base) copy(m, baseGroup);
  for (const m of model.turn) copy(m, turn);
  inner.add(turn);
  object.add(inner);
  const solid = meshes.map((m) => m.material as THREE.Material);
  let aim = 0, recoil = 0, ghost = false;
  const place = (): void => {
    // nose +Z turned to the ground direction (cos a, sin a) in x, z
    const yaw = Math.atan2(Math.cos(aim), Math.sin(aim));
    turn.rotation.y = yaw;
    const g = inner.scale.x || 1;
    turn.position.set(PIVOT[0] - (Math.cos(aim) * recoil) / g, PIVOT[1], PIVOT[2] - (Math.sin(aim) * recoil) / g);
  };
  const v = new THREE.Vector3();
  const handle: Tower3 = {
    kind: { ...kind }, key: model.key, object, turn, base: baseGroup, barrels: model.muzzles.length / 3,
    get ghost() { return ghost; },
    setAim(a) { aim = a; place(); },
    setGrow(gr) { inner.scale.setScalar(gr > 0 ? gr : 1); place(); },
    setLift(y) { inner.position.y = y; },
    setRecoil(d) { recoil = d; place(); },
    setGhost(alpha) {
      ghost = alpha !== null;
      meshes.forEach((m, i) => {
        if (alpha === null) { m.material = solid[i]; return; }
        const g = ghostOf(solid[i]);
        g.opacity = alpha;
        m.material = g;
      });
      for (const c of casters) c.visible = alpha === null;
    },
    muzzles(out = []) {
      object.updateWorldMatrix(true, true);
      const n = model.muzzles.length / 3;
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

/** Every tower's base (the same model for all) drawn instanced: about ten draw calls for all bases together
 *  instead of ten per tower. Add `object` to the scene once and call update(towers) each frame before rendering
 *  (after the towers were placed, aimed, grown and lifted); it hides each tower's own base and draws it here.
 *  A ghost keeps its own (see-through) base. A tower left out of update() shows its own base again. */
export interface TowerBases {
  readonly object: THREE.Group;
  update(towers: readonly Tower3[]): void;
  dispose(): void;
}
export function makeTowerBases(max = 256): TowerBases {
  const probe = makeTower({ weapon: 'gunner', spec: 'plain', secondary: null });
  const object = new THREE.Group();
  object.name = 'tower bases';
  const inst: THREE.InstancedMesh[] = [];
  for (const c of probe.base.children) {
    const m = c as THREE.Mesh;
    const im = new THREE.InstancedMesh(m.geometry, m.material, max);
    im.castShadow = m.castShadow; im.receiveShadow = m.receiveShadow; im.layers.mask = m.layers.mask;
    im.frustumCulled = false; im.count = 0;
    object.add(im);
    inst.push(im);
  }
  probe.dispose();
  let held: Tower3[] = [];
  return {
    object,
    update(towers) {
      for (const t of held) t.base.visible = true;
      held = [];
      let n = 0;
      for (const t of towers) {
        if (t.ghost || n >= max) continue;
        t.base.visible = false;
        t.object.updateWorldMatrix(true, true);
        for (const im of inst) im.setMatrixAt(n, t.base.matrixWorld);
        held.push(t);
        n++;
      }
      for (const im of inst) { im.count = n; im.instanceMatrix.needsUpdate = true; }
    },
    dispose() { for (const t of held) t.base.visible = true; held = []; object.removeFromParent(); for (const im of inst) im.dispose(); },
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
  /** Something that casts a shadow turned or moved: draw the shadow map once in the next render. */
  moved(): void;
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
    moved() { renderer.shadowMap.needsUpdate = true; },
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
