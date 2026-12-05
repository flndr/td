// Concept page: the Stone Age in the standard "ages" layout (AGES.md). Composes the board scene
// and the portraits from the reusable painters in stone.ts. Canvases with data-out are saved by
// the export script; names starting with "_" are review previews only.
import type { Path, PathPoint } from '../../src/types';
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import { mulberry32, TAU, rgba, mix } from '../../src/sprites';
import {
  paintBoard, paintLights, paintCaveRoof, paintPatchDecor, paintTower, paintTowerFloor, paintBoss, paintEmber, paintGround,
  STONE_ROLES, ROLE_COLOR, EMBER_R, type StoneRole, type EmberKind, type View,
} from './stone';

type G = CanvasRenderingContext2D;
const FONT = "'Chakra Petch', system-ui, sans-serif";
const TIME = 3.7;

// Standard layout; the four roles not unlocked yet get a second copy of an unlocked role.
const LAYOUT: [StoneRole, number, number][] = [
  ['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9], ['snare', 6, 3], ['snare', 5, 10],
  ['treasury', 9, 7],
  ['shooter', 3, 6],   // marksman slot
  ['bombard', 5, 6],   // rally slot
  ['snare', 6, 9],     // plague slot
  ['treasury', 2, 10], // storm slot
];

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function text(g: G, S: number, x: number, y: number, s: string, kind: 'dmg' | 'gold' | 'crit') {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const size = (kind === 'crit' ? 17 : kind === 'dmg' ? 11 : 13) * 2 * (S / 78);
  g.font = `700 ${Math.round(size)}px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = size * 0.24; g.strokeStyle = 'rgba(5,6,14,0.9)';
  g.strokeText(s, x * S, y * S);
  const fill = kind === 'gold' ? '#FFD23F' : kind === 'crit' ? '#FFF3C4' : '#FFE6CC';
  if (kind !== 'dmg') { g.shadowColor = kind === 'crit' ? '#FFB020' : fill; g.shadowBlur = size * 0.5; }
  g.fillStyle = fill;
  g.fillText(s, x * S, y * S);
  g.restore();
}

function streak(g: G, v: View, x0: number, y0: number, x1: number, y1: number, col: string, w: number) {
  g.save();
  g.setTransform(v.S, 0, 0, v.S, v.ox, v.oy);
  g.globalCompositeOperation = 'lighter';
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.7, rgba(col, 0.6)); gr.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.restore();
}
function glow(g: G, v: View, x: number, y: number, r: number, col: string, a: number) {
  g.save();
  g.setTransform(v.S, 0, 0, v.S, v.ox, v.oy);
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); gr.addColorStop(0.25, rgba(mix(col, '#ffffff', 0.4), 0.8 * a));
  gr.addColorStop(0.55, rgba(col, 0.3 * a)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

interface Mob { kind: EmberKind; x: number; y: number; hx: number; hy: number; d: number; slowed: boolean }

function boardScene(): HTMLCanvasElement {
  const S = 78;
  const c = canvas(COLS * S, ROWS * S);
  const g = c.getContext('2d')!;
  const v: View = { S, ox: 0, oy: 0 };
  const path = buildPath() as unknown as Path;
  paintBoard(g, v, path, LAYOUT.map(([, cc, r]) => [cc, r]));
  paintLights(g, v, path, TIME);
  for (const [role, cc, r] of LAYOUT) paintTowerFloor(g, role, v, cc + 0.5, r + 0.5);
  const snapshot = canvas(c.width, c.height);
  snapshot.getContext('2d')!.drawImage(c, 0, 0);

  // swarm
  const rnd = mulberry32(2024);
  const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
  const bossD = path.len * 0.42;
  const mobs: Mob[] = [];
  const MIX: EmberKind[] = ['mite', 'mite', 'mite', 'mite', 'mite', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'runner', 'runner', 'brute'];
  const snares = LAYOUT.filter(([r]) => r === 'snare').map(([, cc, r]) => [cc + 0.5, r + 0.5]);
  for (let i = 0; i < 124; i++) {
    let d = 0.4 + (i / 124) * path.len * 0.93 + rnd() * 0.15;
    if (Math.abs(d - bossD) < 0.95) d += 1.9;
    if (d > path.len - 0.5) continue;
    const kind = MIX[Math.floor(rnd() * MIX.length)];
    const lane = Math.max(0, 0.38 - EMBER_R[kind]);
    path.at(d, (rnd() * 2 - 1) * lane, pt);
    const slowed = snares.some(([sx, sy]) => Math.hypot(pt.x - sx, pt.y - sy) < 1.4);
    mobs.push({ kind, x: pt.x, y: pt.y, hx: pt.hx, hy: pt.hy, d, slowed });
  }
  // dense clump spilling out of the cave
  for (let i = 0; i < 10; i++) {
    path.at(rnd() * 0.9, (rnd() * 2 - 1) * 0.3, pt);
    mobs.push({ kind: rnd() < 0.5 ? 'swarmling' : 'mite', x: pt.x, y: pt.y, hx: pt.hx, hy: pt.hy, d: 0, slowed: false });
  }
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const m of mobs) { g.globalAlpha = m.kind === 'brute' ? 0.5 : 0.36; paintEmber(g, v, m.x, m.y, m.kind, m.hx, m.hy, 'halo'); }
  g.restore();
  for (const m of mobs) paintEmber(g, v, m.x, m.y, m.kind, m.hx, m.hy, 'body');
  paintCaveRoof(g, v, snapshot);
  // slowed enemies get a pale tar sheen
  for (const m of mobs) {
    if (!m.slowed) continue;
    g.save();
    g.setTransform(S, 0, 0, S, 0, 0);
    g.globalAlpha = 0.28;
    g.fillStyle = '#9fd8ff';
    g.beginPath(); g.arc(m.x, m.y, EMBER_R[m.kind] * 0.9, 0, TAU); g.fill();
    g.restore();
  }
  // boss
  path.at(bossD, 0, pt);
  paintBoss(g, v, pt.x, pt.y, { angle: Math.atan2(pt.hy, pt.hx), hp: 0.62, time: TIME, scale: 1 });
  const boss = { x: pt.x, y: pt.y };

  // towers, each aimed at a nearby enemy
  const aim = (x: number, y: number) => {
    let best: Mob | null = null, bd = 1e9;
    for (const m of mobs) { const d = Math.hypot(m.x - x, m.y - y); if (d < 2.4 && d < bd && m.d > 0) { bd = d; best = m; } }
    return best;
  };
  const targets = new Map<string, Mob | null>();
  LAYOUT.forEach(([role, cc, r], i) => {
    const x = cc + 0.5, y = r + 0.5;
    const t = aim(x, y);
    targets.set(cc + ',' + r, t);
    const ang = t ? Math.atan2(t.y - y, t.x - x) : -Math.PI / 2;
    paintTower(g, role, v, x, y, { angle: ang, time: TIME + i * 0.37, ring: false });
  });

  // attacks frozen mid-action
  // sling stones in flight from three slingers
  for (const [role, cc, r] of LAYOUT) {
    if (role !== 'shooter') continue;
    const t = targets.get(cc + ',' + r);
    if (!t) continue;
    const x = cc + 0.5, y = r + 0.5;
    const f = 0.55 + rnd() * 0.3;
    const sx = x + (t.x - x) * f, sy = y + (t.y - y) * f;
    streak(g, v, x + (t.x - x) * (f - 0.3), y + (t.y - y) * (f - 0.3), sx, sy, ROLE_COLOR.shooter, 0.05);
    glow(g, v, sx, sy, 0.12, ROLE_COLOR.shooter, 1);
    glow(g, v, t.x, t.y, 0.2, ROLE_COLOR.shooter, 0.55);
  }
  // a boulder high in the air (with its shadow on the ground) and one just landed
  {
    const [x0, y0] = [4.5, 3.5];
    const [x1, y1] = [boss.x + 0.2, boss.y - 0.1];
    const f = 0.55;
    const gx = x0 + (x1 - x0) * f, gy = y0 + (y1 - y0) * f;
    const hgt = 4 * f * (1 - f) * 0.9;
    g.save(); g.setTransform(S, 0, 0, S, 0, 0);
    const sg = g.createRadialGradient(gx + 0.1, gy + 0.08, 0, gx + 0.1, gy + 0.08, 0.14);
    sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sg; g.fillRect(gx - 0.1, gy - 0.1, 0.4, 0.4);
    g.restore();
    glow(g, v, gx, gy - hgt, 0.32, ROLE_COLOR.bombard, 0.7);
    g.save(); g.setTransform(S, 0, 0, S, 0, 0);
    const bg = g.createLinearGradient(gx - 0.1, gy - hgt - 0.1, gx + 0.1, gy - hgt + 0.1);
    bg.addColorStop(0, '#9aa6b0'); bg.addColorStop(1, '#1a1f24');
    g.beginPath(); g.arc(gx, gy - hgt, 0.1, 0, TAU); g.fillStyle = bg; g.fill();
    g.strokeStyle = rgba(ROLE_COLOR.bombard, 0.9); g.lineWidth = 0.015; g.stroke();
    g.restore();
    // impact on the trail near (3,9)'s target: blue dust ring and debris
    const ix = 2.4, iy = 8.5;
    g.save(); g.setTransform(S, 0, 0, S, 0, 0); g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba(ROLE_COLOR.bombard, 0.5); g.lineWidth = 0.05;
    g.beginPath(); g.arc(ix, iy, 0.7, 0, TAU); g.stroke();
    g.strokeStyle = rgba('#ffffff', 0.5); g.lineWidth = 0.015; g.stroke();
    g.restore();
    glow(g, v, ix, iy, 0.75, ROLE_COLOR.bombard, 0.55);
    for (let k = 0; k < 10; k++) {
      const a = rnd() * TAU, d = 0.25 + rnd() * 0.5;
      streak(g, v, ix + Math.cos(a) * d * 0.6, iy + Math.sin(a) * d * 0.6, ix + Math.cos(a) * d, iy + Math.sin(a) * d, '#9fb8ff', 0.025);
    }
    g.save(); g.setTransform(S, 0, 0, S, 0, 0);
    g.beginPath(); g.arc(ix, iy, 0.09, 0, TAU); g.fillStyle = '#4a545c'; g.fill();
    g.restore();
  }
  // tar pit pulse rings (the snare's slow aura)
  for (const [sx, sy] of snares) {
    g.save(); g.setTransform(S, 0, 0, S, 0, 0); g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba(ROLE_COLOR.snare, 0.13); g.lineWidth = 0.025;
    g.beginPath(); g.arc(sx, sy, 1.25, 0, TAU); g.stroke();
    g.restore();
  }
  // a few kill sparks and numbers
  text(g, S, 6.1, 7.9, '14', 'dmg');
  text(g, S, 2.5, 8.05, '38', 'dmg');
  text(g, S, boss.x + 0.3, boss.y - 1.05, '120', 'crit');
  text(g, S, 9.5, 6.95, '+12', 'gold');
  text(g, S, 2.5, 9.95, '+9', 'gold');
  return c;
}

function straightPath(y: number, x0: number, x1: number): Path {
  const n = Math.ceil((x1 - x0) / 0.05) + 1;
  const px = new Float32Array(n), py = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
  for (let i = 0; i < n; i++) { px[i] = x0 + i * 0.05; py[i] = y + Math.sin(i * 0.05 * 1.3) * 0.08; tx[i] = 1; ty[i] = 0; }
  return { len: (n - 1) * 0.05, n, px, py, tx, ty, blocked: new Uint8Array(COLS * ROWS), pts: [], at: () => ({ x: 0, y: 0, hx: 1, hy: 0 }) } as unknown as Path;
}

function portrait(role: StoneRole): HTMLCanvasElement {
  const S = 160;
  const c = canvas(320, 320);
  const g = c.getContext('2d')!;
  const cx = 4.5, cy = 6.5;
  const v: View = { S, ox: 160 - cx * S, oy: 160 - cy * S };
  paintGround(g, v, cx - 1, cy - 1, 2, 2, { clearings: [[4, 6]], trees: [[cx + 1.6, cy - 1.7, 0.9]], seed: 77 + STONE_ROLES.indexOf(role) });
  paintPatchDecor(g, v, cx, cy, 5 + STONE_ROLES.indexOf(role));
  paintTower(g, role, v, cx, cy, { angle: -Math.PI / 4, time: 0.9 });
  vignette(g, 320, 320);
  return c;
}

function bossPortrait(): HTMLCanvasElement {
  const S = 120;
  const c = canvas(320, 320);
  const g = c.getContext('2d')!;
  const w = 320 / S;
  const cx = 2, cy = 2;
  const v: View = { S, ox: 160 - cx * S, oy: 160 - cy * S };
  const p = straightPath(cy, cx - 3, cx + 3);
  paintGround(g, v, cx - w / 2, cy - w / 2, w, w, { path: p, clearings: [[1, 0], [2, 0], [1, 3], [2, 3]], trees: [], seed: 91 });
  // a few embers running ahead and behind
  const mobs: [EmberKind, number, number][] = [['mite', cx + 1.15, cy - 0.2], ['swarmling', cx + 1.25, cy + 0.15], ['mite', cx - 1.2, cy + 0.12], ['swarmling', cx - 1.05, cy - 0.22], ['runner', cx + 1.0, cy + 0.32]];
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.4;
  for (const [k, x, y] of mobs) paintEmber(g, v, x, y, k, 1, 0, 'halo');
  g.restore();
  for (const [k, x, y] of mobs) paintEmber(g, v, x, y, k, 1, 0, 'body');
  paintBoss(g, v, cx - 0.05, cy, { angle: 0, hp: 0.62 });
  vignette(g, 320, 320);
  return c;
}

function vignette(g: G, w: number, h: number) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,2,6,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
}

const outputs: string[] = [];
function show(c: HTMLCanvasElement, name: string, cssW: number) {
  const f = document.createElement('figure');
  c.dataset.out = name;
  c.style.width = cssW + 'px';
  const cap = document.createElement('figcaption');
  cap.textContent = name;
  f.append(c, cap);
  document.getElementById('out')!.appendChild(f);
  outputs.push(name);
}
function scaled(src: HTMLCanvasElement, w: number): HTMLCanvasElement {
  const h = Math.round(src.height * (w / src.width));
  const c = canvas(w, h);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  return c;
}

async function main() {
  try { await document.fonts.load(`700 20px 'Chakra Petch'`); await document.fonts.ready; } catch { /* fallback font */ }
  const board = boardScene();
  show(board, 'board.png', 390);
  for (const role of STONE_ROLES) show(portrait(role), `tower-${role}.png`, 160);
  show(bossPortrait(), 'boss.png', 160);
  show(scaled(board, 390), '_board-390.png', 390);
  // in-game size check: each tower at 39 px
  const tiny = canvas(4 * 78 + 5 * 6, 90);
  const tg = tiny.getContext('2d')!;
  tg.fillStyle = '#000'; tg.fillRect(0, 0, tiny.width, tiny.height);
  STONE_ROLES.forEach((r, i) => tg.drawImage(portrait(r), 6 + i * 84, 6, 78, 78)); // 2 tiles at 39 px per tile
  show(tiny, '_towers-39.png', tiny.width);
  (window as unknown as { __outputs: string[] }).__outputs = outputs;
}
main();
