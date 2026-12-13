// The quick sprite renderer: the same picture as renderSprite (engine.js) in a handful of render passes, for the
// device renderer's quality "quick" (src/rpg/live). Reached only through the marked switch in engine.js
// (setLighting('single')); nothing the bake calls goes here.
//
// renderSprite draws the model once per light (20 or 36 shadowed directional lights, each a shadow map, a lit
// render and a ground render, each added into a float picture), reads four float pictures back and does the edge
// and crease pass, the tone map and the reduction pixel by pixel in JavaScript. Here instead:
//   1. a few shadow maps (QUICK_SUN + QUICK_SKY shadow-casting directional lights: the sun and a coarse sky dome
//      drawn from the same formula as lightSet), made once per picture;
//   2. one lit render: all those lights, the environment reflections and the emissive parts together (the bake
//      adds exactly these terms up, one pass each), into a 16-bit float picture;
//   3. one ground render (the ground plane alone, the same shadow maps reused): the light-weighted share of light
//      the model takes from the ground, into an 8-bit picture;
//   4. one auxiliary render into two 16-bit float pictures at once (view normal, height, depth; the material's edge,
//      wear and fade strengths), only when the detail pass or a fade needs it;
//   5. one shader that does the edge and crease detail, the fade, the reduction of the samples, the tone map and the
//      sRGB curve exactly as renderSprite's JavaScript does, into an 8-bit picture at output size: colour in the
//      first H rows, the ground shadow in the next H rows;
//   6. one 8-bit read-back of that picture.
// No float picture is ever read back, no 32-bit float picture is drawn into (iPhones cannot), and no float texture
// is filtered (every float read is a texelFetch). The result has renderSprite's shape and the same window, anchor and
// camera.
import { THREE, SUN } from './core.js';

/** Shadow-casting lights of the single pass: one sun and five sky lights (six shadow maps; six of an iPhone's 16
 *  fragment texture units, with the environment map seven). */
export const QUICK_SUN = 1, QUICK_SKY = 5;
/** Soft shadow filter radius in shadow-map texels (three's PCF: five taps on a turned disc): the sun's own jitter in
 *  the bake (3.4 degrees) and the much wider share of the sky each sky light stands for. */
const SUN_RADIUS = 3, SKY_RADIUS = 6;
const CAM_DIST = 80; // as engine.js: depth is written from this distance on (only differences are used)

let lights = null, groundMesh = null, groundW = null, postScene = null, postCam = null, postMat = null;
const rts = new Map();
const auxCache = new Map();
/** Counts of what the quick path did since the last reset (for measuring; nothing reads them in the game). */
export const quickCounts = { sprites: 0, shadowMaps: 0, renders: 0, reads: 0, readBytes: 0 };

function target(key, w, h, o) {
  const k = key + w + 'x' + h;
  let t = rts.get(k);
  if (!t) {
    if (rts.size > 24) { for (const v of rts.values()) v.dispose(); rts.clear(); }
    t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, ...o });
    rts.set(k, t);
  }
  return t;
}

/** The single pass's lights, as lightSet builds its own (engine.js) with fewer of them: same sun direction and
 *  colour, same sky formula; each light carries the whole intensity of its share. */
function quickLightSet(dirFromAngles) {
  const L = [];
  L.push({ dir: dirFromAngles(SUN.elev, SUN.az), color: new THREE.Color(1.0, 0.94, 0.84), intensity: 3.1, radius: SUN_RADIUS, sun: true });
  for (let i = 0; i < QUICK_SKY; i++) {
    const u = (i + 0.5) / QUICK_SKY;
    const el = Math.asin(Math.sqrt(1 - u * 0.92)) * 180 / Math.PI;
    const az = (i * 137.508 + 20) % 360;
    const toward = 0.78 + 0.22 * Math.cos((az - SUN.az) * Math.PI / 180);
    L.push({ dir: dirFromAngles(el, az), color: new THREE.Color(0.78, 0.86, 1.0), intensity: 1.0 / QUICK_SKY * toward, radius: SKY_RADIUS, sun: false });
  }
  return L;
}

function setup(ctx) {
  if (lights) return;
  const set = quickLightSet(ctx.dirFromAngles);
  let total = 0;
  for (const l of set) total += l.intensity * Math.max(0, l.dir.y);
  groundW = set.map((l) => l.intensity * Math.max(0, l.dir.y) / total);
  lights = set.map((l) => {
    const dl = new THREE.DirectionalLight(l.color, l.intensity * Math.PI);
    dl.castShadow = true;
    dl.shadow.bias = -0.0005;
    dl.shadow.radius = l.radius;
    dl.userData.quick = l;
    return dl;
  });
  // the ground: the share of the ground's light the model takes, weighted per light as renderSprite weighs its
  // ground passes (intensity times the light's height), in one render
  const gm = new THREE.ShadowMaterial({ color: 0x000000, opacity: 1 });
  const wU = { value: groundW };
  gm.onBeforeCompile = (sh) => {
    sh.uniforms.qW = wU;
    sh.fragmentShader = sh.fragmentShader.replace('#include <shadowmask_pars_fragment>', `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform float qW[ NUM_DIR_LIGHT_SHADOWS ];
#endif
float quickShade() {
  float s = 0.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow directionalLight;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
    directionalLight = directionalLightShadows[ i ];
    s += qW[ i ] * ( 1.0 - getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) );
  }
  #pragma unroll_loop_end
  #endif
  return s;
}`).replace('opacity * ( 1.0 - getShadowMask() )', 'opacity * quickShade()');
  };
  gm.customProgramCacheKey = () => 'quick-ground';
  const g = new THREE.PlaneGeometry(80, 80);
  g.rotateX(-Math.PI / 2);
  groundMesh = new THREE.Mesh(g, gm);
  groundMesh.receiveShadow = true;
  groundMesh.layers.set(1);
  groundMesh.frustumCulled = false;
  postMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      tLit: { value: null }, tA: { value: null }, tB: { value: null }, tG: { value: null },
      RW: { value: 1 }, RH: { value: 1 }, W: { value: 1 }, H: { value: 1 }, SS: { value: 1 }, DD: { value: 1 },
      detail: { value: 1 }, exposure: { value: 0.62 }, fade: { value: 0 }, useAux: { value: 1 }, useGround: { value: 1 },
    },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: POST_FS,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  postScene = new THREE.Scene();
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat); q.frustumCulled = false;
  postScene.add(q);
  postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
}

// ---- auxiliary pass: two pictures in one render (view normal x, y, world height, depth | edge, wear, fade) ----
const AUX_VS = `out vec3 vN; out float vY; out float vZ;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vY = wp.y; vec4 mv = viewMatrix * wp; vZ = -mv.z;
vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`;
function auxMat(src, occ) {
  const side = src.side ?? THREE.FrontSide;
  const ud = src.userData || {};
  const edge = ud.edge ?? 1, wear = ud.wear ?? 0.5, fade = ud.fadeBase ?? 0;
  const k = occ ? 'occ' + side : side + '|' + edge + '|' + wear + '|' + fade;
  if (!auxCache.has(k)) {
    const fs = occ
      ? 'layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; void main(){ o0 = vec4(0.0); o1 = vec4(0.0); }'
      : `in vec3 vN; in float vY; in float vZ; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; o0 = vec4(n.x, n.y, vY, vZ - ${CAM_DIST.toFixed(1)});
o1 = vec4(${edge.toFixed(3)}, ${wear.toFixed(3)}, ${fade.toFixed(3)}, 1.0); }`;
    auxCache.set(k, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: AUX_VS, fragmentShader: fs, side, colorWrite: !occ }));
  }
  return auxCache.get(k);
}

// ---- the finishing shader: renderSprite's detail pass, fade, reduction, tone map and sRGB curve ----
// Output rows 0..H-1: the sprite's rows top to bottom (row y of the result is GL row y here, so the read-back needs
// no flip); rows H..2H-1: the ground shadow. Every number below mirrors engine.js (detailPass, tone, toSRGB).
const POST_FS = `precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tLit; uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tG;
uniform int RW; uniform int RH; uniform int W; uniform int H; uniform int SS; uniform int DD;
uniform float detail; uniform float exposure; uniform float fade; uniform int useAux; uniform int useGround;
layout(location = 0) out vec4 outColor;
float covAt(ivec2 p) { return min(1.0, texelFetch(tLit, p, 0).a); }
float tone(float x) { x = max(0.0, x); return min(1.0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); }
float to8(float v) { v = v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1.0 / 2.4) - 0.055; return floor(clamp(v * 255.0, 0.0, 255.0) + 0.5) / 255.0; }
vec3 detailAt(ivec2 p, vec3 col, float cov) {
  int d = DD;
  if (p.x < d || p.y < d || p.x >= RW - d || p.y >= RH - d || cov < 0.5) return col;
  vec4 Dk = texelFetch(tA, p, 0); vec4 Ek = texelFetch(tB, p, 0);
  float z = Dk.w, edge = Ek.x * detail, wear = Ek.y;
  if (edge <= 0.0) return col;
  const float tol = 0.035;
  ivec2 kl = p - ivec2(d, 0), kr = p + ivec2(d, 0), ku = p + ivec2(0, d), kd = p - ivec2(0, d);
  float cl = covAt(kl), cr = covAt(kr), cu = covAt(ku), cd = covAt(kd);
  vec4 Al = texelFetch(tA, kl, 0), Ar = texelFetch(tA, kr, 0), Au = texelFetch(tA, ku, 0), Ad = texelFetch(tA, kd, 0);
  float behind = 0.0;
  if (cl >= 0.5 && Al.w - z < -tol) behind += min(1.0, (-(Al.w - z) - tol) * 8.0);
  if (cr >= 0.5 && Ar.w - z < -tol) behind += min(1.0, (-(Ar.w - z) - tol) * 8.0);
  if (cu >= 0.5 && Au.w - z < -tol) behind += min(1.0, (-(Au.w - z) - tol) * 8.0);
  if (cd >= 0.5 && Ad.w - z < -tol) behind += min(1.0, (-(Ad.w - z) - tol) * 8.0);
  bool okl = cl >= 0.5 && abs(Al.w - z) < tol * 2.5, okr = cr >= 0.5 && abs(Ar.w - z) < tol * 2.5;
  bool oku = cu >= 0.5 && abs(Au.w - z) < tol * 2.5, okd = cd >= 0.5 && abs(Ad.w - z) < tol * 2.5;
  float curv = 0.0;
  if (okl && okr) curv += Ar.x - Al.x;
  if (oku && okd) curv += Au.y - Ad.y;
  vec3 c = col;
  if (curv > 0.04) {
    float t = min(1.0, (curv - 0.04) * 1.6) * edge;
    float lum = 0.3 * c.r + 0.55 * c.g + 0.15 * c.b;
    float wr = lum * 1.25 + 0.04, f = 0.55 * t;
    c = c + (c * 1.5 + 0.03 - c) * f * (1.0 - wear) + (vec3(wr, wr, wr * 1.02) - c) * f * wear * 1.4;
  } else if (curv < -0.04) {
    float t = min(1.0, (-curv - 0.04) * 1.4) * edge;
    c *= 1.0 - 0.45 * t;
  }
  if (behind > 0.0) c *= 1.0 - min(0.42, behind * 0.16) * min(1.0, edge + 0.3);
  return c;
}
void main() {
  int x = int(gl_FragCoord.x), j = int(gl_FragCoord.y);
  float inv = 1.0 / float(SS * SS);
  if (j >= H) {
    int y = j - H; float s = 0.0;
    if (useGround == 1) for (int dy = 0; dy < 3; dy++) { if (dy >= SS) break; for (int dx = 0; dx < 3; dx++) { if (dx >= SS) break;
      s += texelFetch(tG, ivec2(x * SS + dx, RH - 1 - (y * SS + dy)), 0).a; } }
    float v = floor(min(1.0, s * inv) * 255.0 + 0.5) / 255.0;
    outColor = vec4(v, v, v, 1.0);
    return;
  }
  int y = j;
  vec3 acc = vec3(0.0); float a = 0.0;
  for (int dy = 0; dy < 3; dy++) { if (dy >= SS) break; for (int dx = 0; dx < 3; dx++) { if (dx >= SS) break;
    ivec2 p = ivec2(x * SS + dx, RH - 1 - (y * SS + dy));
    vec4 L = texelFetch(tLit, p, 0);
    float cov = min(1.0, L.a);
    vec3 col = L.a > 0.001 ? L.rgb / cov : vec3(0.0);
    float c = cov;
    if (useAux == 1) {
      if (detail > 0.0) col = detailAt(p, col, cov);
      float fb = texelFetch(tB, p, 0).z;
      if (c > 0.0 && (fade > 0.0 || fb > 0.0)) {
        float f = max(fade, fb), hy = texelFetch(tA, p, 0).z;
        float t = clamp(hy / f, 0.0, 1.0);
        c *= t * t * (3.0 - 2.0 * t);
      }
    }
    acc += col * c; a += c;
  } }
  if (a <= 0.0) { outColor = vec4(0.0); return; }
  vec3 c = acc / a * exposure;
  float m = max(max(c.r, c.g), max(c.b, 1e-6)), sc = tone(m) / m;
  outColor = vec4(to8(0.75 * c.r * sc + 0.25 * tone(c.r)), to8(0.75 * c.g * sc + 0.25 * tone(c.g)), to8(0.75 * c.b * sc + 0.25 * tone(c.b)),
    floor(min(1.0, a * inv) * 255.0 + 0.5) / 255.0);
}`;

/**
 * renderSprite (engine.js) in a few passes; same arguments and result. ctx: what the quick path borrows from
 * engine.js: { renderer, envTex, camera (makeCamera(win)), dirFromAngles }. opts.quality (the light set) does not
 * apply here: the single pass always uses its own lights.
 */
export function renderQuick(ctx, model, win, ppt, opts = {}) {
  setup(ctx);
  const renderer = ctx.renderer, cam = ctx.camera;
  const ss = opts.ss ?? 3;
  const W = Math.round(win.w * ppt), H = Math.round(win.h * ppt);
  const RW = W * ss, RH = H * ss;
  const ground = opts.ground !== false, detail = opts.detail ?? 1, fade = opts.fade ?? 0;
  const scene = new THREE.Scene();
  scene.add(model);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = o.userData.noShadow ? false : true; o.receiveShadow = true; o.frustumCulled = false; o.layers.set(0); } });
  if (ground) scene.add(groundMesh);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sph = box.getBoundingSphere(new THREE.Sphere());
  const R = Math.max(sph.radius, 0.3) * 1.15;
  const ms = opts.shadowSize ?? 1024;
  for (const dl of lights) {
    const l = dl.userData.quick;
    const size = l.sun ? ms : Math.max(256, ms / 2);
    if (dl.shadow.mapSize.x !== size) { dl.shadow.mapSize.set(size, size); if (dl.shadow.map) { dl.shadow.map.dispose(); dl.shadow.map = null; } }
    Object.assign(dl.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.05, far: R * 6 });
    dl.shadow.camera.updateProjectionMatrix();
    dl.shadow.normalBias = 0.01 * Math.max(1, R);
    dl.position.copy(sph.center).addScaledVector(l.dir, R * 3);
    dl.target.position.copy(sph.center);
    scene.add(dl); scene.add(dl.target);
  }
  const meshes = [], mats = [];
  model.traverse((o) => { if (o.isMesh) { meshes.push(o); mats.push(o.material); } });
  const occ = meshes.map((m) => !!m.userData.occluder);
  const occMat = OCC();
  for (let q = 0; q < meshes.length; q++) if (occ[q]) meshes[q].material = occMat;
  // the fade and the detail pass need the auxiliary pictures; without them the pass is left out
  const needAux = detail > 0 || fade > 0 || mats.some((m, q) => !occ[q] && (m.userData?.fadeBase ?? 0) > 0);

  const half = THREE.HalfFloatType;
  const lit = target('qlit', RW, RH, { type: half, depthBuffer: true });
  const prevClear = renderer.getClearAlpha();
  const prevAuto = renderer.shadowMap.autoUpdate;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.environment = ctx.envTex;
  scene.environmentIntensity = opts.env ?? 0.24;
  try {
    // 1 + 2: shadow maps and the lit render
    cam.layers.set(0);
    renderer.setRenderTarget(lit); renderer.clear();
    renderer.render(scene, cam);
    quickCounts.shadowMaps += lights.length; quickCounts.renders++;
    scene.environment = null;
    // 3: the ground, the same shadow maps
    let gT = null;
    if (ground) {
      gT = target('qgnd', RW, RH, { type: THREE.UnsignedByteType, depthBuffer: false });
      cam.layers.set(1);
      renderer.setRenderTarget(gT); renderer.clear();
      renderer.render(scene, cam);
      quickCounts.renders++;
      cam.layers.set(0);
    }
    // 4: auxiliary pictures
    let aux = null;
    if (needAux) {
      aux = target('qaux', RW, RH, { type: half, depthBuffer: true, count: 2 });
      for (let q = 0; q < meshes.length; q++) meshes[q].material = auxMat(mats[q], occ[q]);
      renderer.setRenderTarget(aux); renderer.clear();
      renderer.render(scene, cam);
      quickCounts.renders++;
    }
    // 5: finish into 8 bits at output size
    const out = target('qout', W, H * 2, { type: THREE.UnsignedByteType, depthBuffer: false });
    const u = postMat.uniforms;
    u.tLit.value = lit.texture;
    u.tA.value = aux ? aux.textures[0] : lit.texture; u.tB.value = aux ? aux.textures[1] : lit.texture;
    u.tG.value = gT ? gT.texture : lit.texture;
    u.RW.value = RW; u.RH.value = RH; u.W.value = W; u.H.value = H; u.SS.value = ss; u.DD.value = Math.max(1, Math.round(ss * 0.5));
    u.detail.value = detail; u.exposure.value = opts.exposure ?? 0.62; u.fade.value = fade;
    u.useAux.value = aux ? 1 : 0; u.useGround.value = gT ? 1 : 0;
    renderer.setRenderTarget(out); renderer.clear();
    renderer.render(postScene, postCam);
    quickCounts.renders++;
    // 6: one 8-bit read-back
    const buf = new Uint8Array(W * H * 2 * 4);
    renderer.readRenderTargetPixels(out, 0, 0, W, H * 2, buf);
    quickCounts.reads++; quickCounts.readBytes += buf.length; quickCounts.sprites++;
    const rgba = new Uint8ClampedArray(W * H * 4);
    rgba.set(buf.subarray(0, W * H * 4));
    const shadow = new Uint8ClampedArray(W * H);
    for (let i = 0, o = W * H * 4; i < W * H; i++, o += 4) shadow[i] = buf[o];
    return { W, H, rgba, shadow, ax: -win.x0 * ppt, ay: -win.z0 * ppt, ppt, win };
  } finally {
    for (let q = 0; q < meshes.length; q++) meshes[q].material = mats[q];
    scene.environment = null;
    for (const dl of lights) { scene.remove(dl); scene.remove(dl.target); }
    scene.remove(model); if (ground) scene.remove(groundMesh);
    renderer.shadowMap.autoUpdate = prevAuto;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(prevClear);
  }
}

let occMatQ = null;
/** Occluders (userData.occluder): hide what is behind them and cast shadows, but are not drawn (as engine.js). */
function OCC() { return occMatQ ??= new THREE.MeshBasicMaterial({ colorWrite: false }); }
