// Units sheet, Howitzer turntable, boss portrait.
import { R, at, beginShadows, endShadows } from './engine';
import { paintTerrain } from './terrain';
import { unit, tank, healthBar, UNIT_KINDS, UNIT_NAME } from './units';
import { howitzerTurret, howitzer, roleRing, ROLE_COLOR } from './towers';
import { vignette } from './scene';

function bg(g: CanvasRenderingContext2D, W: number, H: number, S: number, seed: number) {
  R.g = g; R.S = S; R.OX = 0; R.OY = 0;
  paintTerrain(g, { seed, aprons: [], earth: [], shade: [] }, { x0: 0, y0: 0, S, w: W, h: H });
}
function label(g: CanvasRenderingContext2D, txt: string, x: number, y: number, size = 13, col = '#f2f0e8') {
  g.save(); g.font = `600 ${size}px system-ui, sans-serif`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); g.restore();
}
function withShadow(W: number, H: number, fn: () => void, blur = 2) {
  const sc = beginShadows(W, H); fn(); endShadows(sc, blur, 0.45); fn();
}

export function paintUnits(cv: HTMLCanvasElement) {
  const cell = 112, S = 250, cols = 8, lab = 150;
  const rows = UNIT_KINDS.length + 2;
  const W = lab + cols * cell, H = 30 + rows * cell + 60;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  bg(g, W, H, 156, 31);
  label(g, 'Every unit at 8 facings (enlarged ~3x board scale); bottom: rifleman 4-frame walk, and all units at true board scale', 10, 20, 13);
  const draw = () => {
    UNIT_KINDS.forEach((k, r) => {
      for (let f = 0; f < cols; f++) {
        const yaw = (f / cols) * Math.PI * 2;
        const cx = lab + f * cell + cell / 2, cy = 30 + r * cell + cell * 0.72;
        R.S = k === 'truck' ? S * 0.75 : S;
        at(cx / R.S, cy / R.S, yaw); unit(k, 0.15);
      }
    });
    const r = UNIT_KINDS.length;
    R.S = S;
    for (let f = 0; f < 4; f++) { const cx = lab + f * cell + cell / 2, cy = 30 + r * cell + cell * 0.72; at(cx / S, cy / S, 0.5); unit('rifleman', f / 4); }
    for (let f = 0; f < 4; f++) { const cx = lab + (f + 4) * cell + cell / 2, cy = 30 + r * cell + cell * 0.72; at(cx / S, cy / S, Math.PI + 0.5); unit('rifleman', f / 4); }
    // true board scale row
    R.S = 78;
    UNIT_KINDS.forEach((k, i) => { const cx = lab + 40 + i * 90, cy = 30 + (r + 1) * cell + 70; at(cx / 78, cy / 78, 0.4 + i * 0.7, k === 'truck' ? 1.24 : 1.38); unit(k, 0.3); });
  };
  withShadow(W, H, draw, 1.5);
  UNIT_KINDS.forEach((k, r) => label(g, UNIT_NAME[k], 8, 30 + r * cell + cell * 0.6));
  label(g, 'Rifleman walk', 8, 30 + UNIT_KINDS.length * cell + cell * 0.6);
  label(g, 'Board scale (1x)', 8, 30 + (UNIT_KINDS.length + 1) * cell + 70);
}

export function paintTurntable(cv: HTMLCanvasElement) {
  const n = 8, big = 150, small = 78;
  const W = 40 + n * 170, H = 120 + 230 + 40;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  bg(g, W, H, 156, 5);
  label(g, 'Howitzer turning part, 8 facings: board scale (top) and enlarged (bottom). Base stays fixed, turret drawn in its own frame.', 10, 20, 13);
  const draw = () => {
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2;
      R.S = small; at((40 + i * 170 + 85) / small, 85 / small, 0, 1.18); howitzer(yaw);
      R.S = big; at((40 + i * 170 + 85) / big, 290 / big, 0, 1.18); howitzer(yaw);
    }
  };
  for (let i = 0; i < n; i++) { R.S = small; roleRing((40 + i * 170 + 85) / small, 85 / small, ROLE_COLOR.bombard); R.S = big; roleRing((40 + i * 170 + 85) / big, 290 / big, ROLE_COLOR.bombard); }
  withShadow(W, H, draw, 2);
  for (let i = 0; i < n; i++) label(g, `${i * 45}°`, 40 + i * 170 + 70, H - 12, 12);
  void howitzerTurret;
}

export function paintBoss(cv: HTMLCanvasElement) {
  const W = 320; cv.width = W; cv.height = W;
  const g = cv.getContext('2d')!;
  const S = 190;
  R.g = g; R.S = S; R.OX = 0; R.OY = 0;
  paintTerrain(g, { seed: 9, aprons: [], earth: [{ x: 0.84, y: 0.95, r: 0.55, k: 1.6 }], shade: [] }, { x0: 0, y0: 0, S, w: W, h: W });
  withShadow(W, W, () => { at(160 / S, 185 / S, -0.5); tank(0.35, 0.2); }, 3);
  healthBar(160, 40, 150, 0.62, 'TANK');
  vignette(g, W);
}
