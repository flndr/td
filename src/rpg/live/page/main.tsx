// The comparison page for the owner's phone (live-towers.html): Gunner pictures made on the device beside the
// baked ones. Built by `bun run build:livetowers` into dist-livetowers/ (index.html with every script, the renderer's
// code inlined, the pictures beside it by relative paths). Owner: PAGE.
import { render } from 'preact';
import './page.css';
import { App } from './app';

import f500 from '../../../../public/fonts/ChakraPetch-500-latin.woff2?inline';
import f600 from '../../../../public/fonts/ChakraPetch-600-latin.woff2?inline';
import f700 from '../../../../public/fonts/ChakraPetch-700-latin.woff2?inline';

// Chakra Petch ships inside the page (about 10 kB a weight): a frame without its own origin may fetch no font file.
try {
  const style = document.createElement('style');
  style.textContent = ([[500, f500], [600, f600], [700, f700]] as const).map(([w, u]) =>
    `@font-face{font-family:'Chakra Petch';font-style:normal;font-weight:${w};font-display:swap;src:url(${u}) format('woff2')}`).join('\n');
  document.head.appendChild(style);
} catch { /* the system font */ }

const el = document.getElementById('app');
if (el) { el.textContent = ''; render(<App />, el); }
