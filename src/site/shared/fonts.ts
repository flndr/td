// Chakra Petch for the site pages, from the copy the game build ships (play/fonts/), with the same faces and
// unicode-range split as src/ui/style.css. Injected as a <style> with URLs built from the page's relative root,
// so it works under any sub-path and makes no external request. Called by SiteNav; once per page.
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF';

export function ensureSiteFonts(root: string): void {
  if (typeof document === 'undefined' || document.getElementById('site-fonts')) return;
  const r = root.endsWith('/') ? root : root + '/';
  const css: string[] = [];
  for (const [sub, range] of [['latin', LATIN], ['latin-ext', LATIN_EXT]] as const) {
    for (const w of [500, 600, 700]) {
      css.push(`@font-face{font-family:'Chakra Petch';font-style:normal;font-weight:${w};font-display:swap;src:url(${r}play/fonts/ChakraPetch-${w}-${sub}.woff2) format('woff2');unicode-range:${range}}`);
    }
  }
  const el = document.createElement('style');
  el.id = 'site-fonts';
  el.textContent = css.join('\n');
  document.head.appendChild(el);
}
