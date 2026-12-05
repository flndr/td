// Style test page: Industrial Age in the 1990s-RTS look (day, dusk, tower portraits, boss),
// plus the earlier night board for comparison and a phone-size readability strip.
import { paintBoardRTS, paintTowerPortraitRTS, paintBossPortraitRTS, paintTowerRTS, ROLES, ROLE_NAME } from './industrial-rts';
import { paintBoard } from './industrial';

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
  const day = document.createElement('canvas'); paintBoardRTS(day, 'day'); fig('board-day', 'Day (780 x 1092)', day, 390);
  const dusk = document.createElement('canvas'); paintBoardRTS(dusk, 'dusk'); fig('board-dusk', 'Dusk', dusk, 390);
  const night = document.createElement('canvas'); paintBoard(night); fig('board-night', 'Earlier night board', night, 390);
  for (const r of ROLES) { const c = document.createElement('canvas'); paintTowerPortraitRTS(c, r); fig('tower-' + r, ROLE_NAME[r], c, 160); }
  const b = document.createElement('canvas'); paintBossPortraitRTS(b); fig('boss', 'Ironclad Locomotive', b, 160);
  for (const px of [39, 78]) {
    const s = document.createElement('canvas'); s.width = px * 8 + 16; s.height = Math.round(px * 1.8);
    const g = s.getContext('2d')!; g.fillStyle = '#76844e'; g.fillRect(0, 0, s.width, s.height);
    ROLES.forEach((r, i) => paintTowerRTS(r, g, 8 + px * (i + 0.5), s.height - px * 0.45, px, {}));
    fig('strip' + px, 'towers at ' + px + ' px per tile', s);
  }
  (window as unknown as { __done: boolean }).__done = true;
}
main();
