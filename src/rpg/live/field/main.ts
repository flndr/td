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
// How a stand-in shot of a gun flies here: a bolt that travels down the barrel's line, a ray that is there at once
// (Railgun, Arc), or a beam that stays while the gun is on its target. Not the game's numbers.
type Shot = 'bolt' | 'ray' | 'beam';
const shotOf = (k: Kind): { shot: Shot; speed: number; len: number } =>
  k.weapon === 'beam' ? { shot: 'beam', speed: 0, len: 0 }
    : k.weapon === 'railgun' || k.weapon === 'arc' ? { shot: 'ray', speed: 0, len: 0 }
      : k.weapon === 'cannon' ? { shot: 'bolt', speed: 14, len: 0.3 }
        : k.weapon === 'missile' ? { shot: 'bolt', speed: 8, len: 0.28 }
          : k.weapon === 'plasma' ? { shot: 'bolt', speed: 10, len: 0.15 }
            : { shot: 'bolt', speed: 24, len: 0.6 };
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
/** A tower. Its head turns (yaw) AND tips (pitch) about the pivot, so the barrel's line can pass through a target
 *  on the ground. muzzles: where shots leave, in the head's own frame (nose +Z, origin at the pivot). */
interface Tower {
  kind: Kind; name: string; root: THREE.Group; turn: THREE.Group; pivot: THREE.Vector3;
  yaw: number; pitch: number; cool: number; onTarget: boolean;
  muzzles: THREE.Vector3[]; muzzleY: number; near: number; nextMuzzle: number; eye: THREE.Vector3; target: Foe | null; beam: THREE.Mesh | null;
}
interface Parts { turn: THREE.Group; name: string; muzzles: THREE.Vector3[]; eye: THREE.Vector3 }
const partCache = new Map<string, Parts>();
let baseParts: THREE.Group | null = null;
function towerParts(k: Kind): Parts {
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
  const box = new THREE.Box3().setFromObject(g);
  // every muzzle of the model; a model without any fires from the middle of its front
  const muzzles = (h.muzzles ?? []).map((m) => m.getWorldPosition(new THREE.Vector3()));
  if (!muzzles.length) muzzles.push(new THREE.Vector3(0, (box.min.y + box.max.y) / 2, box.max.z));
  // the operator's eye: well above the roof, over the pivot; the gun lies below and ahead, the field beyond it
  const eye = new THREE.Vector3(0, box.max.y + 0.17, Math.max(0, Math.min(0.12, box.max.z * 0.12)));
  p = { turn: merged(g), name: `${H.name}${k.secondary ? ` + ${SECONDS[k.secondary]?.NAME ?? k.secondary}` : ''}`, muzzles, eye };
  partCache.set(key, p);
  return p;
}
function makeTower(k: Kind, c: number, r: number): Tower {
  const p = towerParts(k);
  if (!baseParts) baseParts = merged(makeBase() as THREE.Group);
  const root = cloneOf(baseParts), turn = cloneOf(p.turn);
  turn.position.set(PIVOT[0], PIVOT[1], PIVOT[2]);
  turn.rotation.order = 'YXZ'; // turn first, then tip
  root.add(turn);
  world(c + 0.5, r + 0.5, root.position);
  scene.add(root);
  const muzzleY = p.muzzles.reduce((a, m) => a + m.y, 0) / p.muzzles.length;
  return { kind: k, name: p.name, root, turn, pivot: root.position.clone().add(turn.position), yaw: 0, pitch: 0, cool: Math.random(), onTarget: false,
    muzzles: p.muzzles, muzzleY, near: Math.max(...p.muzzles.map((m) => m.z)) + 0.3, nextMuzzle: 0, eye: p.eye, target: null, beam: null };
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

/* ---------------------------------------------------------------- shots: they leave the muzzle along the barrel's line */

interface Streak { mesh: THREE.Mesh; life: number; max: number }
const streakGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5); // from its origin along +Z
const streaks: Streak[] = [];
const shotMats = new Map<number, THREE.MeshBasicMaterial>();
const shotMat = (colour: number): THREE.MeshBasicMaterial => {
  let m = shotMats.get(colour);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.95, fog: false }); shotMats.set(colour, m); }
  return m;
};
const flashes: { mesh: THREE.Mesh; life: number }[] = [];
const flashGeo = new THREE.SphereGeometry(1, 10, 8);
const tmpTo = new THREE.Vector3();
/** The thinnest a shot may be drawn, in tiles: about two pixels of the screen at the distance the camera looks
 *  from, so that from high above a bolt is still a clear streak leaving its barrel. Set every frame. */
let minThick = 0;
/** A line of light from a point along a direction, for a moment (a ray) or for one frame (a beam). */
function lineAlong(mesh: THREE.Mesh, from: THREE.Vector3, dir: THREE.Vector3, len: number, thick: number): void {
  mesh.position.copy(from);
  mesh.lookAt(tmpTo.copy(from).add(dir));
  const th = Math.max(thick, minThick);
  mesh.scale.set(th, th, Math.max(0.001, len));
  mesh.visible = true;
}
function ray(from: THREE.Vector3, dir: THREE.Vector3, len: number, colour: number, thick: number, life: number): void {
  let s = streaks.find((x) => x.life <= 0);
  if (!s) { s = { mesh: new THREE.Mesh(streakGeo, shotMat(colour)), life: 0, max: 1 }; s.mesh.frustumCulled = false; scene.add(s.mesh); streaks.push(s); }
  s.mesh.material = shotMat(colour);
  lineAlong(s.mesh, from, dir, len, thick);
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
/** A bolt: it starts at the muzzle and flies down the barrel's line at its speed; it strikes where that line ends. */
interface Bolt { mesh: THREE.Mesh; live: boolean; from: THREE.Vector3; dir: THREE.Vector3; gone: number; len: number; speed: number; body: number; thick: number; foe: Foe | null; dmg: number; colour: number; by: Tower | null }
const bolts: Bolt[] = [];
function bolt(from: THREE.Vector3, dir: THREE.Vector3, len: number, k: Kind, foe: Foe | null, by: Tower | null): void {
  const sh = shotOf(k);
  let b = bolts.find((x) => !x.live);
  if (!b) { b = { mesh: new THREE.Mesh(streakGeo, shotMat(k.colour)), live: false, from: new THREE.Vector3(), dir: new THREE.Vector3(), gone: 0, len: 0, speed: 1, body: 0.2, thick: 0.02, foe: null, dmg: 0, colour: 0, by: null }; b.mesh.frustumCulled = false; scene.add(b.mesh); bolts.push(b); }
  b.mesh.material = shotMat(k.colour);
  b.live = true; b.from.copy(from); b.dir.copy(dir); b.gone = 0; b.len = len; b.speed = sh.speed; b.body = sh.len; b.thick = k.thick * 1.6; b.foe = foe; b.dmg = k.dmg; b.colour = k.colour; b.by = by;
  b.mesh.visible = false;
}
const stats = { fired: 0, worstAim: 0, worstMiss: 0, struck: 0 };
const tailAt = new THREE.Vector3(), headAt = new THREE.Vector3();
function stepShots(dt: number): void {
  for (const b of bolts) {
    if (!b.live) continue;
    b.gone += b.speed * dt;
    const head = Math.min(b.gone, b.len), tail = Math.max(0, head - b.body);
    lineAlong(b.mesh, tailAt.copy(b.from).addScaledVector(b.dir, tail), b.dir, Math.max(0.02, head - tail), b.thick);
    if (b.gone < b.len) continue;
    b.live = false; b.mesh.visible = false;
    headAt.copy(b.from).addScaledVector(b.dir, b.len);
    flash(headAt, b.colour, 0.05 + b.dmg / 700);
    if (b.foe && b.foe.dying <= 0) {
      const miss = Math.hypot(headAt.x - b.foe.pos.x, headAt.z - b.foe.pos.z);
      stats.struck++; if (miss > stats.worstMiss) stats.worstMiss = miss;
      b.foe.hp -= b.dmg;
      if (b.foe.hp <= 0) b.foe.dying = 0.22;
    }
  }
  for (const s of streaks) if (s.life > 0) { s.life -= dt; if (s.life <= 0) s.mesh.visible = false; }
  for (const f of flashes) if (f.life > 0) { f.life -= dt; (f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, f.life / 0.16); f.mesh.scale.multiplyScalar(1 + dt * 5); if (f.life <= 0) f.mesh.visible = false; }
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
let lookYaw = 0, lookPitch = 0;      // while the tower aims: how far the player looks away from where the gun is aimed
let lastTouch = 0;
const FP_FOV = 72;
function sit(t: Tower | null): void {
  seat = t;
  controls.enabled = !t;
  camera.fov = t ? FP_FOV : 36;
  camera.updateProjectionMatrix();
  // from a seat the haze begins close by; from above the whole field is clear
  fog.near = t ? 9 : 40; fog.far = t ? 62 : 130;
  if (t) { lookYaw = 0; lookPitch = 0; camYaw = t.yaw; camPitch = -0.16; } else overview();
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
  if (own) { camYaw -= dx * k * 1.15; camPitch = Math.max(-1.1, Math.min(0.5, camPitch - dy * k * 1.15)); }
  else { lookYaw -= dx * k * 1.15; lookPitch = Math.max(-0.8, Math.min(0.8, lookPitch - dy * k * 1.15)); }
  lastTouch = performance.now();
});
const picker = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitPoint = new THREE.Vector3(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3);
canvas.addEventListener('pointerup', (ev) => {
  const d = drag; drag = null;
  if (!d || d.moved > 10 || seat) return;
  // a tap in the overview: sit on the tower under the finger
  ndc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  picker.setFromCamera(ndc, camera);
  if (!picker.ray.intersectPlane(groundPlane, hitPoint)) return;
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
  hint.textContent = own ? `${s.name}: you aim. Drag to move the ring; the gun follows and fires at what is in it.` : `${s.name}: the tower aims. Drag to look around.`;
  add('Previous', () => sit(towers[(towers.indexOf(s) + towers.length - 1) % towers.length]));
  add('Next', () => sit(towers[(towers.indexOf(s) + 1) % towers.length]));
  add(own ? 'Tower aims' : 'I aim', () => { own = !own; lookYaw = 0; lookPitch = 0; refresh(); });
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

const YAW_RATE = 3.4, PITCH_RATE = 2.4; // radians a second
const ON_TARGET = 0.02;                 // a gun fires only when its barrel's line is within about one degree of the target
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), axis = new THREE.Vector3(), q1 = new THREE.Quaternion();
const eul = new THREE.Euler(0, 0, 0, 'YXZ'), eAim = new THREE.Euler(0, 0, 0, 'YXZ');
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The direction the barrel points: turned by yaw, tipped down by pitch. */
function barrel(t: Tower, out: THREE.Vector3): THREE.Vector3 {
  return out.set(Math.sin(t.yaw) * Math.cos(t.pitch), -Math.sin(t.pitch), Math.cos(t.yaw) * Math.cos(t.pitch));
}
function muzzleWorld(t: Tower, i: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(t.muzzles[i % t.muzzles.length]).applyEuler(eAim.set(t.pitch, t.yaw, 0)).add(t.pivot);
}
/** Turns and tips the head towards a point, as fast as it can; says how far off the barrel's line still is. The
 *  tip is solved so that the line through the muzzles (which sit above the pivot) passes through the point. */
function aimAt(t: Tower, at: THREE.Vector3, dt: number, quick = 1): number {
  const dx = at.x - t.pivot.x, dz = at.z - t.pivot.z, d = Math.hypot(dx, dz), h = at.y - t.pivot.y;
  const wantYaw = Math.atan2(dx, dz);
  const R = Math.max(0.05, Math.hypot(d, h));
  const wantPitch = Math.max(-0.3, Math.min(0.6, Math.asin(Math.max(-1, Math.min(1, t.muzzleY / R))) - Math.atan2(h, d)));
  const dy = wrap(wantYaw - t.yaw), sy = YAW_RATE * quick * dt;
  t.yaw += Math.abs(dy) < sy ? dy : Math.sign(dy) * sy;
  const dp = wantPitch - t.pitch, sp = PITCH_RATE * quick * dt;
  t.pitch += Math.abs(dp) < sp ? dp : Math.sign(dp) * sp;
  return Math.max(Math.abs(wrap(wantYaw - t.yaw)), Math.abs(wantPitch - t.pitch));
}
const bodyOf = (f: Foe, out: THREE.Vector3): THREE.Vector3 => out.copy(f.pos).setY(f.pos.y + f.kind.hit);
// in reach, and not under the gun's own barrel: what stands nearer than the muzzle cannot be shot at
const inReach = (t: Tower, f: Foe, k = 1): boolean => {
  if (f.dying > 0) return false;
  const d = Math.hypot(f.pos.x - t.pivot.x, f.pos.z - t.pivot.z);
  return d <= t.kind.reach * k && d >= t.near;
};
const sight = new THREE.Vector3(), sightDir = new THREE.Vector3(), eyeAt = new THREE.Vector3();
let camYaw = 0, camPitch = -0.16; // where the seat's camera looks (yaw as a gun's: 0 is +Z; pitch positive is up)

function fire(t: Tower, foe: Foe | null, dt: number): void {
  const sh = shotOf(t.kind);
  barrel(t, axis);
  if (sh.shot === 'beam') {
    // a beam stays on while the gun is on its target: from the muzzle along the barrel to the target's distance
    if (!t.beam) { t.beam = new THREE.Mesh(streakGeo, shotMat(t.kind.colour)); t.beam.frustumCulled = false; scene.add(t.beam); }
    muzzleWorld(t, 0, v1);
    const len = foe ? Math.max(0.2, bodyOf(foe, v2).sub(v1).dot(axis)) : t.kind.reach;
    lineAlong(t.beam, v1, axis, len, t.kind.thick);
    if (foe) { foe.hp -= t.kind.dmg * t.kind.rate * dt; if (foe.hp <= 0) foe.dying = 0.22; }
    return;
  }
  if (t.cool > 0) return;
  t.cool = 1 / t.kind.rate;
  muzzleWorld(t, t.nextMuzzle++, v1);
  // the shot travels the barrel's line as far as the target is away along it
  const len = foe ? Math.max(0.3, bodyOf(foe, v2).sub(v1).dot(axis)) : t.kind.reach;
  if (foe) {
    stats.fired++;
    const off = Math.acos(Math.max(-1, Math.min(1, bodyOf(foe, v2).sub(v1).normalize().dot(axis))));
    if (off > stats.worstAim) stats.worstAim = off;
  }
  flash(v1, t.kind.colour, 0.035 + t.kind.thick);
  if (sh.shot === 'ray') {
    ray(v1, axis, len, t.kind.colour, t.kind.thick, 0.09);
    if (foe) { flash(v2.copy(v1).addScaledVector(axis, len), t.kind.colour, 0.08 + t.kind.dmg / 900); foe.hp -= t.kind.dmg; if (foe.hp <= 0) foe.dying = 0.22; }
  } else bolt(v1, axis, len, t.kind, foe, t);
}

function step(dt: number, now: number): void {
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
    t.cool -= dt;
    if (t.beam) t.beam.visible = false;
    if (seat === t && own) {
      // The player aims: the gun points where the sights point (the place on the ground under the ring, or far out
      // when the player looks over the field), and fires at an enemy its barrel's line passes through.
      sightDir.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
      const s = sightDir.y < -0.03 ? Math.min(12, (0.22 - eyeAt.y) / sightDir.y) : 9;
      sight.copy(eyeAt).addScaledVector(sightDir, s);
      const off = aimAt(t, sight, dt, 2.4);
      barrel(t, axis); muzzleWorld(t, 0, v1);
      let best: Foe | null = null, bd = 1e9;
      for (const f of foes) {
        if (!inReach(t, f)) continue;
        bodyOf(f, v2).sub(v1);
        const along = v2.dot(axis);
        if (along < 0.3) continue;
        const beside = Math.sqrt(Math.max(0, v2.lengthSq() - along * along));
        if (beside < 0.12 + f.kind.hit * 0.9 && beside < bd) { best = f; bd = beside; }
      }
      t.target = best; t.onTarget = off < 0.06;
      if (best && t.onTarget) fire(t, best, dt);
    } else {
      // The tower aims: it keeps the target it has while that one is in reach, else takes the one furthest along.
      if (!t.target || !inReach(t, t.target, 1.05) || !foes.includes(t.target)) {
        let best: Foe | null = null, far = -1;
        for (const f of foes) if (inReach(t, f) && f.d > far) { best = f; far = f.d; }
        t.target = best;
      }
      t.onTarget = false;
      if (t.target) { t.onTarget = aimAt(t, bodyOf(t.target, v2), dt) < ON_TARGET; if (t.onTarget) fire(t, t.target, dt); }
      else { const dp = -t.pitch, sp = PITCH_RATE * dt; t.pitch += Math.abs(dp) < sp ? dp : Math.sign(dp) * sp; }
    }
    t.turn.rotation.set(t.pitch, t.yaw, 0);
  }
  stepShots(dt);
  void now;
}

let last = performance.now(), acc = 0, frames = 0, worst = 0, slow = 1;
function frame(now: number): void {
  const ms = now - last, dt = Math.min(0.05, ms / 1000) * slow;
  last = now;
  if (seat) {
    const t = seat;
    // the seat turns with the head but does not tip with it
    eyeAt.copy(t.eye).applyAxisAngle(THREE.Object3D.DEFAULT_UP, t.yaw).add(t.pivot);
  }
  step(dt, now);
  if (seat) {
    const t = seat;
    eyeAt.copy(t.eye).applyAxisAngle(THREE.Object3D.DEFAULT_UP, t.yaw).add(t.pivot);
    if (!own) {
      // The tower aims: the operator looks at what the gun is aimed at, so the ring sits on the target and the barrel
      // below points at the same place. A look to the side drifts back once the finger has been away for a moment.
      if (!drag && now - lastTouch > 1400) { const k = Math.max(0, 1 - (ms / 1000) * 3); lookYaw *= k; lookPitch *= k; }
      let wy = t.yaw, wp = -0.16;
      if (t.target && t.target.dying <= 0) { bodyOf(t.target, v2).sub(eyeAt); wy = Math.atan2(v2.x, v2.z); wp = Math.atan2(v2.y, Math.hypot(v2.x, v2.z)); }
      const k = Math.min(1, (ms / 1000) * 9);
      camYaw += wrap(wy + lookYaw - camYaw) * k;
      camPitch += (Math.max(-1.1, Math.min(0.5, wp + lookPitch)) - camPitch) * k;
    }
    camera.position.copy(eyeAt);
    eul.set(camPitch, camYaw + Math.PI, 0); // a camera looks down its -Z; a gun's yaw 0 is +Z
    camera.quaternion.copy(q1.setFromEuler(eul));
    minThick = 0;
    if (maxSharp !== ratio) { ratio = maxSharp; resize(); }
  } else {
    controls.update();
    minThick = (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(controls.target) / Math.max(320, window.innerHeight)) * 2.2;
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
(window as unknown as { __fieldBolts: unknown }).__fieldBolts = (): number => bolts.filter((x) => x.live && x.gone > 0.15 && (seat === null || x.by === seat)).length;
(window as unknown as { __field: unknown }).__field = {
  info: () => ({ towers: towers.length, foes: foes.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, seat: seat ? seat.name : null, own }),
  sit: (i: number | null) => sit(i === null ? null : towers[i % towers.length]),
  aim: (on: boolean) => { own = on; lookYaw = 0; lookPitch = 0; refresh(); },
  slow: (k: number) => { slow = k; },
  // the overview camera over a place on the board, from a distance (for the checks)
  view: (x: number, z: number, d: number) => { sit(null); const e = (CAM.elev * Math.PI) / 180; controls.target.set(x, 0, z); camera.position.set(x, Math.sin(e) * d, z + Math.cos(e) * d); controls.update(); },
  // every bolt in the air: how far its line is from its tower's barrel line (degrees), and from the muzzle it left (tiles)
  bolts: () => bolts.filter((b) => b.live && b.by).map((b) => { const t = b.by!; barrel(t, axis); return { tower: t.name, offBarrelDegrees: +(Math.acos(Math.max(-1, Math.min(1, b.dir.dot(axis)))) * 180 / Math.PI).toFixed(2), gone: +b.gone.toFixed(2) }; }),
  // how well the guns aim and the shots fly: the worst angle between a barrel's line and its target at the moment
  // of firing (degrees), and the worst distance by which a bolt's end missed the middle of its target (tiles)
  check: () => {
    const r = { fired: stats.fired, struck: stats.struck, worstAimDegrees: +(stats.worstAim * 180 / Math.PI).toFixed(2), worstMissTiles: +stats.worstMiss.toFixed(3), boltsFlying: bolts.filter((b) => b.live).length,
      seat: seat ? { yaw: +seat.yaw.toFixed(3), pitch: +seat.pitch.toFixed(3), onTarget: seat.onTarget, target: seat.target ? seat.target.kind.name : null, ringOffDegrees: 0 } : null };
    if (seat && seat.target) {
      bodyOf(seat.target, v2).sub(eyeAt).normalize();
      sightDir.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
      r.seat!.ringOffDegrees = +(Math.acos(Math.max(-1, Math.min(1, v2.dot(sightDir)))) * 180 / Math.PI).toFixed(2);
    }
    stats.fired = 0; stats.struck = 0; stats.worstAim = 0; stats.worstMiss = 0;
    return r;
  },
};
