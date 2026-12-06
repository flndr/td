// Draws one lab lane on its own canvas: ground strip, the lane, tower slots, towers (baked sprites through the
// game's art loader, a role-coloured disc until they are decoded), enemies with health bars, shots and a few
// damage numbers. Pixels are never read back.
import { MANIFEST, facingIndex, type Frame } from '../art/manifest';
import { MACHINE_BOARD, type MachineBoardFrame, type MachineFrameId } from '../art/machine';
import { READY } from '../view/loader';
import { ArtBank } from '../view/art';
import type { Img } from '../view/loader';
import { enemyUnit } from '../view/vtypes';
import { COLS } from '../config';
import { TOWERS } from '../config';
import { type Lane, type ShapeDef } from './sim';
import type { Enemy, Machine, Tower, TowerId } from '../types';

export const art = new ArtBank(MANIFEST);

/** Top of a lane's strip in tile rows (room above the first row for tall sprites) and its height in tiles. */
export function viewOf(sh: ShapeDef): { top: number; rows: number } {
  return { top: sh.rows[0] - 0.4, rows: sh.rows[1] - sh.rows[0] + 1 + 0.4 - 0.15 };
}

/** Per world age: ground (two tones), lane surface, lane edge (Industrial cinder and brick, Modern grass and
 *  asphalt, Future slate and light concrete; the three older ages keep earthy tones). */
const GROUND: readonly [string, string][] = [['#4d5a2c', '#56632f'], ['#66603a', '#6f6940'], ['#4f6230', '#586b36'], ['#4a4a3c', '#545245'], ['#45603a', '#4f6b42'], ['#34484f', '#3c525a']];
const LANE_COL = ['#8a7448', '#b39a62', '#8c7a52', '#6d655b', '#5d6066', '#8d97a3'];
const EDGE_COL = ['#5e4f30', '#7c6a42', '#5f5236', '#8a5a3c', '#cfcfc4', '#5fe0ff'];

const BG = new Map<string, HTMLCanvasElement>();
/** The still part of a lane: ground with a soft grain, tile pads beside the lane, the lane with its edges, a
 *  dashed middle line and entry and exit marks. Cached per size, age and shape. */
function background(lane: Lane, sh: ShapeDef, wa: number, cssW: number, cssH: number, S: number, dpr: number, top: number): HTMLCanvasElement {
  const key = `${Math.round(cssW)}x${Math.round(cssH)}@${dpr}|${wa}|${sh.name}`;
  const hit = BG.get(key);
  if (hit) return hit;
  if (BG.size > 12) BG.clear();
  const cv = document.createElement('canvas');
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  const ctx = cv.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const Y = (y: number) => (y - top) * S;
  const [g0, g1] = GROUND[wa];
  const grad = ctx.createLinearGradient(0, 0, 0, cssH);
  grad.addColorStop(0, g1); grad.addColorStop(1, g0);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cssW, cssH);
  // grain: small deterministic specks
  let seed = 7 + wa * 131;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < (cssW * cssH) / 90; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.035)';
    const r = 0.6 + rnd() * 1.6;
    ctx.fillRect(rnd() * cssW, rnd() * cssH, r, r);
  }
  // tile pads where machines may stand
  const pad = S * 0.08, rr = S * 0.14;
  for (const r of sh.slotRows) for (let c = 0; c < COLS; c++) {
    const x = c * S + pad, y = Y(r) + pad, w = S - 2 * pad;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, w, rr) : ctx.rect(x, y, w, w);
    ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1; ctx.stroke();
  }
  // the lane: shadow, edge, surface, a dashed middle line
  const pts = lane.game.path.pts;
  const path = () => { ctx.beginPath(); pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x * S, Y(y)); else ctx.lineTo(x * S, Y(y)); }); };
  ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  ctx.save(); ctx.translate(0, S * 0.06); path(); ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = S * 0.92; ctx.stroke(); ctx.restore();
  path(); ctx.strokeStyle = EDGE_COL[wa]; ctx.lineWidth = S * 0.86; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
  path(); ctx.strokeStyle = LANE_COL[wa]; ctx.lineWidth = S * 0.74; ctx.stroke();
  path(); ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = Math.max(1, S * 0.035); ctx.setLineDash([S * 0.28, S * 0.22]); ctx.stroke(); ctx.setLineDash([]);
  // entry and exit chevrons
  const chev = (x: number, y: number, dir: number, col: string) => {
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, S * 0.06); ctx.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const cx = x + dir * k * S * 0.18;
      ctx.beginPath(); ctx.moveTo(cx - dir * S * 0.08, Y(y) - S * 0.14); ctx.lineTo(cx + dir * S * 0.06, Y(y)); ctx.lineTo(cx - dir * S * 0.08, Y(y) + S * 0.14); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  };
  const a = pts[0], z = pts[pts.length - 1];
  chev(S * 0.22, a[1], 1, 'rgba(255,120,100,0.75)');
  chev(z[0] > 5 ? cssW - S * 0.4 : S * 0.42, z[1], z[0] > 5 ? 1 : -1, 'rgba(150,255,170,0.7)');
  return cv;
}
const SHORT: Record<TowerId, string> = { shooter: 'S', bombard: 'B', snare: 'N', storm: 'T', marksman: 'M', plague: 'P', rally: 'R', treasury: '$' };

function frame(ctx: CanvasRenderingContext2D, img: Img, f: Frame, gx: number, gy: number, k: number): void {
  ctx.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * k, gy - f[5] * k, f[2] * k, f[3] * k);
}

export interface LaneView { selected: number; worldAge: number }

export function drawLane(cv: HTMLCanvasElement, lane: Lane, view: LaneView, nowMs: number): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1); // 2x is sharp enough for the sprites (baked for 2x) and halves the fill work on 3x phones
  const cssW = cv.clientWidth;
  if (!cssW) return;
  const S = cssW / COLS;
  const sh = lane.shapeDef;
  const { top: VIEW_TOP, rows: VIEW_ROWS } = viewOf(sh);
  const SLOT_ROWS = sh.slotRows;
  const cssH = S * VIEW_ROWS;
  const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.height = cssH + 'px'; }
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = lane.game;
  const time = g.time;
  const wa = Math.max(0, Math.min(5, view.worldAge));
  const Y = (y: number) => (y - VIEW_TOP) * S;
  const k = S / 78;

  // ground, tile pads, the lane: drawn once per size, age and shape into a cached layer
  const bg = background(lane, sh, wa, cssW, cssH, S, dpr, VIEW_TOP);
  ctx.drawImage(bg, 0, 0, cssW, cssH);
  // free slots: a faint plus (they change when machines are placed)
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (const r of SLOT_ROWS) for (let c = 0; c < COLS; c++) {
    if (!g.canBuild(c, r)) continue;
    const cx = (c + 0.5) * S, cy = Y(r + 0.5), q = S * 0.09;
    ctx.moveTo(cx - q, cy); ctx.lineTo(cx + q, cy); ctx.moveTo(cx, cy - q); ctx.lineTo(cx, cy + q);
  }
  ctx.stroke();

  // range rings and role rings
  for (let i = 0; i < g.towers.length; i++) {
    const t = g.towers[i];
    const col = TOWERS[t.type].color;
    const sel = lane.machineAt(t.c, t.r) === view.selected;
    if (t.s.range > 0) {
      ctx.strokeStyle = col;
      ctx.globalAlpha = sel ? 0.75 : 0.28;
      ctx.lineWidth = sel ? 2 : 1;
      ctx.setLineDash(sel ? [] : [4, 4]);
      ctx.beginPath(); ctx.arc(t.x * S, Y(t.y), t.s.range * S, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = sel ? 1 : 0.7;
    ctx.strokeStyle = col; ctx.lineWidth = sel ? 3 : 2;
    ctx.beginPath(); ctx.ellipse(t.x * S, Y(t.y) + S * 0.18, S * 0.42, S * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // machines that do not stand (the game refused them, or has no machines yet): a dashed outline where they belong
  for (let i = 0; i < lane.machines.length; i++) {
    const x = lane.machines[i];
    if (x.m) continue;
    const cx = (x.cfg.c + 0.5) * S, cy = Y(x.cfg.r + 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.36, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = `700 ${Math.round(S * 0.36)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', cx, cy + 1); ctx.textBaseline = 'alphabetic';
  }

  // standing things sorted by ground y: each machine (drawn as its main module) and the enemies
  const items: (Tower | Enemy | Machine)[] = [];
  for (const x of lane.machines) if (x.m) items.push(x.m.main ?? x.m);
  for (const e of g.enemies) if (e.alive && e.x > -0.6 && e.x < COLS + 0.6) items.push(e);
  items.sort((a, b) => a.y - b.y);
  // ground shadows of the machines that have board art
  for (const x of lane.machines) if (x.m) machineShadows(ctx, x.m, S, k, Y, nowMs);
  const unitTab = new Map<string, number>();
  for (const it of items) {
    if ('modules' in it) { if (!drawMachine(ctx, it, S, k, Y, nowMs)) drawEmptyMachine(ctx, it, S, Y); }
    else if ('lv' in it) { if (!(it.host && !it.host.legacy && drawMachine(ctx, it.host, S, k, Y, nowMs))) drawTower(ctx, it, S, k, Y, nowMs, time); }
    else drawEnemy(ctx, it, S, k, Y, nowMs, unitTab, items.length > 120);
  }

  // health bars (after everything, so they read clearly), batched by colour: one fill per colour, not per bar
  const BAR_COL = ['rgba(0,0,0,0.65)', '#7cf06a', '#ffd23f', '#ff6b5c', '#ffb13d', '#ff5c9a', '#9fd8ff'];
  for (let pass = 0; pass < BAR_COL.length; pass++) {
    ctx.beginPath();
    let any = false;
    for (const e of g.enemies) {
      if (!e.alive || (!e.boss && e.hp >= e.maxHp && e.shield >= e.maxShield)) continue; // full health: no bar (crowds stay readable)
      const big = e.boss;
      const w = (big ? 0.8 : e.r >= 0.2 ? 0.5 : 0.32) * S;
      const x = e.x * S - w / 2, y = Y(e.y) - (big ? 0.95 : 0.55) * S;
      const f = Math.max(0, Math.min(1, e.hp / e.maxHp));
      if (pass === 0) { ctx.rect(x - 1, y - 1, w + 2, big ? 5 : 4); any = true; continue; }
      if (pass === 6) { if (e.maxShield > 0 && e.shield > 0) { ctx.rect(x, y - 2, w * Math.min(1, e.shield / e.maxShield), 1.5); any = true; } continue; }
      const c = e.ageBoss ? 5 : big ? 4 : f > 0.5 ? 1 : f > 0.25 ? 2 : 3;
      if (c === pass) { ctx.rect(x, y, w * f, big ? 3 : 2); any = true; }
    }
    if (any) { ctx.fillStyle = BAR_COL[pass]; ctx.fill(); }
  }

  // shots
  ctx.lineCap = 'round';
  for (const s of lane.shots) {
    const age = time - s.t;
    if (age < 0 || age > 0.5) continue;
    const p = s.pts;
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    switch (s.kind) {
      case 'line': {
        if (age > 0.09) continue;
        ctx.globalAlpha = 1 - age / 0.09;
        ctx.lineWidth = 1.5;
        { const o = muzzle(lane, p[0], p[1], s.color, nowMs); ctx.beginPath(); ctx.moveTo(p[0] * S + o[0] * S, Y(p[1]) + o[1] * S); ctx.lineTo(p[2] * S, Y(p[3])); ctx.stroke(); }
        break;
      }
      case 'beam': {
        if (age > 0.18) continue;
        ctx.globalAlpha = 0.9 * (1 - age / 0.18);
        ctx.lineWidth = Math.max(2, s.r * S * 0.6);
        { const o = muzzle(lane, p[0], p[1], s.color, nowMs); ctx.beginPath(); ctx.moveTo(p[0] * S + o[0] * S, Y(p[1]) + o[1] * S); ctx.lineTo(p[2] * S, Y(p[3])); ctx.stroke(); }
        break;
      }
      case 'bolt': {
        if (age > 0.14) continue;
        ctx.globalAlpha = 1 - age / 0.14;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const o = muzzle(lane, p[0], p[1], s.color, nowMs);
        for (let i = 0; i + 1 < p.length; i += 2) { if (i === 0) ctx.moveTo(p[i] * S + o[0] * S, Y(p[i + 1]) + o[1] * S); else ctx.lineTo(p[i] * S, Y(p[i + 1])); }
        ctx.stroke();
        break;
      }
      case 'ring': case 'blast': {
        const d = s.kind === 'blast' ? 0.3 : 0.35;
        if (age > d) continue;
        const f = age / d;
        ctx.globalAlpha = (s.kind === 'blast' ? 0.45 : 0.6) * (1 - f);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p[0] * S, Y(p[1]), Math.max(2, s.r * S * (0.4 + 0.6 * f)), 0, Math.PI * 2);
        if (s.kind === 'blast') ctx.fill(); else ctx.stroke();
        break;
      }
      case 'hit': {
        if (age > 0.12) continue;
        ctx.globalAlpha = 1 - age / 0.12;
        ctx.beginPath(); ctx.arc(p[0] * S, Y(p[1]), 2.5, 0, Math.PI * 2); ctx.fill();
        break;
      }
    }
  }
  ctx.globalAlpha = 1;

  // shells in flight (Bombard, Plague)
  for (const sh of g.shells) {
    const f = Math.max(0, Math.min(1, (time - sh.t0) / sh.dur));
    const x = sh.x0 + (sh.x1 - sh.x0) * f, y = sh.y0 + (sh.y1 - sh.y0) * f - Math.sin(f * Math.PI) * 0.8 * sh.high;
    ctx.fillStyle = sh.kind === 'plague' ? '#9BFF3D' : '#2a2a2a';
    ctx.beginPath(); ctx.arc(x * S, Y(y), Math.max(2, 3 * sh.size), 0, Math.PI * 2); ctx.fill();
  }
  // zones (pools, fields): faint
  for (const z of g.zones) {
    if (z.until < time) continue;
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = TOWERS[z.fam].color;
    ctx.beginPath(); ctx.arc(z.x * S, Y(z.y), z.r * S, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // damage numbers: few, short
  ctx.font = `700 ${Math.round(S * 0.3)}px 'Chakra Petch', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  for (const t of lane.texts) {
    const a = time - t.t;
    if (a < 0 || a > 0.8) continue;
    ctx.globalAlpha = 1 - a / 0.8;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.fillStyle = t.crit ? '#ffd23f' : '#ffffff';
    const y = Y(t.y) - S * 0.6 - a * S * 0.5;
    ctx.strokeText(t.str, t.x * S, y); ctx.fillText(t.str, t.x * S, y);
  }
  ctx.globalAlpha = 1;
}

function drawTower(ctx: CanvasRenderingContext2D, t: Tower, S: number, k: number, Y: (y: number) => number, nowMs: number, time: number): void {
  const gx = t.x * S, gy = Y(t.y);
  const p = art.tower(t.type, t.age, nowMs);
  if (p) {
    frame(ctx, p.img, p.form.base, gx, gy, k);
    const tu = p.form.turret;
    if (tu && tu.frames.length) {
      const f = tu.spin ? Math.floor(time * 6) % tu.frames.length : facingIndex(Math.cos(t.angle), Math.sin(t.angle), tu.frames.length);
      frame(ctx, p.img, tu.frames[f % tu.frames.length], gx, gy, k);
    } else if (p.form.idle && p.form.idle.frames.length) {
      const id = p.form.idle;
      frame(ctx, p.img, id.frames[Math.floor((nowMs / 1000) * id.fps) % id.frames.length], gx, gy, k);
    }
  } else {
    ctx.fillStyle = TOWERS[t.type].color;
    ctx.beginPath(); ctx.arc(gx, Y(t.y), S * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b0e1c';
    ctx.font = `700 ${Math.round(S * 0.36)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(SHORT[t.type], gx, Y(t.y) + 1);
    ctx.textBaseline = 'alphabetic';
  }
  // module pips: one per module of its machine, in the module's role colour
  const mods = t.host && !t.host.legacy ? t.host.modules : [t];
  const n = mods.length;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = TOWERS[mods[i].type].color;
    ctx.fillRect(gx - (n * 6) / 2 + i * 6, Y(t.y) + S * 0.36, 4.5, 4.5);
  }
}

/** A machine without any module yet: a grey plate with an "M". */
function drawEmptyMachine(ctx: CanvasRenderingContext2D, m: Machine, S: number, Y: (y: number) => number): void {
  ctx.fillStyle = '#6b7385';
  ctx.beginPath(); ctx.arc(m.x * S, Y(m.y), S * 0.34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b0e1c'; ctx.font = `700 ${Math.round(S * 0.32)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('M', m.x * S, Y(m.y) + 1); ctx.textBaseline = 'alphabetic';
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, S: number, k: number, Y: (y: number) => number, nowMs: number, tab: Map<string, number>, crowd: boolean): void {
  const u = enemyUnit(e);
  const boss = u === 'boss';
  const key = (boss ? 'b' : 'u') + e.age;
  let sa = tab.get(key);
  if (sa === undefined) { sa = boss ? art.bossSheetAge(e.age, nowMs) : art.unitSheetAge(e.age, nowMs); tab.set(key, sa); }
  const gx = e.x * S, gy = Y(e.y);
  if (e.elite) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(gx, gy, S * 0.22, S * 0.11, 0, 0, Math.PI * 2); ctx.stroke(); } // elite: gold ring at its feet
  const p = sa >= 0 ? art.unit(sa, u, e.age) : null;
  if (p) {
    const kd = p.kind;
    const f = facingIndex(e.hx, e.hy, kd.facings);
    let fr = kd.frames > 1 ? Math.floor((e.walk / kd.stride) * kd.frames) % kd.frames : 0;
    if (fr < 0) fr += kd.frames;
    const si = (f * kd.frames + fr) % kd.sprites.length;
    frame(ctx, p.img, kd.sprites[si], gx, gy, k);
    if (e.flash > 0.1 && p.sil && !crowd) { ctx.globalAlpha = e.flash * 0.6; frame(ctx, p.sil, kd.sprites[si], gx, gy, k); ctx.globalAlpha = 1; }
  } else {
    ctx.fillStyle = e.def.color;
    ctx.beginPath(); ctx.arc(gx, gy, Math.max(2.5, e.r * S), 0, Math.PI * 2); ctx.fill();
  }
}

/** Keeps art that is no longer drawn from piling up (call about once a second). */
export function artTick(nowMs: number): void { art.tick(nowMs); }

// ---------- machine sprites (src/art/machine.ts: the chassis of the world age's frame and a layer per module) ----------

const FRAME_IDS: Record<number, MachineFrameId> = { 3: 'industrial', 4: 'modern', 5: 'future' };

/** The board atlas of a machine's frame, or null (not baked, or not decoded yet: it is requested). */
function machineArt(m: Machine, nowMs: number): { f: MachineBoardFrame; img: Img } | null {
  const id = FRAME_IDS[m.frame] ?? 'industrial';
  const f = MACHINE_BOARD[id];
  if (!f) return null;
  const e = art.cache.entry(f.image);
  art.cache.want(e, 22, nowMs);
  return e.state === READY && e.img ? { f, img: e.img } : null;
}

function machineShadows(ctx: CanvasRenderingContext2D, m: Machine, S: number, k: number, Y: (y: number) => number, nowMs: number): void {
  const a = machineArt(m, nowMs);
  if (!a) return;
  const gx = m.x * S, gy = Y(m.y), ks = k * a.f.shadowScale;
  frame(ctx, a.img, a.f.chassis.shadow, gx, gy, ks);
  for (const t of m.modules) { const sh = a.f.modules[t.type]?.shadow; if (sh) frame(ctx, a.img, sh, gx, gy, ks); }
}

/** Draws a machine from its board art: chassis, then each installed module back to front, turrets aimed by
 *  each module's own angle, then a pip per module. False when its frame has no art (the caller falls back). */
function drawMachine(ctx: CanvasRenderingContext2D, m: Machine, S: number, k: number, Y: (y: number) => number, nowMs: number): boolean {
  const a = machineArt(m, nowMs);
  if (!a) return false;
  const gx = m.x * S, gy = Y(m.y);
  frame(ctx, a.img, a.f.chassis.base, gx, gy, k);
  // the paint band in the main mastery's colour, right after the chassis (frames from before the bands have none)
  const band = m.main && a.f.chassis.bands ? a.f.chassis.bands[m.main.type] : undefined;
  if (band) frame(ctx, a.img, band, gx, gy, k);
  for (const fam of a.f.order) {
    const t = m.modules.find((x) => x.type === fam);
    const mod = t ? a.f.modules[fam] : null;
    if (!t || !mod) continue;
    // an idle loop is drawn instead of the base (its first frame is the base)
    const idle = mod.idle && mod.idle.frames.length ? mod.idle.frames[Math.floor((nowMs / 1000) * mod.idle.fps) % mod.idle.frames.length] : null;
    frame(ctx, a.img, idle ?? mod.base, gx, gy, k);
    if (mod.turret && mod.turret.frames.length) {
      const fi = facingIndex(Math.cos(t.angle), Math.sin(t.angle), mod.turret.frames.length);
      frame(ctx, a.img, mod.turret.frames[fi], gx, gy, k);
    }
  }
  const n = m.modules.length;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = TOWERS[m.modules[i].type].color;
    ctx.fillRect(gx - (n * 6) / 2 + i * 6, gy + S * 0.36, 4.5, 4.5);
  }
  return true;
}

const NO_OFF: readonly [number, number] = [0, 0];
/** Where a shot starting at a machine's tile centre leaves its module: the module's muzzle (turret muzzle for the
 *  module's facing), in tiles from the centre. The module is found by the shot's colour (its role colour). */
function muzzle(lane: Lane, x: number, y: number, color: string, nowMs: number): readonly [number, number] {
  const i = lane.machineAt(Math.floor(x), Math.floor(y));
  const m = i >= 0 ? lane.machines[i].m : null;
  if (!m || Math.abs(x - m.x) > 0.01 || Math.abs(y - m.y) > 0.01) return NO_OFF;
  const t = m.modules.find((q) => TOWERS[q.type].color.toLowerCase() === color.toLowerCase());
  const a = t ? machineArt(m, nowMs) : null;
  const mod = t && a ? a.f.modules[t.type] : null;
  if (!t || !a || !mod) return NO_OFF;
  const off = mod.turret ? mod.turret.muzzles[facingIndex(Math.cos(t.angle), Math.sin(t.angle), mod.turret.muzzles.length)] : mod.muzzle;
  return [off[0] / a.f.ppt, off[1] / a.f.ppt];
}
