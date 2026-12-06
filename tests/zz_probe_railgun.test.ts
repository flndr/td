import { test } from 'bun:test';
import { createTestFight } from '../src/rpg/sim';
import { MECHANICS } from '../src/rpg/sim/mechanics/railgun';
const WAY: [number, number][] = [[1, -1.3], [1, 12], [8, 12], [8, 14.3]];
test('probe', () => {
  const f = createTestFight({ seed: 7, mechanics: MECHANICS, waypoints: WAY, startGold: 1e6 });
  const p = f.place('railgun', 1, 13); if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, 13);
  for (const n of ['p:railgun/split-capacitors','p:railgun/split-capacitors','p:railgun/split-capacitors','p:railgun/charged-rails','p:railgun/charged-rails','p:railgun/charged-rails','p:railgun/lattice-lines','p:railgun/multi-rail']) if (!f.buy(p.tower.id, n).ok) console.log('no', n);
  const foe = (x: number, y: number) => f.spawn('mite', { d: y + 0.8, off: 1.5 - x, hp: 1e9, speed: 0, armor: 0 });
  for (const x of [1.5, 2.0, 1.0]) { foe(x, 11); foe(x, 10.6); }
  for (let i = 0; i < 30; i++) { f.step(); for (const e of f.drainEvents()) if (['hit','crit','fire','effect'].includes(e.type)) console.log(f.tick, e.type, e.enemy, e.cause, e.amount.toFixed(1), e.name, e.x.toFixed(2), e.y.toFixed(2), e.x1.toFixed(2), e.y1.toFixed(2)); }
  console.log(f.stats.droppedBy);
});
