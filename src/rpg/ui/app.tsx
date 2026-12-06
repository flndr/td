// The prototype page (rpg.html): the roster, and the tower screens (host.tsx) over it for the chosen tower,
// backed by the prototype's store.
import type { JSX } from 'preact';
import { useErrorBoundary } from 'preact/hooks';
import { TowerScreens } from './host';
import { Roster } from './roster';
import { build, open, opening, protoHost } from './store';

export function App(): JSX.Element {
  const [err, resetErr] = useErrorBoundary();
  if (err) {
    return (
      <div class="rp-root">
        <div class="rp-empty">
          <h2>This screen could not be drawn</h2>
          <p class="rp-fine">{String((err as Error)?.message ?? err)}</p>
          <button type="button" class="rp-btn rp-btn-cyan rp-wide" onClick={() => { open.value = false; resetErr(); }}>Back to the towers</button>
        </div>
      </div>
    );
  }
  if (build.value && open.value) return <TowerScreens key={opening.value} host={protoHost} />;
  return <div class="rp-root"><div class="rp-col"><Roster /></div></div>;
}
