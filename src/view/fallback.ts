// Procedural daylight board, drawn while a world age's board image is not baked or still loading.
// Ground, the lane from the path samples, a gate at the exit. Baked once per size and age.
import type { Path } from '../types';
import { canvas } from './bake';

const GROUND: [string, string][] = [
  ['#5E7A3A', '#4C6630'], ['#7C8A4A', '#66733C'], ['#6A8A40', '#577335'],
  ['#6F7158', '#5C5E48'], ['#6E8E48', '#5B783B'], ['#9FB4A6', '#879C8E'],
];
const LANE: [string, string, string][] = [
  ['#8A6E4C', '#6B523A', '#A88A62'], ['#A48558', '#7C6442', '#C2A577'], ['#8C8A86', '#5E5C58', '#B0AEA8'],
  ['#6C6864', '#46423E', '#8E8A84'], ['#4A4C50', '#2E3034', '#6A6C70'], ['#2C3440', '#1A1F28', '#6FE8F0'],
];

export function buildFallbackBoard(reuse: HTMLCanvasElement | null, path: Path, W: number, H: number, S: number, age: number): HTMLCanvasElement {
  const c = reuse && reuse.width === W && reuse.height === H ? reuse : canvas(W, H);
  const g = c.getContext('2d')!;
  const [g0, g1] = GROUND[age] ?? GROUND[0];
  g.fillStyle = g0; g.fillRect(0, 0, W, H);
  // mottled ground
  let s = 12345 + age * 77;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  g.fillStyle = g1;
  for (let i = 0; i < 140; i++) {
    g.globalAlpha = 0.25 + r() * 0.3;
    g.beginPath(); g.ellipse(r() * W, r() * H, S * (0.2 + r() * 0.6), S * (0.15 + r() * 0.4), r() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // lane
  const [l0, l1, l2] = LANE[age] ?? LANE[0];
  const line = (w: number, col: string, dy = 0) => {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < path.n; i += 4) {
      const x = path.px[i] * S, y = (path.py[i] + 0.5) * S + dy;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.lineTo(path.px[path.n - 1] * S, (path.py[path.n - 1] + 0.5) * S + dy);
    g.stroke();
  };
  line(S * 0.98, 'rgba(0,0,0,0.25)', S * 0.04);
  line(S * 0.94, l1);
  line(S * 0.84, l0);
  g.setLineDash([S * 0.22, S * 0.28]);
  line(S * 0.04, l2);
  g.setLineDash([]);
  // the defended gate at the exit, facing the camera
  const ex = path.px[path.n - 1] * S;
  const gy = H - S * 0.62;
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(ex - S * 1.1 + S * 0.08, gy + S * 0.08, S * 2.2, S * 0.62);
  g.fillStyle = '#8B8F98'; g.fillRect(ex - S * 1.1, gy, S * 2.2, S * 0.62);
  g.fillStyle = '#B5BAC4'; g.fillRect(ex - S * 1.1, gy, S * 2.2, S * 0.14);
  g.fillStyle = '#3A3E46'; g.fillRect(ex - S * 0.42, gy + S * 0.2, S * 0.84, S * 0.42);
  g.fillStyle = '#3F6FD0'; g.fillRect(ex - S * 1.0, gy - S * 0.3, S * 0.06, S * 0.3); g.fillRect(ex - S * 0.94, gy - S * 0.3, S * 0.24, S * 0.14);
  return c;
}
