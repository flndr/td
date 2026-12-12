// The tower RPG game (rpggame.html): the title, the board, the run. Built by `bun run build:rpggame` into
// dist-rpggame/ (one index.html, the fonts and the art beside it).
import { render } from 'preact';
import './game.css';
import { App } from './app';
import { boardView } from './board';
import { run } from './store';
import { installTapSound } from './sound';

// Chakra Petch ships with the page (public/fonts/), loaded from the page's own folder.
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF';
try {
  const style = document.createElement('style');
  style.textContent = [500, 600, 700].flatMap((w) => [['latin', LATIN], ['latin-ext', LATIN_EXT]].map(([sub, range]) =>
    `@font-face{font-family:'Chakra Petch';font-style:normal;font-weight:${w};font-display:swap;src:url(fonts/ChakraPetch-${w}-${sub}.woff2) format('woff2');unicode-range:${range}}`)).join('\n');
  document.head.appendChild(style);
} catch { /* system font */ }

// no pinch zoom on iOS (the viewport tag alone is ignored by Safari)
document.addEventListener('gesturestart', (e) => e.preventDefault());

// read-only hook for automated checks (and, with ?qa, the test fight's controls for screenshots): only in a
// build made with VITE_QA=1 or in the dev server, never in the published game
if (import.meta.env.VITE_QA || import.meta.env.DEV) {
  (window as unknown as { __game: unknown }).__game = { fight: () => run?.fight ?? null, view: () => boardView,
    // the balancing framework's recorder of this run's commands (concept/docs/balance/SCENARIOS.md): off until called
    record: async () => (await import('../balance/run/record')).recordFight(run!.fight) };
}

installTapSound();

const el = document.getElementById('app');
if (el) render(<App />, el);
