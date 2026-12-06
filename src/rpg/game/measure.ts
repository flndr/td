// The layout follows the REAL size of the game's root element, never the phone screen (no vh): inside an app's
// page viewer the visible area is about 390 x 590 and moves with the browser's bars. The same idea as the old
// game's measure (not imported): the root is sized by `position: fixed; inset: 0` and measured here.
//   --app-w / --app-h  the root's size in px
//   .hs  700 px tall or less     .hv  620 px tall or less     .hx  540 px tall or less     .wn  370 px wide or less
export function watchSize(root: HTMLElement): () => void {
  let w0 = -1, h0 = -1;
  const read = (): void => {
    const w = Math.round(root.clientWidth), h = Math.round(root.clientHeight);
    if (w <= 0 || h <= 0 || (w === w0 && h === h0)) return;
    w0 = w; h0 = h;
    root.style.setProperty('--app-w', `${w}px`);
    root.style.setProperty('--app-h', `${h}px`);
    root.classList.toggle('hs', h <= 700);
    root.classList.toggle('hv', h <= 620);
    root.classList.toggle('hx', h <= 540);
    root.classList.toggle('wn', w <= 370);
  };
  read();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
  ro?.observe(root);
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
