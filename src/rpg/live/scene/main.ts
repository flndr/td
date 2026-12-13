// A live three.js scene with the game's real tower models (art/rpg/), for the owner's phone: no pictures are made,
// every frame is drawn from the 3D models. One finger circles the camera, two fingers move and zoom. The heads
// turn towards a point that wanders, to any angle. Read-outs: frames a second, draw calls, triangles.
// Built by vite.livescene.config.ts into dist-livescene/index.html (one file).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// @ts-ignore: plain ES modules of the art, no declarations
import { base as makeBase, PIVOT } from '../../../../art/rpg/base.js';
// @ts-ignore: plain ES module of the art kit, no declarations
import { SUN, CAM } from '../../../../art/kit/core.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Gunner from '../../../../art/rpg/weapons/gunner.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Cannon from '../../../../art/rpg/weapons/cannon.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Missile from '../../../../art/rpg/weapons/missile.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Railgun from '../../../../art/rpg/weapons/railgun.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Arc from '../../../../art/rpg/weapons/arc.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Beam from '../../../../art/rpg/weapons/beam.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as Plasma from '../../../../art/rpg/weapons/plasma.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecArc from '../../../../art/rpg/secondary/arc.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecCannon from '../../../../art/rpg/secondary/cannon.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecMissile from '../../../../art/rpg/secondary/missile.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as SecPlasma from '../../../../art/rpg/secondary/plasma.js';

interface HeadBuild { head: THREE.Group; hp: unknown }
interface WeaponModule { SCALE?: number; HEADS: Record<string, { name: string; build(): HeadBuild }> }
interface SecondaryModule { NAME: string; build(hp: unknown): THREE.Group }
const WEAPONS: Record<string, WeaponModule> = { gunner: Gunner, cannon: Cannon, missile: Missile, railgun: Railgun, arc: Arc, beam: Beam, plasma: Plasma } as unknown as Record<string, WeaponModule>;
const SECONDS: Record<string, SecondaryModule> = { arc: SecArc, cannon: SecCannon, missile: SecMissile, plasma: SecPlasma } as unknown as Record<string, SecondaryModule>;

interface Kind { weapon: string; spec: string; secondary: string | null }
/** The first eight: one of every gun, and a Gunner with a second weapon. */
const FIRST: Kind[] = [
  { weapon: 'gunner', spec: 'plain', secondary: null },
  { weapon: 'gunner', spec: 'rapid', secondary: 'arc' },
  { weapon: 'cannon', spec: 'heavy', secondary: null },
  { weapon: 'missile', spec: 'plain', secondary: null },
  { weapon: 'railgun', spec: 'plain', secondary: null },
  { weapon: 'arc', spec: 'plain', secondary: null },
  { weapon: 'beam', spec: 'plain', secondary: null },
  { weapon: 'plasma', spec: 'plain', secondary: null },
];
/** Every head of every gun, and some with a second weapon: what a larger board draws from. */
function allKinds(): Kind[] {
  const out: Kind[] = [...FIRST];
  const have = new Set(out.map((k) => `${k.weapon}/${k.spec}/${k.secondary}`));
  const secs = Object.keys(SECONDS);
  let s = 0;
  for (const [weapon, m] of Object.entries(WEAPONS)) for (const spec of Object.keys(m.HEADS)) {
    const plain: Kind = { weapon, spec, secondary: null };
    if (!have.has(`${weapon}/${spec}/null`)) { out.push(plain); have.add(`${weapon}/${spec}/null`); }
    const sec = secs[s++ % secs.length];
    if (sec !== weapon && !have.has(`${weapon}/${spec}/${sec}`)) { out.push({ weapon, spec, secondary: sec }); have.add(`${weapon}/${spec}/${sec}`); }
  }
  return out;
}

/* ---------------------------------------------------------------- one tower: a base that stands and a part that turns */

/** Many small meshes of one material become one mesh: a tower is then a handful of draw calls instead of hundreds.
 *  The result has the group's own transform; meshes that cannot be merged (other attributes) stay as they are. */
function merged(group: THREE.Object3D): THREE.Group {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry || Array.isArray(m.material)) return;
    let g = m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    const cast = !m.userData.noShadow;
    const key = `${m.material.uuid}|${cast}|${Object.keys(g.attributes).sort().join(',')}`;
    let b = buckets.get(key);
    if (!b) { b = { mat: m.material, cast, geos: [] }; buckets.set(key, b); }
    b.geos.push(g);
  });
  const out = new THREE.Group();
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

interface Tower { root: THREE.Group; turn: THREE.Group; yaw: number; name: string }
const partCache = new Map<string, THREE.Group>();
/** The merged turning part of a kind and the merged base, made once and shared by every tower of that kind. */
function parts(k: Kind): { turn: THREE.Group; base: THREE.Group; name: string } {
  const W = WEAPONS[k.weapon];
  const H = W.HEADS[k.spec] ?? W.HEADS.plain;
  const key = `${k.weapon}/${k.spec}/${k.secondary}`;
  let turn = partCache.get(key);
  if (!turn) {
    const h = H.build();
    const g = new THREE.Group();
    g.add(h.head);
    if (k.secondary && SECONDS[k.secondary]) g.add(SECONDS[k.secondary].build(h.hp));
    for (const ch of g.children) ch.scale.setScalar(W.SCALE ?? 1);
    turn = merged(g);
    partCache.set(key, turn);
  }
  let base = partCache.get('base');
  if (!base) { base = merged(makeBase() as THREE.Group); partCache.set('base', base); }
  return { turn, base, name: `${H.name}${k.secondary ? ` + ${SECONDS[k.secondary]?.NAME ?? k.secondary}` : ''}` };
}
function makeTower(k: Kind): Tower {
  const p = parts(k);
  const root = new THREE.Group(), turn = new THREE.Group();
  // the meshes share geometry and material with every other tower of the kind; only the groups are new
  for (const m of p.base.children) { const c = (m as THREE.Mesh).clone(); root.add(c); }
  for (const m of p.turn.children) { const c = (m as THREE.Mesh).clone(); turn.add(c); }
  turn.position.set(PIVOT[0], PIVOT[1], PIVOT[2]);
  root.add(turn);
  return { root, turn, yaw: 0, name: p.name };
}

/* ---------------------------------------------------------------- the scene */

const app = document.getElementById('app')!;
app.innerHTML = '';
const canvas = document.createElement('canvas');
app.appendChild(canvas);
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  app.innerHTML = `<p class="msg">This device or browser gives no WebGL, so the 3D scene cannot be shown here. (${String(e)})</p>`;
  throw e;
}

// The kit's own tone curve (art/kit/engine.js: the brightest channel through the curve, the colour scaled with it,
// a quarter per channel), so lit paint and light strips keep the colours the baked pictures have.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `float kitTone( float x ) { x = max( 0.0, x ); return min( 1.0, ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ) ); }
  vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure;
    float m = max( max( color.r, color.g ), max( color.b, 1e-6 ) );
    return 0.75 * color * ( kitTone( m ) / m ) + 0.25 * vec3( kitTone( color.r ), kitTone( color.g ), kitTone( color.b ) );
  }`,
);
renderer.toneMapping = THREE.CustomToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a111e);
scene.fog = new THREE.Fog(0x0a111e, 26, 60);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.24;

// the bake's sun (direction and colour) as one light with a soft shadow, and its sky dome as a hemisphere light
const e0 = (CAM.elev * Math.PI) / 180, t0 = (CAM.turn * Math.PI) / 180;
void e0;
const Fwd = new THREE.Vector3(Math.sin(t0), 0, -Math.cos(t0)), Rgt = new THREE.Vector3(Math.cos(t0), 0, Math.sin(t0));
const se = (SUN.elev * Math.PI) / 180, sa = (SUN.az * Math.PI) / 180;
const hz = Fwd.clone().multiplyScalar(Math.cos(sa)).addScaledVector(Rgt, Math.sin(sa));
const sunDir = new THREE.Vector3(hz.x * Math.cos(se), Math.sin(se), hz.z * Math.cos(se));
const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.94, 0.84), 3.1 * Math.PI);
sun.castShadow = true;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.012;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
const sky = new THREE.HemisphereLight(new THREE.Color(0.78, 0.86, 1.0), new THREE.Color(0.16, 0.17, 0.2), 2.0);
scene.add(sky);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x141b28, roughness: 1, metalness: 0 }));
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(80, 80, 0x2a3850, 0x1d2738);
grid.position.y = 0.002;
(grid.material as THREE.Material).transparent = true;
(grid.material as THREE.Material).opacity = 0.55;
scene.add(grid);

// what the heads look at
const mark = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff8a1c }));
scene.add(mark);

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false; // two fingers move the view along the ground
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 1.2;
controls.maxDistance = 55;
controls.zoomSpeed = 0.9;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

/* ---------------------------------------------------------------- the towers on the ground */

const KINDS = allKinds();
const field = new THREE.Group();
scene.add(field);
let towers: Tower[] = [];
let extent = 4, halfW = 3, halfD = 3;
function place(n: number): void {
  field.clear();
  towers = [];
  // a tall screen gets a narrow, deep field; a wide one the other way round
  const tall = window.innerHeight > window.innerWidth;
  const cols = tall ? (n <= 8 ? 3 : n <= 24 ? 4 : 8) : (n <= 8 ? 4 : n <= 24 ? 6 : 12);
  const rows = Math.ceil(n / cols);
  const gap = 1.7;
  halfW = (cols * gap) / 2; halfD = (rows * gap) / 2;
  for (let i = 0; i < n; i++) {
    const t = makeTower(n <= 8 ? FIRST[i % FIRST.length] : KINDS[i % KINDS.length]);
    const c = i % cols, r = Math.floor(i / cols);
    t.root.position.set((c - (cols - 1) / 2) * gap, 0, (r - (rows - 1) / 2) * gap);
    field.add(t.root);
    towers.push(t);
  }
  extent = (Math.max(cols, rows) * gap) / 2 + 1.2;
  // the sun's shadow covers the field
  const sc = sun.shadow.camera;
  sc.left = -extent; sc.right = extent; sc.top = extent; sc.bottom = -extent; sc.near = 0.5; sc.far = extent * 6;
  sc.updateProjectionMatrix();
  sun.position.copy(sunDir).multiplyScalar(extent * 3);
  sun.target.position.set(0, 0, 0);
  const size = n > 24 ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
}
function resetView(): void {
  // the game's own view: 50 degrees above the ground, turned 30 degrees, from as far as shows the whole field
  const v = (camera.fov * Math.PI) / 360, hz2 = Math.atan(Math.tan(v) * camera.aspect);
  const reach = Math.hypot(halfW, halfD * 0.55) + 0.7; // turned 30 degrees, the field's corners reach about this far sideways
  const d = Math.max(reach / Math.tan(hz2), (halfD * 0.95 + 1.2) / Math.tan(v)) * 0.86 + 0.4;
  const e = (CAM.elev * Math.PI) / 180, t = (CAM.turn * Math.PI) / 180;
  camera.position.set(-Math.sin(t) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(t) * Math.cos(e) * d);
  controls.target.set(0, 0.25, 0);
  controls.update();
  home = d;
}

/* ---------------------------------------------------------------- the few buttons and the read-out */

const hud = document.createElement('div');
hud.className = 'hud';
const hint = document.createElement('div');
hint.className = 'hint';
hint.textContent = 'One finger: circle. Two fingers: move and zoom.';
const bar = document.createElement('div');
bar.className = 'bar';
app.append(hud, hint, bar);
function button(label: () => string, tap: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  const show = (): void => { b.textContent = label(); };
  b.addEventListener('click', () => { tap(); show(); });
  show();
  bar.appendChild(b);
  return b;
}
const COUNTS = [8, 24, 96];
const maxSharp = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
// Sharpness: full device pixels are only worth their cost when the view is zoomed in (the owner's rule). "Auto"
// draws at up to 2x from afar and at the device's own ratio once the camera is close.
let count = 8, turning = true, shadows = true, sharp: number | 'auto' = 'auto', ratio = Math.min(2, maxSharp), home = 10;
button(() => `${count} towers`, () => { count = COUNTS[(COUNTS.indexOf(count) + 1) % COUNTS.length]; place(count); resetView(); });
button(() => (turning ? 'Heads turn' : 'Heads still'), () => { turning = !turning; });
button(() => (shadows ? 'Shadows on' : 'Shadows off'), () => { shadows = !shadows; sun.castShadow = shadows; });
button(() => (sharp === 'auto' ? 'Sharpness auto' : `Sharpness ${sharp}x`), () => { sharp = sharp === 'auto' ? 1 : sharp >= maxSharp ? 'auto' : sharp + 1; if (sharp !== 'auto') ratio = sharp; else ratio = Math.min(2, maxSharp); resize(); });
button(() => 'Reset view', resetView);

function resize(): void {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, true);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

place(count);
resize();
resetView();

/* ---------------------------------------------------------------- every frame */

let last = performance.now(), acc = 0, frames = 0, fps = 0, worst = 0, clock = 0;
const aim = new THREE.Vector3();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  const ms = now - last;
  last = now;
  clock += dt;
  // the point wanders around and through the field
  const R = extent * 0.9;
  aim.set(Math.cos(clock * 0.45) * R, 0.35, Math.sin(clock * 0.7) * R * 0.8);
  mark.position.copy(aim);
  mark.visible = turning;
  if (turning) for (const t of towers) {
    const want = Math.atan2(aim.x - t.root.position.x, aim.z - t.root.position.z); // a head's nose is +Z
    let d = want - t.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const step = 2.6 * dt; // radians a second, as a turret would
    t.yaw += Math.abs(d) < step ? d : Math.sign(d) * step;
    t.turn.rotation.y = t.yaw;
  }
  controls.update();
  if (sharp === 'auto') {
    // close: the device's own pixels; far: at most 2x. Two thresholds, so the buffer is not remade back and forth.
    const dist = camera.position.distanceTo(controls.target);
    const want = dist < home * 0.6 ? maxSharp : dist > home * 0.72 ? Math.min(2, maxSharp) : ratio;
    if (want !== ratio) { ratio = want; resize(); }
  }
  renderer.render(scene, camera);
  acc += ms; frames++;
  if (ms > worst) worst = ms;
  if (acc >= 500) {
    fps = (frames * 1000) / acc;
    const i = renderer.info.render;
    hud.textContent = `${Math.round(fps)} frames a second (slowest ${Math.round(worst)} ms) · ${towers.length} towers · ${i.calls} draw calls · ${Math.round(i.triangles / 1000)}k triangles · drawn at ${ratio}x`;
    acc = 0; frames = 0; worst = 0;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for the checks of this page
(window as unknown as { __scene: unknown }).__scene = { info: () => ({ fps, towers: towers.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, kinds: KINDS.length }) };
