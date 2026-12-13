// Stills of one tower for the interface (part of the 3D chunk). One draw each, by a small renderer of its own (so
// no one's scene, canvas or render target is touched), framed exactly as the baked portraits: the baked pictures'
// camera (50 degrees above the ground, turned 30, orthographic), the window of art/rpg/portrait.js PORTRAIT mapped
// onto the square, the head aimed at board direction (1, 0.22), with a soft ground shadow.
import * as THREE from 'three';
import type { Still, TowerKind } from './index';
import { kindKey } from './index';
import { addLightRig, makeTower, type LightRig } from './kit';
import { sunDir, TO_CAM, yawFor } from './math';

/** art/rpg/portrait.js PORTRAIT: window (screen tiles around the tile centre) and the head's aim. */
export const PORTRAIT_WIN = { x0: -0.62, z0: -1.18, w: 1.76, h: 1.76 } as const;
export const PORTRAIT_AIM = [1, 0.22] as const;
/** Ground shadow strength of the portraits (portrait.js SHADOW_K) and its colour (art/kit/pack.js trimShadow). */
const SHADOW_K = 0.62;

interface Rig { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; ground: THREE.Mesh; lights: LightRig }
let rig: Rig | null = null;

function makeRig(): Rig {
  const canvas = document.createElement('canvas');
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); rig = null; for (const f of lost) f(); });
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const d = sunDir();
  const lights = addLightRig(scene, renderer, { shadowSize: 2048, softness: 6, center: new THREE.Vector3(0, 0.3, 0), radius: 1.3, sunDir: new THREE.Vector3(d[0], d[1], d[2]) });
  renderer.shadowMap.autoUpdate = false;
  const w = PORTRAIT_WIN;
  const camera = new THREE.OrthographicCamera(w.x0, w.x0 + w.w, -w.z0, -(w.z0 + w.h), 1, 60);
  camera.position.set(TO_CAM[0] * 20, TO_CAM[1] * 20, TO_CAM[2] * 20);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const gm = new THREE.ShadowMaterial({ color: 0x0c1016, opacity: SHADOW_K, toneMapped: false });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), gm);
  ground.receiveShadow = true;
  ground.layers.set(1);
  scene.add(ground);
  return { renderer, scene, camera, ground, lights };
}

const kept = new Map<string, Still>();
const lost: (() => void)[] = [];
/** Called when the stills' WebGL context is lost (the stage then reports a failure). */
export function onStillsLost(cb: () => void): void { lost.push(cb); }

/** The still of a tower, px x px (made on first call, kept for the visit). Throws when it cannot be made. */
export function portrait(kind: TowerKind, px: number): Still {
  px = Math.max(16, Math.min(2048, Math.round(px)));
  const key = `${kindKey(kind)}@${px}`;
  const have = kept.get(key);
  if (have) return have;
  rig ??= makeRig();
  const { renderer, scene, camera } = rig;
  const t = makeTower(kind);
  // the portrait's aim, in the square world's angle (the still stands in the kit's world: yaw straight from yawFor)
  const yaw = yawFor(PORTRAIT_AIM[0], PORTRAIT_AIM[1]);
  t.setAim(Math.atan2(Math.cos(yaw), Math.sin(yaw)));
  scene.add(t.object);
  try {
    if (renderer.domElement.width !== px || renderer.domElement.height !== px) renderer.setSize(px, px, false);
    renderer.setViewport(0, 0, px, px);
    // the colour, alone first (for the drawn box), with a fresh shadow map
    renderer.shadowMap.needsUpdate = true;
    camera.layers.set(0);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(scene, camera);
    const colour = document.createElement('canvas');
    colour.width = px; colour.height = px;
    const cg = colour.getContext('2d', { willReadFrequently: true })!;
    cg.drawImage(renderer.domElement, 0, 0);
    glow(t.object, px, cg);
    const box = alphaBox(cg.getImageData(0, 0, px, px).data, px, px);
    // the ground shadow (same shadow map), then the colour over it
    camera.layers.set(1);
    renderer.clear();
    renderer.render(scene, camera);
    const canvas = document.createElement('canvas');
    canvas.width = px; canvas.height = px;
    const g = canvas.getContext('2d')!;
    g.drawImage(renderer.domElement, 0, 0);
    g.drawImage(colour, 0, 0);
    camera.layers.set(0);
    const ring = ringBox(t.object, camera, px);
    const s: Still = { canvas, w: px, h: px, box: box ?? { x: 0, y: 0, w: px, h: px }, ring };
    kept.set(key, s);
    return s;
  } finally {
    t.dispose();
  }
}

/** art/rpg/render.js TOWER_LOOK.glow: the halo of the light strips, radius in tiles and strength. */
const GLOW = { r: 0.026, k: 1.1 };
const unlit = new Map<string, THREE.MeshBasicMaterial>();
const hidden = new THREE.MeshBasicMaterial({ colorWrite: false });
/** The light strips' halo, as the baked pictures have it: the glowing parts alone, unlit, made small and drawn
 *  back large (a soft blur), added over the colour. */
function glow(obj: THREE.Object3D, px: number, g: CanvasRenderingContext2D): void {
  if (!rig) return;
  const { renderer, scene, camera } = rig;
  const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  let any = false;
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.layers.mask !== 1) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    swapped.push([m, m.material]);
    if (mat.emissive && mat.emissiveIntensity > 0 && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.01) {
      let u = unlit.get(mat.uuid);
      if (!u) { u = new THREE.MeshBasicMaterial({ color: mat.emissive.clone().multiplyScalar(Math.min(1, mat.emissiveIntensity / 3)), toneMapped: false }); unlit.set(mat.uuid, u); }
      m.material = u; any = true;
    } else m.material = hidden;
  });
  try {
    if (!any) return;
    renderer.clear();
    renderer.render(scene, camera);
    const sigma = GLOW.r * (px / PORTRAIT_WIN.w);
    const small = Math.max(4, Math.round(px / Math.max(1, sigma * 1.6)));
    const half = document.createElement('canvas'); half.width = Math.max(small, Math.round(px / 4)); half.height = half.width;
    const hg = half.getContext('2d')!;
    hg.imageSmoothingEnabled = true; hg.imageSmoothingQuality = 'high';
    hg.drawImage(renderer.domElement, 0, 0, half.width, half.height);
    const sm = document.createElement('canvas'); sm.width = small; sm.height = small;
    const sg = sm.getContext('2d')!;
    sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high';
    sg.drawImage(half, 0, 0, small, small);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalAlpha = Math.min(1, GLOW.k * 0.75);
    g.drawImage(sm, 0, 0, px, px);
    g.globalAlpha = Math.min(1, GLOW.k * 0.35);
    g.drawImage(half, 0, 0, px, px);
    g.restore();
  } finally {
    for (const [m, mat] of swapped) m.material = mat;
  }
}

/** The base's box on the still: the base meshes' corners through the camera. */
function ringBox(obj: THREE.Object3D, camera: THREE.OrthographicCamera, px: number): { x: number; y: number; w: number; h: number } {
  const inner = obj.children[0];
  const v = new THREE.Vector3();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  obj.updateWorldMatrix(true, true);
  for (const c of inner.children) {
    const m = c as THREE.Mesh;
    if (!m.isMesh) continue;
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    const step = Math.max(1, Math.floor(p.count / 3000));
    for (let k = 0; k < p.count; k += step) {
      v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld).project(camera);
      const x = ((v.x + 1) / 2) * px, y = ((1 - v.y) / 2) * px;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1) - Math.floor(x0), h: Math.ceil(y1) - Math.floor(y0) };
}

/** Bounds of the pixels with alpha above 8 (of 255), or null when none. */
export function alphaBox(d: Uint8ClampedArray, W: number, H: number): { x: number; y: number; w: number; h: number } | null {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Frees the stills' renderer (the kept stills stay). */
export function disposeStills(): void {
  if (!rig) return;
  rig.lights.dispose();
  rig.ground.geometry.dispose();
  (rig.ground.material as THREE.Material).dispose();
  rig.renderer.dispose();
  rig = null;
}
