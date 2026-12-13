// The enemies' pose library for the 3D fight (concept/docs/next/WORLD3D_PLAN.md, section 3; WORLD3D_PHASE0.md,
// "What the others read: CROWD"). STUB: types final, bodies being built.
import * as THREE from 'three';

/** One kind of enemy model: an id of art/rpg/world/army.js (archetype, offspring) or a boss id. */
export interface FoeSpec {
  id: string;
  name: string;
  /** Walk poses (4 for walkers, 1 or 2 for vehicles and small offspring). */
  frames: number;
  /** Tiles walked per walk cycle. */
  stride: number;
  /** The baked sprite window's half-width in tiles (a rough size). */
  size: number;
  boss: boolean;
  /** Builds the model at a walk phase in [0, 1): a Group, nose +Z, standing on y = 0, in tiles. */
  build(phase: number): THREE.Object3D;
}

/** Every id with a model, in the order the library builds them. */
export const FOE_IDS: readonly string[] = [];

/** The model of an id (or an old kind name: mite, swarmling, brute, shield, healer, boss, champion), null if none. */
export function foeSpec(_id: string): FoeSpec | null { return null; }

/** The model id an enemy is drawn with: its arch, else its old kind mapped (EnemyView.arch ?? alias of .kind). */
export function artIdOf(e: { readonly arch?: string; readonly kind: string }): string { return e.arch ?? e.kind; }

/** The pose shown after `walk` tiles: floor(walk / stride * frames) mod frames, always in 0 .. frames - 1. */
export function poseOf(walk: number, stride: number, frames: number): number {
  if (frames <= 1) return 0;
  const p = Math.floor((walk / stride) * frames) % frames;
  return p < 0 ? p + frames : p;
}

/** A model collapsed into one geometry for the one shared material. */
export interface Collapsed {
  /** Non-indexed; attributes position, normal (vec3), color (vec3, linear), emissive (vec3, linear, intensity
   *  folded in), rm (vec2: roughness, metalness). */
  geometry: THREE.BufferGeometry;
  triangles: number;
  /** Meshes and distinct materials it was made from. */
  meshes: number;
  materials: number;
}

/** Collapse a built model (any number of meshes and materials) into one geometry in the model's own space. */
export function collapse(_root: THREE.Object3D, _o: { minPart?: number } = {}): Collapsed {
  return { geometry: new THREE.BufferGeometry(), triangles: 0, meshes: 0, materials: 0 };
}

/** One level of detail of a kind: every pose shares one vertex layout when `poseTex` is set. */
export interface FoeLod {
  /** Pose 0 (the attributes the material reads; positions and normals of every pose come from poseTex). */
  geometry: THREE.BufferGeometry;
  /** Positions and normals of all poses, read in the vertex shader by vertex index; null when the kind has one
   *  pose. */
  poseTex: THREE.DataTexture | null;
  poses: number;
  vertices: number;
  triangles: number;
}

/** A kind ready to draw. */
export interface FoeArt {
  id: string;
  spec: FoeSpec;
  /** [0] full, [1] thinned, [2] far. */
  lods: FoeLod[];
  /** Top of the model (tiles, at scale 1) and its radius on the ground. */
  height: number;
  radius: number;
  /** Before the collapse, pose 0: triangles, meshes, materials. */
  source: { triangles: number; meshes: number; materials: number };
  /** Milliseconds it took to build (all poses, all levels). */
  buildMs: number;
}

/** The one material every enemy is drawn with (a MeshStandardMaterial reading the collapse's attributes). */
export function foeMaterial(): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial(); }

/** Builds kinds on demand, in slices of at most a given time. */
export class FoeLibrary {
  /** Ask for kinds (ids or old kind names); built later by step(). */
  need(_ids: Iterable<string>): void {}
  /** Build for at most about `ms` milliseconds (one pose at least); returns the milliseconds spent. */
  step(_ms: number): number { return 0; }
  ready(_id: string): boolean { return false; }
  get(_id: string): FoeArt | null { return null; }
  /** Build a kind now, whole. */
  build(_id: string): FoeArt | null { return null; }
  /** Ids asked for and not built yet. */
  pending(): string[] { return []; }
  dispose(): void {}
}
