// Tower Lab entry (lab.html): mounts the lab interface. Built by `bun run build:lab` into dist-lab/.
import { render } from 'preact';
import './lab.css';
import { App } from './ui';

const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&display=swap';
try {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_CSS;
  document.head.appendChild(link);
} catch { /* system font */ }

// no double-tap zoom and no pinch zoom on iOS (the viewport tag alone is ignored by Safari)
document.addEventListener('gesturestart', (e) => e.preventDefault());
let lastTouch = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTouch < 350) e.preventDefault();
  lastTouch = now;
}, { passive: false });

const el = document.getElementById('app');
if (el) render(<App />, el);
