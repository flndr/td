// Entry of the Towers page (site/towers/index.html mounts it into <div id="app">).
import { render } from 'preact';
import '../shared/site.css';
import './towers.css';
import { TowersPage } from './page';

const el = document.getElementById('app');
if (el) render(<TowersPage />, el);
