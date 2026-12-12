// The design book of the tower RPG (rpgbook.html): one page to read the whole design before anything is built.
// `bun run build:rpgbook` makes dist-rpgbook/index.html, one self-contained file.
import { render } from 'preact';
import './book.css';
import { PAIRS, WEAPON_IDS, isStub } from './derive';
import { OWNER_SYNERGIES, RULINGS } from './owner';
import { wide } from './state';
import { App } from './ui/app';
import { ELEMENT_IDS, elStub } from './elements';
import { ARCHETYPE_IDS, BOSS_IDS, campaign, portrait } from './foes';
import { RENAMES } from './renames';

document.addEventListener('gesturestart', (e) => e.preventDefault());
try {
  const mq = matchMedia('(min-width: 1100px)');
  wide.value = mq.matches;
  mq.addEventListener('change', (e) => { wide.value = e.matches; });
} catch { /* phone layout */ }

render(<App />, document.getElementById('app')!);

// read-only hook for automated checks
(window as unknown as { __book: unknown }).__book = {
  stubs: () => WEAPON_IDS.filter(isStub),
  pairs: () => Object.keys(PAIRS),
  owner: () => OWNER_SYNERGIES,
  rulings: () => RULINGS,
  elements: () => ELEMENT_IDS.map((id) => ({ id, stub: elStub(id) })),
  renames: () => RENAMES.length,
  pictures: () => [...ARCHETYPE_IDS, ...BOSS_IDS].map(portrait),
  waves: () => campaign().length,
};
