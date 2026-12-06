// Art manifest: the contract between the art pipeline (art/, writes public/art/) and the game's renderer.
// The renderer draws ONLY from the images listed here, with plain 2D canvas drawImage calls.
//
// Units and conventions (all ages, all images):
// - Scale: every image is drawn at 78 px per tile (the phone board at 2x). Draw at k = (tile px / 78) for
//   other sizes; on an iPhone with a 39 CSS-px tile and devicePixelRatio 2 that is 1:1 with backing pixels.
// - Board space: x to the right, y down, in tiles; tile (c, r) has its centre at (c + 0.5, r + 0.5).
//   A board image covers x 0..10 and y -0.5..14.5 (half a tile of margin above and below), so board pixel
//   (px, py) = (x * 78, (y + 0.5) * 78). `Board.origin` states that offset.
// - Frame: [x, y, w, h, ax, ay]. (x, y, w, h) is the rectangle in the atlas image, in atlas pixels.
//   (ax, ay) is the anchor inside that rectangle (it may lie outside it): the pixel that sits on the
//   object's ground point. To draw at board pixel (gx, gy) with scale k:
//     ctx.drawImage(img, x, y, w, h, gx - ax * k * s, gy - ay * k * s, w * k * s, h * k * s)
//   where s is the sheet's `scale` (1 for sprites; 2 for shadow frames, which are stored at half size).
// - Facing: index 0 points east (screen right) and indices go clockwise on screen (y down), so with N
//   facings, index i points along board direction (cos(i*2pi/N), sin(i*2pi/N)): for 16, 4 = south,
//   8 = west, 12 = north. Use facingIndex() below. Directions are board (ground) directions, the same
//   space the lane and `Path.at()` heading use, so a unit with heading (hx, hy) uses facingIndex(hx, hy, N).
// - Light: sun from the north-west; shadows fall to the south-east. Everything is daylight-lit already.
// - Draw order per frame: board image; then every ground shadow (towers, units, bosses); then role rings
//   (renderer's own 2D); then all standing sprites sorted by ground y (north to south), a tower's turning
//   part drawn right after its base; then 2D effects. Never read pixels back from these images.

export type AgeId = 'stone' | 'bronze' | 'medieval' | 'industrial' | 'modern' | 'future';
export const AGE_IDS: readonly AgeId[] = ['stone', 'bronze', 'medieval', 'industrial', 'modern', 'future'];

export type Family = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally' | 'plague' | 'storm';
export const FAMILIES: readonly Family[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];

/** The seven ordinary enemy types of the simulation, the 10-wave champion and the age boss. */
export type UnitKindId = 'mite' | 'runner' | 'swarmling' | 'brute' | 'shield' | 'splitter' | 'healer' | 'champion';
export const ORDINARY_KINDS: readonly UnitKindId[] = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer'];

/** [x, y, w, h, ax, ay] in atlas pixels; see the header. */
export type Frame = readonly [number, number, number, number, number, number];
/** A point relative to the anchor (ground point), in sprite pixels at 78 px/tile: [dx, dy], y down. */
export type Offset = readonly [number, number];

export interface Board {
  /** Image URL relative to the page, e.g. 'art/modern/board.webp'. */
  image: string;
  /** Image size in pixels: always 780 x 1170. */
  w: number;
  h: number;
  /** Pixels per tile: 78. */
  ppt: number;
  /** Board pixel of board point (0, 0), the top-left corner of tile (0, 0): [0, 39]. */
  origin: Offset;
  /** Bytes of the image file, for loading budgets. */
  bytes: number;
  /**
   * Optional front-scenery overlay (ages baked before it existed have none and look as before).
   * The board image already contains all scenery; tall scenery on the three scenery plots is ALSO given
   * here as sprites, so it can cover towers and units standing north of it. Draw each sprite in the
   * y-sorted pass together with towers and units, sorting by `y` (ground y in tiles, the same scale as a
   * tower's tile centre r + 0.5 and a unit's position): a tower whose ground y is smaller (further north)
   * is drawn first and gets covered; anything with a larger y draws over it as usual. Its pixels equal
   * the board image's pixels at that place (ground and shadows excluded), so drawing it is invisible
   * where nothing stands behind it. Draw with the Frame rule at board pixel `at` (scale 1).
   */
  front?: BoardFront;
}

export interface BoardFront {
  /** Atlas URL, e.g. 'art/modern/board-front.webp'. */
  image: string;
  bytes: number;
  sprites: BoardFrontSprite[];
}

export interface BoardFrontSprite {
  frame: Frame;
  /** Board pixel (78 px/tile, same space as the board image) where the frame's anchor goes. */
  at: Offset;
  /** Ground y in tiles used for sorting with towers and units. */
  y: number;
}

/** Ground shadows: soft black alpha masks, stored at half size. Draw with the sheet's scale. */
export interface ShadowSet {
  /** Drawing scale of shadow frames (2: stored at half resolution). */
  scale: number;
  /** One frame, or one per facing (index = facing) when the shadow turns with the unit or turret. */
  frames: Frame[];
}

export interface TowerForm {
  /** Stable id, kebab case: 'machine-gun-nest'. */
  id: string;
  /** Display name: 'Machine-Gun Nest'. */
  name: string;
  family: Family;
  age: AgeId;
  /** Atlas URL relative to the page: 'art/modern/tower-shooter.webp'. One image per form. */
  image: string;
  bytes: number;
  /** Static part (foundation and body). Anchor = centre of the tower's ground tile. */
  base: Frame;
  /**
   * The turning part, if the form has one: `frames[i]` is the part aimed at facing i (16 facings),
   * drawn with the same anchor right after the base. `muzzles[i]` lists the muzzle points for facing i
   * (one or more barrels), relative to the anchor, where flashes and projectiles start.
   * `spin` true means the part turns continuously (e.g. a radar dish) instead of aiming.
   */
  turret?: {
    frames: Frame[]; muzzles: Offset[][]; spin?: boolean;
    /** Optional: for each muzzle of each facing, the ground point directly beneath it (relative to the
     * anchor). Start a projectile's ground shadow here; the muzzle point itself includes height. */
    grounds?: Offset[][];
  };
  /**
   * Short idle loop for forms that do not turn: frames drawn instead of nothing on top of the base
   * (they contain only the animated part, drawn after the base with the same anchor). Play at `fps`.
   */
  idle?: { frames: Frame[]; fps: number };
  /** Muzzle / effect origins of a form without a turret (e.g. twin electrodes), relative to the anchor. */
  muzzles?: Offset[];
  /** Optional: ground point beneath each of `muzzles` (for projectile shadows). */
  grounds?: Offset[];
  /** Ground shadow (index = facing when the form has a turret). */
  shadow: ShadowSet;
  /** Height of the sprite's top above the anchor, px (positive number), for badges and labels. */
  top: number;
}

export interface UnitKind {
  kind: UnitKindId | 'boss';
  /** Display name in this age: 'Rifleman', 'Tank'. */
  name: string;
  /** 8 for ordinary kinds, 16 for champion and boss. */
  facings: number;
  /** Walk frames per facing (4 for walkers; 1 or 2 for vehicles). */
  frames: number;
  /** Tiles travelled per full walk cycle: frame = floor(distance / stride * frames) % frames. */
  stride: number;
  /** sprites[facing * frames + frame]. Anchor = the unit's ground point. */
  sprites: Frame[];
  /** Ground shadow per facing. */
  shadow: ShadowSet;
  /** Height of the sprite's top above the anchor, px (highest over all facings and frames). */
  top: number;
  /** Optional: top per facing (index = facing), px; place health bars with this so they sit on the model. */
  tops?: number[];
  /** Footprint radius in px (horizontal), for hit tests of effects and spacing. */
  radius: number;
}

export interface UnitSheet {
  /** Atlas URL with all ordinary kinds and the champion: 'art/modern/units.webp'. */
  image: string;
  bytes: number;
  kinds: Record<UnitKindId, UnitKind>;
}

export interface BossSheet extends UnitKind {
  /** The boss has its own atlas: 'art/modern/boss.webp'. */
  image: string;
  bytes: number;
}

export interface AgeArt {
  age: AgeId;
  /** Display name of the age: 'Modern Age'. */
  name: string;
  board: Board;
  /** Tower forms of this age by family (families not unlocked by this age are absent). */
  towers: Partial<Record<Family, TowerForm>>;
  units: UnitSheet;
  boss: BossSheet;
}

/** Art for every age that has been baked; ages not yet produced are null. */
export type Manifest = Record<AgeId, AgeArt | null>;

/** Facing index for a board direction (dx, dy) with n facings (index 0 = east, clockwise). */
export function facingIndex(dx: number, dy: number, n: number): number {
  const a = Math.atan2(dy, dx);
  return ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n;
}

/** Board pixel (at 78 px/tile) of board point (x, y) in tiles. */
export function boardPx(x: number, y: number): [number, number] {
  return [x * 78, (y + 0.5) * 78];
}

import { stone } from './ages/stone';
import { bronze } from './ages/bronze';
import { medieval } from './ages/medieval';
import { industrial } from './ages/industrial';
import { modern } from './ages/modern';
import { future } from './ages/future';

export const MANIFEST: Manifest = { stone, bronze, medieval, industrial, modern, future };
