// A test page for TowerScreens with two game-like hosts (not shipped; built with RPG_HOSTTEST=1, see
// vite.rpg.config.ts). Host A is like the game: experience, no level control, no Reset; its build changes from
// outside while open (a level from the fight). Host B has level control and Reset, no experience bar. Both are
// mounted in the same place one after the other WITHOUT a key, as a shell might do, to show nothing leaks.
import { render, type JSX } from 'preact';
import { signal } from '@preact/signals';
import type { TowerBuild, WeaponId } from '../../contract';
import { RULES } from '../../data';
import { addXp, buy, newBuild, offer, pickSecondary, reset, secondaryOptions, setLevel } from '../../model';
import { TowerScreens, type TowerHost, type TrainOffer } from '../host';

function makeHost(name: string, start: TowerBuild, game: boolean): TowerHost & { b: typeof bs } {
  const bs = signal(start);
  // test numbers only: gold and a made-up price per level
  const price = (l: number): number => 20 * l + 24;
  const train = (): TrainOffer | null => {
    const b = bs.value;
    if (b.level >= RULES.levelCap) return null;
    let levels = 0, costAll = 0;
    while (b.level + levels < RULES.levelCap && costAll + price(b.level + levels) <= gold.value) { costAll += price(b.level + levels); levels++; }
    const up = (n: number): string | null => {
      if (n < 1) return `Not enough gold: ${price(b.level)} needed, you have ${gold.value}.`;
      let c = 0; for (let i = 0; i < n; i++) c += price(b.level + i);
      gold.value -= c; bs.value = setLevel(bs.value, b.level + n); return null;
    };
    return { gold: gold.value, cost: price(b.level), levels, costAll, one: () => up(Math.min(1, levels)), all: () => up(levels) };
  };
  return {
    b: bs,
    ...(game ? { train } : { buyMany: (id: string, n: number) => { let x = bs.value; for (let i = 0; i < n; i++) { const y = buy(x, id); if (!y) { bs.value = x; return i ? null : offer(x, id).blockers[0] ?? 'No.'; } x = y; } bs.value = x; return null; } }),
    build: () => bs.value,
    xp: game ? () => ({ now: bs.value.xp, next: bs.value.level >= RULES.levelCap ? 0 : RULES.xpToNext(bs.value.level) }) : () => null,
    buy(id) { if (refuse.value) return 'Not now: the tower is reloading (test refusal).'; const n = buy(bs.value, id); if (!n) return offer(bs.value, id).blockers[0] ?? 'No.'; bs.value = n; return null; },
    pickSecondary(w: WeaponId) { const n = pickSecondary(bs.value, w); if (!n) return secondaryOptions(bs.value).find((o) => o.weapon === w)?.blockers[0] ?? 'No.'; bs.value = n; return null; },
    reset: game ? null : () => { bs.value = reset(bs.value); return null; },
    setLevel: game ? null : (l) => { bs.value = setLevel(bs.value, l); },
    name: () => name,
    onClose: () => { closed.value++; current.value = null; },
  };
}
const gold = signal(500);
const ex = pickSecondary(newBuild('railgun', 14), 'arc') ?? newBuild('railgun', 14);
const A = makeHost('Railgun #1', ex, true);
const B = makeHost('Gunner #2', newBuild('gunner', 10), false);
const current = signal<TowerHost | null>(A);
const refuse = signal(false);
const closed = signal(0);

/** "The fight": experience for A while its screens are open; a level when it is enough. */
function fightA(): void {
  let b = addXp(A.b.value, 1);
  const need = RULES.xpToNext(b.level);
  if (b.xp >= need && b.level < RULES.levelCap) b = { ...setLevel(b, b.level + 1), xp: b.xp - need };
  A.b.value = b;
}

function Page(): JSX.Element {
  const h = current.value;
  return (
    <>
      <div style={{ position: 'fixed', left: 0, right: 0, top: 0, height: '44px', display: 'flex', gap: '4px', background: '#222', zIndex: 1 }}>
        <button id="openA" style={{ flex: 1 }} onClick={() => { current.value = A; }}>A</button>
        <button id="openB" style={{ flex: 1 }} onClick={() => { current.value = B; }}>B</button>
        <button id="fight" style={{ flex: 1 }} onClick={fightA}>fight</button>
      </div>
      <div id="box" style={{ position: 'fixed', left: 0, right: 0, top: '44px', bottom: 0 }}>
        {h && <TowerScreens host={h} />}
      </div>
    </>
  );
}
(window as unknown as { __t: unknown }).__t = { A: () => A.b.value, B: () => B.b.value, closed: () => closed.value, open: (k: 'A' | 'B') => { current.value = k === 'A' ? A : B; }, fightA, gold: (g: number) => { gold.value = g; }, refuse: (on: boolean) => { refuse.value = on; } };
const el = document.getElementById('app');
if (el) render(<Page />, el);
