// Mixed-age concept renders: towers advance one at a time, so forms from different ages share a board.
// Every tower gets the HOST board's role ring + light pool, is graded by the host's ambient light,
// and carries an age badge (I-VI). Composes the six age modules' own painters.
import type { Path, PathPoint } from '../../src/types';
import { buildPath } from '../../src/path';
import { mulberry32, TAU, rgba, mix } from '../../src/sprites';
import * as stone from './stone';
import * as bronze from './bronze';
import * as med from './medieval';
import * as ind from './industrial';
import * as modern from './modern';
import * as future from './future';
import type { Role } from './modern';

type G = CanvasRenderingContext2D;
export type Age = 1 | 2 | 3 | 4 | 5 | 6;
const FONT = "'Chakra Petch', system-ui, sans-serif";
const NUM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
export const AGE_NAME = ['', 'Stone', 'Bronze', 'Medieval', 'Industrial', 'Modern', 'Future'];
const COL = modern.ROLE_COLOR;

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- one form, any age

// Draws the body of `role` in the form of `age` centred on tile coords (x, y) at S px per tile,
// with no ring or pool of its own. g must have an identity transform.
export function paintForm(age: Age, role: Role, g: G, x: number, y: number, S: number, ang: number, fire = true) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  switch (age) {
    case 1: stone.paintTower(g, role as stone.StoneRole, { S, ox: 0, oy: 0 }, x, y, { angle: ang, time: 2.1 + x * 0.37, ring: false, fire: fire ? 0.6 : 0 }); break;
    case 2: bronze.paintTower(g, role as bronze.Role, x, y, S, { angle: ang, ring: false, pool: false }); break;
    case 3: g.setTransform(S, 0, 0, S, 0, 0); med.paintTower(role, g, x, y, { aim: ang, ring: false, t: 1.3 }); break;
    case 4: ind.paintTower(role, g, x * S, y * S, S, { aim: ang, ring: false, fire, seed: 11 }); break;
    case 5: modern.paintTower(role, g, x * S, y * S, S, { angle: ang, fire }); break;
    case 6: future.paintTower(role, g, x * S, y * S, S, { angle: ang, fire, seed: x + y }); break;
  }
  g.restore();
}

// A foreign form is drawn on its own layer, then graded by the host's ambient light (multiply,
// kept inside the form's own alpha) before it is placed, so it sits in the host scene's light.
let layerA: HTMLCanvasElement | null = null, layerB: HTMLCanvasElement | null = null;
export function paintFormGraded(age: Age, role: Role, g: G, x: number, y: number, S: number, ang: number, ambient: string | null, fire = true) {
  if (!ambient) { paintForm(age, role, g, x, y, S, ang, fire); return; }
  const W = g.canvas.width, H = g.canvas.height;
  if (!layerA || layerA.width !== W || layerA.height !== H) { layerA = canvas(W, H); layerB = canvas(W, H); }
  const a = layerA.getContext('2d')!, b = layerB!.getContext('2d')!;
  // only work on the tower's neighbourhood
  const R = 1.6 * S, x0 = Math.max(0, Math.floor(x * S - R)), y0 = Math.max(0, Math.floor(y * S - R)), w = Math.min(W - x0, Math.ceil(R * 2)), h = Math.min(H - y0, Math.ceil(R * 2));
  a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.clearRect(x0, y0, w, h);
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(x0, y0, w, h);
  paintForm(age, role, a, x, y, S, ang, fire);
  b.drawImage(layerA, x0, y0, w, h, x0, y0, w, h);
  a.save(); a.globalCompositeOperation = 'multiply'; a.fillStyle = ambient; a.fillRect(x0, y0, w, h); a.restore();
  a.save(); a.globalCompositeOperation = 'destination-in'; a.drawImage(layerB!, x0, y0, w, h, x0, y0, w, h); a.restore();
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(layerA, x0, y0, w, h, x0, y0, w, h); g.restore();
}

// ---------------------------------------------------------------- the age badge

// A small dark chip below-right of the ring: roman numeral of the tower's age, a role-colour rim,
// and six tiny pips (filled up to the age) so the rank reads even when the numeral is too small.
export function paintBadge(g: G, x: number, y: number, S: number, age: Age, role: Role) {
  const col = COL[role];
  g.save();
  g.setTransform(S, 0, 0, S, 0, 0);
  const cx = x + 0.3, cy = y + 0.36;
  const w = 0.22 + NUM[age].length * 0.09, h = 0.23;
  // chip
  g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, 0.05);
  g.fillStyle = 'rgba(6,8,16,0.88)'; g.fill();
  g.strokeStyle = rgba(col, 0.85); g.lineWidth = 0.014; g.stroke();
  g.font = `700 0.185px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#eef3ff';
  g.fillText(NUM[age], cx, cy + 0.008);
  // pips
  for (let i = 0; i < 6; i++) {
    const px = cx - 0.125 + i * 0.05, py = cy + h / 2 + 0.045;
    g.beginPath(); g.arc(px, py, 0.016, 0, TAU);
    g.fillStyle = i < age ? col : 'rgba(10,12,22,0.85)'; g.fill();
    if (i >= age) { g.strokeStyle = rgba(col, 0.45); g.lineWidth = 0.006; g.stroke(); }
  }
  g.restore();
}

// ---------------------------------------------------------------- shared FX helpers

function streak(g: G, S: number, x0: number, y0: number, x1: number, y1: number, col: string, w: number) {
  g.save(); g.setTransform(S, 0, 0, S, 0, 0); g.globalCompositeOperation = 'lighter';
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.7, rgba(col, 0.65)); gr.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.restore();
}
function glow(g: G, S: number, x: number, y: number, r: number, col: string, a: number) {
  g.save(); g.setTransform(S, 0, 0, S, 0, 0); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); gr.addColorStop(0.25, rgba(mix(col, '#ffffff', 0.4), 0.8 * a));
  gr.addColorStop(0.55, rgba(col, 0.3 * a)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}
function text(g: G, S: number, x: number, y: number, s: string, kind: 'dmg' | 'gold' | 'crit') {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const size = (kind === 'crit' ? 17 : kind === 'dmg' ? 11 : 13) * 2 * (S / 78);
  g.font = `700 ${Math.round(size)}px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = size * 0.24; g.strokeStyle = 'rgba(5,6,14,0.9)';
  g.strokeText(s, x * S, y * S);
  const fill = kind === 'gold' ? '#FFD23F' : kind === 'crit' ? '#FFF3C4' : '#FFE6CC';
  if (kind !== 'dmg') { g.shadowColor = kind === 'crit' ? '#FFB020' : fill; g.shadowBlur = size * 0.5; }
  g.fillStyle = fill; g.fillText(s, x * S, y * S);
  g.restore();
}
// a shot by form: stones, arrows, bolts, tracers, twin beams
function shot(g: G, S: number, age: Age, x: number, y: number, tx: number, ty: number, col: string) {
  const d = Math.hypot(tx - x, ty - y), ux = (tx - x) / d, uy = (ty - y) / d;
  switch (age) {
    case 1: { const f = 0.65; const sx = x + (tx - x) * f, sy = y + (ty - y) * f; streak(g, S, sx - ux * 0.6, sy - uy * 0.6, sx, sy, col, 0.05); glow(g, S, sx, sy, 0.12, col, 1); break; }
    case 2: case 3: { const f = 0.7; const sx = x + (tx - x) * f, sy = y + (ty - y) * f; streak(g, S, sx - ux * 0.45, sy - uy * 0.45, sx, sy, col, age === 3 ? 0.035 : 0.025); glow(g, S, sx, sy, 0.08, col, 0.8); break; }
    case 4: case 5: for (let k = 0; k < 3; k++) { const f = 0.3 + k * 0.22; const sx = x + (tx - x) * f, sy = y + (ty - y) * f; streak(g, S, sx - ux * 0.2, sy - uy * 0.2, sx, sy, col, 0.03); } break;
    case 6: for (const o of [-0.09, 0.09]) { const ox = -uy * o, oy = ux * o; streak(g, S, x + ux * 0.45 + ox, y + uy * 0.45 + oy, tx, ty, col, 0.035); } break;
  }
  glow(g, S, tx, ty, 0.22, col, 0.55);
}

// ---------------------------------------------------------------- board 1: ahead of your time (Stone world)

type Slot = [Role, number, number, Age];
export const AHEAD: Slot[] = [
  ['shooter', 2, 3, 1],   // Sling Thrower
  ['bombard', 4, 3, 1],   // Rock Thrower
  ['snare', 6, 3, 1],     // Tar Pit
  ['treasury', 9, 7, 1],  // Forager's Hut
  ['shooter', 3, 6, 3],   // Repeating Crossbow (marksman slot; Lance not unlocked in a Stone world)
  ['shooter', 5, 6, 2],   // Archer Tower (rally slot)
  ['shooter', 6, 7, 6],   // Pulse Laser: the showpiece
  ['bombard', 3, 9, 2],   // Catapult
  ['snare', 5, 10, 1],    // Tar Pit
  ['shooter', 6, 9, 1],   // Sling Thrower (plague slot)
  ['shooter', 2, 10, 5],  // Machine-Gun Nest (storm slot)
];
const STONE_AMBIENT = '#bcd2cc';   // moonlight on moss: cool blue-green
const MODERN_AMBIENT = '#c6cee2';  // wet street light

interface Mob { kind: stone.EmberKind; x: number; y: number; hx: number; hy: number; d: number; slowed: boolean }

export function paintAhead(c: HTMLCanvasElement) {
  const S = 78;
  const g = c.getContext('2d')!;
  const v: stone.View = { S, ox: 0, oy: 0 };
  const path = buildPath() as unknown as Path;
  const TIME = 3.7;
  stone.paintBoard(g, v, path, AHEAD.map(([, cc, r]) => [cc, r]));
  stone.paintLights(g, v, path, TIME);
  for (const [role, cc, r] of AHEAD) stone.paintTowerFloor(g, role as stone.StoneRole, v, cc + 0.5, r + 0.5);
  const snapshot = canvas(c.width, c.height);
  snapshot.getContext('2d')!.drawImage(c, 0, 0);

  // swarm (as on the Stone board)
  const rnd = mulberry32(2024);
  const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
  const bossD = path.len * 0.42;
  const mobs: Mob[] = [];
  const MIXK: stone.EmberKind[] = ['mite', 'mite', 'mite', 'mite', 'mite', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'runner', 'runner', 'brute'];
  const snares = AHEAD.filter(([r]) => r === 'snare').map(([, cc, r]) => [cc + 0.5, r + 0.5]);
  for (let i = 0; i < 124; i++) {
    let d = 0.4 + (i / 124) * path.len * 0.93 + rnd() * 0.15;
    if (Math.abs(d - bossD) < 0.95) d += 1.9;
    if (d > path.len - 0.5) continue;
    const kind = MIXK[Math.floor(rnd() * MIXK.length)];
    const lane = Math.max(0, 0.38 - stone.EMBER_R[kind]);
    path.at(d, (rnd() * 2 - 1) * lane, pt);
    const slowed = snares.some(([sx, sy]) => Math.hypot(pt.x - sx, pt.y - sy) < 1.4);
    mobs.push({ kind, x: pt.x, y: pt.y, hx: pt.hx, hy: pt.hy, d, slowed });
  }
  for (let i = 0; i < 10; i++) {
    path.at(rnd() * 0.9, (rnd() * 2 - 1) * 0.3, pt);
    mobs.push({ kind: rnd() < 0.5 ? 'swarmling' : 'mite', x: pt.x, y: pt.y, hx: pt.hx, hy: pt.hy, d: 0, slowed: false });
  }
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const m of mobs) { g.globalAlpha = m.kind === 'brute' ? 0.5 : 0.36; stone.paintEmber(g, v, m.x, m.y, m.kind, m.hx, m.hy, 'halo'); }
  g.restore();
  for (const m of mobs) stone.paintEmber(g, v, m.x, m.y, m.kind, m.hx, m.hy, 'body');
  stone.paintCaveRoof(g, v, snapshot);
  for (const m of mobs) {
    if (!m.slowed) continue;
    g.save(); g.setTransform(S, 0, 0, S, 0, 0); g.globalAlpha = 0.28; g.fillStyle = '#9fd8ff';
    g.beginPath(); g.arc(m.x, m.y, stone.EMBER_R[m.kind] * 0.9, 0, TAU); g.fill(); g.restore();
  }
  path.at(bossD, 0, pt);
  stone.paintBoss(g, v, pt.x, pt.y, { angle: Math.atan2(pt.hy, pt.hx), hp: 0.62, time: TIME, scale: 1 });
  const boss = { x: pt.x, y: pt.y };

  // towers
  const aim = (x: number, y: number, range = 2.4) => {
    let best: Mob | null = null, bd = 1e9;
    for (const m of mobs) { const d = Math.hypot(m.x - x, m.y - y); if (d < range && d < bd && m.d > 0) { bd = d; best = m; } }
    return best;
  };
  const tg = new Map<string, { x: number; y: number } | null>();
  AHEAD.forEach(([role, cc, r, age]) => {
    const x = cc + 0.5, y = r + 0.5;
    let t: { x: number; y: number } | null = aim(x, y, age >= 5 ? 3 : 2.4);
    if (role === 'bombard' && Math.hypot(boss.x - x, boss.y - y) < 4) t = boss;
    tg.set(cc + ',' + r, t);
    const ang = t ? Math.atan2(t.y - y, t.x - x) : -Math.PI / 2;
    paintFormGraded(age, role, g, x, y, S, ang, age === 1 ? null : STONE_AMBIENT);
  });

  // attacks frozen mid-action
  for (const [role, cc, r, age] of AHEAD) {
    const t = tg.get(cc + ',' + r);
    const x = cc + 0.5, y = r + 0.5;
    if (role === 'shooter' && t) shot(g, S, age, x, y, t.x, t.y, COL.shooter);
    if (role === 'bombard' && t) {
      // a boulder high in the air with its shadow on the ground
      const f = 0.55 + (age - 1) * 0.1;
      const gx = x + (t.x - x) * f, gy = y + (t.y - y) * f, hgt = 4 * f * (1 - f) * 0.9;
      g.save(); g.setTransform(S, 0, 0, S, 0, 0);
      const sg = g.createRadialGradient(gx + 0.1, gy + 0.08, 0, gx + 0.1, gy + 0.08, 0.14);
      sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sg; g.fillRect(gx - 0.1, gy - 0.1, 0.4, 0.4);
      g.restore();
      glow(g, S, gx, gy - hgt, 0.3, COL.bombard, 0.7);
      g.save(); g.setTransform(S, 0, 0, S, 0, 0);
      const bg = g.createLinearGradient(gx - 0.1, gy - hgt - 0.1, gx + 0.1, gy - hgt + 0.1);
      bg.addColorStop(0, '#9aa6b0'); bg.addColorStop(1, '#1a1f24');
      g.beginPath(); g.arc(gx, gy - hgt, 0.09, 0, TAU); g.fillStyle = bg; g.fill();
      g.strokeStyle = rgba(COL.bombard, 0.9); g.lineWidth = 0.015; g.stroke();
      g.restore();
    }
  }
  // the catapult's earlier stone just landed
  { const ix = 2.4, iy = 8.5;
    g.save(); g.setTransform(S, 0, 0, S, 0, 0); g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba(COL.bombard, 0.5); g.lineWidth = 0.05; g.beginPath(); g.arc(ix, iy, 0.7, 0, TAU); g.stroke();
    g.restore(); glow(g, S, ix, iy, 0.75, COL.bombard, 0.5); }
  for (const [sx, sy] of snares) {
    g.save(); g.setTransform(S, 0, 0, S, 0, 0); g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba(COL.snare, 0.13); g.lineWidth = 0.025; g.beginPath(); g.arc(sx, sy, 1.25, 0, TAU); g.stroke(); g.restore();
  }
  for (const [role, cc, r, age] of AHEAD) paintBadge(g, cc + 0.5, r + 0.5, S, age, role);
  text(g, S, boss.x + 0.3, boss.y - 1.05, '120', 'crit');
  text(g, S, 9.5, 6.95, '+12', 'gold');
  text(g, S, 7.75, 8.2, '31', 'dmg');
}

// ---------------------------------------------------------------- board 2: relics on a modern street

export const RELICS: Slot[] = [
  ['shooter', 2, 3, 1],   // Sling Thrower, still on the rooftop
  ['bombard', 4, 3, 6],   // Nova Cannon, ahead of the world
  ['snare', 6, 3, 5],
  ['treasury', 9, 7, 5],
  ['marksman', 3, 6, 5],
  ['rally', 5, 6, 5],
  ['shooter', 6, 7, 5],
  ['bombard', 3, 9, 3],   // Trebuchet, never advanced
  ['snare', 5, 10, 5],
  ['plague', 6, 9, 5],
  ['storm', 2, 10, 4],    // Tesla Coil, never advanced
];

export function paintRelics(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!;
  const S = 78;
  const ageAt = new Map(RELICS.map(([, cc, r, a]) => [cc + ',' + r, a] as [string, Age]));
  modern.paintBoard(g, S, {
    towerPainter: (t, gg, xPx, yPx, SS) => {
      const age = ageAt.get(t.c + ',' + t.r) ?? 5;
      if (age === 5) return false;
      paintFormGraded(age, t.role, gg, xPx / SS, yPx / SS, SS, t.ang, MODERN_AMBIENT);
      return true;
    },
    skipAttack: (t) => (t.c === 2 && t.r === 3) || (t.c === 4 && t.r === 3),
    afterTowers: (gg, towers, _enemies, bp) => {
      gg.setTransform(1, 0, 0, 1, 0, 0);
      for (const t of towers) {
        if (t.c === 2 && t.r === 3 && t.tgt) shot(gg, S, 1, t.x, t.y, t.tgt.x, t.tgt.y, COL.shooter);
        if (t.c === 4 && t.r === 3 && t.tgt) {
          // the Nova Cannon's thick beam, detonating over the tank
          const x0 = t.x + Math.cos(t.ang) * 0.5, y0 = t.y + Math.sin(t.ang) * 0.5;
          const d = Math.hypot(bp.x - x0, bp.y - y0);
          gg.save(); gg.setTransform(S, 0, 0, S, 0, 0); gg.globalCompositeOperation = 'lighter';
          gg.translate(x0, y0); gg.rotate(Math.atan2(bp.y - y0, bp.x - x0));
          const gr = gg.createLinearGradient(0, -0.12, 0, 0.12);
          gr.addColorStop(0, rgba(COL.bombard, 0)); gr.addColorStop(0.3, rgba(COL.bombard, 0.45)); gr.addColorStop(0.5, 'rgba(230,240,255,0.8)'); gr.addColorStop(0.7, rgba(COL.bombard, 0.45)); gr.addColorStop(1, rgba(COL.bombard, 0));
          gg.fillStyle = gr; gg.fillRect(0, -0.12, d, 0.24);
          gg.restore();
          glow(gg, S, bp.x, bp.y, 0.9, COL.bombard, 0.5);
        }
      }
      for (const t of towers) paintBadge(gg, t.x, t.y, S, ageAt.get(t.c + ',' + t.r) ?? 5, t.role);
    },
  });
}

// ---------------------------------------------------------------- family strips

const SHOOTER_NAMES = ['Sling Thrower', 'Archer Tower', 'Repeating Crossbow', 'Gatling Gun', 'Machine-Gun Nest', 'Pulse Laser'];
const BOMBARD_NAMES = ['Rock Thrower', 'Catapult', 'Trebuchet', 'Field Cannon', 'Howitzer', 'Nova Cannon'];

export function paintLine(c: HTMLCanvasElement, role: Role) {
  const g = c.getContext('2d')!;
  const W = c.width, H = c.height;
  const S = 132;
  const names = role === 'shooter' ? SHOOTER_NAMES : BOMBARD_NAMES;
  // neutral ground: dark slate paving with grain, lit softly from the upper left
  g.fillStyle = '#0b0f19'; g.fillRect(0, 0, W, H);
  const rnd = mulberry32(7);
  const step = 40;
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    const b = 0.8 + rnd() * 0.4;
    const gr = g.createLinearGradient(x, y, x + step * 0.5, y + step);
    gr.addColorStop(0, mix('#1c2334', '#000000', 1 - b * 0.85)); gr.addColorStop(1, mix('#121826', '#000000', 1 - b));
    g.fillStyle = gr; g.fillRect(x + 1, y + 1, step - 2, step - 2);
  }
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) { const n = (rnd() - 0.5) * 14; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 1.1; }
  g.putImageData(img, 0, 0);
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(0,0,8,0.35)'); vg.addColorStop(0.5, 'rgba(0,0,8,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.5)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  const slot = W / 6;
  const cy = 0.47 * H;
  for (let i = 0; i < 6; i++) {
    const cx = slot * (i + 0.5);
    const age = (i + 1) as Age;
    // the same neutral ring + pool for every form
    modern.paintTowerGround(role, g, cx, cy, S);
    paintForm(age, role, g, cx / S, cy / S, S, -Math.PI / 4, false);
    paintBadge(g, cx / S, cy / S, S, age, role);
    g.save();
    g.font = `600 15px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#c8d2ec';
    g.fillText(names[i], cx, H - 22);
    g.font = `500 11px ${FONT}`; g.fillStyle = rgba('#8a96b8', 1);
    g.fillText(`${AGE_NAME[i + 1].toUpperCase()} AGE`, cx, H - 8);
    g.restore();
    if (i < 5) {
      // arrow to the next form
      const ax = slot * (i + 1);
      g.save(); g.translate(ax, cy);
      g.fillStyle = rgba(COL[role], 0.75); g.shadowColor = COL[role]; g.shadowBlur = 8;
      g.beginPath(); g.moveTo(-10, -9); g.lineTo(4, 0); g.lineTo(-10, 9); g.lineTo(-6, 0); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(0, -9); g.lineTo(14, 0); g.lineTo(0, 9); g.lineTo(4, 0); g.closePath(); g.fill();
      g.restore();
    }
  }
}
