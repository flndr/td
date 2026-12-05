// Entry point: picks the implementation (real modules, or dev-only fakes with ?fake=1) and boots
// the app shell (src/ui/shell.ts: loop, input, sizing, UI wiring).
import { startApp, type Impl } from './ui/shell';
import { Game } from './game';
import { Fx } from './fx';
import { Renderer } from './render';

async function boot(): Promise<void> {
  let impl: Impl = { Game, Fx, Renderer };
  // Dev-only fakes (stripped from production builds): run the UI without the real modules.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('fake')) {
    const [g, r] = await Promise.all([import('./dev/fake-game'), import('./dev/fake-render')]);
    impl = { Game: g.FakeGame, Fx: r.FakeFx, Renderer: r.FakeRenderer };
  }
  startApp(impl);
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('app');
  if (el) el.textContent = 'Failed to start. Please reload.';
});
