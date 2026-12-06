// The book's little state: which pairing is open, the contents drawer, the search, the example builds (computed
// after the first paint) and a jump helper that scrolls to an anchor and marks it for a moment.
import { signal } from '@preact/signals';
import type { PairId, WeaponId } from '../contract';
import type { BuildResult } from './builds';

export const openPair = signal<PairId | null>(null);
export const menuOpen = signal(false);
export const searchOpen = signal(false);
export const query = signal('');
export const builds = signal<Partial<Record<WeaponId, BuildResult[]>> | null>(null);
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
