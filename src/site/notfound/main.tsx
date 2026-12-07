// 404 page (404.html at the site root). GitHub Pages serves it at any unknown address, at any depth; the page's
// <base> (set by a script first in its head, see scripts/site-meta.ts) points at the site root, and the menu
// gets that root as an absolute path.
import { render } from 'preact';
import '../shared/site.css';
import './notfound.css';
import { SiteNav, siteLinks } from '../shared/nav';

const ROOT = (() => { try { return new URL(document.baseURI).pathname; } catch { return '/'; } })();

function App() {
  return (
    <>
      <SiteNav page="notfound" root={ROOT} />
      <main class="s-main nf">
        <div class="nf-in s-wrap">
          <div class="nf-plate s-plate brass">
            <span class="s-kick">404</span>
            <h1 class="nf-h">This page does not exist</h1>
            <p class="nf-p">The address may be mistyped, or the page has moved. The towers are still standing.</p>
            <div class="nf-btns">
              <a class="s-btn primary big" href={ROOT}>Home</a>
              <a class="s-btn big" href={ROOT + 'rpg/'}>Play</a>
            </div>
            <p class="nf-more">
              {siteLinks(ROOT).filter((i) => i.group === 'main' && i.id !== 'play').map((i) => <a key={i.id} href={i.href}>{i.label}</a>)}
            </p>
          </div>
        </div>
      </main>
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
