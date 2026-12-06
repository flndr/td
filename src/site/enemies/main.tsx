// PLACEHOLDER for the enemies page (./enemies/). Owned by the enemies agent: replace freely.
import { render } from 'preact';
import '../shared/site.css';
import { SiteNav } from '../shared/nav';

function App() {
  return (
    <>
      <SiteNav page="enemies" root="../" />
      <main class="s-main">
        <section class="s-sec"><div class="s-wrap">
          <span class="s-kick">Enemies</span>
          <h1 class="s-h2">Every enemy, age by age</h1>
          <p class="s-lead">This page is being built.</p>
        </div></section>
      </main>
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
