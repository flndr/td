// One material for every tower (part of the 3D chunk). The kit's tower materials (art/rpg/kit.js mats(), the
// light strips, glass) are all the kit's 'plain' surface with different numbers: colour, roughness, metalness,
// emissive, and the pattern's grime, second colour, dirt, scale, size, bump and seed. Here those numbers are rows of
// a small table (a float texture, read with texelFetch: one texture unit), each vertex carries its row, and one
// shader (the kit's own, the numbers read from the table instead of uniforms) draws a whole tower in one draw
// call: one for the base, one for the turning part, instead of one per material.
import * as THREE from 'three';

/** art/rpg/render.js TOWER_LOOK: the strips a little hotter for the dark board (orange 3.2 to 3.8, cyan 3.0 to
 *  3.6). */
const LIGHTS: [number, number][] = [[0xff8a1c, 3.8 / 3.2], [0x2fe4ff, 3.6 / 3.0]];
const sameHex = (a: number, b: number): boolean => [16, 8, 0].every((s) => Math.abs(((a >> s) & 255) - ((b >> s) & 255)) <= 6);

/** Texels per row: (colour, rough) (emissive, metal) (c2, grime) (dirt, scale) (size, bump, seed, -). */
const TEX_W = 5;
const ROWS = 256;
const data = new Float32Array(TEX_W * ROWS * 4);
const table = new THREE.DataTexture(data, TEX_W, ROWS, THREE.RGBAFormat, THREE.FloatType);
table.minFilter = THREE.NearestFilter; table.magFilter = THREE.NearestFilter;
table.generateMipmaps = false;
table.needsUpdate = true;
const rows = new Map<string, number>();
let template: THREE.Material | null = null;

type Uni = Record<string, { value: unknown }>;
/** The kit material's uniform values (its onBeforeCompile hands them over; read once per material). */
function uniformsOf(m: THREE.Material): Uni {
  const sh = { uniforms: {} as Uni, defines: {}, vertexShader: '', fragmentShader: '' };
  try { (m.onBeforeCompile as unknown as (s: typeof sh) => void)(sh); } catch { /* no kit pattern */ }
  return sh.uniforms;
}

/** The row of a kit material in the table (added on first sight). */
export function rowOf(m: THREE.Material): number {
  let r = rows.get(m.uuid);
  if (r !== undefined) return r;
  r = rows.size;
  if (r >= ROWS) throw new Error('the towers have more materials than the table holds');
  rows.set(m.uuid, r);
  const s = m as THREE.MeshStandardMaterial;
  const u = uniformsOf(m);
  const col = (k: string, d: THREE.Color): THREE.Color => (u[k]?.value instanceof THREE.Color ? u[k].value as THREE.Color : d);
  const num = (k: string, d: number): number => (typeof u[k]?.value === 'number' ? u[k].value as number : d);
  const c = s.color ?? new THREE.Color(1, 1, 1);
  let ei = s.emissive ? s.emissiveIntensity ?? 0 : 0;
  if (ei > 0 && s.emissive) { const f = LIGHTS.find(([h]) => sameHex(s.emissive.getHex(), h))?.[1]; if (f) ei *= f; }
  const e = s.emissive ?? new THREE.Color(0, 0, 0);
  const c2 = col('uC2', c), dirt = col('uDirt', new THREE.Color(0x4e4232));
  const o = r * TEX_W * 4;
  data.set([c.r, c.g, c.b, s.roughness ?? 0.7, e.r * ei, e.g * ei, e.b * ei, s.metalness ?? 0, c2.r, c2.g, c2.b, num('uGrime', 0.5),
    dirt.r, dirt.g, dirt.b, num('uScale', 1), num('uSize', 0.1), num('uBump', 1), num('uSeed', 0), 0], o);
  table.needsUpdate = true;
  if (!template && (m as { customProgramCacheKey?: () => string }).customProgramCacheKey?.() === 'sd0_0') template = m;
  return r;
}
/** True when the material at this row glows (emissive above zero). */
export function rowGlows(r: number): boolean { const o = r * TEX_W * 4 + 4; return data[o] + data[o + 1] + data[o + 2] > 0.01; }

/** The kit's shader, its numbers read from the table. GLOW: only the lights (for the stills' halo). */
function patch(sh: THREE.WebGLProgramParametersWithUniforms, glow: boolean): void {
  if (template) (template.onBeforeCompile as unknown as (s: unknown) => void)(sh);
  sh.uniforms.uPal = { value: table };
  sh.vertexShader = 'attribute float mati;\nvarying float vMat;\n' + sh.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMat = mati;')
    // the kit's height above the ground, with the instance's own matrix
    .replace('vWY = (modelMatrix * vec4(position, 1.0)).y;', '\n#ifdef USE_INSTANCING\n vWY = (modelMatrix * instanceMatrix * vec4(position, 1.0)).y;\n#else\n vWY = (modelMatrix * vec4(position, 1.0)).y;\n#endif\n');
  let fs = sh.fragmentShader;
  fs = fs.replace('uniform vec3 uC2; uniform vec3 uDirt; uniform float uGrime; uniform float uScale; uniform float uSize; uniform float uBump; uniform float uSeed;',
    'varying float vMat; uniform highp sampler2D uPal;\nvec3 uC2; vec3 uDirt; float uGrime; float uScale; float uSize; float uBump; float uSeed; vec3 palCol; float palRough; vec3 palEmis; float palMetal;');
  if (!template) {
    // no kit pattern seen (cannot happen with the tower art): the plain standard shader with the table's numbers
    fs = 'varying float vMat; uniform highp sampler2D uPal;\nvec3 uC2; vec3 uDirt; float uGrime; float uScale; float uSize; float uBump; float uSeed; vec3 palCol; float palRough; vec3 palEmis; float palMetal;\n' + fs;
  }
  fs = fs.replace('void main() {', `void main() {
  {
    int row = int(vMat + 0.5);
    vec4 t0 = texelFetch(uPal, ivec2(0, row), 0), t1 = texelFetch(uPal, ivec2(1, row), 0), t2 = texelFetch(uPal, ivec2(2, row), 0);
    vec4 t3 = texelFetch(uPal, ivec2(3, row), 0), t4 = texelFetch(uPal, ivec2(4, row), 0);
    palCol = t0.rgb; palRough = t0.a; palEmis = t1.rgb; palMetal = t1.a; uC2 = t2.rgb; uGrime = t2.a; uDirt = t3.rgb; uScale = t3.a;
    uSize = t4.r; uBump = t4.g; uSeed = t4.b;
  }`);
  fs = fs.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( palCol, opacity );');
  fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = palRough;');
  fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = palMetal;');
  fs = fs.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = palEmis;');
  if (glow) fs = fs.replace(/}\s*$/, '  gl_FragColor = dot(palEmis, vec3(1.0)) > 0.01 ? vec4(min(palEmis / 3.0, vec3(1.0)), 1.0) : vec4(0.0);\n}');
  sh.fragmentShader = fs;
}

/** Order matters: the kit's own replacements (roughness, metalness) run inside patch() first, ours after. */
function make(glow: boolean, ghost: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.5, emissive: 0xffffff, emissiveIntensity: 1 });
  m.onBeforeCompile = (sh) => patch(sh, glow);
  m.customProgramCacheKey = () => `live3d-tower${glow ? '-glow' : ''}`;
  if (glow) m.toneMapped = false;
  if (ghost) { m.transparent = true; m.depthWrite = false; }
  return m;
}

/** The towers' one material, the ghost's (see-through; its opacity is shared by every ghost), and the lights-only
 *  one of the stills' halo. */
export const towerMaterial = make(false, false);
export const ghostMaterial = make(false, true);
export const glowMaterial = make(true, false);
/** Rows used so far, and the table (for the checks). */
export function paletteSize(): number { return rows.size; }
export function disposePalette(): void { towerMaterial.dispose(); ghostMaterial.dispose(); glowMaterial.dispose(); table.dispose(); }
