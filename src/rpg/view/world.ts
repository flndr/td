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
  /** Bosses with states: pieces drawn over the body at its anchor (frames index = facing), in order. */
  overlays?: { id: string; order: number; frames: Frame[]; show: string }[];
  /** Named points per sprite (sprite index -> name -> [dx, dy] px from the anchor at ppt). */
  points?: Record<string, Offset>[];
  /** The Hive: the order its cells empty in. */
  cellOrder?: number[];
}

export interface WorldSource {
  /** 'rpg' (the new art) or 'future' (the stand-in). */
  id: string;
  board: WBoard;
  units: Record<EnemyKind, WUnit>;
  /** Pieces drawn from the old art because the new art lacks them. */
  fallback?: string[];
}

type NewUnit = { overlays?: WUnit['overlays']; points?: WUnit['points']; cellOrder?: number[]; name?: string; image: string; shadowImage: string; ppt: number; facings: number; frames: number; stride: number; sprites: Frame[]; shadow: { scale: number; frames: Frame[] }; tops?: number[]; top: number; radius: number };

function newUnit(u: NewUnit | null | undefined): WUnit | null {
  if (!u || !u.image || !u.sprites || u.sprites.length < u.facings * u.frames || !u.shadow || u.shadow.frames.length < u.facings) return null;
  return {
    name: u.name ?? '', image: u.image, shadowImage: u.shadowImage || u.image, ppt: u.ppt || 234, facings: u.facings, frames: u.frames, stride: u.stride,
    sprites: u.sprites, shadowScale: u.shadow.scale, shadows: u.shadow.frames,
    tops: u.tops ?? new Array(u.facings).fill(u.top), radius: u.radius,
    overlays: u.overlays ? [...u.overlays].sort((a, b) => a.order - b.order) : undefined, points: u.points, cellOrder: u.cellOrder,
  };
}

/** An overlay sprite of the world art ('brood-egg'): its image and frames, null until baked. */
export function overlayArt(id: string): { image: string; sprites: Frame[]; ppt: number } | null {
  const W = WORLD_ART as unknown as { overlays?: Record<string, { image: string; sprites: Frame[]; ppt: number }> } | null;
  const o = W?.overlays?.[id];
  return o && o.image ? { image: o.image, sprites: o.sprites, ppt: o.ppt || 234 } : null;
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

/* ---------------------------------------------------------------- enemy ids to pictures
 * The enemy framework's ids (ENEMIES_BUILD.md: 13 archetypes, 4 offspring, 6 bosses) to atlases. The bake puts
 * archetypes and offspring under WORLD_ART.units[id] and bosses under WORLD_ART.bosses[id] (the old kind names stay
 * aliases). An id without its atlas yet is drawn as a STAND-IN: the nearest existing unit, sized and tinted by
 * family, so the game runs at every moment and a new enemy still reads as different from the one it borrows. */

export interface ArtRef {
  /** The id asked for. */
  id: string;
  u: WUnit;
  /** A stand-in: tint (null none) with its strength, and a size factor on top of the unit's own. */
  tint: string | null;
  tintA: number;
  scale: number;
  stand: boolean;
  /** A boss atlas (one decoded at a time: the renderer loads and releases it). */
  boss: boolean;
  /** Decoded bytes of colour and shadow atlas (width x height x 4), 0 when unknown. */
  bytes: number;
}

/** Stand-ins: [borrowed unit, tint, tint strength, size]. Families: heavy steel grey, energy cyan, spawner amber,
 *  support pale gold, offspring small; bosses borrow the Harvester. */
const STAND: Record<string, [string, string | null, number, number]> = {
  grunt: ['grunt', null, 0, 1], swarm: ['swarm', null, 0, 1], runner: ['runner', null, 0, 1],
  juggernaut: ['bulwark', '#8C9AA8', 0.4, 1.45], bulwark: ['bulwark', null, 0, 1],
  sentinel: ['sentinel', null, 0, 1], revenant: ['sentinel', '#3CE07A', 0.38, 1], phantom: ['runner', '#B8A8FF', 0.45, 1.1],
  splitter: ['splitter', null, 0, 1], carrier: ['splitter', '#FFB040', 0.3, 1.25], broodmother: ['bulwark', '#FF9A3A', 0.4, 1.35],
  medic: ['medic', null, 0, 1], guardian: ['sentinel', '#F2DC8A', 0.4, 1.15],
  splitling: ['splitter', '#FF7A5A', 0.2, 0.55], drone: ['swarm', '#FFB040', 0.3, 0.85], hatchling: ['swarm', '#FF9A3A', 0.35, 0.8],
  spark: ['swarm', '#FFE14A', 0.45, 0.7],
  harvester: ['harvester', null, 0, 1], leviathan: ['harvester', '#7FA0C0', 0.35, 1.1], aegis: ['harvester', '#5CB8FF', 0.3, 1],
  hive: ['harvester', '#FFA23A', 0.35, 1.05], overlord: ['harvester', '#F0E6D0', 0.4, 1], colossus: ['harvester', '#8A2A20', 0.35, 1.2],
};
const BOSSES = new Set(['harvester', 'leviathan', 'aegis', 'hive', 'overlord', 'colossus', 'boss']);
const LEGACY: Record<string, EnemyKind> = { grunt: 'mite', swarm: 'swarmling', bulwark: 'brute', sentinel: 'shield', medic: 'healer', harvester: 'boss' };
const refs = new Map<string, ArtRef>();

function rawArt(id: string): NewUnit | null {
  const W = WORLD_ART as unknown as { units?: Record<string, NewUnit & { bytes?: number; shadowBytes?: number; atlas?: [number, number]; shadowAtlas?: [number, number] }>; bosses?: Record<string, NewUnit> } | null;
  if (!W) return null;
  return (BOSSES.has(id) ? W.bosses?.[id === 'boss' ? 'harvester' : id] : W.units?.[id]) ?? null;
}
function decoded(n: NewUnit | null): number {
  const a = n as unknown as { atlas?: [number, number]; shadowAtlas?: [number, number] } | null;
  return a?.atlas ? a.atlas[0] * a.atlas[1] * 4 + (a.shadowAtlas ? a.shadowAtlas[0] * a.shadowAtlas[1] * 4 : 0) : 0;
}

/** The picture of an enemy id (archetype, offspring, boss, or an old kind name). */
export function artOf(id: string): ArtRef {
  let r = refs.get(id);
  if (r) return r;
  const boss = BOSSES.has(id);
  const own = newUnit(rawArt(id));
  if (own) r = { id, u: own, tint: null, tintA: 0, scale: 1, stand: false, boss, bytes: decoded(rawArt(id)) };
  else if (id in WORLD.units) r = { id, u: WORLD.units[id as EnemyKind], tint: null, tintA: 0, scale: 1, stand: false, boss, bytes: 0 };
  else {
    const st = STAND[id] ?? ['grunt', '#FFFFFF', 0.25, 1];
    const base = newUnit(rawArt(st[0])) ?? WORLD.units[LEGACY[st[0]] ?? (st[0] as EnemyKind)] ?? WORLD.units.mite;
    r = { id, u: base, tint: st[1], tintA: st[2], scale: st[3], stand: true, boss, bytes: decoded(rawArt(st[0])) };
  }
  refs.set(id, r);
  return r;
}
