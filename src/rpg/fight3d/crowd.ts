// The crowd: every enemy of the 3D fight drawn as instances (concept/docs/next/WORLD3D_PHASE0.md, "What the others
// read: CROWD"). STUB: types final, bodies being built.
import * as THREE from 'three';
import { FoeLibrary } from './foe-art';

/** What the crowd reads of an enemy each frame. The fight's EnemyView (src/rpg/sim/contract.ts) fits as it is. */
export interface CrowdFoe {
  readonly id: number;
  /** Skipped when false. */
  readonly alive?: boolean;
  /** Board tiles: x east, y south (drawn at world x, z = y). */
  readonly x: number;
  readonly y: number;
  /** Unit heading on the board (the model's nose turns to it). */
  readonly hx: number;
  readonly hy: number;
  /** Distance for the walk cycle, tiles. */
  readonly walk: number;
  /** Old kind and the archetype id: the model is arch ?? the old kind's alias. */
  readonly kind: string;
  readonly arch?: string;
  /** Tier ('enhanced' | 'elite' | 'champion') or rank ('elite'): the size, TIER_SCALE [1, 1, 1.2, 1.35]. */
  readonly tier?: string;
  readonly rank?: string;
  /** 1 when hit, decaying to 0. */
  readonly flash: number;
  /** ST_* bits: ST_FROZEN, ST_HIDDEN, ST_WARN, ST_PULLED, ST_STAGGERED are read. */
  readonly status: number;
  /** 1 hidden (cloak). */
  readonly hidden?: number;
  /** The point it is pulled towards while ST_PULLED. */
  readonly pullX?: number;
  readonly pullY?: number;
}

export interface CrowdOptions {
  /** Shared pose library (one is made when absent). */
  library?: FoeLibrary;
  /** Levels of detail by size on screen (default true). */
  lod?: boolean;
  /** Blob shadows under the enemies (default true). */
  shadows?: boolean;
  /** Size factor of the models: one number or per id (default: the 2D view's, 1.6 most, bosses 1.7). */
  scale?: number | Record<string, number>;
  /** Milliseconds a frame update() may spend building poses (default 4). */
  buildMs?: number;
}

export interface CrowdFrame {
  /** Seconds, any clock (blinks, fades, sway). */
  now: number;
  /** Draw every enemy this many times (1, 2, 3), the extra ones beside it (default 1). */
  copies?: number;
  /** Height of the drawing buffer in pixels (for the levels of detail; default 1000). */
  viewH?: number;
}

export interface CrowdInfo {
  /** Enemies given and alive, instances drawn (copies and the dying included), the dying among them. */
  alive: number;
  drawn: number;
  dying: number;
  copies: number;
  /** Draw calls and triangles of the crowd (blob shadows included). */
  calls: number;
  triangles: number;
  /** Instances at each level of detail; stand-ins drawn while a kind is not built yet. */
  byLod: [number, number, number];
  standIns: number;
  /** Kinds built, kinds waiting. */
  kinds: number;
  pending: number;
  /** Milliseconds of update() in the last frame, and of building within it. */
  ms: number;
  buildMs: number;
  lod: boolean;
}

export class Crowd {
  /** Add to the scene. Its origin is the board's (0, 0) corner: move it if the board is placed elsewhere. */
  readonly object = new THREE.Group();
  readonly library: FoeLibrary;
  constructor(o: CrowdOptions = {}) { this.library = o.library ?? new FoeLibrary(); }
  /** Ask for kinds before they walk (ids or old kind names). */
  prepare(ids: Iterable<string>): void { this.library.need(ids); }
  /** Each frame: the fight's enemies (alive or not; the gone ones sink and fade 0.4 s), the camera. */
  update(_foes: ArrayLike<CrowdFoe> | Iterable<CrowdFoe>, _camera: THREE.Camera, _f: CrowdFrame): void {}
  /** Levels of detail on or off (off: every enemy at full detail). */
  thin(_on: boolean): void {}
  /** Height of an enemy's top in world units (aim at about 0.5 of it), as drawn. */
  topOf(_e: CrowdFoe): number { return 0.3; }
  info(): CrowdInfo {
    return { alive: 0, drawn: 0, dying: 0, copies: 1, calls: 0, triangles: 0, byLod: [0, 0, 0], standIns: 0, kinds: 0, pending: 0, ms: 0, buildMs: 0, lod: true };
  }
  dispose(): void {}
}
