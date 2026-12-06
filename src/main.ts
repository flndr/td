// Entry point: picks the implementation (real modules, or dev-only fakes with ?fake=1) and boots
// the app shell (src/ui/shell.ts: loop, input, sizing, UI wiring).
//
// Renderer switch (one place): the sprite renderer (src/view/renderer.ts SpriteRenderer + DayFx) or the
// old neon pair (src/render.ts Renderer + src/fx.ts Fx). `?r=sprite` / `?r=neon` overrides the default.
// Both are looked up with import.meta.glob, so a pair that is missing or removed does not break the build:
// the other one is used.
import { startApp, type Impl } from './ui/shell';
import { Game } from './game';
import type { FxApi, RendererApi, ViewState } from './types';

/** Which renderer runs when the page does not say. */
const DEFAULT_RENDERER: 'sprite' | 'neon' = 'sprite';

type RendererCtor = new (canvas: HTMLCanvasElement, fx: FxApi, view: ViewState) => RendererApi;
type FxCtor = new () => FxApi;
type Loader = () => Promise<Record<string, unknown>>;

const SPRITE = import.meta.glob(['./view/renderer.ts', './view/dayfx.ts']) as Record<string, Loader>;
const NEON = import.meta.glob(['./render.ts', './fx.ts']) as Record<string, Loader>;

async function pair(mods: Record<string, Loader>, r: string, rName: string, f: string, fName: string): Promise<{ Renderer: RendererCtor; Fx: FxCtor } | null> {
  if (!mods[r] || !mods[f]) return null;
  try {
    const [rm, fm] = await Promise.all([mods[r](), mods[f]()]);
    const R = rm[rName] as RendererCtor | undefined;
    const F = fm[fName] as FxCtor | undefined;
    return R && F ? { Renderer: R, Fx: F } : null;
  } catch (err) {
    console.error(err);
    return null;
  }
}

const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&display=swap';

// The web font is optional (system-ui fallback). A render-blocking <link rel=stylesheet> in the HTML
// kept the page blank for as long as the font host hung, so the stylesheet is attached here instead.
function loadFont(): void {
  try {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_CSS;
    document.head.appendChild(link);
  } catch { /* fallback font */ }
}

async function boot(): Promise<void> {
  loadFont();
  const q = new URLSearchParams(location.search);
  // Dev-only fakes (stripped from production builds): run the UI without the real modules.
  if (import.meta.env.DEV && q.has('fake')) {
    const [g, r] = await Promise.all([import('./dev/fake-game'), import('./dev/fake-render')]);
    let vis: { Renderer: RendererCtor; Fx: FxCtor } = { Renderer: r.FakeRenderer, Fx: r.FakeFx };
    // ?fake=1&r=sprite: fake game with the real sprite renderer.
    if (q.get('r') === 'sprite') vis = (await pair(SPRITE, './view/renderer.ts', 'SpriteRenderer', './view/dayfx.ts', 'DayFx')) ?? vis;
    startApp({ Game: g.FakeGame, ...vis });
    return;
  }
  const want = q.get('r') === 'neon' ? 'neon' : q.get('r') === 'sprite' ? 'sprite' : DEFAULT_RENDERER;
  const sprite = () => pair(SPRITE, './view/renderer.ts', 'SpriteRenderer', './view/dayfx.ts', 'DayFx');
  const neon = () => pair(NEON, './render.ts', 'Renderer', './fx.ts', 'Fx');
  const vis = want === 'sprite' ? (await sprite()) ?? (await neon()) : (await neon()) ?? (await sprite());
  if (!vis) throw new Error('no renderer');
  const impl: Impl = { Game, ...vis };
  startApp(impl);
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('app');
  if (el) el.textContent = 'Failed to start. Please reload.';
});
