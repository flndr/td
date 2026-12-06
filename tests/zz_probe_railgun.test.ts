import { test } from 'bun:test';
import { createTestFight } from '../src/rpg/sim';
import { MECHANICS } from '../src/rpg/sim/mechanics/railgun';
const WAY: [number, number][] = [[1, -1.3], [1, 12], [8, 12], [8, 14.3]];
const times = (n: number, id: string): string[] => Array.from({ length: n }, () => id);
const P10 = [...times(3, 'p:railgun/coil-cycling'), 'p:railgun/long-rails', ...times(3, 'p:railgun/dense-slugs'), 'p:railgun/tungsten-core', ...times(2, 'p:railgun/split-capacitors')];
test('probe', () => {
  const f = createTestFight({ seed: 7, mechanics: MECHANICS, waypoints: WAY, startGold: 1e6 });
  const p = f.place('railgun', 1, 13); if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, 25); f.pickSecondary(p.tower.id, 'beam');
  for (const n of [...P10, ...times(2, 's:beam/quick-lock'), ...times(2, 's:beam/residual-lock'), 'x:railgun+beam/long-exposure', 'x:railgun+beam/focal-depth', 'x:railgun+beam/burn-through']) if (!f.buy(p.tower.id, n).ok) console.log('no', n);
  const s = p.tower.sheet.stats;
  console.log(s.damage, s['beam.lockTime'], s['railgun+beam.lockDamage'], s['beam.lockPower'], s.range, s['railgun.armorPen']);
  const foe = (x: number, y: number) => f.spawn('mite', { d: y + 0.8, off: 1.5 - x, hp: 1e9, speed: 0, armor: 30 });
  const es = [0,1,2,3,4].map((k) => foe(1.5, 11 - k * 0.3));
  for (let i = 0; i < 60 * 7; i++) { f.step(); for (const e of f.drainEvents()) if (e.type === 'hit' || e.type === 'crit' || e.type === 'fire') console.log(f.tick, e.type, e.enemy, e.cause, e.amount.toFixed(2)); }
  console.log(es.map((e) => e.lock));
});
