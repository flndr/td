// A probe for tests/rpg_sim_plasma.test.ts: prints the state hash of one fixed fight with a tagged enemy. With the
// argument 'early', two throwaway tags are declared BEFORE any weapon's mechanics load, so every mechanic's tag gets
// another key: the hash must not change (stateHash hashes tags by id, not by key).
import { defineTag } from '../../src/rpg/sim/registry';

if (process.argv[2] === 'early') { defineTag({ id: 'probe.junkA', perTower: true }); defineTag({ id: 'probe.junkB', perTower: false }); }
const { createTestFight } = await import('../../src/rpg/sim');
const { ALL_MECHANICS } = await import('../../src/rpg/sim/mechanics');
const f = createTestFight({ seed: 4, mechanics: ALL_MECHANICS, waypoints: [[4, 0], [4, 13]], startGold: 1e9 });
const p = f.place('cannon', 2, 8);
if (!p.ok) throw new Error(p.reason);
f.setLevel(p.tower.id, 40);
for (const n of ['p:cannon/siege-cannon', 'p:cannon/armour-crack', 'p:cannon/armour-crack', 'p:cannon/armour-crack']) if (!f.buy(p.tower.id, n).ok) throw new Error(n);
const e = f.spawn('mite', { d: 8, hp: 1e9, speed: 0, armor: 0 });
for (let i = 0; i < 240; i++) { f.step(); f.drainEvents(); }
console.log(JSON.stringify({ hash: f.stateHash!(), tagged: e.status }));
