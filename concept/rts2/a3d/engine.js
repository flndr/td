// Sprite renderer: builds an oblique ("turned") orthographic view whose ground plane maps 1:1 onto
// the flat top-down board, and renders a model with many shadowed lights accumulated in float
// (soft sun shadow + sky occlusion = ambient occlusion), plus a matching ground-shadow mask.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Camera: elevation and turn. The camera sits south-south-west of the object, looking NNE and down.
export const CAM = { elev: 50, turn: 30 };
// Sun from the north-west.
export const SUN = { elev: 46, az: 315 }; // az measured from north, clockwise (315 = NW)

let renderer, envTex, groundMesh;

export function init() {
  if (renderer) return renderer;
  const canvas = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const g = new THREE.PlaneGeometry(60, 60);
  g.rotateX(-Math.PI / 2);
  groundMesh = new THREE.Mesh(g, new THREE.ShadowMaterial({ color: 0x000000, opacity: 1 }));
  groundMesh.receiveShadow = true;
  groundMesh.layers.set(1);
  return renderer;
}

// Camera basis in world space. World ground axes are the model's own axes; the camera looks from
// the south-south-west, so a model's south (+Z) and west (-X) faces are visible. Screen axes:
// right = R, up-on-screen (board north) = F (horizontal forward) squashed by sin(elev).
export function basis() {
  const e = CAM.elev * Math.PI / 180, t = CAM.turn * Math.PI / 180;
  return {
    e, t,
    toCam: new THREE.Vector3(-Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)),
    F: new THREE.Vector3(Math.sin(t), 0, -Math.cos(t)),
    R: new THREE.Vector3(Math.cos(t), 0, Math.sin(t)),
  };
}
// world yaw (rotation.y) that makes a model whose nose is +Z point along board direction (hx, hy) (y down)
export function yawFor(hx, hy) {
  const B = basis();
  const v = B.R.clone().multiplyScalar(hx).addScaledVector(B.F, -hy / Math.sin(B.e));
  return Math.atan2(v.x, v.z);
}
// screen offset (tiles) of a world point relative to the world origin
export function project(x, y, z) {
  const B = basis();
  const p = new THREE.Vector3(x, y, z);
  return { x: p.dot(B.R), y: -(p.dot(B.F) * Math.sin(B.e) + y * Math.cos(B.e)) };
}

// world ground point (x, z) whose projection is the board offset (bx, by) tiles
export function boardToWorld(bx, by) {
  const B = basis(), se = Math.sin(B.e);
  const a = B.R.x, b = B.R.z, c = -B.F.x * se, d = -B.F.z * se, det = a * d - b * c;
  return [(d * bx - b * by) / det, (-c * bx + a * by) / det];
}

// Camera on the model origin; win = {x0, z0, w, h} in screen tiles relative to the origin's screen point.
export function makeCamera(x0, z0, w, h) {
  const B = basis();
  const cam = new THREE.OrthographicCamera(x0, x0 + w, -z0, -(z0 + h), 1, 200);
  cam.position.copy(B.toCam).multiplyScalar(60);
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

// direction toward a light given elevation and azimuth measured on the board (0 = board north/up, 90 = right)
function dirFromAngles(elevDeg, azDeg) {
  const B = basis();
  const e = elevDeg * Math.PI / 180, a = azDeg * Math.PI / 180;
  const h = B.F.clone().multiplyScalar(Math.cos(a)).addScaledVector(B.R, Math.sin(a));
  return new THREE.Vector3(h.x * Math.cos(e), Math.sin(e), h.z * Math.cos(e));
}

function hash(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// Light set: jittered sun + cosine-distributed sky. Each entry: {dir, color, intensity}
export function lightSet(quality = 1) {
  const L = [];
  const nSun = quality >= 1 ? 10 : 5;
  const nSky = quality >= 1 ? 28 : 12;
  const sunI = 3.3, skyI = 0.9;
  for (let i = 0; i < nSun; i++) {
    const r = 3.2 * Math.sqrt((i + 0.5) / nSun), a = i * 2.39996;
    L.push({ dir: dirFromAngles(SUN.elev + r * Math.sin(a), SUN.az + r * Math.cos(a) / Math.cos(SUN.elev * Math.PI / 180)), color: new THREE.Color(1.0, 0.95, 0.86), intensity: sunI / nSun, sun: true });
  }
  for (let i = 0; i < nSky; i++) {
    // cosine-weighted hemisphere (Fibonacci), skip near-horizon
    const u = (i + 0.5) / nSky;
    const sinE = Math.sqrt(1 - u * 0.92);
    const el = Math.asin(sinE) * 180 / Math.PI;
    const az = (i * 137.508 + 20) % 360;
    // sky a little brighter toward the sun side
    const toward = 0.75 + 0.25 * Math.cos((az - SUN.az) * Math.PI / 180);
    L.push({ dir: dirFromAngles(el, az), color: new THREE.Color(0.80, 0.88, 1.0), intensity: skyI / nSky * toward });
  }
  return L;
}

function prepModel(root) {
  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.layers.set(0); }
  });
}

const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const rtCache = new Map();
function getRT(w, h) {
  const k = w + 'x' + h;
  if (!rtCache.has(k)) {
    rtCache.set(k, new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: true, samples: 0 }));
  }
  return rtCache.get(k);
}

// Render a model. win = {x0, z0, w, h} in tiles (world units, board space); ppt = output px per tile.
// Returns { color: canvas, shadow: canvas (black, alpha = shade), x0, z0, ppt }.
export function renderSprite(model, win, ppt, opts = {}) {
  init();
  const ss = opts.ss ?? 2;
  const W = Math.round(win.w * ppt), H = Math.round(win.h * ppt);
  const RW = W * ss, RH = H * ss;
  const cam = makeCamera(win.x0, win.z0, win.w, win.h);
  const scene = new THREE.Scene();
  scene.add(model);
  prepModel(model);
  scene.add(groundMesh);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sph = box.getBoundingSphere(new THREE.Sphere());
  const lights = lightSet(opts.quality ?? 1);
  const rt = getRT(RW, RH);
  const buf = new Float32Array(RW * RH * 4);
  const acc = new Float32Array(RW * RH * 3);
  const shade = new Float32Array(RW * RH);
  let alpha = null;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  const dl = new THREE.DirectionalLight(0xffffff, 1);
  dl.castShadow = true;
  const ms = opts.shadowSize ?? 1024;
  dl.shadow.mapSize.set(ms, ms);
  const R = Math.max(sph.radius, 0.3) * 1.15;
  Object.assign(dl.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: R * 6 });
  dl.shadow.camera.updateProjectionMatrix();
  dl.shadow.bias = -0.0006;
  dl.shadow.normalBias = 0.012;
  scene.add(dl); scene.add(dl.target);
  dl.target.position.copy(sph.center);
  const meshes = [], mats = [];
  model.traverse((o) => { if (o.isMesh) { meshes.push(o); mats.push(o.material); } });
  // emissive must be counted once (in the environment pass), not once per light
  const emis = new Map();
  for (const m of mats) if (m.emissiveIntensity !== undefined && !emis.has(m)) { emis.set(m, m.emissiveIntensity); m.emissiveIntensity = 0; }
  let totalGround = 0;
  for (const l of lights) totalGround += l.intensity * Math.max(0, l.dir.y);
  for (let li = 0; li < lights.length; li++) {
    const l = lights[li];
    dl.position.copy(sph.center).addScaledVector(l.dir, R * 3);
    dl.color.copy(l.color);
    dl.intensity = l.intensity * Math.PI; // three's punctual light convention
    dl.shadow.needsUpdate = true;
    // model pass
    cam.layers.set(0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, RW, RH, buf);
    for (let i = 0, j = 0, k = 0; i < buf.length; i += 4, j += 3, k++) {
      acc[j] += buf[i]; acc[j + 1] += buf[i + 1]; acc[j + 2] += buf[i + 2];
    }
    if (!alpha) { alpha = new Float32Array(RW * RH); for (let k = 0; k < alpha.length; k++) alpha[k] = buf[k * 4 + 3]; }
    // ground shadow pass
    if (opts.ground !== false) {
      // the model must still cast into the shadow map (which follows the main camera's layers), so
      // keep it in the pass with a material that writes neither colour nor depth
      for (const m of meshes) m.material = hidden;
      cam.layers.enableAll();
      renderer.clear();
      renderer.render(scene, cam);
      for (let q = 0; q < meshes.length; q++) meshes[q].material = mats[q];
      renderer.readRenderTargetPixels(rt, 0, 0, RW, RH, buf);
      const wgt = l.intensity * Math.max(0, l.dir.y) / totalGround;
      for (let k = 0; k < shade.length; k++) shade[k] += wgt * buf[k * 4 + 3];
    }
  }
  // environment pass (reflections on metal/glass, small unoccluded fill), and emissive
  scene.remove(dl);
  for (const [m, v] of emis) m.emissiveIntensity = v;
  scene.environment = envTex;
  scene.environmentIntensity = opts.env ?? 0.35;
  cam.layers.set(0);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, RW, RH, buf);
  for (let i = 0, j = 0; i < buf.length; i += 4, j += 3) { acc[j] += buf[i]; acc[j + 1] += buf[i + 1]; acc[j + 2] += buf[i + 2]; }
  scene.environment = null;
  scene.remove(model); scene.remove(groundMesh);
  renderer.setRenderTarget(null);

  // downsample + tonemap. Note: GL rows are bottom-up.
  const exposure = opts.exposure ?? 0.6;
  const col = document.createElement('canvas'); col.width = W; col.height = H;
  const sh = document.createElement('canvas'); sh.width = W; sh.height = H;
  const cd = col.getContext('2d').createImageData(W, H);
  const sd = sh.getContext('2d').createImageData(W, H);
  const inv = 1 / (ss * ss);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, a = 0, s = 0;
      for (let dy = 0; dy < ss; dy++) {
        const ry = RH - 1 - (y * ss + dy);
        for (let dx = 0; dx < ss; dx++) {
          const k = ry * RW + x * ss + dx;
          r += acc[k * 3]; g += acc[k * 3 + 1]; b += acc[k * 3 + 2]; a += alpha[k];
          s += shade[k];
        }
      }
      const o = (y * W + x) * 4;
      if (a > 0) {
        r /= a; g /= a; b /= a;
        cd.data[o] = toSRGB(tone(r * exposure));
        cd.data[o + 1] = toSRGB(tone(g * exposure));
        cd.data[o + 2] = toSRGB(tone(b * exposure));
        cd.data[o + 3] = Math.round(Math.min(1, a * inv) * 255);
      }
      sd.data[o + 3] = Math.round(Math.min(1, s * inv) * 255);
    }
  }
  col.getContext('2d').putImageData(cd, 0, 0);
  sh.getContext('2d').putImageData(sd, 0, 0);
  return { color: col, shadow: sh, x0: win.x0, z0: win.z0, w: win.w, h: win.h, ppt, W, H };
}

// gentle filmic curve with shoulder
function tone(x) {
  x = Math.max(0, x);
  const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return Math.min(1, (x * (a * x + b)) / (x * (c * x + d) + e));
}
function toSRGB(v) {
  v = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

export { THREE };
