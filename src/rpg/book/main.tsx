// The design book of the tower RPG (rpgbook.html): one page to read the whole design before anything is built.
// `bun run build:rpgbook` makes dist-rpgbook/index.html, one self-contained file.
import { render } from 'preact';
import './book.css';
import { NODES, PAIRS, WEAPON_IDS, isStub } from './derive';
import { modelStatus, plansFor, runPlan, type BuildResult } from './builds';
import { OWNER_SYNERGIES, RULINGS } from './owner';
import { builds, wide } from './state';
import { App } from './ui/app';
import type { WeaponId } from '../contract';

document.addEventListener('gesturestart', (e) => e.preventDefault());
try {
  const mq = matchMedia('(min-width: 1100px)');
  wide.value = mq.matches;
  mq.addEventListener('change', (e) => { wide.value = e.matches; });
} catch { /* phone layout */ }

render(<App />, document.getElementById('app')!);

// the example builds after the first paint: they run the model level by level
const compute = (): void => {
  const out: Partial<Record<WeaponId, BuildResult[]>> = {};
  for (const w of WEAPON_IDS) {
    try { out[w] = plansFor(w).map((p) => runPlan(p, (id) => NODES.get(id)?.def)); } catch (e) { console.warn('book: plans for', w, e); out[w] = []; }
  }
  builds.value = out;
};
window.setTimeout(compute, 30);

// read-only hook for automated checks
(window as unknown as { __book: unknown }).__book = {
  stubs: () => WEAPON_IDS.filter(isStub),
  pairs: () => Object.keys(PAIRS),
  owner: () => OWNER_SYNERGIES,
  rulings: () => RULINGS,
  model: modelStatus,
  builds: () => builds.value,
};
