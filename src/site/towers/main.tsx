// Old address ./towers/: the eight tower types of the classic game are now the eight masteries of the one
// machine. This page only points on (to masteries/, keeping an old #family anchor, and to the classic game).
// data.ts stays: tests/site_towers.test.ts still checks the classic towers' numbers with it.
import { render } from 'preact';
import '../shared/site.css';
import '../notfound/notfound.css';
import { SiteNav } from '../shared/nav';

const ROOT = '../';
const hash = typeof location !== 'undefined' ? location.hash : '';

function App() {
  return (
    <>
      <SiteNav page="towers" root={ROOT} />
      <main class="s-main nf">
        <div class="nf-in s-wrap">
          <div class="nf-plate s-plate brass">
            <span class="s-kick">Towers</span>
            <h1 class="nf-h">The towers became masteries</h1>
            <p class="nf-p">There is one tower now, the machine, and the eight tower types live on as the masteries in its tree. The old tower game stays playable as the classic game.</p>
            <div class="nf-btns">
              <a class="s-btn primary big" href={ROOT + 'masteries/' + hash}>Masteries</a>
              <a class="s-btn big" href={ROOT + 'classic/'}>Classic game</a>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
