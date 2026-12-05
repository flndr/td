import { paintBoard, paintTowerPortrait } from './scene';
import { ROLES } from './towers';
import { paintUnits, paintTurntable, paintBoss } from './sheets';
const out = document.getElementById('out')!;
const only = new URLSearchParams(location.search).get('only');
function add(id: string, fn: (c: HTMLCanvasElement) => void) {
  if (only && !only.split(',').includes(id)) return;
  const c = document.createElement('canvas'); c.id = id; const t0 = performance.now(); fn(c);
  console.log(id, Math.round(performance.now() - t0), 'ms'); out.appendChild(c);
}
async function main() {
  try { await document.fonts.ready; } catch { /* */ }
  add('board', paintBoard);
  for (const r of ROLES) add('tower-' + r, (c) => paintTowerPortrait(c, r));
  add('boss', paintBoss);
  add('units', paintUnits);
  add('turntable', paintTurntable);
  (window as unknown as { __done: boolean }).__done = true;
}
main().catch((e) => { console.error(e); (window as unknown as { __done: boolean }).__done = true; });
