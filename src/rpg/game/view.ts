// The board renderer as the game uses it. The real one is src/rpg/view/index.ts (another agent's); until it
// exists, a stand-in behind the same interface draws tiles, the lane, dots for enemies and discs for towers.
// The real module is picked up by import.meta.glob, so it lights up by itself the moment the file lands.
import type { FightApi, TowerView } from '../sim';
import type { WeaponId } from '../contract';
import { RANGE_UNITS_PER_TILE } from '../contract';
import { laneTilesIn, type MarkNeeds, type MarksSource } from '../view/marks';

export type { MarkNeeds, MarksSource };

/** The placing preview. range in tiles; `lane` (default true): the lane inside the ring lit in gold. */
export interface Ghost { weapon: WeaponId; c: number; r: number; ok: boolean; range: number; lane?: boolean }

export interface BoardView {
  draw(realSeconds: number): void;
  resize(): void;
  tileAt(clientX: number, clientY: number): { c: number; r: number } | null;
  /** A point on the screen in board coordinates (tiles; may lie outside the board). */
  pointAt(clientX: number, clientY: number): { x: number; y: number };
  towerAt(clientX: number, clientY: number): unknown;
  select(towerId: number | null): void;
  ghost(g: Ghost | null): void;
  /** Light every free build pad without a ghost (a tower is being dragged and is not over the board yet). */
  buildMarks?(on: boolean): void;
  quality(q: 'high' | 'low'): void;
  destroy(): void;
  /** The effects setting, apart from the simulation: 'rich' ("Richer"), 'full' ("Standard", the renderer's default)
   *  or 'reduced'; the renderer also thins itself under load. */
  effects?(level: 'rich' | 'full' | 'reduced'): void;
  /** The enemy the player tapped: its element marks show whatever its rank (null: none). */
  tapEnemy?(enemyId: number | null): void;
  /** The living enemy under a point (generous touch area), or null: for opening the enemy card. */
  enemyAt?(clientX: number, clientY: number): number | null;
  /** The board's camera (the real renderer): zoom 1 (whole board) to 2, about a client point; pan in client px. */
  zoom?(): number;
  zoomAt?(clientX: number, clientY: number, z: number, animate?: boolean): void;
  zoomBy?(factor: number, clientX: number, clientY: number): void;
  panBy?(dx: number, dy: number): void;
  resetZoom?(animate?: boolean): void;
  /** The marks' source: view.marks(towerNeeds) once after createView. null: the gold tab from pointsFree only. */
  marks(source: MarksSource | null): void;
  /** Lift the board's picture so that `tower` shows above a sheet whose top edge is at client y `coverTop`
   *  (lift = its ground point + 22 px - coverTop, 0..maxPx); worked out every frame, slides in about 220 ms.
   *  null: back to 0. Taps and clientOf include the lift. */
  liftFor(tower: number | null, coverTop?: number, maxPx?: number): void;
  /** The lift now in CSS px. */
  lifted(): number;
  /** Board position (tiles) to client CSS px: the inverse of pointAt. A tower: (t.x, t.y); a pad (c + 0.5, r + 0.5). */
  clientOf(x: number, y: number): { x: number; y: number };
  /** CSS px per tile now (zoom included). */
  tilePx(): number;
  /** Lane tiles inside a ring of `range` tiles round pad (c, r), rounded: "reaches N lane tiles". */
  reach(c: number, r: number, range: number): number;
}

type Create = (canvas: HTMLCanvasElement, fight: FightApi, opts?: unknown) => BoardView;
const mods = import.meta.glob('../view/index.ts', { eager: true }) as Record<string, { createBoardView?: Create }>;
const real: Create | null = Object.values(mods)[0]?.createBoardView ?? null;

/** True when the real renderer is in the build. */
export const realRenderer = real !== null;

export function createView(canvas: HTMLCanvasElement, fight: FightApi): BoardView {
  if (real) {
    try { return real(canvas, fight); } catch (e) { console.warn('renderer failed, using the stand-in', e); }
  }
  return standIn(canvas, fight);
}

/** Tower id from whatever the renderer's towerAt returns (a TowerView, an id, or null). */
export function towerIdOf(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v >= 0 ? v : null;
  if (typeof v === 'object' && 'id' in (v as object)) return (v as TowerView).id;
  return null;
}

const KIND_COLOR: Record<string, string> = {
  mite: '#ff7a59', runner: '#ffd166', swarmling: '#f78cff', brute: '#d64545', shield: '#5ec8ff',
  splitter: '#9cff6b', healer: '#7dffd8', champion: '#ff9a2e', boss: '#ff3b6b',
};
const WEAPON_COLOR: Record<WeaponId, string> = {
  gunner: '#c9d3e6', cannon: '#ffb36b', missile: '#ff7d6b', railgun: '#8fe3ff', arc: '#b98cff', beam: '#ff5fa2',
  plasma: '#ff3a8c',   // the artist's hot rose-pink glow
};

function standIn(canvas: HTMLCanvasElement, fight: FightApi): BoardView {
  const ctx = canvas.getContext('2d')!;
  const reader = fight.subscribe();
  let sel: number | null = null;
  let gh: Ghost | null = null;
  let src: MarksSource | null = null;
  let lift = 0;
  let tile = 30, ox = 0, oy = 0, dpr = 1, q: 'high' | 'low' = 'high';
  const flashes: { x: number; y: number; t: number; text: string; color: string }[] = [];

  const resize = () => {
    dpr = q === 'low' ? 1 : Math.min(3, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    tile = Math.max(4, Math.min(w / fight.cols, h / (fight.rows + 0.4)));
    ox = (w - tile * fight.cols) / 2;
    oy = (h - tile * fight.rows) / 2;
  };
  resize();

  const draw = (dt: number) => {
    for (const e of reader.drain()) {
      if (e.type === 'levelUp') flashes.push({ x: e.x, y: e.y, t: 1.2, text: `Lv ${e.amount}`, color: '#ffc940' });
      else if (e.type === 'leak') flashes.push({ x: e.x, y: Math.min(e.y, fight.rows - 0.4), t: 1, text: `-${e.amount}`, color: '#ff6b7d' });
    }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#060b16'; ctx.fillRect(0, 0, w, h);
    ctx.translate(ox, oy);
    for (let r = 0; r < fight.rows; r++) for (let c = 0; c < fight.cols; c++) {
      ctx.fillStyle = fight.buildable(c, r) ? ((c + r) % 2 ? '#13213a' : '#162641') : '#0a1120';
      ctx.fillRect(c * tile + 0.5, r * tile + 0.5, tile - 1, tile - 1);
    }
    // the lane
    const L = fight.lane;
    ctx.strokeStyle = '#2a3a58'; ctx.lineWidth = tile * 0.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < L.px.length; i += 6) { const x = L.px[i] * tile, y = L.py[i] * tile; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
    // the gate
    const gx = L.px[L.px.length - 1] * tile;
    ctx.fillStyle = '#2fe0ff'; ctx.fillRect(gx - tile * 0.6, fight.rows * tile - 4, tile * 1.2, 4);
    // range of the selected tower and the ghost
    const sT = sel !== null ? fight.tower(sel) : null;
    if (sT) ring(sT.x, sT.y, sT.sheet.stats.range / RANGE_UNITS_PER_TILE, 'rgba(47,224,255,0.10)', 'rgba(47,224,255,0.7)');
    if (gh) {
      const ok = gh.ok;
      ctx.fillStyle = ok ? 'rgba(111,227,154,0.35)' : 'rgba(255,107,125,0.35)';
      ctx.fillRect(gh.c * tile, gh.r * tile, tile, tile);
      ring(gh.c + 0.5, gh.r + 0.5, gh.range, ok ? 'rgba(111,227,154,0.10)' : 'rgba(255,107,125,0.08)', ok ? '#6fe39a' : '#ff6b7d');
    }
    // links
    for (const l of fight.links) {
      ctx.strokeStyle = 'rgba(255,95,162,0.8)'; ctx.lineWidth = Math.max(1, l.width * tile);
      ctx.beginPath(); ctx.moveTo(l.x0 * tile, l.y0 * tile); ctx.lineTo(l.x1 * tile, l.y1 * tile); ctx.stroke();
    }
    // enemies
    for (const e of fight.enemies) {
      if (!e.alive) continue;
      const x = e.x * tile, y = e.y * tile, rr = Math.max(2.5, e.r * tile);
      ctx.fillStyle = e.flash > 0.5 ? '#fff' : KIND_COLOR[e.kind] ?? '#f55';
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
      if (e.hp < e.maxHp) {
        ctx.fillStyle = '#000'; ctx.fillRect(x - rr, y - rr - 4, rr * 2, 2.5);
        ctx.fillStyle = '#6fe39a'; ctx.fillRect(x - rr, y - rr - 4, (rr * 2 * Math.max(0, e.hp)) / e.maxHp, 2.5);
      }
    }
    // towers
    for (const t of fight.towers) {
      const x = t.x * tile, y = t.y * tile;
      ctx.fillStyle = '#26324a'; ctx.fillRect(x - tile * 0.42, y - tile * 0.42, tile * 0.84, tile * 0.84);
      ctx.fillStyle = WEAPON_COLOR[t.weapon];
      ctx.beginPath(); ctx.arc(x, y, tile * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = WEAPON_COLOR[t.weapon]; ctx.lineWidth = tile * 0.12;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(t.angle) * tile * 0.45, y + Math.sin(t.angle) * tile * 0.45); ctx.stroke();
      ctx.fillStyle = '#0a0f1a'; ctx.font = `700 ${Math.round(tile * 0.32)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(t.level), x, y + 1);
      if ((src ? src(t).points : t.pointsFree) > 0) {
        ctx.fillStyle = '#ffc940'; ctx.beginPath(); ctx.arc(x + tile * 0.34, y - tile * 0.34, tile * 0.16, 0, Math.PI * 2); ctx.fill();
      }
      if (t.id === sel) { ctx.strokeStyle = '#2fe0ff'; ctx.lineWidth = 2; ctx.strokeRect(x - tile * 0.48, y - tile * 0.48, tile * 0.96, tile * 0.96); }
    }
    // projectiles
    ctx.fillStyle = '#ffe9a8';
    for (const p of fight.projectiles) { ctx.beginPath(); ctx.arc(p.x * tile, p.y * tile, Math.max(1.5, tile * 0.06 * p.size), 0, Math.PI * 2); ctx.fill(); }
    // floating words
    ctx.font = `700 ${Math.round(Math.max(11, tile * 0.38))}px system-ui`;
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.t -= dt;
      if (f.t <= 0) { flashes.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, f.t * 2); ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x * tile, (f.y - 0.6 - (1.2 - f.t) * 0.6) * tile);
      ctx.globalAlpha = 1;
    }
  };
  function ring(x: number, y: number, r: number, fill: string, stroke: string) {
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x * tile, y * tile, r * tile, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  const tileAt = (cx: number, cy: number) => {
    const b = canvas.getBoundingClientRect();
    const c = Math.floor((cx - b.left - ox) / tile), r = Math.floor((cy - b.top - oy) / tile);
    return c >= 0 && r >= 0 && c < fight.cols && r < fight.rows ? { c, r } : null;
  };
  const pointAt = (cx: number, cy: number) => {
    const b = canvas.getBoundingClientRect();
    return { x: (cx - b.left - ox) / tile, y: (cy - b.top - oy) / tile };
  };
  const clientOf = (x: number, y: number) => {
    const b = canvas.getBoundingClientRect();
    return { x: b.left + ox + x * tile, y: b.top + oy + y * tile - lift };
  };
  return {
    draw, resize, tileAt, pointAt, clientOf,
    marks: (s) => { src = s; },
    liftFor: () => { lift = 0; }, // the stand-in never lifts
    lifted: () => lift,
    tilePx: () => tile,
    reach: (c, r, range) => laneTilesIn(fight.lane, c + 0.5, r + 0.5, range),
    towerAt: (cx, cy) => { const t = tileAt(cx, cy); return t ? fight.towerAt(t.c, t.r) : null; },
    select: (id) => { sel = id; },
    ghost: (g) => { gh = g; },
    quality: (v) => { q = v; resize(); },
    destroy: () => reader.close(),
  };
}
