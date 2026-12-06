// Entry of the Machine page (site/machine/index.html mounts it into <div id="app">).
import { render } from 'preact';
import '../shared/site.css';
import './machine.css';
import { MachinePage } from './page';

const el = document.getElementById('app');
if (el) render(<MachinePage />, el);
