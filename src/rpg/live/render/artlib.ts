// The art modules as they are (art/ is never edited here), with the types this renderer relies on.
// Part of the renderer chunk only: never import this file from the game's main bundle (it pulls in three.js).
// The art modules are plain JavaScript without declarations; the ts-ignore lines say so and the casts below give
// the few functions used their types.
import * as THREE from 'three';
// @ts-ignore: plain ES module of the art kit, no declarations
import * as EngineJs from '../../../../art/kit/engine.js';
// @ts-ignore: plain ES module of the art kit, no declarations
import * as PackJs from '../../../../art/kit/pack.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as RenderJs from '../../../../art/rpg/render.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as LayersJs from '../../../../art/rpg/layers.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import * as BaseJs from '../../../../art/rpg/base.js';

export { THREE };

/** A rendered sprite of the kit (straight alpha RGBA, ground shadow mask, anchor in output px). */
export interface Sprite { W: number; H: number; rgba: Uint8ClampedArray; shadow: Uint8ClampedArray; ax: number; ay: number; ppt: number; win: Win }
/** A trimmed piece: pixels and the anchor inside them (art/kit/pack.js). */
export interface Piece { w: number; h: number; data: Uint8ClampedArray; ax: number; ay: number; empty?: boolean }
export interface Win { x0: number; z0: number; w: number; h: number }
export interface SpriteOpts {
  quality?: number; ss?: number; ground?: boolean; glow?: false | { r?: number; k?: number };
  detail?: number; shadowSize?: number; rim?: false; exposure?: number;
}
export interface TowerLook { rim?: false | Partial<{ width: number; k: number }> }

const E = EngineJs as {
  init(): THREE.WebGLRenderer;
  yawFor(hx: number, hy: number): number;
  yawForFacing(i: number, n: number): number;
  project(x: number, y: number, z: number): { x: number; y: number };
  markOccluders(o: THREE.Object3D, on?: boolean): THREE.Object3D;
  setLighting(m: 'passes' | 'single'): 'passes' | 'single';
};
const P = PackJs as { trimColor(s: Sprite, pad?: number): Piece; trimShadow(s: Sprite, strength?: number): Piece };
const R = RenderJs as {
  render(model: THREE.Object3D, win: Win, ppt: number, o?: SpriteOpts): Sprite;
  renderTower(model: THREE.Object3D, win: Win, ppt: number, o?: SpriteOpts, under?: Sprite | null, look?: TowerLook): Sprite;
  TOWER_LOOK: { rim: { width: number; k: number } };
};
const L = LayersJs as {
  overLayer(A: Sprite, S: Sprite, B: Sprite | null, ground?: { k: number } | null): Sprite;
  withGround(S: Sprite, k: number): Sprite;
  blurShadow(s: Sprite, sigma: number): Sprite;
  alphaBox(s: Sprite, thr?: number): { x: number; y: number; w: number; h: number } | null;
};
const B = BaseJs as { base(o?: object): THREE.Group; PIVOT: [number, number, number] };

export const initRenderer = E.init, yawFor = E.yawFor, yawForFacing = E.yawForFacing, project = E.project, markOccluders = E.markOccluders, setLighting = E.setLighting;
export const trimColor = P.trimColor, trimShadow = P.trimShadow;
export const render = R.render, renderTower = R.renderTower, TOWER_LOOK = R.TOWER_LOOK;
export const overLayer = L.overLayer, withGround = L.withGround, blurShadow = L.blurShadow, alphaBox = L.alphaBox;
export const makeBase = B.base, PIVOT = B.PIVOT;
