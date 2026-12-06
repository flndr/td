// Machine Lab entry (lab.html): mounts the lab interface. Built by `bun run build:lab` into dist-lab/.
import { render } from 'preact';
import './lab.css';
import { App } from './ui';
import { laneStats, lanes, measureSync } from './engine';
import { resultOf } from './setup';
import { initShare } from './share';

// Chakra Petch ships with the lab (public/fonts/ -> dist-lab/fonts/, SIL OFL 1.1). Declared here with URLs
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

// pinch zoom stays on (small labels, accessibility); double-tap zoom is off through `touch-action: manipulation`
// in lab.css, so fast taps still click

// read-only hook for automated checks (numbers exactly as the readouts get them)
(window as unknown as { __lab: unknown }).__lab = {
  stats: laneStats,
  /** The whole run's results as "Copy setup" stores them (measured at once). */
  measured: () => measureSync().stats.map(resultOf),
  machines: () => lanes.map((l) => l.machines.map((x) => ({ level: x.m?.level, nodes: x.m?.nodes.length, items: x.m?.items, modules: x.m?.modules.map((t) => `${t.type}:${t.grade}`), gold: x.m ? (l.game.machineGold ? l.game.machineGold(x.m) : x.m.spent) : 0, err: x.err }))),
};

initShare();

// the website's menu when the lab is built for the site (VITE_SITE=1); without the flag this builds to nothing.
// The menu bar takes the top safe area, so the lab leaves it out (lab-site class, lab.css).
if (import.meta.env.VITE_SITE) document.documentElement.classList.add('lab-site');
if (import.meta.env.VITE_SITE) void import('../site/shared/nav').then((m) => m.mountSiteNav('lab', '../'));
// sheets open below the site's menu bar: its height goes into --lab-navh (lab.css), kept up to date
if (import.meta.env.VITE_SITE) {
  const track = (): void => {
    const nav = document.getElementById('site-nav');
    if (!nav) { setTimeout(track, 100); return; }
    // --lab-navh: where the bar ends now (it scrolls away with the page: then 0), so the machine screen and the
    // sheets start right under it and never leave a strip of the page above them
    const set = () => document.documentElement.style.setProperty('--lab-navh', Math.max(0, Math.round(nav.getBoundingClientRect().bottom)) + 'px');
    set();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(set).observe(nav);
    window.addEventListener('scroll', set, { passive: true });
    window.addEventListener('resize', set);
  };
  track();
}

const el = document.getElementById('app');
if (el) render(<App />, el);
