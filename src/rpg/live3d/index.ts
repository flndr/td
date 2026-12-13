// The live 3D stage of the fight: every tower drawn from its 3D model each frame (concept/docs/next/LIVE3D_BUILD.md).
// This file is the small entry the game's main bundle may import: types, the device check and loadStage3(). It must
// never import three.js or the models; those live in ./stage.ts, loaded as its own chunk by loadStage3().
//
// How the board uses it, in one frame:
//   const r = stage.frame(frame, towers);   // after the board has every tower's angle, before it draws
//   ground pass:   drawCell(g, stage, r.shadows)                       (every tower's shadow, once)
//   standing pass: per tower, in the board's sort order: drawCell(g, stage, r.slots[i].cell, r.slots[i].alpha)
// The stage's canvas holds the shadows layer and one cell per tower, packed side by side so that neighbouring
// towers never bleed into each other; drawCell copies a cell to its place on the board canvas.
import type { WeaponId } from '../contract';

/** One combination of models: a gun, its head (headSpec() of src/rpg/art.ts: 'plain' or a PATHS id) and a second
 *  weapon (null: none; the same as the gun counts as none). */
export interface TowerKind { weapon: WeaponId; spec: string; secondary: WeaponId | null }

/** The key of a combination: 'gunner/plain', 'gunner/rapid+arc'. */
export function kindKey(k: TowerKind): string {
  const sec = k.secondary && k.secondary !== k.weapon ? k.secondary : null;
  return `${k.weapon}/${k.spec || 'plain'}${sec ? '+' + sec : ''}`;
}

/** The board's frame, as src/rpg/view/view.ts holds it, all in the board canvas's device px. "Base" px are the
 *  board's device px at zoom 1; a base point p lands on the canvas at p * zoom + (tx, ty). */
export interface Stage3Frame {
  /** The board canvas, device px, and its device pixels per CSS pixel. */
  W: number;
  H: number;
  dpr: number;
  /** Base device px per tile (view.ts S). */
  S: number;
  /** Base px of the board's first tile's top left corner: a board point (x, y) in tiles is at ox + x * S. */
  ox: number;
  oy: number;
  /** canvas px = base px * zoom + (tx, ty); tx, ty with the board's lift under a sheet and its shake folded in. */
  zoom: number;
  tx: number;
  ty: number;
  /** Low quality: smaller shadow maps, no soft shadow edge. */
  low?: boolean;
  /** Optional: force the sharpness. true: the device's own ratio (stage scale 1); false: at most 2 px per CSS px
   *  (scale min(1, 2 / dpr)); absent: the stage decides from zoom (sharp from zoom 1.25 up, back to normal at
   *  1.1 or below, so it does not flip back and forth). */
  sharp?: boolean;
}

/** One tower to draw, or the ghost while placing (id -1). */
export interface Stage3Tower {
  /** The tower's id (stable while it stands); the ghost: -1. */
  id: number;
  /** The combination. spec: t.sheet.spec?.id (a PATHS id, a keystone id, null or 'plain'; headSpec() of
   *  src/rpg/art.ts is applied by the stage). A secondary equal to the weapon counts as none. */
  weapon: WeaponId;
  spec: string | null;
  secondary: WeaponId | null;
  /** The anchor, the centre of its ground tile, in board tiles (TowerView.x, .y). */
  x: number;
  y: number;
  /** Where the head points: radians on the screen, 0 east, clockwise (y down), any value (the board's smoothed
   *  angle). The model turns to exactly this angle. */
  aim: number;
  /** Growth with level, 1 to 1.3 (the board's Se / S); any value. */
  grow: number;
  /** Base px the whole tower (not its shadow) is drawn higher (the selected tower: up to 0.08 * S). */
  lift: number;
  /** Base px the head (and second weapon) is pushed back along -aim; the base stays. */
  recoil: number;
  /** 1; the ghost 0.75 or 0.4. drawCell (with slot.alpha) applies it to the tower; the stage applies it to its shadow. */
  alpha: number;
}

/** A rectangle of the stage's canvas (stage px, whole numbers) and where it goes on the board canvas (board canvas
 *  px after zoom and pan; fractional). dw = sw / scale, dh = sh / scale: at scale 1 the copy is 1:1. */
export interface Cell { sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number }

/** What the stage gives back per tower, in the order of the towers given to frame(). The objects are reused from
 *  frame to frame: read them in the same task, do not keep them. */
export interface Stage3Slot {
  id: number;
  /** False when its model could not be built (draw that tower from the baked look). */
  ok: boolean;
  /** The tower's colour picture (base, head, second weapon), this tower only, lift included. sw = 0: nothing to
   *  draw (off the screen). */
  cell: Cell;
  /** drawCell's transparency (the tower's alpha). */
  alpha: number;
  /** The anchor on the board canvas (px after zoom and pan, lift not included). */
  ax: number;
  ay: number;
  /** As TowerLook.muzzles[f] / grounds[f] / tops[f] of src/rpg/view/towers.ts at the tower's current aim: base
   *  device px (zoom 1, growth included, lift and recoil not included) from the anchor. muzzles[b]: barrel b's
   *  mouth (ground.y - muzzle.y is its height); grounds[b]: the ground point beneath. Barrel order is fixed per
   *  combination (art/rpg weapon module's muzzles). top: height of the highest point above the anchor. */
  muzzles: [number, number][];
  grounds: [number, number][];
  top: number;
}

/** The result of one frame. */
export interface Stage3Result {
  /** Per tower, in the order given. */
  slots: readonly Stage3Slot[];
  /** Every tower's ground shadow (the ghost's too, at its alpha) for the whole board canvas: draw it whole, once,
   *  where tower shadows are drawn today (dx = dy = 0, dw = W, dh = H). sw = 0: no shadows this frame. */
  shadows: Cell;
}

/** A still of one tower for the interface: its own 2D canvas, kept for the visit. Framed as the baked portraits
 *  (art/rpg/portrait.js PORTRAIT: window x0 -0.62, z0 -1.18, 1.76 x 1.76 tiles; the head aimed at board direction
 *  (1, 0.22)), so a still of px x px is laid out like a baked portrait of RPG_ART.portrait.size. */
export interface Still {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  /** The drawn part (alpha above a small threshold), px of this canvas. */
  box: { x: number; y: number; w: number; h: number };
  /** The base ring's box, px of this canvas (for framing as PortraitLayers.ring). */
  ring: { x: number; y: number; w: number; h: number };
}

/** Numbers of the last frame, for the checks and the report. */
export interface StageInfo {
  /** Draw calls and triangles of the last frame (shadow maps included). */
  calls: number;
  triangles: number;
  /** Shadow maps drawn again in the last frame (a tower that did not turn keeps its map). */
  shadowMaps: number;
  /** Milliseconds of the stage's own JavaScript in the last frame (frame() from start to end, the GPU's work
   *  only as far as the browser does it inside those calls). */
  ms: number;
  towers: number;
  /** The stage canvas size and its scale (stage px per board canvas px: 1, or 2 / dpr when not sharp). */
  width: number;
  height: number;
  scale: number;
  /** Milliseconds each combination took to build, by kindKey. */
  builds: Record<string, number>;
}

export interface Stage {
  /** The canvas to copy from (not in the page; transparent where nothing is drawn): the shadows layer at the top
   *  (the board canvas times scale), the towers' cells below it. Its size changes only when the board's size or
   *  the sharpness changes, or when more cells are needed; the object stays the same. */
  readonly canvas: HTMLCanvasElement;
  /** Draws every tower given and returns their slots (same order) and the shadows layer. Builds a combination
   *  not seen before at once (milliseconds each; prepare() does it ahead). Call once a frame, before the board
   *  draws shadows and towers, and copy from the canvas in the same task. */
  frame(f: Stage3Frame, towers: readonly Stage3Tower[]): Stage3Result;
  /** Builds the models of these combinations now (at the start of a fight), so frame() never has to. */
  prepare(kinds: readonly TowerKind[]): void;
  /** A still of one tower, px x px, made in one draw on first call and kept (per kind and px). Leaves the
   *  stage's canvas as the next frame() needs it (frame() draws everything anew). Throws when it cannot. */
  portrait(kind: TowerKind, px: number): Still;
  info(): StageInfo;
  /** True once the WebGL context is lost or a frame threw: the board goes back to the baked pictures. */
  readonly failed: boolean;
  /** Called once when the stage fails (context lost, or a frame threw). */
  onFail(cb: (why: string) => void): void;
  /** Frees the GPU's memory; the stage cannot be used after. */
  dispose(): void;
}

let webgl: boolean | null = null;
/** Can this device draw the stage (WebGL 2, which three.js 0.187 needs)? Checked once, cheaply. */
export function stageSupported(): boolean {
  if (webgl !== null) return webgl;
  try {
    if (typeof document === 'undefined') return (webgl = false);
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    webgl = !!gl;
    (gl?.getExtension('WEBGL_lose_context') as { loseContext(): void } | null)?.loseContext();
  } catch { webgl = false; }
  return webgl;
}

let loading: Promise<Stage> | null = null;
/** Loads the chunk with three.js and the models and makes the stage (once; later calls give the same one).
 *  Rejects when the device has no WebGL 2 or the chunk fails to load or start: the board then keeps the baked
 *  pictures. */
export function loadStage3(): Promise<Stage> {
  if (!loading) {
    loading = (async () => {
      if (!stageSupported()) throw new Error('no WebGL 2 on this device');
      const m = await import('./stage');
      return m.createStage();
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

/** The tower kit and light rig for a 3D scene of the caller's (./kit.ts: makeTower, prepareTowers, addLightRig,
 *  useKitTone, pixelRatioFor, nextSharp, sunDirection, buildStats, allKinds). Loads the same chunk as loadStage3.
 *  Rejects when the chunk fails to load. */
export async function loadTowerKit(): Promise<typeof import('./kit')> {
  const m = await import('./stage');
  return m.kit;
}

/** Copies a cell of the stage's canvas onto the board canvas. g may carry the board's zoom transform: the copy is
 *  made in plain canvas pixels (the transform is set aside and put back), scaled by 1 / scale when the stage draws
 *  at less than the board's ratio. alpha: multiplied into g's alpha (a slot's alpha for the ghost). */
export function drawCell(g: CanvasRenderingContext2D, stage: Stage, c: Cell, alpha = 1): void {
  if (c.sw <= 0 || c.sh <= 0) return;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (alpha < 1) g.globalAlpha *= alpha;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = c.dw === c.sw ? 'low' : 'high';
  g.drawImage(stage.canvas, c.sx, c.sy, c.sw, c.sh, c.dx, c.dy, c.dw, c.dh);
  g.restore();
}
