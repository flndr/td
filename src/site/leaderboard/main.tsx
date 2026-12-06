// Leaderboard page (./leaderboard/): the player's name, this device's record, the board and finished runs, for the
// machine game (classic tower-game runs apart and marked; Board.tsx).
import { render } from 'preact';
import '../shared/site.css';
import { SiteNav } from '../shared/nav';
import { LeaderboardPanel } from '../shared/Board';

const ROOT = '../';

function App() {
  return (
    <>
      <SiteNav page="leaderboard" root={ROOT} />
      <main class="s-main">
        <section class="s-sec" style={{ paddingTop: '32px' }}>
          <div class="s-wrap">
            <span class="s-kick">Leaderboard</span>
            <h1 class="s-h2">How far did you get?</h1>
            <p class="s-lead">
              Add your name and your best run of the machine game goes on the board, with its machines, top level and lanes.
              It follows your best run each time you open this page. Classic tower-game runs are kept apart.
            </p>
            <p class="lb-local">
              <b>This board is on this device only.</b> It holds your own entry and the runs played in this browser,
              not a worldwide ranking. A shared board for everyone comes later.
            </p>
            <div style={{ marginTop: '18px' }}><LeaderboardPanel root={ROOT} /></div>
          </div>
        </section>
      </main>
      <footer class="s-foot"><div class="s-wrap">Age of Defense · build <code>{__SITE_BUILD__.commit}</code> of {__SITE_BUILD__.date}</div></footer>
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);
