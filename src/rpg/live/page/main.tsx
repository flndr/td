// The comparison page for the owner's phone (live-towers.html): Gunner pictures made on the device beside the
// baked ones. Built by `bun run build:livetowers` into dist-livetowers/ (index.html, its scripts, the renderer's
// chunk, the pictures and the fonts, all by relative paths). Owner: PAGE.
import { render } from 'preact';
import './page.css';
import { App } from './app';

// Chakra Petch ships with the page, from the page's own folder (fonts/), never from another host.
try {
  const style = document.createElement('style');
  style.textContent = [500, 600, 700].map((w) =>
    `@font-face{font-family:'Chakra Petch';font-style:normal;font-weight:${w};font-display:swap;src:url(fonts/ChakraPetch-${w}-latin.woff2) format('woff2')}`).join('\n');
  document.head.appendChild(style);
} catch { /* the system font */ }

const el = document.getElementById('app');
if (el) { el.textContent = ''; render(<App />, el); }
