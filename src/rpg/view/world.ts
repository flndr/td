// The board and enemy art the renderer draws from, behind one adapter. The tower RPG's own world art
// (src/rpg/art/world.ts, every atlas with its own pixels per tile) is used as soon as its bake is complete;
// until then the old Future board and units (src/art/ages/future.ts, 78 px per tile) stand in.
// The switch is per piece: the board and each enemy kind come from the new art when it has them, else from the old.
import { WORLD_ART } from '../art/world';
import { future } from '../../art/ages/future';
import type { Frame, Offset, UnitKind } from '../../art/manifest';
import type { EnemyKind } from '../sim';

export interface WBoard {
  image: string;
  ppt: number;
  /** Board pixel of board point (0, 0). */
  origin: Offset;
  w: number;
  h: number;
  front: { image: string; sprites: { frame: Frame; at: Offset; y: number }[] } | null;
}

export interface WUnit {
  /** Display name ('Harvester', 'Walker'). */
  name: string;
  image: string;
  shadowImage: string;
  ppt: number;
  facings: number;
  frames: number;
  stride: number;
  sprites: Frame[];
  shadowScale: number;
  shadows: Frame[];
  /** Top of the sprite above the anchor, px at ppt, per facing. */
  tops: number[];
  radius: number;
}

export interface WorldSource {
  /** 'rpg' (the new art) or 'future' (the stand-in). */
  id: string;
  board: WBoard;
  units: Record<EnemyKind, WUnit>;
  /** Pieces drawn from the old art because the new art lacks them. */
  fallback?: string[];
}

type NewUnit = { name?: string; image: string; shadowImage: string; ppt: number; facings: number; frames: number; stride: number; sprites: Frame[]; shadow: { scale: number; frames: Frame[] }; tops?: number[]; top: number; radius: number };

function newUnit(u: NewUnit | null | undefined): WUnit | null {
  if (!u || !u.image || !u.sprites || u.sprites.length < u.facings * u.frames || !u.shadow || u.shadow.frames.length < u.facings) return null;
  return {
    name: u.name ?? '', image: u.image, shadowImage: u.shadowImage || u.image, ppt: u.ppt || 234, facings: u.facings, frames: u.frames, stride: u.stride,
    sprites: u.sprites, shadowScale: u.shadow.scale, shadows: u.shadow.frames,
    tops: u.tops ?? new Array(u.facings).fill(u.top), radius: u.radius,
  };
}

const KINDS: readonly EnemyKind[] = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'champion', 'boss'];

/** Per piece: the new art where it exists and is complete, the old Future art for anything missing. */
function build(): WorldSource {
  const old = fromFuture();
  const W = WORLD_ART as unknown as { board?: { image: string; ppt: number; origin: Offset; w: number; h: number; front?: { image: string; sprites: { frame: Frame; at: Offset; y: number }[] } }; units?: Record<string, NewUnit>; boss?: NewUnit } | null;
  const fallback: string[] = [];
  let board = old.board;
  if (W?.board?.image && W.board.ppt) {
    const B = W.board;
    board = { image: B.image, ppt: B.ppt, origin: B.origin, w: B.w, h: B.h, front: B.front ? { image: B.front.image, sprites: B.front.sprites } : null };
  } else fallback.push('board');
  const units = {} as Record<EnemyKind, WUnit>;
  for (const k of KINDS) {
    const n = newUnit(k === 'boss' ? W?.boss : W?.units?.[k]);
    if (n) units[k] = n; else { units[k] = old.units[k]; fallback.push(k); }
  }
  return { id: fallback.length ? (fallback.length === KINDS.length + 1 ? 'future' : 'rpg (old: ' + fallback.join(', ') + ')') : 'rpg', board, units, fallback };
}

function fromFuture(): WorldSource {
  const A = future!;
  const unit = (u: UnitKind, image: string): WUnit => ({
    name: u.name, image, shadowImage: image, ppt: 78, facings: u.facings, frames: u.frames, stride: u.stride,
    sprites: u.sprites, shadowScale: u.shadow.scale, shadows: u.shadow.frames,
    tops: u.tops ?? new Array(u.facings).fill(u.top), radius: u.radius,
  });
  const k = A.units.kinds, im = A.units.image;
  return {
    id: 'future',
    board: { image: A.board.image, ppt: A.board.ppt, origin: A.board.origin, w: A.board.w, h: A.board.h,
      front: A.board.front ? { image: A.board.front.image, sprites: A.board.front.sprites } : null },
    units: {
      mite: unit(k.mite, im), runner: unit(k.runner, im), swarmling: unit(k.swarmling, im), brute: unit(k.brute, im),
      shield: unit(k.shield, im), splitter: unit(k.splitter, im), healer: unit(k.healer, im), champion: unit(k.champion, im),
      boss: unit(A.boss, A.boss.image),
    },
  };
}

export const WORLD: WorldSource = build();
