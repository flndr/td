// Concept page: two mixed-age boards and the Shooter / Bombard family strips.
import { paintAhead, paintRelics, paintLine } from './mixed';

function fig(id: string, w: number, h: number, caption: string): HTMLCanvasElement {
  const f = document.createElement('figure');
  const c = document.createElement('canvas');
  c.id = id; c.width = w; c.height = h;
  const cap = document.createElement('figcaption');
  cap.textContent = caption;
  f.append(c, cap);
  document.getElementById('root')!.append(f);
  return c;
}

async function main() {
  try { await document.fonts.load('700 20px "Chakra Petch"'); await document.fonts.load('600 20px "Chakra Petch"'); } catch { /* system font */ }
  paintAhead(fig('mixed-ahead', 780, 1092, 'Ahead of your time: a Stone Age world, towers rushed forward'));
  paintRelics(fig('mixed-relics', 780, 1092, 'Relics on a modern street'));
  paintLine(fig('shooter-line', 1560, 320, 'Shooter family'), 'shooter');
  paintLine(fig('bombard-line', 1560, 320, 'Bombard family'), 'bombard');
  (window as unknown as { done: boolean }).done = true;
}
main().catch((e) => { console.error(e); (window as unknown as { err: string }).err = String(e?.stack ?? e); });
