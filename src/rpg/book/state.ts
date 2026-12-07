// The book's little state: which pairing is open, the contents drawer, the search, and a jump helper that scrolls to an anchor and marks it for a moment.
import { signal } from '@preact/signals';
import type { PairId } from '../contract';

export const openPair = signal<PairId | null>(null);
export const menuOpen = signal(false);
export const searchOpen = signal(false);
export const query = signal('');
export const wide = signal(false);

export function jump(id: string): void {
  menuOpen.value = false;
  searchOpen.value = false;
  const go = (): void => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'start', behavior: 'auto' });
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
    window.setTimeout(() => el.classList.remove('is-flash'), 1600);
  };
  // after the overlays have closed
  window.requestAnimationFrame(() => window.requestAnimationFrame(go));
}
