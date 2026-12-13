// The late fight in 3D on the owner's phone, and how fast the phone draws it (concept/docs/next/WORLD3D_PHASE0.md):
// the game's REAL late fight (./fight.ts: 24 towers, wave 92, speed 2, the game's own rules stepped each frame)
// drawn as one live three.js scene: the board's picture on the ground, the kit's towers whose heads turn and tip
// onto their targets (./guns.ts), the crowd of enemies (src/rpg/fight3d/crowd.ts, or ./foes.ts the simple way while
// the crowd is a stub), the shots from the real muzzles along the barrels (./shots.ts). A read-out says frames a
// second, the slowest frame, draw calls and triangles; buttons load the phone more. Built by
// vite.livecrowd.config.ts into dist-livecrowd/index.html (one file).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import boardUrl from '../../../../public/art/rpg/world/board-dark-1nplgbcj.webp';
import { addLightRig, nextSharp, pixelRatioFor, setShadowDetail, setTowerDetail, shadowDetail, towerDetail } from '../../live3d/kit';
import { Crowd } from '../../fight3d/crowd';
import { FOE_IDS, FoeLibrary, foeArtReady } from '../../fight3d/foe-art';
import type { EnemyView } from '../../sim/contract';
import { createLateFight, bodyHeight } from './fight';
import { SimpleFoes, type FoeDrawer } from './foes';
import { Guns, type Gun } from './guns';
import { Shots } from './shots';
import { wrap } from './aim';

/* ---------------------------------------------------------------- the renderer and the world */

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  app.innerHTML = `<p class="msg">This device or browser gives no WebGL, so the 3D scene cannot be shown here. (${String(e)})</p>`;
  throw e;
}
const scene = new THREE.Scene();
const rig = addLightRig(scene, renderer, { shadowHz: 15 });
renderer.toneMappingExposure = 0.62;

// the fight first: building the late board takes a moment
const late = createLateFight();
const F = late.fight;
app.innerHTML = '';
app.appendChild(canvas);
const CX = F.cols / 2, CZ = F.rows / 2;

// The sky: dark above, a cold glow along the horizon; the ground fades into that glow with the distance.
const HORIZON = 0x22344f;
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
  dome.position.set(CX, 0, CZ);
  dome.renderOrder = -1;
  scene.add(dome);
}
// The board: the game's own board picture flat on the ground, one tile one unit, half a tile of margin above and below.
const boardTex = new THREE.TextureLoader().load(boardUrl);
boardTex.colorSpace = THREE.SRGBColorSpace;
boardTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const board = new THREE.Mesh(new THREE.PlaneGeometry(F.cols, F.rows + 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.92, metalness: 0.05 }));
board.position.set(CX, 0, CZ);
board.receiveShadow = true;
scene.add(board);
const land = new THREE.Mesh(new THREE.PlaneGeometry(360, 360).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a0f18, roughness: 1 }));
land.position.set(CX, -0.01, CZ);
scene.add(land);
// Far blocks of the works around the field, so the eye has something to measure the distance by.
{
  const n = 70, blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x161d2a, roughness: 0.9, metalness: 0.2 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), ps = new THREE.Vector3();
  let seed = 7;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = 21 + rnd() * 32;
    ps.set(CX + Math.cos(a) * d * 0.85, 0, CZ + Math.sin(a) * d);
    s3.set(1.2 + rnd() * 3.5, 0.8 + rnd() * rnd() * 7, 1.2 + rnd() * 3.5);
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd() * 0.6);
    blocks.setMatrixAt(i, m.compose(ps, q, s3));
  }
  scene.add(blocks);
}

/* ---------------------------------------------------------------- enemies, towers, shots */

const params = new URLSearchParams(location.search);
// two crowds on one library of poses: at the 2D board's drawing size (1.6 times the models, the crowd's default)
// and at the models' true size, so that both can be judged beside the towers
const library = new FoeLibrary();
const crowds = { board: new Crowd({ library }), true: new Crowd({ library, scale: 1 }) };
let crowd = crowds.board;
const simple = new SimpleFoes();
let foes: FoeDrawer = params.get('foes') === 'simple' ? simple : crowd;
scene.add(crowds.board.object, crowds.true.object, simple.object);
// every enemy model is built before the fight runs (the art's thinning waits for its WebAssembly), so that no
// building runs while a new kind first walks in; the read-out says how far it is
const toBuild = [...FOE_IDS];
let built = 0, artReady = false, buildMs = 0;
foeArtReady.then(() => { artReady = true; }, () => { artReady = true; });
const heightOf = (e: EnemyView): number => bodyHeight(foes.topOf(e));
const shots = new Shots();
scene.add(shots.object);
const guns = new Guns(F, shots, heightOf);
scene.add(guns.object);

/* ---------------------------------------------------------------- cameras: the overview and the seat */

const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 260);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.maxPolarAngle = Math.PI / 2 - 0.05;
controls.minDistance = 1.5; controls.maxDistance = 48;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
let home = 20;
const ELEV = (50 * Math.PI) / 180;
function overview(): void {
  const v = (camera.fov * Math.PI) / 360, h2 = Math.atan(Math.tan(v) * camera.aspect);
  const d = Math.max((CX + 1.2) / Math.tan(h2), (CZ * 0.8 + 1) / Math.tan(v)) * 0.98;
  camera.position.set(CX, Math.sin(ELEV) * d, CZ + Math.cos(ELEV) * d - 0.4);
  controls.target.set(CX, 0, CZ - 0.4);
  controls.update();
  home = d;
}
let seat: Gun | null = null;
let lookYaw = 0, lookPitch = 0, camYaw = 0, camPitch = -0.2, lastTouch = 0;
const SEAT_FOV = 70;
function sit(g: Gun | null): void {
  seat = g;
  controls.enabled = !g;
  camera.fov = g ? SEAT_FOV : 36;
  camera.updateProjectionMatrix();
  fog.near = g ? 9 : 40; fog.far = g ? 62 : 130;
  if (g) { lookYaw = 0; lookPitch = 0; camYaw = Math.atan2(Math.cos(g.angle), Math.sin(g.angle)); camPitch = -0.2; } else overview();
  refresh();
}

let drag: { id: number; x: number; y: number; moved: number } | null = null;
canvas.addEventListener('pointerdown', (ev) => { drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: 0 }; });
canvas.addEventListener('pointermove', (ev) => {
  if (!drag || drag.id !== ev.pointerId) return;
  const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  drag.x = ev.clientX; drag.y = ev.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (!seat) return;
  // from the seat one finger looks around; the view drifts back onto the target a moment after
  const k = ((SEAT_FOV * Math.PI) / 180 / Math.max(320, window.innerHeight)) * 1.15;
  lookYaw -= dx * k; lookPitch = Math.max(-0.8, Math.min(0.8, lookPitch - dy * k));
  lastTouch = performance.now();
});
const picker = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitPoint = new THREE.Vector3(), tapPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3);
canvas.addEventListener('pointerup', (ev) => {
  const d = drag; drag = null;
  if (!d || d.moved > 10 || seat) return;
  ndc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  picker.setFromCamera(ndc, camera);
  if (!picker.ray.intersectPlane(tapPlane, hitPoint)) return;
  let best: Gun | null = null, bd = 0.75;
  for (const g of guns.guns) { const dd = Math.hypot(g.view.x - hitPoint.x, g.view.y - hitPoint.z); if (dd < bd) { bd = dd; best = g; } }
  if (best) sit(best);
});
canvas.addEventListener('pointercancel', () => { drag = null; });

/* ---------------------------------------------------------------- the load on the phone */

const dpr = Math.max(1, window.devicePixelRatio || 1);
let copies = 1, shadows = true, thin = true;
let detailMode: 'auto' | 'full' | 'far' | 'least' = 'auto';
let sharpMode: 'auto' | 1 | 2 | 3 = 'auto', sharp = false, ratio = pixelRatioFor(dpr, false);
function setShadows(on: boolean): void { shadows = on; rig.sun.castShadow = on; rig.moved(); }
function setThin(on: boolean): void { thin = on; crowds.board.thin(on); crowds.true.thin(on); simple.thin(on); }
function setFoes(f: FoeDrawer): void {
  foes = f;
  crowds.board.object.visible = f === crowds.board; crowds.true.object.visible = f === crowds.true; simple.object.visible = f === simple;
}
function setSize(trueSize: boolean): void { const was = foes === crowd; crowd = trueSize ? crowds.true : crowds.board; crowd.thin(thin); if (was) setFoes(crowd); }
setFoes(foes);
function resize(): void {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, true);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}

/* ---------------------------------------------------------------- the buttons and the read-out */

const hud = document.createElement('div'); hud.className = 'hud';
const hint = document.createElement('div'); hint.className = 'hint';
const panel = document.createElement('div'); panel.className = 'panel';
const bar = document.createElement('div'); bar.className = 'bar';
const copyBox = document.createElement('div'); copyBox.className = 'copy';
app.append(hud, hint, panel, bar, copyBox);
const button = (label: string, tap: () => void, on = false): HTMLButtonElement => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (on) b.classList.add('on');
  b.addEventListener('click', (ev) => { ev.stopPropagation(); tap(); });
  return b;
};
function row(label: string, items: [string, boolean, () => void][]): HTMLElement {
  const r = document.createElement('div'); r.className = 'row';
  const k = document.createElement('div'); k.className = 'k'; k.textContent = label;
  r.appendChild(k);
  for (const [l, on, tap] of items) r.appendChild(button(l, () => { tap(); fillPanel(); }, on));
  return r;
}
function fillPanel(): void {
  panel.innerHTML = '';
  panel.append(
    row('Enemies', [['As fought', copies === 1, () => { copies = 1; }], ['Twice', copies === 2, () => { copies = 2; }], ['Three times', copies === 3, () => { copies = 3; }]]),
    row('Shadows', [['On', shadows, () => setShadows(true)], ['Off', !shadows, () => setShadows(false)]]),
    row('Sharpness', [['Auto', sharpMode === 'auto', () => { sharpMode = 'auto'; }], ['1x', sharpMode === 1, () => { sharpMode = 1; }], ['2x', sharpMode === 2, () => { sharpMode = 2; }], ['3x', sharpMode === 3, () => { sharpMode = 3; }]]),
    row('Thinning', [['On', thin, () => setThin(true)], ['Off', !thin, () => setThin(false)]]),
    row('Tower detail', [['Auto', detailMode === 'auto', () => { detailMode = 'auto'; }], ['Full', detailMode === 'full', () => { detailMode = 'full'; }], ['Less', detailMode === 'far', () => { detailMode = 'far'; }], ['Least', detailMode === 'least', () => { detailMode = 'least'; }]]),
    row('Tower heads', [['Together', guns.instanced, () => { guns.instanced = true; }], ['One by one', !guns.instanced, () => { guns.instanced = false; }]]),
    row('Enemy size', [['As the board', crowd === crowds.board, () => setSize(false)], ['True size', crowd === crowds.true, () => setSize(true)]]),
    row('Tower shadow', [['Boxes', shadowDetail() === 'boxes', () => { setShadowDetail('boxes'); rig.moved(); }], ['Full', shadowDetail() === 'full', () => { setShadowDetail('full'); rig.moved(); }]]),
    row('Enemy models', [['Crowd', foes === crowd, () => setFoes(crowd)], ['Simple', foes === simple, () => setFoes(simple)]]),
  );
}
let panelOpen = false;
function refresh(): void {
  bar.innerHTML = '';
  if (!seat) {
    hint.textContent = 'Tap a tower to sit on it. One finger: circle. Two fingers: move and zoom.';
    bar.append(button('Sit on a tower', () => sit(guns.guns[0])), button('Reset view', overview), button(panelOpen ? 'Close' : 'Load the phone', () => { panelOpen = !panelOpen; panel.classList.toggle('open', panelOpen); if (panelOpen) fillPanel(); refresh(); }, panelOpen), button('Copy the numbers', copyNumbers));
    return;
  }
  const s = seat, list = guns.guns;
  panelOpen = false; panel.classList.remove('open');
  hint.textContent = `${s.name}: the tower aims. Drag to look around.`;
  bar.append(button('Previous', () => sit(list[(list.indexOf(s) + list.length - 1) % list.length])), button('Next', () => sit(list[(list.indexOf(s) + 1) % list.length])), button('Overview', () => sit(null)), button('Copy the numbers', copyNumbers));
}

// frame times of the last five seconds, and the costs of the last second
const times: { at: number; ms: number }[] = [];
const cost = { fight: 0, scene: 0, render: 0, n: 0 };
let shown = { fps: 0, slowest: 0, fight: 0, scene: 0, render: 0 };
const last = { calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0, plainCalls: 0, plainTriangles: 0, shadowAt: 0 };
/** The last frame split: towers (their camera pass and, in a frame with the shadow pass, their shadow), enemies,
 *  and the rest (ground, sky, blocks, shots). */
let split = { withShadow: false, towers: { calls: 0, triangles: 0 }, towerShadow: { calls: 0, triangles: 0 }, enemies: { calls: 0, triangles: 0 }, rest: { calls: 0, triangles: 0 } };
const shadowTimes: number[] = [];
let shadowRate = 0;
function glRenderer(): string {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}
function info(): Record<string, unknown> {
  const c = foes.info();
  return {
    fps: shown.fps, slowestMs: shown.slowest, calls: last.calls, triangles: last.triangles, split, shadowsASecond: shadowRate, shadowDetail: shadowDetail(),
    loading: built < toBuild.length ? `${built} of ${toBuild.length}` : null, modelsBuildMs: Math.round(buildMs), leaked, enemySize: crowd === crowds.true ? 'true' : 'board',
    callsWithShadow: last.shadowCalls, trianglesWithShadow: last.shadowTriangles, callsWithoutShadow: last.plainCalls, trianglesWithoutShadow: last.plainTriangles, towerDetail: towerDetail(),
    enemiesAlive: late.alive, enemiesDrawn: c.drawn, copies, towers: guns.guns.length, pixelRatio: ratio,
    jsMs: { fight: shown.fight, scene: shown.scene, renderCall: shown.render },
    wave: F.wave, called: late.called, shots: guns.count(),
    enemies: { by: foes === crowd ? 'crowd' : 'simple', calls: c.calls, triangles: c.triangles, kinds: c.kinds, pending: c.pending, standIns: c.standIns, byLod: c.byLod, ms: +c.ms.toFixed(2) },
    heads: { together: guns.instanced, ...guns.heads.calls() },
    shadows, sharpness: sharpMode, thinning: thin, seat: seat ? seat.name : null,
  };
}
function numbersText(): string {
  const i = info() as ReturnType<typeof info> & { enemies: { by: string; calls: number; triangles: number } };
  return [
    'BFG late fight in 3D: the numbers',
    `Frames a second: ${shown.fps} (mean of the last second); slowest frame of the last five seconds: ${shown.slowest} ms`,
    `Draw calls: ${last.calls}, triangles: ${last.triangles} (frames with the shadow pass: ${last.shadowCalls} draw calls, ${last.shadowTriangles} triangles; without: ${last.plainCalls}, ${last.plainTriangles})`,
    `Split of the last measured frame${split.withShadow ? ' (with the shadow pass)' : ''}: towers ${split.towers.calls} draw calls and ${split.towers.triangles} triangles, their shadow ${split.towerShadow.calls} and ${split.towerShadow.triangles}; enemies ${split.enemies.calls} and ${split.enemies.triangles}; the rest ${split.rest.calls} and ${split.rest.triangles}`,
    `Shadow map drawn ${shadowRate} times a second (tower shadow ${shadowDetail()}); tower detail ${towerDetail()}`,
    `Enemies alive: ${late.alive}, drawn: ${i.enemiesDrawn} (${copies === 1 ? 'as fought' : copies === 2 ? 'twice' : 'three times'}), by ${i.enemies.by}: ${i.enemies.calls} draw calls, ${i.enemies.triangles} triangles`,
    `Towers: ${guns.guns.length}, heads ${guns.instanced ? 'together' : 'one by one'}; wave ${F.wave}; enemy size ${crowd === crowds.true ? 'true' : 'as the board'}; enemy models built in ${Math.round(buildMs)} ms before the fight`,
    `Pixel ratio: ${ratio} (sharpness ${sharpMode === 'auto' ? 'auto' : sharpMode + 'x'}), tower detail ${towerDetail()} (${detailMode}), shadows ${shadows ? 'on' : 'off'}, thinning ${thin ? 'on' : 'off'}, ${seat ? 'seat on ' + seat.name : 'overview'}`,
    `JavaScript per frame: fight ${shown.fight} ms, scene ${shown.scene} ms, render call ${shown.render} ms`,
    `Device: ${navigator.userAgent}`,
    `Screen: ${screen.width} x ${screen.height} at ${dpr}, window ${window.innerWidth} x ${window.innerHeight}`,
    `WebGL: ${glRenderer()}`,
  ].join('\n');
}
function copyNumbers(): void {
  const text = numbersText();
  const fallback = (): void => {
    copyBox.innerHTML = '';
    const p = document.createElement('p'); p.textContent = 'Copying was not allowed here. Hold the text below to select and copy it.';
    const ta = document.createElement('textarea'); ta.readOnly = true; ta.value = text;
    copyBox.append(p, ta, button('Close', () => copyBox.classList.remove('open')));
    copyBox.classList.add('open');
    ta.focus(); ta.select();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => { hint.textContent = 'The numbers are on the clipboard.'; }, fallback);
  } else fallback();
}

window.addEventListener('resize', () => { resize(); if (!seat) overview(); });
resize();
overview();
refresh();

/* ---------------------------------------------------------------- every frame */

const v1 = new THREE.Vector3(), eye = new THREE.Vector3(), q1 = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
let prev = performance.now(), frames = 0, slow = 1, leaked = 0;
function frame(now: number): void {
  const ms = now - prev;
  prev = now;
  const dt = Math.min(0.05, ms / 1000) * slow;
  const t0 = performance.now();
  // until every enemy model is built the fight waits (one model a frame, the screen says so)
  const loading = built < toBuild.length;
  if (loading && artReady) { const b0 = performance.now(); library.build(toBuild[built++]); buildMs += performance.now() - b0; }
  const events = loading ? [] : late.step(dt);
  const t1 = performance.now();
  frames++;
  if (seat) {
    // the seat: above the head, turning with it; it looks at what the tower aims at
    const g = seat;
    const ya = Math.atan2(Math.cos(g.angle), Math.sin(g.angle));
    eye.set(-Math.sin(ya) * 0.12, g.top - g.pivot.y + 0.17, -Math.cos(ya) * 0.12).add(g.pivot);
    if (!drag && now - lastTouch > 1400) { const k = Math.max(0, 1 - (ms / 1000) * 3); lookYaw *= k; lookPitch *= k; }
    let wy = ya, wp = -0.2;
    if (g.aim) { v1.copy(g.aim).sub(eye); wy = Math.atan2(v1.x, v1.z); wp = Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); }
    const k = Math.min(1, (ms / 1000) * 9);
    camYaw += wrap(wy + lookYaw - camYaw) * k;
    camPitch += (Math.max(-1.2, Math.min(0.5, wp + lookPitch)) - camPitch) * k;
    camera.position.copy(eye);
    camera.quaternion.copy(q1.setFromEuler(eul.set(camPitch, camYaw + Math.PI, 0)));
  } else controls.update();
  camera.updateMatrixWorld();
  // sharpness: the owner's rule, full device pixels only when zoomed in or seated
  const zoom = seat ? 9 : home / Math.max(0.1, camera.position.distanceTo(controls.target));
  sharp = nextSharp(sharp, zoom, seat ? true : undefined);
  const want = sharpMode === 'auto' ? pixelRatioFor(dpr, sharp) : sharpMode;
  if (want !== ratio) { ratio = want; resize(); }
  // the towers' small parts only when they can be seen: full detail when zoomed in or seated, as the sharpness
  const detail = detailMode === 'auto' ? (sharp ? 'full' : 'far') : detailMode;
  if (detail !== towerDetail()) { setTowerDetail(detail); rig.moved(); }
  shots.begin(camera, window.innerHeight);
  guns.update(dt, events);
  guns.draw();
  shots.end(dt);
  foes.update(F.enemies, camera, { now: now / 1000, copies, viewH: renderer.domElement.height });
  // an enemy that reaches the gate is simply gone, it does not sink and fade as the dying: its record is aged past
  // the fading so that the crowd drops it (the crowd has no call for this yet)
  for (const ev of events) if (ev.type === 'leak' && foes === crowd) { const r = crowd.roster.recs.get(ev.enemy); if (r && r.died >= 0) { r.died = Math.max(0, r.died - 1); leaked++; } }
  if (guns.moved) rig.moved();
  const withShadow = rig.update(now) && shadows;
  const t2 = performance.now();
  renderer.render(scene, camera);
  const t3 = performance.now();
  const ri = renderer.info.render;
  last.calls = ri.calls; last.triangles = ri.triangles;
  if (withShadow) { shadowTimes.push(now); }
  while (shadowTimes.length && shadowTimes[0] < now - 1000) shadowTimes.shift();
  if (frames % 15 === 0) {
    const tc = guns.cost(camera), ec = foes.info();
    const towers = { calls: tc.calls, triangles: Math.round(tc.triangles) };
    const towerShadow = withShadow ? { calls: tc.shadowCalls, triangles: Math.round(tc.shadowTriangles) } : { calls: 0, triangles: 0 };
    const enemies = { calls: ec.calls, triangles: Math.round(ec.triangles) };
    split = { withShadow, towers, towerShadow, enemies, rest: { calls: ri.calls - towers.calls - towerShadow.calls - enemies.calls, triangles: ri.triangles - towers.triangles - towerShadow.triangles - enemies.triangles } };
  }
  if (withShadow) { last.shadowCalls = ri.calls; last.shadowTriangles = ri.triangles; last.shadowAt = now; } else { last.plainCalls = ri.calls; last.plainTriangles = ri.triangles; }
  cost.fight += t1 - t0; cost.scene += t2 - t1; cost.render += t3 - t2; cost.n++;
  times.push({ at: now, ms });
  while (times.length && times[0].at < now - 5000) times.shift();
  if (cost.n && times.length > 1 && (frames % 15 === 0)) {
    let n1 = 0, slowest = 0;
    for (const t of times) { if (t.at >= now - 1000) n1++; if (t.ms > slowest) slowest = t.ms; }
    const span = Math.min(1000, now - times[0].at);
    shown = { fps: Math.round((n1 * 1000) / Math.max(1, span)), slowest: Math.round(slowest), fight: +(cost.fight / cost.n).toFixed(2), scene: +(cost.scene / cost.n).toFixed(2), render: +(cost.render / cost.n).toFixed(2) };
    cost.fight = cost.scene = cost.render = cost.n = 0;
    const c = foes.info();
    shadowRate = Math.round((shadowTimes.length * 1000) / Math.max(1, Math.min(1000, now - (times[0]?.at ?? now))));
    const T = split.towers, S = split.towerShadow;
    hud.innerHTML = (built < toBuild.length ? `<b>Building the enemy models: ${built} of ${toBuild.length}.</b> The fight waits.<br>` : '')
      + `<b>${shown.fps}</b> frames a second, slowest <b>${shown.slowest}</b> ms<br>`
      + `<b>${last.calls}</b> draw calls, <b>${Math.round(last.triangles / 1000)}k</b> triangles <span class="dim">(shadow frames ${last.shadowCalls}, ${Math.round(last.shadowTriangles / 1000)}k; others ${last.plainCalls}, ${Math.round(last.plainTriangles / 1000)}k)</span><br>`
      + `<span class="dim">towers ${T.calls + S.calls} calls ${Math.round((T.triangles + S.triangles) / 1000)}k · enemies ${split.enemies.calls} calls ${Math.round(split.enemies.triangles / 1000)}k · rest ${split.rest.calls} calls ${Math.round(split.rest.triangles / 1000)}k · shadow ${shadowRate} a second</span><br>`
      + `${late.alive} enemies${copies > 1 ? `, drawn ${copies === 2 ? 'twice' : 'three times'}: ${c.drawn}` : ''} · ${guns.guns.length} towers · wave ${F.wave} · ${ratio}x`
      + `<br><span class="dim">JavaScript ${(shown.fight + shown.scene + shown.render).toFixed(1)} ms a frame (fight ${shown.fight}) · enemies ${foes === crowd ? 'crowd' : 'simple'}</span>`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------------------------------------------------------------- for the checks of this page */

const aimStats = { fired: 0, worstAim: 0, worstMiss: 0, other: 0, worstFlying: 0, worstLeaving: 0, samples: 0 };
(window as unknown as { __crowd: unknown }).__crowd = {
  info,
  numbers: numbersText,
  sit: (i: number | null) => sit(i === null ? null : guns.guns[i % guns.guns.length]),
  seatOf: () => (seat ? guns.guns.indexOf(seat) : -1),
  firingTowers: () => guns.guns.map((g, i) => ({ i, name: g.name, weapon: g.weapon, target: g.view.target, shots: g.view.shots })),
  view: (x: number, z: number, d: number, elev = 50) => { sit(null); const e = (elev * Math.PI) / 180; controls.target.set(x, 0, z); camera.position.set(x, Math.sin(e) * d, z + Math.cos(e) * d); controls.update(); },
  home: () => { sit(null); overview(); },
  cam: () => ({ d: +camera.position.distanceTo(controls.target).toFixed(2), y: +camera.position.y.toFixed(2), target: controls.target.toArray().map((x) => +x.toFixed(2)) }),
  copies: (n: number) => { copies = Math.max(1, Math.min(3, Math.round(n))); },
  shadows: setShadows,
  sharp: (m: 'auto' | 1 | 2 | 3) => { sharpMode = m; },
  thin: setThin,
  size: (trueSize: boolean) => setSize(trueSize),
  towerShadow: (d: 'boxes' | 'full') => { setShadowDetail(d); rig.moved(); },
  detail: (m: 'auto' | 'full' | 'far' | 'least') => { detailMode = m; },
  heads: (together: boolean) => { guns.instanced = together; },
  foes: (which: 'crowd' | 'simple') => setFoes(which === 'crowd' ? crowd : simple),
  slow: (k: number) => { slow = k; },
  // every flying shot of a tower: the angle between its line and its tower's barrel now (degrees), and whether it
  // is still leaving the barrel
  bolts: () => guns.flying(),
  // how well the guns aim: since the last call, the worst angle between a barrel's line and the line from its muzzle
  // to where the shot goes at the moment of firing, the worst distance by which the barrel's line passes that point,
  // and (sampled each call) the worst angle between a flying shot and its tower's barrel, and while it leaves
  check: () => {
    const s = guns.stats;
    let worstFlying = 0, worstLeaving = 0, flying = 0, leaving = 0;
    for (const b of guns.flying()) { flying++; worstFlying = Math.max(worstFlying, b.offBarrelDegrees); if (b.leaving) { leaving++; worstLeaving = Math.max(worstLeaving, b.offBarrelDegrees); } }
    const r = { fired: s.fired, underBarrel: s.under, secondWeaponOrMechanic: s.second, worstCase: s.worstCase ?? '', worstAimDegrees: +((s.worstAim * 180) / Math.PI).toFixed(3), worstMissTiles: +s.worstMiss.toFixed(4), otherShots: s.other, flying, leaving, worstFlyingOffBarrelDegrees: worstFlying, worstLeavingOffBarrelDegrees: worstLeaving,
      seat: null as null | { tower: string; target: number; ringOffDegrees: number } };
    if (seat && seat.aim) {
      v1.copy(seat.aim).sub(camera.position).normalize();
      const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      r.seat = { tower: seat.name, target: seat.view.target, ringOffDegrees: +((Math.acos(Math.max(-1, Math.min(1, v1.dot(look)))) * 180) / Math.PI).toFixed(2) };
    } else if (seat) r.seat = { tower: seat.name, target: -1, ringOffDegrees: 0 };
    guns.stats = { fired: 0, worstAim: 0, worstMiss: 0, other: 0, under: 0, second: 0 };
    void aimStats;
    return r;
  },
};
