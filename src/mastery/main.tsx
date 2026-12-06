// Mastery preview entry (mastery.html): the interactive tree of the one machine. Built by `bun run build:mastery`
// into dist-mastery/.
import { render } from 'preact';
import './mastery.css';
import { initShare } from './share';
import { build, statuses, wide } from './store';
import { TREE, dataProblems, encode } from './model';
import { App } from './ui';

// Chakra Petch ships with the page (public/fonts/ -> dist-mastery/fonts/, SIL OFL 1.1). Declared here with URLs
// relative to the page, so it loads from the page's own origin (also under sub-paths and offline);
// font-display: swap, so the first paint does not wait for it. Same faces as the game's src/ui/style.css.
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF';
try {
  const style = document.createElement('style');
  style.textContent = [500, 600, 700].flatMap((w) => [['latin', LATIN], ['latin-ext', LATIN_EXT]].map(([sub, range]) =>
    `@font-face{font-family:'Chakra Petch';font-style:normal;font-weight:${w};font-display:swap;src:url(fonts/ChakraPetch-${w}-${sub}.woff2) format('woff2');unicode-range:${range}}`)).join('\n');
  document.head.appendChild(style);
} catch { /* system font */ }

// no pinch zoom on iOS (the viewport tag alone is ignored by Safari); double-tap zoom is off through
// `touch-action: manipulation` in mastery.css, so fast taps still click
document.addEventListener('gesturestart', (e) => e.preventDefault());

// wide screens get the tree as columns side by side
try {
  const mq = matchMedia('(min-width: 1280px)');
  wide.value = mq.matches;
  mq.addEventListener('change', (e) => { wide.value = e.matches; });
} catch { /* old browser: the phone layout */ }

initShare();

// read-only hook for automated checks
(window as unknown as { __mastery: unknown }).__mastery = {
  build: () => build.value,
  code: () => encode(build.value),
  state: (id: string) => statuses.value.get(id)?.state,
  nodes: () => TREE.list.length,
  problems: () => dataProblems(),
};

const el = document.getElementById('app');
if (el) render(<App />, el);
