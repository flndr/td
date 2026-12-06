// The Machine: a page of the website. Placeholder until its author fills it in.
import { render } from 'preact';
import '../shared/site.css';
import { SiteNav } from '../shared/nav';

render(<><SiteNav page="machine" root="../" /><main style={{ padding: '24px 16px', color: '#e8ecf5' }}><h1>The Machine</h1><p>Being written.</p></main></>, document.getElementById('app')!);
