// Mastery preview entry (mastery.html): the interactive tree of the one machine. Built by `bun run build:mastery`
// into dist-mastery/.
import { render } from 'preact';
import './preview.css';
import { initShare } from './share';
import { build, view } from './store';
import { TREE, dataProblems, encode } from './model';
import { HAS_SANDBOX } from './numbers';
import { App } from './preview';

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

initShare();

// the website's menu when the page is built for the site (VITE_SITE=1, copied to <site>/tree/); without the flag
// this builds to nothing. The bar is the first element of <body>; the screen stands below it (mt-site class,
// preview.css), its height kept in --site-navh. The bar takes the top safe area, so the screen leaves it out.
if (import.meta.env.VITE_SITE) {
  document.documentElement.classList.add('mt-site');
  void import('../site/shared/nav').then((m) => {
    m.mountSiteNav('tree', '../');
    const nav = document.getElementById('site-nav');
    if (!nav) return;
    const set = (): void => document.documentElement.style.setProperty('--site-navh', nav.getBoundingClientRect().height + 'px');
    set();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(set).observe(nav);
  });
  // on a short screen (640 px or less, where the screen keeps its compact layout either way) the site's bar slides
  // away while the tree is scrolled down and comes back on the way up or at the top: more room for the tree, and
  // the menu is one small scroll away
  const root = document.documentElement;
  let last = 0;
  const hide = (on: boolean): void => { if (root.classList.contains('mt-navhide') !== on) root.classList.toggle('mt-navhide', on); };
  document.addEventListener('scroll', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || !el.classList.contains('mt-scroll')) return;
    const y = el.scrollTop, dy = y - last;
    last = y;
    if (window.innerHeight > 640) { hide(false); return; }
    if (dy > 6 && y > 60) hide(true);
    else if (dy < -6 || y < 12) hide(false);
  }, true);
  window.addEventListener('resize', () => { if (window.innerHeight > 640) hide(false); });
}

// read-only hook for automated checks
(window as unknown as { __mastery: unknown }).__mastery = {
  build: () => build.value,
  code: () => encode(build.value),
  view: () => view.value,
  sandbox: () => HAS_SANDBOX,
  nodes: () => TREE.list.length,
  problems: () => dataProblems(),
};

const el = document.getElementById('app');
if (el) render(<App />, el);
