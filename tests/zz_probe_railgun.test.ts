import { test } from 'bun:test';
import { createTestFight } from '../src/rpg/sim';
import { MECHANICS } from '../src/rpg/sim/mechanics/railgun';
const WAY: [number, number][] = [[1, -1.3], [1, 12], [8, 12], [8, 14.3]];
const times = (n: number, id: string): string[] => Array.from({ length: n }, () => id);
const P10 = [...times(3, 'p:railgun/coil-cycling'), 'p:railgun/long-rails', ...times(3, 'p:railgun/dense-slugs'), 'p:railgun/tungsten-core', ...times(2, 'p:railgun/split-capacitors')];
test('probe', () => {
  const f = createTestFight({ seed: 7, mechanics: MECHANICS, waypoints: WAY, startGold: 1e6 });
  const p = f.place('railgun', 1, 13); if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, 25); f.pickSecondary(p.tower.id, 'missile');
  for (const n of [...P10, ...times(2, 's:missile/redirect'), ...times(2, 's:missile/guided-impact'), ...times(2,'x:railgun+missile/sharp-turns'), 'x:railgun+missile/kill-chain']) if (!f.buy(p.tower.id, n).ok) console.log('no', n);
  console.log(p.tower.sheet.stats['railgun.pierce'], p.tower.sheet.stats['missile.redirects'], p.tower.sheet.stats.damage);
  const foe = (x: number, y: number, hp = 1e9) => f.spawn('mite', { d: y + 0.8, off: 1.5 - x, hp, speed: 0, armor: 0 });
  foe(1.5, 11, 1); foe(2.3, 10.8); foe(3.0, 10.5);
  for (let i = 0; i < 12; i++) { f.step(); for (const e of f.drainEvents()) if (['hit','crit','fire','kill','pierce'].includes(e.type)) console.log(f.tick, e.type, e.enemy, e.cause, e.amount.toFixed(1), e.name, e.x.toFixed(2), e.y.toFixed(2)); }
  for (const pj of f.projectiles) console.log('pj', pj.x, pj.y);
});
