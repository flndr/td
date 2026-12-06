// The layout follows the REAL size of the app's root element, never the phone screen.
//
// The game is often played inside a page viewer: an iframe-like area between the browser's bars, about
// 390 x 590 CSS px on a phone, growing and shrinking as the bars hide and show. There `100vh` / `100dvh` and
// height media queries may describe something other than the visible area. So the root is sized by its
// containing block (`position: fixed; inset: 0`, see style.css) and measured here with a ResizeObserver:
//   --app-w / --app-h  the root's size in px (style sheets use them where they used vh)
//   .hs                the root is 700 px tall or less (short: what `@media (max-height: 700px)` used to say)
//   .hv                the root is 620 px tall or less (very short: the page-viewer layout)
// Style sheets write `:where(.hs) .rule` (no extra weight, so the cascade stays as with the media query).
export const SHORT_H = 700;
export const VERY_SHORT_H = 620;

export interface AppSize { w: number; h: number; short: boolean; veryShort: boolean }

export function sizeOf(root: HTMLElement): AppSize {
  const w = Math.round(root.clientWidth), h = Math.round(root.clientHeight);
  return { w, h, short: h > 0 && h <= SHORT_H, veryShort: h > 0 && h <= VERY_SHORT_H };
}

/** Keeps the size variables and classes of `root` up to date; `onChange` runs after every real change. */
export function watchSize(root: HTMLElement, onChange?: (s: AppSize) => void): () => void {
  let w0 = -1, h0 = -1;
  const read = (): void => {
    const s = sizeOf(root);
    if (s.w <= 0 || s.h <= 0 || (s.w === w0 && s.h === h0)) return;
    w0 = s.w; h0 = s.h;
    root.style.setProperty('--app-w', `${s.w}px`);
    root.style.setProperty('--app-h', `${s.h}px`);
    root.classList.toggle('hs', s.short);
    root.classList.toggle('hv', s.veryShort);
    onChange?.(s);
  };
  read();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
  ro?.observe(root);
  // belt and braces: browsers that move their bars without resizing the element's box report it here
  window.addEventListener('resize', read);
  window.addEventListener('orientationchange', read);
  window.visualViewport?.addEventListener('resize', read);
  return () => {
    ro?.disconnect();
    window.removeEventListener('resize', read);
    window.removeEventListener('orientationchange', read);
    window.visualViewport?.removeEventListener('resize', read);
  };
}
