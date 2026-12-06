// Material library. Every material is a three.js MeshStandardMaterial (or Physical for glass, glaze,
// crystal) with procedural surface detail computed in the shader from the mesh's own (local) coordinates:
// no textures, no UVs, nothing to load, and the pattern stays glued to a part when it turns.
//
// Each material has:
//   - a pattern (KIND): panels, wood grain, planks, brick, masonry, rough stone, hide, thatch, cloth,
//     concrete, bronze patina, iron rust, ceramic glaze, rope, foliage, crystal ...
//   - grime (0..1): blotchy dirt, fine speckle, rain streaks on walls, darker and browner near the ground
//   - a bump (relief) from the pattern, so seams, mortar joints and plank gaps catch the light
//   - userData.edge (0..2) and userData.wear (0..1) read by the renderer's detail pass: how much convex
//     edges brighten and how far worn edges lose their paint colour.
// All sizes are in tiles. Options common to all: { rough, metal, grime, scale, bump, edge, wear, c2, spec }.
// spec (0..1): strength of the dielectric highlight; lower it for deep saturated paint (team red: 0.3).
import { THREE } from './core.js';

const cache = new Map();
const KINDS = {
  plain: 0, wood: 1, planks: 2, brick: 3, masonry: 4, stone: 5, hide: 6, thatch: 7, cloth: 8,
  concrete: 9, bronze: 10, iron: 11, ceramic: 12, panels: 13, rope: 14, foliage: 15, crystal: 16, plaster: 17,
};

const GLSL_COMMON = /* glsl */`
varying vec3 vLoc; varying vec3 vLocN; varying float vWY;
uniform vec3 uC2; uniform vec3 uDirt; uniform float uGrime; uniform float uScale; uniform float uSize; uniform float uBump; uniform float uSeed;
float sdH = 0.0; float sdRough = 0.0;
float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vn3(p); p = p * 2.03 + vec3(17.3, -9.1, 5.7); a *= 0.5; } return s / 0.9375; }
float h21(vec2 p){ return h31(vec3(p, 7.13)); }
float groove(float f, float w){ float d = min(f, 1.0 - f); return 1.0 - smoothstep(0.0, w, d); }
`;

function patternGLSL() {
  return /* glsl */`
{
  vec3 p = vLoc * uScale + uSeed * 13.7;
  vec3 n = normalize(vLocN); vec3 an = abs(n);
  vec2 pl; float side;
  if (an.y >= an.x && an.y >= an.z) { pl = p.xz; side = 0.0; }
  else if (an.x > an.z) { pl = vec2(p.z, p.y); side = 1.0; }
  else { pl = vec2(p.x, p.y); side = 1.0; }
  vec3 col = diffuseColor.rgb;
  float along = AXIS == 0 ? p.x : (AXIS == 1 ? p.y : p.z);
  vec2 acr = AXIS == 0 ? p.yz : (AXIS == 1 ? p.xz : p.xy);
#if KIND == 1 || KIND == 2
  // wood: long grain along AXIS, growth streaks, knots
  float gn = vn3(vec3(acr * 38.0, along * 2.5));
  float streak = 0.5 + 0.5 * sin((acr.x + acr.y) * 150.0 + gn * 7.0 + vn3(vec3(acr * 9.0, along * 1.2)) * 9.0);
  col = mix(col, uC2, smoothstep(0.35, 1.0, streak) * 0.45 + (gn - 0.5) * 0.25);
  sdH += streak * 0.0012;
  sdRough += (gn - 0.5) * 0.1;
#endif
#if KIND == 2
  // planks: gaps across the grain every uSize, butt joints along it, per-plank tint
  float across = AXIS == 1 ? pl.x : (side > 0.5 ? pl.y : (AXIS == 0 ? p.z : p.x));
  float pi = floor(across / uSize);
  float jl = 0.7 + 0.5 * h21(vec2(pi, 3.0));
  float pj = floor((along + h21(vec2(pi, 1.0)) * jl) / jl);
  float gap = max(groove(fract(across / uSize), 0.07), groove(fract((along + h21(vec2(pi, 1.0)) * jl) / jl), 0.02));
  col *= 0.86 + 0.28 * h21(vec2(pi, pj));
  col *= 1.0 - gap * 0.6;
  sdH -= gap * 0.006;
#endif
#if KIND == 3
  // brick courses with mortar
  float bh = uSize * 0.5, bw = uSize;
  float row = floor(pl.y / bh);
  vec2 bc = vec2(pl.x / bw + mod(row, 2.0) * 0.5, pl.y / bh);
  if (side < 0.5) bc = vec2(pl.x / bw + mod(floor(pl.y / bh), 2.0) * 0.5, pl.y / bh);
  vec2 bi = floor(bc);
  float mort = max(groove(fract(bc.x), 0.06), groove(fract(bc.y), 0.1));
  float tint = h21(bi);
  col *= 0.8 + 0.4 * tint;
  col = mix(col, col * vec3(0.7, 0.65, 0.6), step(0.86, h21(bi + 4.0)) * 0.6);
  col = mix(col, uC2, mort * 0.85);
  sdH -= mort * 0.005;
  sdRough += mort * 0.1;
#endif
#if KIND == 4
  // dressed stone blocks in irregular courses
  float rowH = uSize * 0.62;
  float row = floor(pl.y / rowH + (side < 0.5 ? 0.0 : 0.0));
  float bw = uSize * (0.8 + 0.6 * h21(vec2(row, 9.0)));
  vec2 bc = vec2(pl.x / bw + h21(vec2(row, 2.0)), pl.y / rowH);
  vec2 bi = floor(bc);
  vec2 f = fract(bc);
  float ch = vn3(vec3(pl * 40.0, 1.0));
  float mort = max(groove(f.x, 0.05 + ch * 0.05), groove(f.y, 0.08 + ch * 0.06));
  float tint = h21(bi);
  float surf = fbm3(vec3(pl * 22.0, tint * 10.0));
  col *= 0.78 + 0.34 * tint + (surf - 0.5) * 0.35;
  col = mix(col, uC2, mort * 0.8);
  sdH += surf * 0.004 - mort * 0.008;
#endif
#if KIND == 5
  // natural rock: strata, cracks, lichen
  float f1 = fbm3(p * 7.0);
  float f2 = vn3(p * 30.0);
  float strata = 0.5 + 0.5 * sin(p.y * 70.0 + f1 * 6.0);
  float crack = 1.0 - smoothstep(0.0, 0.03, abs(fbm3(p * 9.0 + 5.0) - 0.5));
  col *= 0.78 + 0.4 * f1 + (f2 - 0.5) * 0.25 - strata * 0.08;
  col *= 1.0 - crack * 0.45;
  col = mix(col, uC2, smoothstep(0.62, 0.75, fbm3(p * 5.0 + 3.0)) * 0.6 * smoothstep(0.3, 0.8, n.y));
  sdH += f1 * 0.012 + f2 * 0.003 - crack * 0.004;
  sdRough += 0.05;
#endif
#if KIND == 6
  // hide / leather: blotches, wrinkles, stitched seams
  float bl = fbm3(p * 9.0);
  float wr = vn3(vec3(p.x * 70.0, p.y * 25.0, p.z * 70.0));
  col = mix(col, uC2, smoothstep(0.45, 0.75, bl) * 0.55);
  col *= 0.9 + (wr - 0.5) * 0.25;
  sdH += wr * 0.002 + bl * 0.003;
#endif
#if KIND == 7
  // thatch / straw / reeds: fibres along AXIS
  float fib = vn3(vec3(acr * 160.0, along * 6.0));
  float clump = vn3(vec3(acr * 25.0, along * 3.0));
  col *= 0.7 + 0.5 * fib;
  col = mix(col, uC2, smoothstep(0.55, 0.9, clump) * 0.5);
  sdH += fib * 0.004 + clump * 0.003;
  sdRough += 0.1;
#endif
#if KIND == 8
  // cloth / canvas: soft folds and a faint weave
  float fold = vn3(p * vec3(10.0, 4.0, 10.0));
  float weave = 0.5 + 0.25 * (sin(pl.x * 900.0) + sin(pl.y * 900.0));
  col *= 0.88 + 0.22 * fold + (weave - 0.5) * 0.05;
  col = mix(col, uC2, smoothstep(0.6, 0.85, fbm3(p * 6.0)) * 0.3);
  sdH += fold * 0.004;
#endif
#if KIND == 9
  // concrete: pores, stains, formwork joints on walls
  float por = vn3(p * 110.0);
  float st = fbm3(p * 6.0);
  col *= 0.9 + (st - 0.5) * 0.3;
  col *= 1.0 - step(0.82, por) * 0.25;
  float fw = side > 0.5 ? groove(fract(pl.y / uSize), 0.025) : 0.0;
  col *= 1.0 - fw * 0.25;
  sdH += -step(0.82, por) * 0.0015 - fw * 0.002 + st * 0.002;
#endif
#if KIND == 10
  // bronze / copper / brass: green patina in hollows and low areas, polished highs
  float pt = fbm3(p * 8.0);
  float lowPat = 1.0 - smoothstep(0.0, 0.35, vWY);
  float pat = smoothstep(0.66, 0.9, pt + lowPat * 0.2 + (1.0 - n.y) * 0.04);
  col = mix(col, uC2, pat * 0.6);
  sdRough += pat * 0.45;
  metalnessOverride = 1.0 - pat * 0.85;
#endif
#if KIND == 11
  // wrought / cast iron and steel: rust spots and streaks
  float rs = fbm3(p * 9.0);
  float rust = smoothstep(0.6, 0.78, rs);
  float rstreak = side > 0.5 ? smoothstep(0.62, 0.9, vn3(vec3(pl.x * 50.0, pl.y * 3.0, 1.0))) * 0.5 : 0.0;
  col = mix(col, uC2, max(rust, rstreak * rs) * 0.8);
  sdRough += rust * 0.4;
  metalnessOverride = 1.0 - rust * 0.9;
  sdH += rust * 0.002;
#endif
#if KIND == 12
  // glazed ceramic / porcelain: mottled glaze, faint crackle
  float mo = fbm3(p * 12.0);
  float cr = 1.0 - smoothstep(0.0, 0.02, abs(vn3(p * 35.0) - 0.5));
  col *= 0.94 + (mo - 0.5) * 0.15;
  col *= 1.0 - cr * 0.12;
#endif
#if KIND == 13
  // painted metal or armour panels: seams in a staggered grid, rivets along the seams, per-panel tint
  float ps = uSize;
  float prow = floor(pl.y / ps);
  vec2 pc = vec2(pl.x / (ps * 2.2) + mod(prow, 2.0) * 0.37, pl.y / ps);
  vec2 pidx = floor(pc);
  vec2 pf = fract(pc);
  float seam = max(groove(pf.x, 0.022), groove(pf.y, 0.035));
  float riv = 0.0;
  {
    vec2 q = vec2(fract(pl.x / (ps * 0.27)), pf.y);
    float rd = length(vec2((q.x - 0.5) * ps * 0.27, (min(q.y, 1.0 - q.y)) * ps - ps * 0.07));
    riv = (1.0 - smoothstep(0.004, 0.007, rd));
  }
  col *= 0.94 + 0.12 * h21(pidx);
  col *= 1.0 - seam * 0.4;
  col *= 1.0 + riv * 0.18;
  sdH += -seam * 0.004 + riv * 0.004;
#endif
#if KIND == 14
  // rope: twisted strands
  float tw = 0.5 + 0.5 * sin(along * 260.0 + atan(acr.y, acr.x) * 3.0);
  col *= 0.75 + 0.4 * tw;
  sdH += tw * 0.003;
#endif
#if KIND == 15
  // foliage: clumps of leaves, lighter tips, dark gaps
  float lf = vn3(p * 55.0);
  float cl = fbm3(p * 12.0);
  float gapL = smoothstep(0.35, 0.15, lf);
  col *= 0.75 + 0.5 * lf;
  col = mix(col, uC2, smoothstep(0.55, 0.8, cl) * 0.45);
  col *= 1.0 - gapL * 0.5;
  sdH += lf * 0.014 + cl * 0.01;
  sdRough += 0.1;
#endif
#if KIND == 16
  // crystal: inner veins and cloudy bands
  float vein = 1.0 - smoothstep(0.0, 0.05, abs(vn3(p * 9.0) - 0.5));
  float band = vn3(vec3(p.x * 4.0, p.y * 18.0, p.z * 4.0));
  col = mix(col, uC2, vein * 0.6 + band * 0.2);
#endif
#if KIND == 17
  // plaster / adobe / mud render: soft trowel marks, patches where it has fallen off
  float tr = fbm3(p * vec3(14.0, 5.0, 14.0));
  float off = smoothstep(0.66, 0.7, fbm3(p * 4.0 + 11.0));
  col *= 0.9 + (tr - 0.5) * 0.25;
  col = mix(col, uC2, off * 0.8);
  sdH += tr * 0.003 - off * 0.004;
#endif
  // ---- weathering common to all kinds ----
  float g1 = fbm3(p * 5.0 + 41.0);
  float g2 = vn3(p * 90.0);
  float gr = uGrime * (smoothstep(0.42, 0.85, g1) * 0.55 + (g2 - 0.5) * 0.35);
  col *= 1.0 - gr * 0.45;
  if (side > 0.5) col *= 1.0 - uGrime * 0.2 * smoothstep(0.55, 0.92, vn3(vec3(pl.x * 45.0, pl.y * 2.2, 3.0)));
  float lowd = (1.0 - smoothstep(0.0, 0.1, vWY)) * uGrime;
  col = mix(col, uDirt * (0.8 + 0.4 * g2), lowd * 0.55);
  sdRough += gr * 0.15 + lowd * 0.2;
  diffuseColor.rgb = col;
}
`;
}

const BUMP_GLSL = /* glsl */`
{
  float dHx = dFdx(sdH) * uBump; float dHy = dFdy(sdH) * uBump;
  vec3 sp = -vViewPosition; vec3 sx = dFdx(sp); vec3 sy = dFdy(sp);
  vec3 R1 = cross(sy, normal); vec3 R2 = cross(normal, sx); float det = dot(sx, R1);
  vec3 grad = sign(det) * (dHx * R1 + dHy * R2);
  normal = normalize(abs(det) * normal - grad);
}
`;

function inject(m, kind, axis, uni) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.defines = { ...(sh.defines || {}), KIND: kind, AXIS: axis };
    sh.vertexShader = 'varying vec3 vLoc; varying vec3 vLocN; varying float vWY;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vLoc = position; vLocN = normal; vWY = (modelMatrix * vec4(position, 1.0)).y;');
    let fs = sh.fragmentShader;
    fs = GLSL_COMMON + 'float metalnessOverride = -1.0;\n' + fs;
    fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\n' + patternGLSL());
    fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + sdRough, 0.04, 1.0);');
    fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (metalnessOverride >= 0.0) metalnessFactor *= metalnessOverride;');
    fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP_GLSL);
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => 'sd' + kind + '_' + axis;
}

const AX = { x: 0, y: 1, z: 2 };
/**
 * Generic material. kind: one of the KINDS names. color: hex. o: options
 * { rough, metal, grime (0..1), scale (pattern scale multiplier), size (pattern unit, tiles), bump,
 *   c2 (secondary colour: grain, mortar, patina, rust, lichen ...), axis ('x'|'y'|'z' for grain, planks,
 *   thatch, rope), edge (0..2), wear (0..1), seed, physical (bool), clearcoat, side, emissive, emissiveIntensity,
 *   vertexColors, flat }.
 */
export function surface(kind, color, o = {}) {
  const key = JSON.stringify([kind, color, o]);
  if (cache.has(key)) return cache.get(key);
  const K = KINDS[kind];
  if (K === undefined) throw new Error('unknown material kind ' + kind);
  const phys = o.physical || o.spec !== undefined;
  const P = phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new P({ color, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, vertexColors: !!o.vertexColors, flatShading: !!o.flat });
  if (phys) { m.clearcoat = o.clearcoat ?? 0; m.clearcoatRoughness = 0.3; if (o.spec !== undefined) m.specularIntensity = o.spec; }
  if (o.emissive !== undefined) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
  const c2 = o.c2 ?? darker(color, 0.6);
  const uni = {
    uC2: { value: new THREE.Color(c2) }, uDirt: { value: new THREE.Color(o.dirt ?? 0x4e4232) },
    uGrime: { value: o.grime ?? 0.5 }, uScale: { value: o.scale ?? 1 }, uSize: { value: o.size ?? 0.1 },
    uBump: { value: o.bump ?? 1 }, uSeed: { value: o.seed ?? 0 },
  };
  inject(m, K, AX[o.axis ?? 'x'], uni);
  m.userData = { edge: o.edge ?? 1, wear: o.wear ?? 0.4, fadeBase: o.fadeBase ?? 0, kind };
  cache.set(key, m);
  return m;
}
function darker(c, k) { const col = new THREE.Color(c); col.multiplyScalar(k); return col.getHex(); }

// ---------------------------------------------------------------- modern and general
/** Painted metal: matte enamel, worn to bare metal at edges. panels: seam spacing (0 for none). */
export function paint(color, o = {}) {
  return o.panels === 0 || o.panels === false
    ? surface('plain', color, { rough: 0.55, metal: 0.1, grime: 0.45, wear: 0.75, ...o })
    : surface('panels', color, { rough: 0.55, metal: 0.1, grime: 0.45, wear: 0.75, size: o.panels ?? 0.11, ...o });
}
/** Bare machined steel / gunmetal. */
export function steel(color = 0x5c6168, o = {}) { return surface('plain', color, { rough: 0.38, metal: 0.85, grime: 0.35, wear: 0.2, edge: 1.2, ...o }); }
/** Dark gun metal for barrels and actions. */
export function gunmetal(o = {}) { return steel(0x33373c, { rough: 0.42, ...o }); }
/** Cast or wrought iron, rusting. */
export function iron(color = 0x3d3b39, o = {}) { return surface('iron', color, { rough: 0.7, metal: 0.75, grime: 0.5, c2: 0x7a3f1d, wear: 0.2, ...o }); }
/** Bronze with green patina. Also copper (color 0xb86b3c) and brass (0xb59a4a) by colour. */
export function bronze(color = 0xa5713a, o = {}) { return surface('bronze', color, { rough: 0.35, metal: 1, grime: 0.3, c2: 0x4f8a72, wear: 0.1, edge: 1.3, ...o }); }
export function copper(o = {}) { return bronze(0xb86b3c, { c2: 0x4c9a84, ...o }); }
export function brass(o = {}) { return bronze(0xb5974a, { c2: 0x6b7a4a, ...o }); }
/** Polished gold / gilt. */
export function gold(o = {}) { return surface('plain', 0xd9a83a, { rough: 0.28, metal: 1, grime: 0.15, wear: 0, edge: 1.4, ...o }); }
/** Concrete. size: formwork joint spacing on walls. Default darker than the test's (pads were too bright). */
export function concrete(color = 0x8a867c, o = {}) { return surface('concrete', color, { rough: 0.92, grime: 0.55, size: 0.16, wear: 0.15, edge: 0.8, ...o }); }
export function asphalt(o = {}) { const { color = 0x3d3e40, ...r } = o; return surface('concrete', color, { rough: 0.95, grime: 0.3, size: 99, edge: 0.5, ...r }); }
export function rubber(o = {}) { return surface('plain', 0x222324, { rough: 0.75, grime: 0.3, edge: 0.6, wear: 0, ...o }); }
/** Plastic or composite, lightly textured. */
export function plastic(color, o = {}) { return surface('plain', color, { rough: 0.5, grime: 0.3, wear: 0.2, ...o }); }
/** Glass (windows, lenses, vision blocks). */
export function glass(color = 0x3c5868, o = {}) { return surface('plain', color, { rough: 0.06, metal: 0.2, grime: 0.15, physical: true, clearcoat: 1, edge: 0.6, wear: 0, ...o }); }
/** Emissive light (lamps, screens, energy). Counted once, in the environment pass. */
export function glow(color, intensity = 2.2) { return surface('plain', color, { rough: 0.3, grime: 0, emissive: color, emissiveIntensity: intensity, edge: 0.2, wear: 0 }); }
/** Woven fabric, canvas, tarpaulin, sails, banners. */
export function cloth(color, o = {}) { return surface('cloth', color, { rough: 0.95, grime: 0.35, edge: 0.35, wear: 0, side: THREE.DoubleSide, ...o }); }
export function sandbagCloth(color = 0xa8976e, o = {}) { return cloth(color, { grime: 0.5, c2: 0x7c6a4a, side: THREE.FrontSide, ...o }); }
export function rope(color = 0x9c8358, o = {}) { return surface('rope', color, { rough: 0.95, grime: 0.3, axis: 'y', edge: 0.4, wear: 0, ...o }); }
/** Glazed ceramic / porcelain insulators / tiles. */
export function ceramic(color = 0xe6dfd0, o = {}) { return surface('ceramic', color, { rough: 0.22, physical: true, clearcoat: 0.6, grime: 0.25, wear: 0, edge: 1.2, ...o }); }
/** Unglazed terracotta (pots, amphorae, roof tiles). */
export function terracotta(color = 0xa95f3a, o = {}) { return surface('plaster', color, { rough: 0.85, grime: 0.4, c2: 0x7a4128, edge: 0.9, wear: 0.2, ...o }); }

// ---------------------------------------------------------------- pre-modern
/** Wood with grain along axis. Logs, beams, poles, handles. */
export function wood(color = 0x6b4a2e, o = {}) { return surface('wood', color, { rough: 0.85, grime: 0.45, axis: 'y', c2: 0x3e2a18, edge: 1, wear: 0.3, ...o }); }
/** Sawn planks: gaps every `size` across the grain, butt joints along it. */
export function planks(color = 0x7a5a38, o = {}) { return surface('planks', color, { rough: 0.85, grime: 0.45, axis: 'x', size: 0.06, c2: 0x4a331f, edge: 1, wear: 0.3, ...o }); }
/** Fired brick with mortar. size: brick length. */
export function brick(color = 0x8e4a34, o = {}) { return surface('brick', color, { rough: 0.9, grime: 0.5, size: 0.075, c2: 0x9a9183, edge: 0.9, wear: 0.2, ...o }); }
/** Mud brick: brick with soft colours and wide earthen joints. */
export function mudBrick(color = 0xa48662, o = {}) { return surface('brick', color, { rough: 0.95, grime: 0.4, size: 0.11, c2: 0x8a6f50, edge: 0.7, wear: 0.1, ...o }); }
/** Dressed stone blocks (masonry). size: block length. */
export function masonry(color = 0x8f887a, o = {}) { return surface('masonry', color, { rough: 0.9, grime: 0.5, size: 0.14, c2: 0x5f5a50, edge: 1, wear: 0.2, ...o }); }
/** Natural rock: boulders, cliffs, flint. c2: lichen/moss colour. */
export function stone(color = 0x7d7466, o = {}) { return surface('stone', color, { rough: 0.9, grime: 0.35, c2: 0x5d6a35, edge: 1.1, wear: 0.15, ...o }); }
/** Animal hide, leather, fur at small scale. */
export function hide(color = 0x8a6a48, o = {}) { return surface('hide', color, { rough: 0.85, grime: 0.35, c2: 0x5e4630, edge: 0.6, wear: 0.1, side: THREE.DoubleSide, ...o }); }
/** Thatch, straw, reeds, brush (fibres along axis). */
export function thatch(color = 0xa48a52, o = {}) { return surface('thatch', color, { rough: 1, grime: 0.4, c2: 0x6e5a32, axis: 'y', edge: 0.6, wear: 0, ...o }); }
/** Plaster, render, adobe, daub. c2: what shows where it has fallen off. */
export function plaster(color = 0xbdb29e, o = {}) { return surface('plaster', color, { rough: 0.92, grime: 0.5, c2: 0x8e5a40, edge: 0.8, wear: 0.15, ...o }); }
/** Bone, ivory, horn. */
export function bone(color = 0xd2c6a8, o = {}) { return surface('ceramic', color, { rough: 0.6, grime: 0.3, edge: 1.1, wear: 0, ...o }); }
/** Fur (mammoth, elephant hide uses hide()). */
export function fur(color = 0x5a3e28, o = {}) { return surface('thatch', color, { rough: 1, grime: 0.2, c2: darker(color, 0.6), axis: 'y', scale: 0.7, edge: 0.4, wear: 0, ...o }); }
/** Leaves and needles. Use vertex colours for per-clump variety (o.vertexColors). */
export function foliage(color = 0x3f5a26, o = {}) { return surface('foliage', color, { rough: 0.9, grime: 0, c2: 0x6c8a3a, edge: 0.5, wear: 0, ...o }); }
/** Bark. */
export function bark(color = 0x4a3a2a, o = {}) { return wood(color, { c2: 0x2a2018, rough: 0.95, scale: 1.6, ...o }); }

// ---------------------------------------------------------------- future
/** White ceramic composite shell (future armour and housings). */
export function shell(color = 0xe9ecee, o = {}) { return surface('panels', color, { rough: 0.32, physical: true, clearcoat: 0.35, grime: 0.15, size: 0.13, wear: 0, edge: 1.3, ...o }); }
/** Graphite / carbon composite. */
export function graphite(color = 0x2a2d31, o = {}) { return surface('panels', color, { rough: 0.45, metal: 0.3, grime: 0.15, size: 0.09, wear: 0, edge: 1.1, ...o }); }
/** Alien or grown crystal: glassy with veins; optional inner glow. */
export function crystal(color = 0x7fe3e0, o = {}) { return surface('crystal', color, { rough: 0.12, physical: true, clearcoat: 1, grime: 0, c2: 0xffffff, edge: 1.5, wear: 0, emissive: o.glow ?? 0x000000, emissiveIntensity: o.glowIntensity ?? 0.6, ...o }); }

export { KINDS };
