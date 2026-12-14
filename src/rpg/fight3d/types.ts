// The spine of the 3D board (concept/docs/next/WORLD3D_PHASE1.md, "What the others read: INTEGRATOR"): what every
// layer of the one three.js scene gets from the view (Ctx3), what a layer is (Layer), what the camera rig and the
// picking give the view (CameraRig, Picker). Types only: nothing here runs, and three.js is imported as types only,
// so the game's main bundle may import this file without carrying three.js.
//
// World: one tile is one unit; x east, z south, y up; a fight point (x, y) in tiles is world (x, 0, y). The board's
// tiles span x 0..cols and z 0..rows. Heights (h) are world units above the ground.
import type * as THREE from 'three';
import type { EnemyView, EventReader, FightEvent, FightView } from '../sim';
import type { WeaponId } from '../contract';
import type { LightRig } from '../live3d/kit';
import type { MarksSource } from '../view/marks';

/** The fight as the 3D view reads it (what the game hands to createView: its FightApi fits). Read only, never
 *  steered. */
export type Fight3 = FightView & { drainEvents(): readonly FightEvent[]; subscribe?(): EventReader };

/** The placing preview, as the game gives it (game/view.ts Ghost). range in tiles. */
export interface Ghost3 { weapon: WeaponId; c: number; r: number; ok: boolean; range: number; lane?: boolean }

/** A point on the screen: CSS px in the board canvas's box (0, 0 = its top left corner; the box reaches under the
 *  HUD and the dock by the bleed, as the 2D board's canvas does). */
export interface Px { x: number; y: number }

/** The scene's groups. Put every object into one of them, never into ctx.scene directly. */
export interface Groups {
  /** Ground and scenery, decals at y about 0.01 (GROUND). Receives shadows. */
  ground: THREE.Group;
  /** Things that stand: towers (TOWERS), enemies and bosses (FOES). */
  actors: THREE.Group;
  /** Shots, rays, beams, flashes, particles (TOWERS' shots now, phase 2's effects). Transparent things last. */
  fx: THREE.Group;
}

/** What the view shares with the game's interface this frame: set by the game through BoardView, read by layers. */
export interface Board3State {
  /** The selected tower's id, or null (TOWERS lifts it, GROUND draws its range and ring, OVERLAY its marks). */
  selected: number | null;
  /** The placing preview, or null (TOWERS: the ghost tower; GROUND: the pad and the range with the lit lane). */
  ghost: Ghost3 | null;
  /** Every free build pad lit (choosing a weapon, a tower dragged and not over the board yet) (GROUND). */
  buildMarks: boolean;
  /** The enemy the player tapped (its element marks show), -1 none (OVERLAY). */
  tapped: number;
  /** The marks' source (CARD's towerNeeds), null: the gold tab from pointsFree only (OVERLAY, markPlan). */
  marks: MarksSource | null;
  /** 'high' or 'low' (the game's graphics setting). Low: pixel ratio at most 1.5, smaller shadow map. */
  quality: 'high' | 'low';
  /** Element effects' quality (phase 2). */
  effects: 'full' | 'reduced';
}

/** Everything a layer gets. One object for the view's life; the per frame fields change before each frame(). */
export interface Ctx3 {
  readonly fight: Fight3;
  /** Columns and rows of the board (fight.cols, fight.rows). */
  readonly cols: number;
  readonly rows: number;
  readonly scene: THREE.Scene;
  readonly groups: Groups;
  readonly renderer: THREE.WebGLRenderer;
  /** The camera of this frame (CAMERA's rig moves it before the layers' frame()). */
  readonly camera: THREE.PerspectiveCamera;
  /** The kit's light rig (sun with the shadow, sky, environment). Call rig.moved() when a shadow caster moved. */
  readonly rig: LightRig;
  /** The 2D overlay canvas over the WebGL one (the board canvas the game made; it takes the pointers). OVERLAY
   *  draws into it; its size is set by the view (cssW x cssH at overlayRatio), cleared by OVERLAY itself. */
  readonly overlay: HTMLCanvasElement;
  readonly state: Readonly<Board3State>;

  // ---- per frame (set before the layers' frame())
  /** Real seconds since the last frame (0 to 0.1). */
  dt: number;
  /** Real seconds since the view was made (for animation). */
  now: number;
  /** The fight's events of this frame (each one was given to every layer's event() before frame()). */
  events: readonly FightEvent[];
  /** The canvas's box in CSS px. */
  cssW: number;
  cssH: number;
  /** The WebGL drawing buffer's pixel ratio now (pixelRatioFor: at most 2 normally, the device's own zoomed in). */
  pixelRatio: number;
  /** The overlay canvas's pixel ratio (the device's own, up to 3: text stays sharp at every zoom). */
  overlayRatio: number;
  /** The camera's zoom (1 = the board fits) and the sharp flag of nextSharp (towers may use full detail). */
  zoom: number;
  sharp: boolean;
  /** QA light mode (?light3d in a QA build): pixel ratio 1, no shadows. */
  light: boolean;
  /** True when the camera moved since the last frame (layers that cache projections redo them). */
  cameraMoved: boolean;

  // ---- queries (cheap; any time after the view is made)
  /** World point (x, h, z) to the canvas box's CSS px (lift and shake included). False (out untouched beyond
   *  NaN-free values) when the point is behind the camera. */
  project(x: number, z: number, h: number, out: Px): boolean;
  /** CSS px a world unit spans at ground point (x, z) now (zoom and tilt included). */
  pxPerUnit(x: number, z: number): number;
  /** Barrel `barrel`'s mouth of a tower in world units, written to out (the gun as drawn: aim, tip, recoil, lift,
   *  growth). False when the tower is unknown to the towers layer (out then holds the tower's ground point lifted
   *  0.5). Given by TOWERS; until it exists, the ground point lifted 0.5. */
  muzzleOf(towerId: number, out: THREE.Vector3, barrel?: number): boolean;
  /** Height of a tower's top as drawn (its box's max y, lift included), world units. Given by TOWERS; until then
   *  0.9. OVERLAY anchors the marks and level pills there. */
  towerTop(towerId: number): number;
  /** Height of an enemy's top as drawn (size, tier, boss parts included), world units. Given by FOES; until then
   *  from e.r. OVERLAY anchors health bars there; TOWERS aims at bodyHeight(enemyTop(e)). */
  enemyTop(e: EnemyView): number;
  /** The enemy view of an id this frame, or undefined (dead and gone). */
  enemy(id: number): EnemyView | undefined;
  /** Shake the camera (CSS px, decays by itself), as the 2D view's shake. */
  shake(px: number): void;
}

/** Draw calls and triangles a layer submitted in its last frame (its own count: the view cannot split
 *  renderer.info by layer), and anything else it wants the read-out to show. */
export interface LayerInfo {
  calls: number;
  triangles: number;
  /** Of the shadow pass, in a frame that drew it (0 otherwise). */
  shadowCalls?: number;
  shadowTriangles?: number;
  /** Milliseconds of the layer's own JavaScript last frame (event() and frame() together; the view measures
   *  too, this may say more). */
  ms?: number;
  [k: string]: unknown;
}

/** One part of the scene. Made once by its module's createLayer(ctx); the view calls, in this order each frame:
 *  event() for every fight event of the frame (all layers, in layer order, event by event), then frame() of every
 *  layer in order, then the WebGL render, then late() of every layer in order (OVERLAY draws there). */
export interface Layer {
  /** 'board', 'towers', 'shots', 'foes', 'bosses', 'fx', 'overlay', ... (the read-out's key). */
  readonly name: string;
  /** Sort key: board 0, towers 20, foes 30, bosses 35, shots 40, fx 50, overlay 100. */
  readonly order: number;
  /** One fight event (valid only during the call). Never throw: an unknown type is ignored. */
  event(ev: FightEvent): void;
  /** Once a frame, after this frame's events, the camera already moved. */
  frame(ctx: Ctx3): void;
  /** After the WebGL render of this frame (2D drawing over it). */
  late?(ctx: Ctx3): void;
  /** The canvas's CSS box changed (cssW, cssH and the ratios are already new in ctx). */
  resize?(ctx: Ctx3): void;
  /** The game's graphics setting changed (ctx.state.quality). */
  quality?(ctx: Ctx3): void;
  info(): LayerInfo;
  /** Remove its objects from the scene and free their GPU memory. */
  dispose(): void;

  // ---- what one layer gives the others through Ctx3 (the view asks the first layer that has it)
  /** TOWERS. See Ctx3.muzzleOf. */
  muzzleOf?(towerId: number, out: THREE.Vector3, barrel?: number): boolean;
  /** TOWERS. See Ctx3.towerTop; NaN: unknown. */
  towerTop?(towerId: number): number;
  /** FOES. See Ctx3.enemyTop; NaN: unknown. */
  enemyTop?(e: EnemyView): number;
}

/** What a layer module exports for the view to find it (src/rpg/fight3d/view.ts picks up board.ts, towers.ts,
 *  shots.ts, crowd.ts, bosses.ts, fx.ts, elements.ts and overlay.ts by import.meta.glob: a module without
 *  createLayer is skipped, so a layer lights up the moment its file exports this). Throwing here leaves the
 *  layer out (logged) and the view runs on. */
export type CreateLayer = (ctx: Ctx3) => Layer;

/** The overview camera and later the seat (CAMERA's camera.ts exports `createCameraRig(o: CameraRigOptions)`).
 *  The view calls resize() when the box changes and update(dt) once a frame before the layers. Client px are the
 *  page's (PointerEvent.clientX); the rig reads the canvas's box itself (getBoundingClientRect) as it needs. */
export interface CameraRigOptions { cols: number; rows: number; canvas: HTMLCanvasElement; camera: THREE.PerspectiveCamera }
export interface CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  resize(cssW: number, cssH: number): void;
  /** Animations (double tap, reset), the lift's slide, the shake's decay. True when the camera moved. */
  update(dt: number): boolean;
  /** 1 = the board fits; up to at least 2 (4 recommended). */
  zoom(): number;
  zoomAt(clientX: number, clientY: number, z: number, animate?: boolean): void;
  zoomBy(factor: number, clientX: number, clientY: number): void;
  panBy(dx: number, dy: number): void;
  resetZoom(animate?: boolean): void;
  /** Client px to the ground point under it, tiles (a miss: a far point). */
  pointAt(clientX: number, clientY: number): { x: number; y: number };
  /** Board point (tiles) at height h (world units) to client px, lift and shake included. */
  clientOf(x: number, y: number, h?: number): { x: number; y: number };
  /** World point to the canvas box's CSS px (see Ctx3.project). */
  project(x: number, z: number, h: number, out: Px): boolean;
  /** CSS px per tile at board point (x, y) (default the board's centre). */
  tilePx(x?: number, y?: number): number;
  /** The lift (CSS px the picture is moved up; the view works out the wanted value as the 2D view does). */
  setLift(px: number): void;
  lifted(): number;
  shake(px: number): void;
  /** Phase 3, ready now: turning and tilting, back to the start view, the seat. */
  orbitBy?(dYaw: number, dTilt: number): void;
  resetView?(animate?: boolean): void;
  seat?(towerId: number | null): void;
  seated?(): number | null;
  dispose?(): void;
}

/** Picking in screen space (CAMERA's pick.ts exports `createPicker(ctx: Ctx3, rig: CameraRig): Picker`). */
export interface Picker {
  tileAt(clientX: number, clientY: number): { c: number; r: number } | null;
  /** A tower's id under the point (generous: max(24 CSS px, projected radius)), or null. */
  towerAt(clientX: number, clientY: number): number | null;
  /** The living enemy under the point (nearest wins), or null. */
  enemyAt(clientX: number, clientY: number): number | null;
}

/** The read-out of the whole view (BoardView info3(), the checks). */
export interface View3Info {
  calls: number;
  triangles: number;
  /** The last frame that drew the shadow pass, and the last that did not. */
  callsWithShadow: number;
  trianglesWithShadow: number;
  callsWithoutShadow: number;
  trianglesWithoutShadow: number;
  pixelRatio: number;
  zoom: number;
  layers: Record<string, LayerInfo>;
  /** Layers that failed to start or threw in a frame (left out from then on), with the message. */
  failed: Record<string, string>;
  /** Milliseconds of the view's JavaScript a frame (mean of the last second), render() call included. */
  jsMs: number;
  frames: number;
}
