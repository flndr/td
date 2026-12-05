// Concept page for the Industrial Age: renders the board, eight tower portraits, the boss and a
// small-size readability strip. Canvases carry ids so a Playwright script can save them as PNGs.
import { paintBoard, paintTowerPortrait, paintBossPortrait, paintTower, ROLES, ROLE_NAME, TILE } from './industrial';

const out = document.getElementById('out')!;
function fig(id: string, label: string, cv: HTMLCanvasElement, cssW?: number) {
  const f = document.createElement('figure');
  cv.id = id;
  if (cssW) cv.style.width = cssW + 'px';
  f.appendChild(cv);
  const c = document.createElement('figcaption'); c.textContent = label; f.appendChild(c);
  out.appendChild(f);
}

async function main() {
  try { await document.fonts.load("700 20px 'Chakra Petch'"); } catch { /* offline is fine */ }
  const board = document.createElement('canvas');
  paintBoard(board);
  fig('board', 'Industrial Age board (780 x 1092)', board, 390);
  for (const r of ROLES) {
    const c = document.createElement('canvas');
    paintTowerPortrait(c, r);
    fig('tower-' + r, ROLE_NAME[r] + ' (' + r + ')', c, 160);
  }
  const b = document.createElement('canvas');
  paintBossPortrait(b);
  fig('boss', 'Ironclad Locomotive', b, 160);
  // readability strip: all eight at 36 px tiles (and at 2x)
  for (const px of [36, 72]) {
    const s = document.createElement('canvas');
    s.width = px * 8 + 16; s.height = px + 8;
    const g = s.getContext('2d')!;
    g.fillStyle = '#141a1c'; g.fillRect(0, 0, s.width, s.height);
    ROLES.forEach((r, i) => paintTower(r, g, 8 + px * (i + 0.5), 4 + px / 2, px, { aim: -0.7 }));
    fig('strip' + px, 'towers at ' + px + ' px per tile', s);
  }
  void TILE;
  (window as unknown as { __done: boolean }).__done = true;
}
main();
