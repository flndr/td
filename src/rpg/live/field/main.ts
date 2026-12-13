// A preview of the fight as one live 3D scene, for the owner's phone: the game's board as the ground, real tower
// models on its pads, real enemy models walking the lane, and two cameras: an overview one circles, moves and
// zooms, and a first-person one that sits on a tower as its operator. The fight here is a stand-in (towers shoot
// what comes into range, enemies fall and come again), not the game's rules: it is there to show the view.
// Built by vite.livefield.config.ts into dist-livefield/index.html (one file).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildPath } from '../../../path';
import { COLS, ROWS } from '../../../config';
import boardUrl from '../../../../public/art/rpg/world/board-dark-1nplgbcj.webp';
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
import * as SecMissile from '../../../../art/rpg/secondary/missile.js';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { trooper, drone, hoverBike, walker } from '../../../../art/rpg/world/units.js';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { juggernaut, bulwarkNext } from '../../../../art/rpg/world/next/heavy-energy.js';

interface HeadBuild { head: THREE.Group; muzzles?: THREE.Object3D[]; hp: unknown }
interface WeaponModule { SCALE?: number; HEADS: Record<string, { name: string; build(): HeadBuild }> }
interface SecondaryModule { NAME: string; build(hp: unknown): THREE.Group }
const WEAPONS = { gunner: Gunner, cannon: Cannon, missile: Missile, railgun: Railgun, arc: Arc, beam: Beam, plasma: Plasma } as unknown as Record<string, WeaponModule>;
const SECONDS = { arc: SecArc, missile: SecMissile } as unknown as Record<string, SecondaryModule>;

/* ---------------------------------------------------------------- merging: a model becomes a handful of draw calls */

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
const cloneOf = (g: THREE.Group): THREE.Group => { const o = new THREE.Group(); for (const m of g.children) o.add((m as THREE.Mesh).clone()); return o; };

/* ---------------------------------------------------------------- the renderer and the world */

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
// the art kit's own tone curve, so paint and light strips keep the colours of the game's pictures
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

// The sky: dark above, a cold glow along the horizon; the ground fades into that glow with the distance.
const HORIZON = 0x22344f;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070c16);
const fog = new THREE.Fog(HORIZON, 40, 130);
scene.fog = fog;
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#060a13'); gr.addColorStop(0.36, '#0b1322'); gr.addColorStop(0.47, '#1a2a43'); gr.addColorStop(0.5, '#2b4163');
  gr.addColorStop(0.52, '#22344f'); gr.addColorStop(1, '#22344f');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  dome.renderOrder = -1;
  scene.add(dome);
}
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.24;

const t0 = (CAM.turn * Math.PI) / 180;
const Fwd = new THREE.Vector3(Math.sin(t0), 0, -Math.cos(t0)), Rgt = new THREE.Vector3(Math.cos(t0), 0, Math.sin(t0));
const se = (SUN.elev * Math.PI) / 180, sa = (SUN.az * Math.PI) / 180;
const hz = Fwd.clone().multiplyScalar(Math.cos(sa)).addScaledVector(Rgt, Math.sin(sa));
const sunDir = new THREE.Vector3(hz.x * Math.cos(se), Math.sin(se), hz.z * Math.cos(se));
const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.94, 0.84), 3.1 * Math.PI);
sun.castShadow = true;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -9.5; sc.right = 9.5; sc.top = 9.5; sc.bottom = -9.5; sc.near = 1; sc.far = 60;
sc.updateProjectionMatrix();
sun.position.copy(sunDir).multiplyScalar(30);
scene.add(sun, sun.target, new THREE.HemisphereLight(new THREE.Color(0.78, 0.86, 1.0), new THREE.Color(0.16, 0.17, 0.2), 2.0));

// The board: the game's own board picture laid flat on the ground. One tile is one unit; the picture spans the
// ten columns and the fourteen rows with half a tile of margin above and below.
const W2 = COLS / 2, H2 = ROWS / 2;
const world = (bx: number, by: number, out = new THREE.Vector3()): THREE.Vector3 => out.set(bx - W2, 0, by - H2);
const boardTex = new THREE.TextureLoader().load(boardUrl);
boardTex.colorSpace = THREE.SRGBColorSpace;
boardTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const board = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS + 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.92, metalness: 0.05 }));
board.receiveShadow = true;
scene.add(board);
const land = new THREE.Mesh(new THREE.PlaneGeometry(360, 360).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 1 }));
land.position.y = -0.01; land.receiveShadow = true;
scene.add(land);
// Far blocks of the works around the field, so the eye has something to measure the distance by.
{
  const n = 70, blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x161d2a, roughness: 0.9, metalness: 0.2 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc3 = new THREE.Vector3(), ps = new THREE.Vector3();
  let seed = 7;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = 21 + rnd() * 32;
    ps.set(Math.cos(a) * d * 0.85, 0, Math.sin(a) * d);
    sc3.set(1.2 + rnd() * 3.5, 0.8 + rnd() * rnd() * 7, 1.2 + rnd() * 3.5);
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd() * 0.6);
    blocks.setMatrixAt(i, m.compose(ps, q, sc3));
  }
  scene.add(blocks);
}

/* ---------------------------------------------------------------- towers */

interface Kind { weapon: string; spec: string; secondary: string | null; rate: number; dmg: number; reach: number; colour: number; thick: number }
// what a stand-in shot of each gun looks like and does here (not the game's numbers)
const KINDS: Kind[] = [
  { weapon: 'gunner', spec: 'rapid', secondary: 'arc', rate: 9, dmg: 5, reach: 2.9, colour: 0xffb347, thick: 0.012 },
  { weapon: 'cannon', spec: 'heavy', secondary: null, rate: 0.8, dmg: 80, reach: 3.3, colour: 0xff8a1c, thick: 0.035 },
  { weapon: 'railgun', spec: 'plain', secondary: null, rate: 0.5, dmg: 140, reach: 4.6, colour: 0x9fe8ff, thick: 0.03 },
  { weapon: 'gunner', spec: 'plain', secondary: null, rate: 5, dmg: 7, reach: 2.8, colour: 0xffb347, thick: 0.012 },
  { weapon: 'beam', spec: 'plain', secondary: null, rate: 30, dmg: 1.6, reach: 3.0, colour: 0x2fe4ff, thick: 0.02 },
  { weapon: 'missile', spec: 'plain', secondary: null, rate: 0.9, dmg: 60, reach: 3.8, colour: 0xff6a2a, thick: 0.03 },
  { weapon: 'plasma', spec: 'plain', secondary: null, rate: 1.4, dmg: 34, reach: 2.7, colour: 0xff4fd8, thick: 0.035 },
  { weapon: 'arc', spec: 'plain', secondary: null, rate: 2.2, dmg: 22, reach: 2.6, colour: 0xb9a6ff, thick: 0.018 },
  { weapon: 'gunner', spec: 'heavy', secondary: 'missile', rate: 3, dmg: 16, reach: 3.0, colour: 0xffb347, thick: 0.018 },
  { weapon: 'cannon', spec: 'plain', secondary: null, rate: 1, dmg: 55, reach: 3.1, colour: 0xff8a1c, thick: 0.03 },
  { weapon: 'gunner', spec: 'precision', secondary: null, rate: 1.2, dmg: 60, reach: 4.2, colour: 0xffd9a0, thick: 0.014 },
  { weapon: 'railgun', spec: 'plain', secondary: null, rate: 0.5, dmg: 140, reach: 4.6, colour: 0x9fe8ff, thick: 0.03 },
];
interface Tower {
  kind: Kind; name: string; root: THREE.Group; turn: THREE.Group; yaw: number; cool: number;
  muzzle: THREE.Vector3; eye: THREE.Vector3; target: Foe | null;
}
const partCache = new Map<string, { turn: THREE.Group; name: string; muzzle: THREE.Vector3; eye: THREE.Vector3 }>();
let baseParts: THREE.Group | null = null;
function towerParts(k: Kind): { turn: THREE.Group; name: string; muzzle: THREE.Vector3; eye: THREE.Vector3 } {
  const key = `${k.weapon}/${k.spec}/${k.secondary}`;
  let p = partCache.get(key);
  if (p) return p;
  const W = WEAPONS[k.weapon], H = W.HEADS[k.spec] ?? W.HEADS.plain;
  const h = H.build();
  const g = new THREE.Group();
  g.add(h.head);
  if (k.secondary && SECONDS[k.secondary]) g.add(SECONDS[k.secondary].build(h.hp));
  for (const ch of g.children) ch.scale.setScalar(W.SCALE ?? 1);
  g.updateMatrixWorld(true);
  // where shots leave (the first muzzle of the model, else the front of its box) and where the operator's eye sits
  const box = new THREE.Box3().setFromObject(g);
  const muzzle = new THREE.Vector3(0, (box.min.y + box.max.y) / 2, box.max.z);
  if (h.muzzles && h.muzzles[0]) h.muzzles[0].getWorldPosition(muzzle);
  // well above the roof, over the pivot: the gun lies below and ahead, the field beyond it
  const eye = new THREE.Vector3(0, box.max.y + 0.17, Math.max(0, Math.min(0.12, box.max.z * 0.12)));
  p = { turn: merged(g), name: `${H.name}${k.secondary ? ` + ${SECONDS[k.secondary]?.NAME ?? k.secondary}` : ''}`, muzzle, eye };
  partCache.set(key, p);
  return p;
}
function makeTower(k: Kind, c: number, r: number): Tower {
  const p = towerParts(k);
  if (!baseParts) baseParts = merged(makeBase() as THREE.Group);
  const root = cloneOf(baseParts), turn = cloneOf(p.turn);
  turn.position.set(PIVOT[0], PIVOT[1], PIVOT[2]);
  root.add(turn);
  world(c + 0.5, r + 0.5, root.position);
  scene.add(root);
  return { kind: k, name: p.name, root, turn, yaw: 0, cool: Math.random(), muzzle: p.muzzle, eye: p.eye, target: null };
}

/* ---------------------------------------------------------------- the lane and who walks it */

const path = buildPath();
const isLane = (c: number, r: number): boolean => c >= 0 && c < COLS && r >= 0 && r < ROWS && path.blocked[r * COLS + c] === 1;
// pads beside the lane, away from the board's corners where its painted scenery stands
const PADS: [number, number][] = [[2, 3], [5, 1], [7, 3], [9, 4], [3, 4], [6, 6], [0, 6], [2, 9], [5, 7], [7, 9], [9, 10], [5, 10]]
  .filter(([c, r]) => !isLane(c, r)) as [number, number][];
const towers: Tower[] = PADS.map(([c, r], i) => makeTower(KINDS[i % KINDS.length], c, r));

interface FoeKind { name: string; build(phase: number): THREE.Object3D; frames: number; stride: number; speed: number; hp: number; hit: number; poses?: THREE.Group[] }
const FOES: FoeKind[] = [
  { name: 'Grunt', build: trooper, frames: 4, stride: 0.42, speed: 0.62, hp: 60, hit: 0.2 },
  { name: 'Swarm', build: drone, frames: 4, stride: 0.36, speed: 0.95, hp: 22, hit: 0.14 },
  { name: 'Runner', build: () => hoverBike(), frames: 1, stride: 1, speed: 1.5, hp: 40, hit: 0.16 },
  { name: 'Bulwark', build: bulwarkNext, frames: 4, stride: 0.44, speed: 0.42, hp: 260, hit: 0.28 },
  { name: 'Juggernaut', build: juggernaut, frames: 4, stride: 0.5, speed: 0.36, hp: 520, hit: 0.36 },
  { name: 'Walker', build: walker, frames: 4, stride: 0.7, speed: 0.4, hp: 900, hit: 0.45 },
];
function poses(k: FoeKind): THREE.Group[] {
  if (!k.poses) k.poses = Array.from({ length: k.frames }, (_, i) => merged(k.build(i / k.frames)));
  return k.poses;
}
interface Foe { kind: FoeKind; root: THREE.Group; frames: THREE.Group[]; d: number; hp: number; off: number; dying: number; pos: THREE.Vector3 }
const foes: Foe[] = [];
const pp = { x: 0, y: 0, hx: 0, hy: 0 };
function spawn(k: FoeKind): void {
  const root = new THREE.Group();
  const frames = poses(k).map((g) => { const c = cloneOf(g); c.visible = false; root.add(c); return c; });
  scene.add(root);
  foes.push({ kind: k, root, frames, d: 0, hp: k.hp, off: (Math.random() - 0.5) * 0.42, dying: 0, pos: new THREE.Vector3() });
}
// a wave that never ends: mostly small ones, now and then something heavy
const ORDER = [0, 1, 1, 0, 2, 0, 1, 3, 0, 1, 2, 0, 0, 4, 1, 1, 0, 2, 3, 0, 1, 0, 5];
let nextSpawn = 0.3, order = 0;

/* ---------------------------------------------------------------- shots: a streak from the muzzle to the target */

interface Streak { mesh: THREE.Mesh; life: number; max: number }
const streakGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
const streaks: Streak[] = [];
const streakMats = new Map<number, THREE.MeshBasicMaterial>();
const flashes: { mesh: THREE.Mesh; life: number }[] = [];
const flashGeo = new THREE.SphereGeometry(1, 10, 8);
function streak(from: THREE.Vector3, to: THREE.Vector3, colour: number, thick: number, life: number): void {
  let mat = streakMats.get(colour);
  if (!mat) { mat = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.95, fog: false }); streakMats.set(colour, mat); }
  let s = streaks.find((x) => x.life <= 0);
  if (!s) { s = { mesh: new THREE.Mesh(streakGeo, mat), life: 0, max: 1 }; s.mesh.frustumCulled = false; scene.add(s.mesh); streaks.push(s); }
  s.mesh.material = mat;
  s.mesh.position.copy(from);
  s.mesh.lookAt(to);
  s.mesh.scale.set(thick, thick, from.distanceTo(to));
  s.mesh.visible = true;
  s.life = s.max = life;
}
function flash(at: THREE.Vector3, colour: number, size: number): void {
  let f = flashes.find((x) => x.life <= 0);
  if (!f) { f = { mesh: new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, fog: false })), life: 0 }; scene.add(f.mesh); flashes.push(f); }
  (f.mesh.material as THREE.MeshBasicMaterial).color.setHex(colour);
  f.mesh.position.copy(at);
  f.mesh.scale.setScalar(size);
  f.mesh.visible = true;
  f.life = 0.16;
}

/* ---------------------------------------------------------------- cameras: the overview and the operator's seat */

const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 220);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.maxPolarAngle = Math.PI / 2 - 0.05;
controls.minDistance = 2; controls.maxDistance = 48;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
let home = 20;
function overview(): void {
  const v = (camera.fov * Math.PI) / 360, h2 = Math.atan(Math.tan(v) * camera.aspect);
  const d = Math.max((W2 + 1.4) / Math.tan(h2), (H2 * 0.78 + 1) / Math.tan(v)) * 0.98;
  const e = (CAM.elev * Math.PI) / 180;
  camera.position.set(0, Math.sin(e) * d, Math.cos(e) * d - 0.4);
  controls.target.set(0, 0, -0.4);
  controls.update();
  home = d;
}

let seat: Tower | null = null;       // the tower the player sits on, or null in the overview
let own = false;                     // false: the tower aims and the player looks along; true: the player aims
let lookYaw = 0, lookPitch = -0.16;  // where the player looks: relative to the gun while the tower aims, absolute while the player aims
let lastTouch = 0;
const FP_FOV = 72;
function sit(t: Tower | null): void {
  seat = t;
  controls.enabled = !t;
  camera.fov = t ? FP_FOV : 36;
  camera.updateProjectionMatrix();
  // from a seat the haze begins close by; from above the whole field is clear
  fog.near = t ? 9 : 40; fog.far = t ? 62 : 130;
  if (t) { lookYaw = own ? t.yaw : 0; lookPitch = -0.16; } else overview();
  refresh();
}

// looking around from the seat: one finger (or the mouse) turns the head; while the player aims, the gun follows
let drag: { id: number; x: number; y: number; moved: number } | null = null;
canvas.addEventListener('pointerdown', (ev) => { drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: 0 }; });
canvas.addEventListener('pointermove', (ev) => {
  if (!drag || drag.id !== ev.pointerId) return;
  const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  drag.x = ev.clientX; drag.y = ev.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (!seat) return;
  const k = (FP_FOV * Math.PI / 180) / Math.max(320, window.innerHeight);
  lookYaw -= dx * k * 1.15;
  lookPitch = Math.max(-0.9, Math.min(0.5, lookPitch - dy * k * 1.15));
  lastTouch = performance.now();
});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitPoint = new THREE.Vector3(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3);
canvas.addEventListener('pointerup', (ev) => {
  const d = drag; drag = null;
  if (!d || d.moved > 10 || seat) return;
  // a tap in the overview: sit on the tower under the finger
  ndc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (!ray.ray.intersectPlane(groundPlane, hitPoint)) return;
  let best: Tower | null = null, bd = 0.75;
  for (const t of towers) { const dd = Math.hypot(t.root.position.x - hitPoint.x, t.root.position.z - hitPoint.z); if (dd < bd) { bd = dd; best = t; } }
  if (best) sit(best);
});
canvas.addEventListener('pointercancel', () => { drag = null; });

/* ---------------------------------------------------------------- the buttons and the read-out */

const hud = document.createElement('div'); hud.className = 'hud';
const hint = document.createElement('div'); hint.className = 'hint';
const cross = document.createElement('div'); cross.className = 'cross';
const bar = document.createElement('div'); bar.className = 'bar';
app.append(hud, cross, hint, bar);
function refresh(): void {
  bar.innerHTML = '';
  clearRow();
  const add = (label: string, tap: () => void): void => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', tap); bar.appendChild(b); };
  cross.style.display = seat ? 'block' : 'none';
  if (!seat) {
    hint.textContent = 'Tap a tower to sit on it. One finger: circle. Two fingers: move and zoom.';
    add('Sit on a tower', () => sit(towers[0]));
    add('Reset view', overview);
    return;
  }
  const s = seat;
  hint.textContent = own ? `${s.name}: you aim. Drag to turn the gun; it fires at what is in your sights.` : `${s.name}: the tower aims. Drag to look around.`;
  add('Previous', () => sit(towers[(towers.indexOf(s) + towers.length - 1) % towers.length]));
  add('Next', () => sit(towers[(towers.indexOf(s) + 1) % towers.length]));
  add(own ? 'Tower aims' : 'I aim', () => { own = !own; lookYaw = own ? s.yaw + lookYaw : 0; refresh(); });
  add('Overview', () => sit(null));
  bar.classList.add('row');
}
function clearRow(): void { bar.classList.remove('row');
}

const maxSharp = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
let ratio = Math.min(2, maxSharp);
function resize(): void {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, true);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', () => { resize(); if (!seat) overview(); });
resize();
overview();
refresh();

/* ---------------------------------------------------------------- every frame */

const TURN = 3.2; // radians a second
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
function muzzleWorld(t: Tower, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(t.muzzle).applyAxisAngle(THREE.Object3D.DEFAULT_UP, t.yaw).add(t.turn.position).add(t.root.position);
}
function step(dt: number): void {
  // who comes
  nextSpawn -= dt;
  if (nextSpawn <= 0 && foes.length < 46) { spawn(FOES[ORDER[order++ % ORDER.length]]); nextSpawn = 0.55 + Math.random() * 0.5; }
  for (let i = foes.length - 1; i >= 0; i--) {
    const f = foes[i];
    if (f.dying > 0) {
      f.dying -= dt;
      f.root.scale.setScalar(Math.max(0.001, f.dying / 0.22));
      if (f.dying <= 0) { scene.remove(f.root); foes.splice(i, 1); }
      continue;
    }
    f.d += f.kind.speed * dt;
    if (f.d >= path.len) { scene.remove(f.root); foes.splice(i, 1); continue; }
    path.at(f.d, f.off, pp);
    world(pp.x, pp.y, f.pos);
    f.root.position.copy(f.pos);
    f.root.rotation.y = Math.atan2(pp.hx, pp.hy);
    const n = f.frames.length, cur = n > 1 ? Math.floor((f.d / f.kind.stride) * n) % n : 0;
    for (let k = 0; k < n; k++) f.frames[k].visible = k === cur;
  }
  // who shoots
  for (const t of towers) {
    const mine = seat === t && own;
    const tp = t.root.position;
    let best: Foe | null = null, score = -1;
    for (const f of foes) {
      if (f.dying > 0) continue;
      const dx = f.pos.x - tp.x, dz = f.pos.z - tp.z, dist = Math.hypot(dx, dz);
      if (dist > t.kind.reach) continue;
      if (mine) {
        // the player's sights: the foe nearest to the line of the gun, within a few degrees
        const off = Math.abs(wrap(Math.atan2(dx, dz) - t.yaw));
        if (off < 0.11 && (best === null || off < score)) { best = f; score = off; }
      } else if (f.d > score) { best = f; score = f.d; }
    }
    t.target = best;
    if (mine) t.yaw = lookYaw;
    else if (best) {
      const d = wrap(Math.atan2(best.pos.x - tp.x, best.pos.z - tp.z) - t.yaw), s = TURN * dt;
      t.yaw += Math.abs(d) < s ? d : Math.sign(d) * s;
    }
    t.turn.rotation.y = t.yaw;
    t.cool -= dt;
    if (!best || t.cool > 0) continue;
    if (!mine && Math.abs(wrap(Math.atan2(best.pos.x - tp.x, best.pos.z - tp.z) - t.yaw)) > 0.09) continue;
    t.cool = 1 / t.kind.rate;
    muzzleWorld(t, v1);
    v2.copy(best.pos); v2.y += best.kind.hit;
    streak(v1, v2, t.kind.colour, t.kind.thick, t.kind.rate > 20 ? 0.05 : 0.07);
    if (t.kind.dmg >= 30) flash(v2, t.kind.colour, 0.1 + t.kind.dmg / 900);
    best.hp -= t.kind.dmg;
    if (best.hp <= 0) best.dying = 0.22;
  }
  for (const s of streaks) if (s.life > 0) { s.life -= dt; if (s.life <= 0) s.mesh.visible = false; }
  for (const f of flashes) if (f.life > 0) { f.life -= dt; (f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, f.life / 0.16); f.mesh.scale.multiplyScalar(1 + dt * 5); if (f.life <= 0) f.mesh.visible = false; }
}

let last = performance.now(), acc = 0, frames = 0, worst = 0;
function frame(now: number): void {
  const ms = now - last, dt = Math.min(0.05, ms / 1000);
  last = now;
  step(dt);
  if (seat) {
    const t = seat;
    // while the tower aims, a look to the side drifts back to the gun once the finger has been away for a moment
    if (!own && !drag && now - lastTouch > 1400) { lookYaw *= Math.max(0, 1 - dt * 3); lookPitch += (-0.16 - lookPitch) * Math.min(1, dt * 3); }
    const yaw = own ? lookYaw : t.yaw + lookYaw;
    v1.copy(t.eye).applyAxisAngle(THREE.Object3D.DEFAULT_UP, t.yaw).add(t.turn.position).add(t.root.position);
    camera.position.copy(v1);
    eul.set(lookPitch, yaw + Math.PI, 0); // a camera looks down its -Z; a head's nose is +Z
    camera.quaternion.copy(q1.setFromEuler(eul));
    const want = maxSharp;
    if (want !== ratio) { ratio = want; resize(); }
  } else {
    controls.update();
    // full sharpness only when the view is close (the owner's rule)
    const dist = camera.position.distanceTo(controls.target);
    const want = dist < home * 0.6 ? maxSharp : dist > home * 0.72 ? Math.min(2, maxSharp) : ratio;
    if (want !== ratio) { ratio = want; resize(); }
  }
  renderer.render(scene, camera);
  acc += ms; frames++; if (ms > worst) worst = ms;
  if (acc >= 500) {
    const i = renderer.info.render;
    hud.textContent = `${Math.round((frames * 1000) / acc)} frames a second (slowest ${Math.round(worst)} ms) · ${towers.length} towers, ${foes.length} enemies · ${i.calls} draw calls · ${Math.round(i.triangles / 1000)}k triangles · ${ratio}x`;
    acc = 0; frames = 0; worst = 0;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for the checks of this page
(window as unknown as { __field: unknown }).__field = {
  info: () => ({ towers: towers.length, foes: foes.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, seat: seat ? seat.name : null, own }),
  sit: (i: number | null) => sit(i === null ? null : towers[i % towers.length]),
  aim: (on: boolean) => { own = on; if (seat) lookYaw = on ? seat.yaw : 0; refresh(); },
};
