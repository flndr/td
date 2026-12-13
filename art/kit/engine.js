// Sprite renderer. An orthographic camera 50 degrees above the ground, turned 30 degrees, whose ground
// plane maps onto the flat top-down board: a world ground point (x, z) lands on board offset project().
// World units are tiles along the screen's right axis; along the screen's up axis one world unit covers
// sin(50) tiles, so round bases become ellipses (ry = 0.766 rx), exactly like the rings the game draws.
//
// Lighting is accumulated on the GPU from many shadowed directional lights: a jittered sun (soft sun
// shadow) and a cosine sky dome (ambient occlusion), plus one environment pass for reflections and
// emissive parts. A second accumulation gives the ground shadow mask. Then a screen-space detail pass
// (normal + depth buffers) adds what the test lacked: bright worn convex edges, dark creases and panel
// seams, and a soft contact line where one part passes in front of another.
import { THREE, CAM, SUN, SIN_E } from './core.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderQuick } from './engine-quick.js';

// ---- QUICK SWITCH. The device renderer's quality "quick" sets setLighting('single') around its renders; while it
// is in force, renderSprite hands every picture to engine-quick.js (all lights in one pass). Nothing the bake calls
// sets it, so with the default 'passes' everything below behaves exactly as before.
let lighting = 'passes';
/** 'passes' (the bake's way, the default) or 'single' (engine-quick.js). Returns the previous value. */
export function setLighting(m) { const p = lighting; lighting = m === 'single' ? 'single' : 'passes'; return p; }

let renderer, envTex, groundMesh, quadScene, quadCam, quadMat, floatBlend, floatRT;

/** Can this context draw into a 32-bit float picture? iPhones and iPads cannot (no EXT_color_buffer_float there):
 *  they draw into 16-bit float pictures, which every pass below then uses and reads back. Where the 32-bit kind
 *  works (every machine that bakes) nothing changes. */
function canDrawFloat32(gl) {
  if (!gl.getExtension('EXT_color_buffer_float')) return false;
  const tex = gl.createTexture(), fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, 4, 0, gl.RGBA, gl.FLOAT, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
  gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
  return ok;
}
/** True when the renderer works in 16-bit float pictures (see canDrawFloat32). */
export function usesHalfFloat() { init(); return !floatRT; }

// 16-bit float -> number, as a table (65536 entries, made on first use).
let halfTab = null;
function halfTable() {
  if (halfTab) return halfTab;
  halfTab = new Float32Array(65536);
  for (let h = 0; h < 65536; h++) {
    const sgn = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
    halfTab[h] = sgn * (e === 0 ? m * Math.pow(2, -24) : e === 31 ? (m ? NaN : Infinity) : (1 + m / 1024) * Math.pow(2, e - 15));
  }
  return halfTab;
}
/** Reads a 16-bit float target into `out` (a Float32Array of w * h * 4). */
function readHalf(rt, w, h, out) {
  const raw = new Uint16Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, raw);
  const t = halfTable();
  for (let i = 0; i < raw.length; i++) out[i] = t[raw[i]];
  return out;
}
/** The camera stands this far from the scene's origin. A 16-bit float cannot hold a depth near 80 finely enough
 *  for the detail pass (steps of 0.06 tiles against a tolerance of 0.035), so there the depth is written from
 *  this distance on (steps of 0.002 or finer). The detail pass uses depth differences only. */
const CAM_DIST = 80;

export function init() {
  if (renderer) return renderer;
  const canvas = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = true;
  renderer.autoClear = false; // targets are cleared explicitly; accumulation relies on this
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  floatBlend = !!renderer.getContext().getExtension('EXT_float_blend');
  floatRT = canDrawFloat32(renderer.getContext()); // binds and unbinds its own texture and framebuffer, before three draws
  const pm = new THREE.PMREMGenerator(renderer);
  envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const g = new THREE.PlaneGeometry(80, 80);
  g.rotateX(-Math.PI / 2);
  groundMesh = new THREE.Mesh(g, new THREE.ShadowMaterial({ color: 0x000000, opacity: 1 }));
  groundMesh.receiveShadow = true;
  groundMesh.layers.set(1);
  quadMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, gain: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tex; uniform float gain; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tex, vUv) * gain; }',
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    depthTest: false, depthWrite: false, transparent: true,
  });
  quadScene = new THREE.Scene();
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat); q.frustumCulled = false;
  quadScene.add(q);
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return renderer;
}

/** Camera basis in world space. toCam: unit vector toward the camera. F: board north on the ground. R: board east. */
export function basis() {
  const e = CAM.elev * Math.PI / 180, t = CAM.turn * Math.PI / 180;
  return {
    e, t,
    toCam: new THREE.Vector3(-Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)),
    F: new THREE.Vector3(Math.sin(t), 0, -Math.cos(t)),
    R: new THREE.Vector3(Math.cos(t), 0, Math.sin(t)),
  };
}
/** World yaw (rotation.y) that turns a model whose nose is +Z toward board direction (hx, hy) (y down). */
export function yawFor(hx, hy) {
  const B = basis();
  const v = B.R.clone().multiplyScalar(hx).addScaledVector(B.F, -hy / Math.sin(B.e));
  return Math.atan2(v.x, v.z);
}
/** Yaw for facing index i of n (0 = east, clockwise on screen). */
export function yawForFacing(i, n) { const a = i / n * Math.PI * 2; return yawFor(Math.cos(a), Math.sin(a)); }
/** Screen offset in tiles (x right, y down) of world point (x, y, z) relative to the world origin. */
export function project(x, y, z) {
  const B = basis();
  const p = new THREE.Vector3(x, y, z);
  return { x: p.dot(B.R), y: -(p.dot(B.F) * Math.sin(B.e) + y * Math.cos(B.e)) };
}
/** World ground point [x, z] whose projection is the board offset (bx, by) tiles. */
export function boardToWorld(bx, by) {
  const B = basis(), se = Math.sin(B.e);
  const a = B.R.x, b = B.R.z, c = -B.F.x * se, d = -B.F.z * se, det = a * d - b * c;
  return [(d * bx - b * by) / det, (-c * bx + a * by) / det];
}
/** Places an object so its origin lands at board offset (bx, by) from the scene origin. */
export function atBoard(obj, bx, by) { const [x, z] = boardToWorld(bx, by); obj.position.x = x; obj.position.z = z; return obj; }

function makeCamera(win) {
  const B = basis();
  const cam = new THREE.OrthographicCamera(win.x0, win.x0 + win.w, -win.z0, -(win.z0 + win.h), 1, 200);
  cam.position.copy(B.toCam).multiplyScalar(CAM_DIST);
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

function dirFromAngles(elevDeg, azDeg) {
  const B = basis();
  const e = elevDeg * Math.PI / 180, a = azDeg * Math.PI / 180;
  const h = B.F.clone().multiplyScalar(Math.cos(a)).addScaledVector(B.R, Math.sin(a));
  return new THREE.Vector3(h.x * Math.cos(e), Math.sin(e), h.z * Math.cos(e));
}

/** Light set: jittered sun + cosine sky. quality: 0 (units, fast), 1 (towers, props), 2 (hero shots). */
export function lightSet(quality = 1) {
  const L = [];
  const nSun = [6, 10, 16][quality], nSky = [14, 26, 40][quality];
  const sunI = 3.1, skyI = 1.0;
  for (let i = 0; i < nSun; i++) {
    const r = 3.4 * Math.sqrt((i + 0.5) / nSun), a = i * 2.39996;
    L.push({ dir: dirFromAngles(SUN.elev + r * Math.sin(a), SUN.az + r * Math.cos(a) / Math.cos(SUN.elev * Math.PI / 180)), color: new THREE.Color(1.0, 0.94, 0.84), intensity: sunI / nSun });
  }
  for (let i = 0; i < nSky; i++) {
    const u = (i + 0.5) / nSky;
    const el = Math.asin(Math.sqrt(1 - u * 0.92)) * 180 / Math.PI;
    const az = (i * 137.508 + 20) % 360;
    const toward = 0.78 + 0.22 * Math.cos((az - SUN.az) * Math.PI / 180);
    L.push({ dir: dirFromAngles(el, az), color: new THREE.Color(0.78, 0.86, 1.0), intensity: skyI / nSky * toward });
  }
  return L;
}

const rtCache = new Map();
function getRT(key, w, h, type) {
  const k = key + w + 'x' + h;
  if (!rtCache.has(k)) {
    if (rtCache.size > 40) { for (const v of rtCache.values()) v.dispose(); rtCache.clear(); }
    rtCache.set(k, new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, depthBuffer: true, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
  }
  return rtCache.get(k);
}

// ---- auxiliary passes: view normal + world height, and view depth + per-material detail strengths ----
const AUX_VS = `varying vec3 vN; varying float vY; varying float vZ;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vY = wp.y; vec4 mv = viewMatrix * wp; vZ = -mv.z;
vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`;
const auxCache = new Map();
const occMat = new THREE.MeshBasicMaterial({ colorWrite: false });
const occAux = new THREE.ShaderMaterial({ vertexShader: AUX_VS, fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }', colorWrite: false });
function auxMat(src, which) {
  if (src === occMat) return occAux;
  const side = src.side ?? THREE.FrontSide;
  const ud = src.userData || {};
  const edge = ud.edge ?? 1, wear = ud.wear ?? 0.5, fade = ud.fadeBase ?? 0;
  const k = which + side + '|' + edge + '|' + wear + '|' + fade;
  if (!auxCache.has(k)) {
    const fs = which === 'n'
      ? 'varying vec3 vN; varying float vY; varying float vZ; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n, vY); }'
      : `varying vec3 vN; varying float vY; varying float vZ; void main(){ gl_FragColor = vec4(${floatRT ? 'vZ' : `vZ - ${CAM_DIST.toFixed(1)}`}, ${edge.toFixed(3)}, ${wear.toFixed(3)}, ${fade.toFixed(3)}); }`;
    auxCache.set(k, new THREE.ShaderMaterial({ vertexShader: AUX_VS, fragmentShader: fs, side }));
  }
  return auxCache.get(k);
}

const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/**
 * Render a model to a sprite.
 * win: {x0, z0, w, h}: the window in screen tiles relative to the model origin's screen point (y down).
 * ppt: output pixels per tile (78 for shipped art).
 * opts: quality 0|1|2, ss (supersampling, default 3), shadowSize (shadow map px), exposure, env,
 *       ground (false: no ground shadow), detail (0..2 strength of the edge/crease pass, default 1),
 *       fade (tiles: fade the alpha of parts lower than this height into the ground; for rocks, ridges).
 * Returns { W, H, rgba: Uint8ClampedArray (straight alpha), shadow: Uint8ClampedArray (alpha 0..255 per px),
 *           ax, ay (anchor = model origin, in output px), ppt, win }.
 */
export function renderSprite(model, win, ppt, opts = {}) {
  init();
  if (lighting === 'single') return renderQuick({ renderer, envTex, camera: makeCamera(win), dirFromAngles }, model, win, ppt, opts); // QUICK SWITCH
  const ss = opts.ss ?? 3;
  const W = Math.round(win.w * ppt), H = Math.round(win.h * ppt);
  const RW = W * ss, RH = H * ss;
  const cam = makeCamera(win);
  const scene = new THREE.Scene();
  scene.add(model);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = o.userData.noShadow ? false : true; o.receiveShadow = true; o.frustumCulled = false; o.layers.set(0); } });
  scene.add(groundMesh);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sph = box.getBoundingSphere(new THREE.Sphere());
  const lights = lightSet(opts.quality ?? 1);
  const ftype = floatBlend && floatRT ? THREE.FloatType : THREE.HalfFloatType;
  const tmp = getRT('tmp', RW, RH, floatRT ? THREE.FloatType : THREE.HalfFloatType);
  const acc = getRT('acc', RW, RH, ftype);
  const sacc = getRT('sacc', RW, RH, ftype);
  const prevClear = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  for (const t of [acc, sacc]) { renderer.setRenderTarget(t); renderer.clear(); }
  const dl = new THREE.DirectionalLight(0xffffff, 1);
  dl.castShadow = true;
  const ms = opts.shadowSize ?? 1024;
  dl.shadow.mapSize.set(ms, ms);
  const R = Math.max(sph.radius, 0.3) * 1.15;
  Object.assign(dl.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.05, far: R * 6 });
  dl.shadow.camera.updateProjectionMatrix();
  dl.shadow.bias = -0.0005;
  dl.shadow.normalBias = 0.01 * Math.max(1, R);
  scene.add(dl); scene.add(dl.target);
  dl.target.position.copy(sph.center);
  const meshes = [], mats = [];
  model.traverse((o) => { if (o.isMesh) { meshes.push(o); mats.push(o.material); } });
  // occluders (userData.occluder, set by markOccluders) hide what is behind them and cast shadows,
  // but are not drawn: used to render a turning part without the base it sits in
  const orig = mats.slice();
  for (let q = 0; q < meshes.length; q++) if (meshes[q].userData.occluder) { mats[q] = occMat; meshes[q].material = occMat; }
  const emis = new Map();
  for (const m of mats) if (m.emissiveIntensity !== undefined && !emis.has(m)) { emis.set(m, m.emissiveIntensity); m.emissiveIntensity = 0; }
  let totalGround = 0;
  for (const l of lights) totalGround += l.intensity * Math.max(0, l.dir.y);
  const addInto = (target, gain) => {
    quadMat.uniforms.tex.value = tmp.texture; quadMat.uniforms.gain.value = gain;
    renderer.setRenderTarget(target); renderer.render(quadScene, quadCam);
  };
  for (const l of lights) {
    dl.position.copy(sph.center).addScaledVector(l.dir, R * 3);
    dl.color.copy(l.color);
    dl.intensity = l.intensity * Math.PI;
    dl.shadow.needsUpdate = true;
    cam.layers.set(0);
    renderer.setRenderTarget(tmp); renderer.clear();
    renderer.render(scene, cam);
    addInto(acc, 1);
    if (opts.ground !== false) {
      for (const m of meshes) m.material = hidden;
      cam.layers.enableAll();
      renderer.setRenderTarget(tmp); renderer.clear();
      renderer.render(scene, cam);
      for (let q = 0; q < meshes.length; q++) meshes[q].material = mats[q];
      addInto(sacc, l.intensity * Math.max(0, l.dir.y) / totalGround);
    }
  }
  // environment + emissive pass
  scene.remove(dl);
  for (const [m, v] of emis) m.emissiveIntensity = v;
  scene.environment = envTex;
  scene.environmentIntensity = opts.env ?? 0.24;
  cam.layers.set(0);
  renderer.setRenderTarget(tmp); renderer.clear();
  renderer.render(scene, cam);
  addInto(acc, 1);
  scene.environment = null;
  const nPass = lights.length + 1;
  // read accumulations (via a float copy when the accumulation is half float)
  const read = (src) => {
    if (!floatRT) return readHalf(src, RW, RH, new Float32Array(RW * RH * 4));
    let rt = src;
    if (src.texture.type !== THREE.FloatType) {
      renderer.setRenderTarget(tmp); renderer.clear();
      quadMat.uniforms.tex.value = src.texture; quadMat.uniforms.gain.value = 1;
      renderer.render(quadScene, quadCam); rt = tmp;
    }
    const buf = new Float32Array(RW * RH * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, RW, RH, buf);
    return buf;
  };
  const accBuf = read(acc);
  const shBuf = opts.ground !== false ? read(sacc) : null;
  // auxiliary passes
  const auxN = new Float32Array(RW * RH * 4), auxD = new Float32Array(RW * RH * 4);
  for (const [which, buf] of [['n', auxN], ['d', auxD]]) {
    for (let q = 0; q < meshes.length; q++) meshes[q].material = auxMat(mats[q], which);
    renderer.setRenderTarget(tmp); renderer.clear();
    renderer.render(scene, cam);
    if (floatRT) renderer.readRenderTargetPixels(tmp, 0, 0, RW, RH, buf); else readHalf(tmp, RW, RH, buf);
  }
  for (let q = 0; q < meshes.length; q++) meshes[q].material = orig[q];
  scene.remove(model); scene.remove(groundMesh);
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(prevClear);

  // ---- detail pass at render resolution (GL rows are bottom-up; y here counts GL rows) ----
  const col = new Float32Array(RW * RH * 3), cov = new Float32Array(RW * RH);
  for (let k = 0; k < RW * RH; k++) {
    const a = accBuf[k * 4 + 3] / nPass;
    cov[k] = Math.min(1, a);
    // each light pass adds its lit colour; alpha sums to nPass where a pixel is fully covered
    if (a > 0.001) { const inv = 1 / Math.min(1, a); col[k * 3] = accBuf[k * 4] * inv; col[k * 3 + 1] = accBuf[k * 4 + 1] * inv; col[k * 3 + 2] = accBuf[k * 4 + 2] * inv; }
  }
  const detail = opts.detail ?? 1;
  if (detail > 0) detailPass(col, cov, auxN, auxD, RW, RH, ss, detail);

  // ---- downsample, tone map ----
  const exposure = opts.exposure ?? 0.62;
  const fade = opts.fade ?? 0;
  const rgba = new Uint8ClampedArray(W * H * 4), shadow = new Uint8ClampedArray(W * H);
  const inv = 1 / (ss * ss);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, a = 0, s = 0;
      for (let dy = 0; dy < ss; dy++) {
        const ry = RH - 1 - (y * ss + dy);
        for (let dx = 0; dx < ss; dx++) {
          const k = ry * RW + x * ss + dx;
          let c = cov[k];
          if (c > 0 && (fade > 0 || auxD[k * 4 + 3] > 0)) {
            const f = Math.max(fade, auxD[k * 4 + 3]);
            const hy = auxN[k * 4 + 3];
            const t = Math.max(0, Math.min(1, hy / f));
            c *= t * t * (3 - 2 * t);
          }
          r += col[k * 3] * c; g += col[k * 3 + 1] * c; b += col[k * 3 + 2] * c; a += c;
          if (shBuf) s += shBuf[k * 4 + 3];
        }
      }
      const o = (y * W + x) * 4;
      if (a > 0) {
        r /= a; g /= a; b /= a;
        // hue-preserving tone map: the curve is applied to the brightest channel and the colour is scaled,
        // so lit team red stays red instead of washing out to salmon; 25% per-channel for natural highlights
        r *= exposure; g *= exposure; b *= exposure;
        const m = Math.max(r, g, b, 1e-6), sc = tone(m) / m;
        rgba[o] = toSRGB(0.75 * r * sc + 0.25 * tone(r));
        rgba[o + 1] = toSRGB(0.75 * g * sc + 0.25 * tone(g));
        rgba[o + 2] = toSRGB(0.75 * b * sc + 0.25 * tone(b));
        rgba[o + 3] = Math.round(Math.min(1, a * inv) * 255);
      }
      shadow[y * W + x] = Math.round(Math.min(1, s * inv) * 255);
    }
  }
  return { W, H, rgba, shadow, ax: -win.x0 * ppt, ay: -win.z0 * ppt, ppt, win };
}

// Screen-space detail: convex edges brighten (worn paint, light catching a bevel), concave creases and
// seams darken, and a part seen just behind another gets a thin soft contact shadow. Strengths come from
// each material's userData.edge / userData.wear (see materials.js).
function detailPass(col, cov, N, D, RW, RH, ss, amount) {
  const d = Math.max(1, Math.round(ss * 0.5));
  const out = new Float32Array(col.length);
  out.set(col);
  const depthTol = 0.035; // tiles
  for (let y = d; y < RH - d; y++) {
    for (let x = d; x < RW - d; x++) {
      const k = y * RW + x;
      if (cov[k] < 0.5) continue;
      const z = D[k * 4], edge = D[k * 4 + 1] * amount, wear = D[k * 4 + 2];
      if (edge <= 0) continue;
      const kl = k - d, kr = k + d, ku = k + d * RW, kd = k - d * RW; // ku: up on screen (GL rows bottom-up)
      let curv = 0, behind = 0;
      const nb = [kl, kr, ku, kd];
      for (const q of nb) {
        if (cov[q] < 0.5) continue;
        const dz = D[q * 4] - z;
        if (dz < -depthTol) behind += Math.min(1, (-dz - depthTol) * 8);
      }
      // divergence of the view-space normal (x right, y up)
      const ok = (q) => cov[q] >= 0.5 && Math.abs(D[q * 4] - z) < depthTol * 2.5;
      if (ok(kl) && ok(kr)) curv += N[kr * 4] - N[kl * 4];
      if (ok(ku) && ok(kd)) curv += N[ku * 4 + 1] - N[kd * 4 + 1];
      let r = col[k * 3], g = col[k * 3 + 1], b = col[k * 3 + 2];
      if (curv > 0.04) {
        const t = Math.min(1, (curv - 0.04) * 1.6) * edge;
        const lum = 0.3 * r + 0.55 * g + 0.15 * b;
        // highlight + worn paint: lift toward a lighter, less saturated version of the colour
        const wr = lum * 1.25 + 0.04, f = 0.55 * t;
        r = r + (r * 1.5 + 0.03 - r) * f * (1 - wear) + (wr - r) * f * wear * 1.4;
        g = g + (g * 1.5 + 0.03 - g) * f * (1 - wear) + (wr - g) * f * wear * 1.4;
        b = b + (b * 1.5 + 0.03 - b) * f * (1 - wear) + (wr * 1.02 - b) * f * wear * 1.4;
      } else if (curv < -0.04) {
        const t = Math.min(1, (-curv - 0.04) * 1.4) * edge;
        const f = 1 - 0.45 * t;
        r *= f; g *= f; b *= f;
      }
      if (behind > 0) { const f = 1 - Math.min(0.42, behind * 0.16) * Math.min(1, edge + 0.3); r *= f; g *= f; b *= f; }
      out[k * 3] = r; out[k * 3 + 1] = g; out[k * 3 + 2] = b;
    }
  }
  col.set(out);
}

function tone(x) {
  x = Math.max(0, x);
  const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return Math.min(1, (x * (a * x + b)) / (x * (c * x + d) + e));
}
function toSRGB(v) {
  v = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/** Mark every mesh under obj as an occluder (or clear the mark). */
export function markOccluders(obj, on = true) { obj.traverse((o) => { if (o.isMesh) o.userData.occluder = on; }); return obj; }

/** A sprite as a canvas (for composing boards and review sheets in the bake page). */
export function spriteCanvas(s) {
  const c = document.createElement('canvas'); c.width = s.W; c.height = s.H;
  c.getContext('2d').putImageData(new ImageData(s.rgba, s.W, s.H), 0, 0);
  return c;
}
/** The ground shadow of a sprite as a canvas: colour `color`, alpha = shade * alpha. */
export function shadowCanvas(s, color = [16, 22, 30], alpha = 1) {
  const c = document.createElement('canvas'); c.width = s.W; c.height = s.H;
  const im = new ImageData(s.W, s.H);
  for (let i = 0; i < s.W * s.H; i++) { im.data[i * 4] = color[0]; im.data[i * 4 + 1] = color[1]; im.data[i * 4 + 2] = color[2]; im.data[i * 4 + 3] = s.shadow[i] * alpha; }
  c.getContext('2d').putImageData(im, 0, 0);
  return c;
}
/** World point -> output pixel offset from the anchor, for a model rendered with this camera. */
export function pointPx(v, ppt) { const p = project(v.x, v.y, v.z); return [p.x * ppt, p.y * ppt]; }
export { SIN_E };
