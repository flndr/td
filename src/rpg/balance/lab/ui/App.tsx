// The Balance Lab page (owner: LAB): five tabs over the balancing framework, a face on the same code as the
// command line (concept/docs/balance/LAB.md).
import { useEffect } from 'preact/hooks';
import { BenchTab } from './BenchTab';
import { ConfigTab } from './ConfigTab';
import { FindingsTab } from './FindingsTab';
import { RunTab } from './RunTab';
import { ScenarioTab } from './ScenarioTab';
import { TABS, benchResults, benchState, candidateDiff, findings, go, runState, tab } from './store';

export function App() {
  useEffect(() => installTooltip(), []);
  const t = tab.value;
  const badge = (id: string): string => {
    if (id === 'config') { const n = candidateDiff.value.changed.length; return n ? String(n) : ''; }
    if (id === 'run') return runState.value.status === 'running' ? '…' : runState.value.runs.length ? String(runState.value.runs.length) : '';
    if (id === 'bench') return benchState.value.status === 'running' ? '…' : benchResults.value.length ? String(benchResults.value.length) : '';
    if (id === 'findings') { const c = findings.value.counts; return c.serious + c.look ? String(c.serious + c.look) : ''; }
    return '';
  };
  return (
    <>
      <header class="top">
        <div class="brand">
          <h1>BFG Balance Lab</h1>
          <p>The balancing framework in the browser: scenarios, configurations, runs, benchmarks and findings on the game's own fight. Developer only. Nothing here changes the game.</p>
        </div>
        <nav class="tabs" aria-label="Sections">
          {TABS.map((x) => (
            <a key={x.id} href={`#${x.id}`} class={t === x.id ? 'on' : ''} aria-current={t === x.id ? 'page' : undefined} onClick={(e) => { e.preventDefault(); go(x.id); }}>
              <span class="long">{x.label}</span><span class="short">{x.short}</span>{badge(x.id) ? <span class="badge">{badge(x.id)}</span> : null}
            </a>
          ))}
        </nav>
      </header>
      <main>
        {t === 'scenario' ? <ScenarioTab /> : t === 'config' ? <ConfigTab /> : t === 'run' ? <RunTab /> : t === 'bench' ? <BenchTab /> : <FindingsTab />}
      </main>
      <footer class="foot">
        <p>Engine {__BALANCE_ENGINE__ || 'not known'} · built {__BALANCE_BUILT__} · the same code as <code>bun scripts/balance.ts</code>; guide: <code>concept/docs/balance/LAB.md</code></p>
      </footer>
    </>
  );
}

/** One tooltip for every element with a data-tip (bars): on pointer hover and on keyboard focus. */
function installTooltip(): () => void {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  const show = (el: Element, x: number, y: number) => {
    tip.textContent = el.getAttribute('data-tip');
    tip.style.display = 'block';
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let l = x + 14, t = y + 14;
    if (l + w > innerWidth - 6) l = Math.max(6, x - w - 14);
    if (t + h > innerHeight - 6) t = Math.max(6, y - h - 14);
    tip.style.left = `${l}px`; tip.style.top = `${t}px`;
  };
  const hide = () => { tip.style.display = 'none'; };
  const over = (e: PointerEvent) => { const el = (e.target as Element).closest?.('[data-tip]'); if (el) show(el, e.clientX, e.clientY); };
  const out = (e: PointerEvent) => { if ((e.target as Element).closest?.('[data-tip]')) hide(); };
  const focus = (e: FocusEvent) => { const el = (e.target as Element).closest?.('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); show(el, r.left + r.width / 2, r.bottom); } };
  document.addEventListener('pointerover', over);
  document.addEventListener('pointerout', out);
  document.addEventListener('focusin', focus);
  document.addEventListener('focusout', hide);
  addEventListener('scroll', hide, { passive: true });
  return () => { document.removeEventListener('pointerover', over); document.removeEventListener('pointerout', out); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', hide); tip.remove(); };
}
