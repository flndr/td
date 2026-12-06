// DEV ONLY: generates stand-in art in the exact manifest layout (src/art/manifest.ts) for every age, so the
// sprite renderer can be developed and measured before the art team's atlases exist. Simple shaded shapes:
// a board per age, one atlas per tower form (base, 16 turret facings with muzzles or idle frames, half-size
// shadows), a unit sheet (7 kinds x 8 facings x 4 walk frames, champion 16 facings) and a boss sheet.
// Images are drawn on canvases and handed to the renderer as blob: URLs, so they go through the same
// fetch + decode path as real files.
import type { AgeArt, AgeId, BossSheet, Family, Frame, Manifest, Offset, ShadowSet, TowerForm, UnitKind, UnitKindId } from '../../art/manifest';
import type { Path } from '../../types';
import { buildFallbackBoard } from '../fallback';
import { AGES, FIRST_AGE, FAMILY_LIST, ROLE } from '../vtypes';

const TAU = Math.PI * 2;
const f = (x: number, y: number, w: number, h: number, ax: number, ay: number): Frame => [x, y, w, h, ax, ay];

/** Material colours per age: [dark, mid, light] of the tower bodies. */
const MAT: [string, string, string][] = [
  ['#5A4632', '#8A6E4E', '#B89C74'], ['#6E4A22', '#A8713A', '#D9A65E'], ['#55585E', '#8C9098', '#C4C8CE'],
  ['#5C2E22', '#9A4A34', '#C9775C'], ['#3E4636', '#6E7A5C', '#A5B08E'], ['#8C96A6', '#D8DEE8', '#FFFFFF'],
];
const AGE_NAMES = ['Stone Age', 'Bronze Age', 'Medieval Age', 'Industrial Age', 'Modern Age', 'Future Age'];
const BOSS_NAMES = ['Mammoth', 'War Elephant', 'Siege Tower', 'Ironclad Locomotive', 'Tank', 'Harvester'];
const TURRET: Record<Family, 'aim' | 'spin' | 'idle'> = {
  shooter: 'aim', bombard: 'aim', marksman: 'aim', plague: 'aim', storm: 'idle', snare: 'idle', treasury: 'idle', rally: 'spin',
};

function cv(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function toUrl(c: HTMLCanvasElement): Promise<{ url: string; bytes: number }> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res({ url: URL.createObjectURL(b), bytes: b.size }) : rej(new Error('toBlob'))), 'image/png'));
}

function shadowEllipse(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
  gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy);
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rx, 0, TAU); g.fill(); g.restore();
}

// ---------- towers ----------

const BW = 80, BH = 84, BAX = 40, BAY = 54;  // base cell, anchor
const TW = 64, TH = 64, TAX = 32, TAY = 46;  // turret cell, anchor
const SW = 40, SH = 32, SAX = 14, SAY = 12;  // shadow cell (half size), anchor

function drawBase(g: CanvasRenderingContext2D, fam: Family, age: number, ox: number, oy: number): void {
  const [d, m, l] = MAT[age];
  const col = ROLE[fam];
  g.save(); g.translate(ox, oy);
  // octagonal pad
  const pad = (r: number, ry: number, fill: string) => {
    g.fillStyle = fill; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; const x = Math.cos(a) * r, y = Math.sin(a) * ry; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.fill();
  };
  pad(31, 23, d);
  g.translate(0, -4); pad(30, 22, m); pad(26, 18, l); g.translate(0, 4);
  // role band
  g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.ellipse(0, -4, 22, 15, 0, 0, TAU); g.stroke();
  // body per family
  const body = (w: number, h: number, top: string, side: string, round = 6) => {
    g.fillStyle = side; rr(g, -w / 2, -h - 6, w, h, round); g.fill();
    g.fillStyle = top; g.beginPath(); g.ellipse(0, -h - 6, w / 2, w / 3, 0, 0, TAU); g.fill();
  };
  switch (fam) {
    case 'shooter': body(30, 14, l, d); break;
    case 'bombard': body(38, 12, l, d); break;
    case 'marksman': body(22, 30, l, d, 4); break;
    case 'plague': body(30, 18, '#9BD62A', d); break;
    case 'storm': body(22, 26, '#C9A0FF', d, 8); g.fillStyle = '#B88A3A'; g.fillRect(-12, -40, 6, 14); g.fillRect(6, -40, 6, 14); break;
    case 'snare': body(34, 10, '#8EDCF5', d); break;
    case 'treasury': body(40, 26, '#F2B705', d, 3); g.fillStyle = shadeHex(d, -0.3); g.fillRect(-6, -18, 12, 12); break;
    case 'rally': body(14, 34, l, d, 3); break;
  }
  g.restore();
}

function drawTurret(g: CanvasRenderingContext2D, fam: Family, age: number, facing: number, ox: number, oy: number, spin: boolean): void {
  const [d, m, l] = MAT[age];
  const a = (facing * TAU) / 16;
  const c = Math.cos(a), s = Math.sin(a);
  g.save(); g.translate(ox, oy);
  const h = fam === 'marksman' ? 30 : 20;
  if (spin) {
    // dish on a mast
    g.fillStyle = d; g.fillRect(-2, -h - 14, 4, 14);
    g.save(); g.translate(0, -h - 16); g.scale(Math.abs(c) * 0.8 + 0.2, 1);
    g.fillStyle = l; g.beginPath(); g.ellipse(0, 0, 14, 9, 0, 0, TAU); g.fill();
    g.strokeStyle = d; g.lineWidth = 2; g.stroke(); g.restore();
    g.restore(); return;
  }
  const L = fam === 'marksman' ? 30 : fam === 'bombard' ? 22 : 20;
  const W = fam === 'bombard' ? 9 : fam === 'marksman' ? 4 : 6;
  // barrel from the head along the facing (y squashed for the camera tilt)
  const bx = c * L, by = s * L * 0.8 - h - 2;
  g.lineCap = 'round';
  g.strokeStyle = '#1E2024'; g.lineWidth = W + 3; g.beginPath(); g.moveTo(0, -h - 2); g.lineTo(bx, by); g.stroke();
  g.strokeStyle = age >= 5 ? '#DDE6F0' : '#4A4E56'; g.lineWidth = W; g.beginPath(); g.moveTo(0, -h - 2); g.lineTo(bx, by); g.stroke();
  // head
  g.fillStyle = d; g.beginPath(); g.ellipse(0, -h + 2, 13, 10, 0, 0, TAU); g.fill();
  g.fillStyle = m; g.beginPath(); g.ellipse(0, -h - 1, 12, 9, 0, 0, TAU); g.fill();
  g.fillStyle = l; g.beginPath(); g.ellipse(-3 + c * 2, -h - 3 + s * 1.5, 5, 3.5, 0, 0, TAU); g.fill();
  g.fillStyle = ROLE[fam]; g.beginPath(); g.arc(c * 6, -h - 1 + s * 4, 2.5, 0, TAU); g.fill();
  // if the barrel points away (north), redraw it over the head would be wrong: north barrels are behind
  if (s < -0.2) { /* already drawn first: the head covers the root */ }
  g.restore();
}

function drawIdle(g: CanvasRenderingContext2D, fam: Family, frame: number, ox: number, oy: number): void {
  g.save(); g.translate(ox, oy);
  const ph = frame / 4 * TAU;
  if (fam === 'storm') {
    g.strokeStyle = '#E9D8FF'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-9, -40); g.lineTo(-3 + Math.sin(ph) * 3, -46); g.lineTo(2, -41); g.lineTo(9, -40); g.stroke();
  } else if (fam === 'snare') {
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(0, -16, 10 + frame * 2, 6 + frame, 0, 0, TAU); g.stroke();
  } else if (fam === 'treasury') {
    g.fillStyle = '#FFE066'; g.beginPath(); g.arc(14, -36 - Math.abs(Math.sin(ph)) * 6, 3.5, 0, TAU); g.fill();
    g.strokeStyle = '#7A4A00'; g.lineWidth = 1; g.stroke();
  }
  g.restore();
}

async function towerForm(fam: Family, age: number): Promise<TowerForm> {
  const mode = TURRET[fam];
  const nTurret = mode === 'idle' ? 0 : 16;
  const nIdle = mode === 'idle' ? 4 : 0;
  const w = BW + Math.max(nTurret, nIdle) * TW;
  const h = Math.max(BH, TH) + SH + 4;
  const [c, g] = cv(w, h);
  drawBase(g, fam, age, BAX, BAY);
  const frames: Frame[] = [];
  const muzzles: Offset[][] = [];
  const hgt = fam === 'marksman' ? 30 : 20;
  const L = fam === 'marksman' ? 30 : fam === 'bombard' ? 22 : 20;
  for (let i = 0; i < nTurret; i++) {
    const x = BW + i * TW;
    drawTurret(g, fam, age, i, x + TAX, TAY, mode === 'spin');
    frames.push(f(x, 0, TW, TH, TAX, TAY));
    const a = (i * TAU) / 16;
    muzzles.push([[Math.cos(a) * L, Math.sin(a) * L * 0.8 - hgt - 2]]);
  }
  const idle: Frame[] = [];
  for (let i = 0; i < nIdle; i++) {
    const x = BW + i * TW;
    drawIdle(g, fam, i, x + TAX, TAY);
    idle.push(f(x, 0, TW, TH, TAX, TAY));
  }
  // shadows at half size: one per facing for turrets, else one
  const shadowFrames: Frame[] = [];
  const ns = nTurret || 1;
  const sy = Math.max(BH, TH) + 2;
  for (let i = 0; i < ns; i++) {
    const x = i * SW;
    shadowEllipse(g, x + SAX + 4, sy + SAY + 2, 16, 10);
    if (nTurret && mode === 'aim') {
      const a = (i * TAU) / 16;
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + SAX + 6, sy + SAY + 4); g.lineTo(x + SAX + 6 + Math.cos(a) * L * 0.5, sy + SAY + 4 + Math.sin(a) * L * 0.4); g.stroke();
    }
    shadowFrames.push(f(x, sy, SW, SH, SAX, SAY));
  }
  const { url, bytes } = await toUrl(c);
  const shadow: ShadowSet = { scale: 2, frames: shadowFrames };
  const form: TowerForm = {
    id: `${fam}-${AGES[age]}`, name: `${fam} (${AGES[age]})`, family: fam, age: AGES[age],
    image: url, bytes, base: f(0, 0, BW, BH, BAX, BAY), shadow, top: fam === 'marksman' ? 64 : fam === 'rally' ? 66 : 50,
  };
  if (nTurret) form.turret = { frames, muzzles, spin: mode === 'spin' };
  if (nIdle) { form.idle = { frames: idle, fps: 6 }; if (fam === 'storm') form.muzzles = [[-9, -42], [9, -42]]; }
  return form;
}

// ---------- units ----------

interface KindSpec { kind: UnitKindId; cw: number; ch: number; facings: number; frames: number; r: number; h: number; vehicle: boolean }

function kinds(age: number): KindSpec[] {
  const veh = age >= 3;
  return [
    { kind: 'mite', cw: 28, ch: 36, facings: 8, frames: 4, r: 6, h: 16, vehicle: false },
    { kind: 'runner', cw: 32, ch: 36, facings: 8, frames: veh ? 2 : 4, r: 6, h: 14, vehicle: veh },
    { kind: 'swarmling', cw: 24, ch: 30, facings: 8, frames: 4, r: 4.5, h: 11, vehicle: false },
    { kind: 'brute', cw: 40, ch: 48, facings: 8, frames: 4, r: 11, h: 24, vehicle: false },
    { kind: 'shield', cw: 34, ch: 42, facings: 8, frames: 4, r: 8, h: 19, vehicle: false },
    { kind: 'splitter', cw: 44, ch: 44, facings: 8, frames: veh ? 2 : 4, r: 10, h: 18, vehicle: veh },
    { kind: 'healer', cw: 30, ch: 40, facings: 8, frames: 4, r: 7, h: 18, vehicle: false },
    { kind: 'champion', cw: 64, ch: 64, facings: 16, frames: 1, r: 17, h: 28, vehicle: veh },
  ];
}

function drawUnit(g: CanvasRenderingContext2D, k: KindSpec, age: number, facing: number, frame: number, ax: number, ay: number, boss = false): void {
  const a = (facing * TAU) / k.facings;
  const c = Math.cos(a), s = Math.sin(a);
  g.save(); g.translate(ax, ay);
  const red = '#D9372A', dark = '#7A1712', light = '#FF8A70';
  if (k.vehicle || boss) {
    // a box turned along the heading
    const L = k.r * 1.5, W = k.r * 0.95, H = k.h * 0.6;
    const corner = (u: number, v: number, z: number): [number, number] => [c * u - s * v, (s * u + c * v) * 0.8 - z];
    const quad = (pts: [number, number][], fill: string) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    quad([corner(-L, -W, 0), corner(L, -W, 0), corner(L, W, 0), corner(-L, W, 0)], '#2A1010');
    quad([corner(-L, -W, H), corner(L, -W, H), corner(L, W, H), corner(-L, W, H)], red);
    quad([corner(-L, W, 0), corner(L, W, 0), corner(L, W, H), corner(-L, W, H)], dark);
    quad([corner(L * 0.3, -W * 0.7, H + 1), corner(L * 0.9, -W * 0.7, H + 1), corner(L * 0.9, W * 0.7, H + 1), corner(L * 0.3, W * 0.7, H + 1)], light);
    if (boss) { g.strokeStyle = '#3A0E0A'; g.lineWidth = 5; g.beginPath(); const [x0, y0] = corner(0, 0, H + 6); const [x1, y1] = corner(L * 1.6, 0, H + 6); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    g.restore(); return;
  }
  // a walker: legs, body, head, a weapon pointing along the heading
  const step = Math.sin((frame / Math.max(1, k.frames)) * TAU) * k.r * 0.35;
  g.fillStyle = '#3A0E0A';
  g.fillRect(-k.r * 0.45 + s * step * 0.3, -k.h * 0.35 + c * step * 0.2, k.r * 0.35, k.h * 0.35);
  g.fillRect(k.r * 0.1 - s * step * 0.3, -k.h * 0.35 - c * step * 0.2, k.r * 0.35, k.h * 0.35);
  g.fillStyle = dark; rr(g, -k.r * 0.7, -k.h * 0.85, k.r * 1.4, k.h * 0.55, k.r * 0.4); g.fill();
  g.fillStyle = red; rr(g, -k.r * 0.62, -k.h * 0.85, k.r * 1.24, k.h * 0.45, k.r * 0.35); g.fill();
  g.fillStyle = age >= 5 ? '#F0F0F0' : age >= 3 ? '#4A4E40' : '#8A5A34';
  g.beginPath(); g.arc(c * k.r * 0.1, -k.h * 0.92, k.r * 0.5, 0, TAU); g.fill();
  g.strokeStyle = '#1A1A1A'; g.lineWidth = Math.max(1.5, k.r * 0.22); g.lineCap = 'round';
  g.beginPath(); g.moveTo(c * k.r * 0.3, -k.h * 0.6 + s * k.r * 0.3); g.lineTo(c * k.r * 1.3, -k.h * 0.6 + s * k.r * 1.0); g.stroke();
  if (k.kind === 'shield') { g.fillStyle = '#2C3440'; g.fillRect(c * k.r * 0.6 - 3, -k.h * 0.8, 6, k.h * 0.6); }
  if (k.kind === 'healer') { g.fillStyle = '#FFFFFF'; g.fillRect(-2, -k.h * 0.8, 4, 9); g.fillRect(-4.5, -k.h * 0.8 + 2.5, 9, 4); }
  g.restore();
}

async function unitSheet(age: number): Promise<AgeArt['units']> {
  const ks = kinds(age);
  const width = Math.max(...ks.map((k) => k.cw * k.facings * k.frames));
  let y = 0;
  const rows: number[] = [];
  for (const k of ks) { rows.push(y); y += k.ch; }
  const shadowY = y;
  const SHH = 16;
  const height = shadowY + ks.length * SHH;
  const [c, g] = cv(width, height);
  const out = {} as Record<UnitKindId, UnitKind>;
  ks.forEach((k, ri) => {
    const sprites: Frame[] = [];
    const ax = k.cw / 2, ay = k.ch - 6;
    for (let fc = 0; fc < k.facings; fc++) {
      for (let fr = 0; fr < k.frames; fr++) {
        const x = (fc * k.frames + fr) * k.cw;
        drawUnit(g, k, age, fc, fr, x + ax, rows[ri] + ay);
        sprites.push(f(x, rows[ri], k.cw, k.ch, ax, ay));
      }
    }
    const shadows: Frame[] = [];
    const sw = Math.ceil(k.cw / 2) + 4;
    for (let fc = 0; fc < k.facings; fc++) {
      const x = fc * sw, sy = shadowY + ri * SHH;
      const a = (fc * TAU) / k.facings;
      const rx = k.vehicle ? k.r * 0.75 + Math.abs(Math.cos(a)) * k.r * 0.3 : k.r * 0.6;
      shadowEllipse(g, x + sw / 2 + 2, sy + SHH / 2 + 1, rx, rx * 0.6);
      shadows.push(f(x, sy, sw, SHH, sw / 2, SHH / 2));
    }
    out[k.kind] = {
      kind: k.kind, name: `${k.kind} (${AGES[age]})`, facings: k.facings, frames: k.frames, stride: k.vehicle ? 0.4 : 0.5,
      sprites, shadow: { scale: 2, frames: shadows }, top: k.h + 2, radius: k.r,
    };
  });
  const { url, bytes } = await toUrl(c);
  return { image: url, bytes, kinds: out };
}

async function bossSheet(age: number): Promise<BossSheet> {
  const k: KindSpec = { kind: 'champion', cw: 128, ch: 112, facings: 16, frames: 1, r: 34, h: 44, vehicle: true };
  const [c, g] = cv(k.cw * 16, k.ch + 40);
  const sprites: Frame[] = [], shadows: Frame[] = [];
  for (let fc = 0; fc < 16; fc++) {
    drawUnit(g, k, age, fc, 0, fc * k.cw + 64, 80, true);
    sprites.push(f(fc * k.cw, 0, k.cw, k.ch, 64, 80));
    shadowEllipse(g, fc * 64 + 34, k.ch + 20, 26, 15);
    shadows.push(f(fc * 64, k.ch, 64, 40, 32, 18));
  }
  const { url, bytes } = await toUrl(c);
  return {
    kind: 'boss', name: BOSS_NAMES[age], facings: 16, frames: 1, stride: 1, sprites, shadow: { scale: 2, frames: shadows },
    top: 76, radius: 34, image: url, bytes,
  };
}

async function board(path: Path, age: number): Promise<AgeArt['board']> {
  const c = buildFallbackBoard(null, path, 780, 1170, 78, age);
  const g = c.getContext('2d')!;
  // scenery off the buildable grid: trees and rocks in the margins and along the edges
  let s = 99 + age;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 26; i++) {
    const top = r() < 0.5;
    const x = r() * 780, y = top ? r() * 36 : 1134 + r() * 36;
    if (!top && Math.abs(x - (path.px[path.n - 1] * 78)) < 110) continue;
    shadowEllipse(g, x + 8, y + 6, 20, 12);
    g.fillStyle = age >= 5 ? '#9FE8D8' : '#3E6A2A'; g.beginPath(); g.arc(x, y - 6, 16, 0, TAU); g.fill();
    g.fillStyle = age >= 5 ? '#D8FFF4' : '#5E8E3A'; g.beginPath(); g.arc(x - 4, y - 10, 9, 0, TAU); g.fill();
  }
  g.font = '700 18px system-ui'; g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText('STAND-IN ' + AGE_NAMES[age].toUpperCase(), 12, 1160);
  const { url, bytes } = await toUrl(c);
  return { image: url, w: 780, h: 1170, ppt: 78, origin: [0, 39], bytes };
}

/** Builds stand-in art for the given ages (others null). */
export async function makeStandinManifest(path: Path, ages: number[] = [0, 1, 2, 3, 4, 5]): Promise<Manifest> {
  const m = { stone: null, bronze: null, medieval: null, industrial: null, modern: null, future: null } as Manifest;
  for (const age of ages) {
    const towers: Partial<Record<Family, TowerForm>> = {};
    for (const fam of FAMILY_LIST) if (FIRST_AGE[fam] <= age) towers[fam] = await towerForm(fam, age);
    const art: AgeArt = {
      age: AGES[age] as AgeId, name: AGE_NAMES[age], board: await board(path, age), towers,
      units: await unitSheet(age), boss: await bossSheet(age),
    };
    m[AGES[age]] = art;
  }
  return m;
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function shadeHex(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
