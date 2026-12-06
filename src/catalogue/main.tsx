// Combination catalogue entry (catalogue.html): every pair of masteries, what the two fuse into, and a way for the
// owner to star what he likes. Built by `bun run build:catalogue` into dist-catalogue/.
import { render } from 'preact';
import './catalogue.css';
import { CAT, lane, manualCopy, openKey, picks, query, stars, wide } from './store';
import { pairKey, picksText } from './model';
import { effect } from '@preact/signals';
import { App } from './ui';

// Chakra Petch ships with the page (public/fonts/ -> dist-catalogue/fonts/, SIL OFL 1.1), declared with URLs
// relative to the page so it loads from the page's own origin, also under sub-paths and offline; the same faces as
// the mastery preview's (src/mastery/main.tsx). font-display: swap, so the first paint does not wait for it.
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF';
try {
  const style = document.createElement('style');
  style.textContent = [500, 600, 700].flatMap((w) => [['latin', LATIN], ['latin-ext', LATIN_EXT]].map(([sub, range]) =>
    `@font-face{font-family:'Chakra Petch';font-style:normal;font-weight:${w};font-display:swap;src:url(fonts/ChakraPetch-${w}-${sub}.woff2) format('woff2');unicode-range:${range}}`)).join('\n');
  document.head.appendChild(style);
} catch { /* system font */ }

// no pinch zoom on iOS (Safari ignores the viewport tag alone); double-tap zoom is off through
// `touch-action: manipulation` in catalogue.css, so fast taps still click
document.addEventListener('gesturestart', (e) => e.preventDefault());

// the website's menu when the page is built for the site (VITE_SITE=1, copied to <site>/combinations/); without
// the flag this builds to nothing. The bar is the first element of <body> and sticks to the top; the page's own
// sticky bar and side panel stand below it (cb-site class, catalogue.css; --site-navh: the bar's height).
if (import.meta.env.VITE_SITE) {
  document.documentElement.classList.add('cb-site');
  void import('../site/shared/nav').then((m) => {
    m.mountSiteNav('combinations', '../');
    const nav = document.getElementById('site-nav');
    if (!nav) return;
    const set = (): void => document.documentElement.style.setProperty('--site-navh', nav.getBoundingClientRect().height + 'px');
    set();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(set).observe(nav);
  });
}

// a pair can be linked: <page>#<a>+<b> with the lanes' ids (either order, e.g. #snare+plague) opens its card on
// load and when the hash changes; opening a pair writes its key into the hash, closing it clears the hash
const fromHash = (): string | null => {
  try {
    const m = /^#?([\w-]+)\+([\w-]+)$/.exec(decodeURIComponent(location.hash));
    const key = m ? pairKey(CAT.lanes.map((l) => l.id), m[1], m[2]) : null;
    return key && CAT.byKey.has(key) ? key : null;
  } catch { return null; }
};
const linked = fromHash();
if (linked) openKey.value = linked;
try { window.addEventListener('hashchange', () => { const k = fromHash(); if (k && k !== openKey.value) openKey.value = k; }); } catch { /* no window */ }

// wide screens: the triangle with names and the pair's card beside it, where a pair is always open
const firstPair = (): string | null =>
  (CAT.favourites[0] ?? CAT.pairs.find((p) => p.status === 'written') ?? CAT.pairs.find((p) => p.status === 'draft') ?? CAT.pairs[0])?.key ?? null;
try {
  const mq = matchMedia('(min-width: 1100px)');
  const set = (on: boolean): void => { wide.value = on; if (on && !openKey.value) openKey.value = firstPair(); };
  set(mq.matches);
  mq.addEventListener('change', (e) => set(e.matches));
} catch { /* old browser: the phone layout */ }

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (manualCopy.value != null) manualCopy.value = null;
  else if (!wide.value && openKey.value) openKey.value = null;
  else if (query.value) query.value = '';
});

effect(() => {
  const key = openKey.value;
  try {
    const want = key ? '#' + key : '';
    if (decodeURIComponent(location.hash) !== want) history.replaceState(null, '', location.pathname + location.search + want);
  } catch { /* a viewer without history */ }
});

// read-only hook for automated checks
(window as unknown as { __catalogue: unknown }).__catalogue = {
  counts: () => ({ total: CAT.total, written: CAT.written, drafts: CAT.drafts, empty: CAT.empty, favourites: CAT.favourites.length }),
  pairs: () => CAT.pairs.map((p) => ({ key: p.key, status: p.status, title: p.title, nodes: p.nodes.length, ideas: p.ideas.length })),
  open: () => openKey.value,
  lane: () => lane.value,
  stars: () => [...stars.value],
  picks: () => ({ pairs: picks.value.pairs.length, ideas: picks.value.ideas.length }),
  picksText: () => picksText(CAT, stars.value),
};

const el = document.getElementById('app');
if (el) render(<App />, el);
