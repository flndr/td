// Concept page: renders the Future Age board, eight tower portraits and the boss portrait.
import { paintBoard, paintTowerPortrait, paintBossPortrait, ROLES, ROLE_NAME } from './future';

function fig(id: string, w: number, h: number, caption: string): CanvasRenderingContext2D {
  const f = document.createElement('figure');
  const c = document.createElement('canvas');
  c.id = id; c.width = w; c.height = h;
  const cap = document.createElement('figcaption');
  cap.textContent = caption;
  f.append(c, cap);
  document.getElementById('root')!.append(f);
  return c.getContext('2d')!;
}

async function main() {
  try { await document.fonts.load('700 20px "Chakra Petch"'); } catch { /* offline: system font */ }
  paintBoard(fig('board', 780, 1092, 'Board: the same block, centuries later'), 78);
  for (const r of ROLES) paintTowerPortrait(r, fig('tower-' + r, 320, 320, ROLE_NAME[r]));
  paintBossPortrait(fig('boss', 320, 320, 'Age boss: Harvester'));
  (window as unknown as { done: boolean }).done = true;
}
main().catch((e) => { console.error(e); (window as unknown as { err: string }).err = String(e?.stack ?? e); });
