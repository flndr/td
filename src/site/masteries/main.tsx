// Entry of the Masteries page (site/masteries/index.html mounts it into <div id="app">). The texts render at once;
// the simulation that gives the real figures is loaded after the first paint.
import { render } from 'preact';
import '../shared/site.css';
import './masteries.css';
import { MasteriesPage, loadNumbers } from './page';

const el = document.getElementById('app');
if (el) {
  render(<MasteriesPage />, el);
  loadNumbers();
}
