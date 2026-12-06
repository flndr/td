// Shared constants and deterministic helpers. Units: tiles (1 = one board tile = 78 px in the shipped art).
import * as THREE from 'three';

export { THREE };

/** Pixels per tile of every shipped image. */
export const PPT = 78;
/** Board grid and image size. The image adds half a tile of margin above and below the grid. */
export const COLS = 10, ROWS = 14, MARGIN = 0.5;
export const BOARD_W = COLS * PPT, BOARD_H = (ROWS + 2 * MARGIN) * PPT; // 780 x 1170

/**
 * Scenery plots (ruling after the Modern bake): fixed tiles of the Greenwood map that can never be built on,
 * the same in every age. Every age fills all three with standing scenery of its era. [column, row].
 * The game's canBuild() refuses the same list: keep the two identical.
 */
export const SCENERY_PLOTS = {
  northEast: [[5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [9, 1]],
  southWest: [[0, 12], [1, 12], [0, 13], [1, 13]],
  southEast: [[9, 12], [8, 13], [9, 13]],
};
export const PLOT_TILES = [...SCENERY_PLOTS.northEast, ...SCENERY_PLOTS.southWest, ...SCENERY_PLOTS.southEast];
export const isPlotTile = (c, r) => PLOT_TILES.some(([pc, pr]) => pc === c && pr === r);

/** Camera: orthographic, 50 degrees above the ground, turned 30 degrees (camera south-south-west of the model). */
export const CAM = { elev: 50, turn: 30 };
/** Sun from the board's north-west. az: degrees on the board from north (up), clockwise. */
export const SUN = { elev: 46, az: 315 };
export const SIN_E = Math.sin(CAM.elev * Math.PI / 180);
export const COS_E = Math.cos(CAM.elev * Math.PI / 180);

/** Role colours: paint and trim of every tower form, never changed between ages. */
export const ROLE = {
  shooter: 0x29e0ff, bombard: 0x5b8cff, snare: 0xa8e6ff, storm: 0xb38cff,
  marksman: 0x3dffc8, plague: 0x9bff3d, rally: 0xe8f0ff, treasury: 0xffd23f,
};
/** Muted versions of the role colours for large painted areas (full colour reads as plastic on big panels). */
export const ROLE_PAINT = {
  shooter: 0x1fa9c4, bombard: 0x4a72cf, snare: 0x8fc4dd, storm: 0x8f6fd0,
  marksman: 0x2cc49a, plague: 0x78c42c, rally: 0xd5dde6, treasury: 0xe0b232,
};
/** Swarm (red team). TEAM for the main colour, TEAM_DARK for shading parts, TEAM_LIGHT for highlights. */
export const TEAM = 0xb81d15, TEAM_DARK = 0x7a140d, TEAM_LIGHT = 0xd8362a;

export const FAMILIES = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
export const UNIT_KINDS = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer'];
export const AGES = ['stone', 'bronze', 'medieval', 'industrial', 'modern', 'future'];
/** First age index of each family (ruling 2). */
export const FIRST_AGE = { shooter: 0, bombard: 0, snare: 0, treasury: 0, marksman: 1, rally: 1, plague: 2, storm: 3 };

/** Deterministic random generator in [0, 1). Never use Math.random in art sources. */
export function rng(seed = 1) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
export function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
export function hash3(x, y, z) { return hash2(x * 31 + z * 1013, y * 17 - z * 7); }
const sm = (t) => t * t * (3 - 2 * t);
/** 2D value noise in [0, 1]. */
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** 3D value noise in [0, 1]. */
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = sm(x - xi), v = sm(y - yi), w = sm(z - zi);
  let r = 0;
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++)
    r += hash3(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  return r;
}
/** Fractal 2D noise in [0, 1]. */
export function fbm2(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const css = (c) => '#' + c.toString(16).padStart(6, '0');
