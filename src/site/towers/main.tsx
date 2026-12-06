// PLACEHOLDER for the towers page (./towers/). Owned by the towers agent: replace freely.
import { render } from 'preact';
import '../shared/site.css';
import { SiteNav } from '../shared/nav';

function App() {
  return (
    <>
      <SiteNav page="towers" root="../" />
      <main class="s-main">
        <section class="s-sec"><div class="s-wrap">
          <span class="s-kick">Towers</span>
          <h1 class="s-h2">Every tower and its numbers</h1>
          <p class="s-lead">This page is being built.</p>
        </div></section>
      </main>
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
