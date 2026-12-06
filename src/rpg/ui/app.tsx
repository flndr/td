// The app: one screen at a time, the node sheet over it, a short message line.
import type { JSX } from 'preact';
import { useErrorBoundary } from 'preact/hooks';
import { NodeSheet } from './bridge';
import { Mastery } from './mastery';
import { Roster } from './roster';
import { build, buyNode, inspect, screen, toast, undo } from './store';
import { Tower } from './tower';
import { Trees } from './trees';

export function App(): JSX.Element {
  const [err, resetErr] = useErrorBoundary();
  if (err) {
    return (
      <div class="rp-root">
        <div class="rp-empty">
          <h2>This screen could not be drawn</h2>
          <p class="rp-fine">{String((err as Error)?.message ?? err)}</p>
          <button type="button" class="rp-btn rp-btn-cyan rp-wide" onClick={() => { screen.value = 'roster'; inspect.value = null; resetErr(); }}>Back to the towers</button>
        </div>
      </div>
    );
  }
  const b = build.value;
  const sc = b ? screen.value : 'roster';
  const open = inspect.value;
  const t = toast.value;
  return (
    <div class="rp-root">
      <div class="rp-col">
        {sc === 'roster' && <Roster />}
        {sc === 'tower' && <Tower />}
        {sc === 'trees' && <Trees />}
        {sc === 'mastery' && <Mastery />}
        {t && (
          <div class="rp-toast" role="status" key={t.key}>
            <span>{t.text}</span>
            {t.undo && <button type="button" class="rp-btn rp-btn-sm" onClick={undo}>Undo</button>}
          </div>
        )}
        {b && open && sc !== 'roster' && (
          <NodeSheet build={b} nodeId={open} onBuy={buyNode} onClose={() => { inspect.value = null; }} />
        )}
      </div>
    </div>
  );
}
