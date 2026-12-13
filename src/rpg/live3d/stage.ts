// The 3D chunk's entry (loaded by loadStage3() / loadTowerKit() of ./index.ts): the stage object the game holds,
// whose working parts are now the stills (portrait) and the tower kit (./kit.ts). The flat board's copying (frame)
// was dropped by the owner's decision of 13 December 2026 (one 3D scene for the whole fight): frame() answers
// every tower with ok false, so a board still asking for it draws its baked pictures.
import type { Cell, Stage, Stage3Frame, Stage3Result, Stage3Slot, Stage3Tower, StageInfo, Still, TowerKind } from './index';
import { buildStats, prepareTowers } from './kit';
import { disposeStills, onStillsLost, portrait } from './still';

export * as kit from './kit';

export function createStage(): Stage {
  const canvas = document.createElement('canvas');
  canvas.width = 1; canvas.height = 1;
  const slots: Stage3Slot[] = [];
  const empty = (): Cell => ({ sx: 0, sy: 0, sw: 0, sh: 0, dx: 0, dy: 0, dw: 0, dh: 0 });
  const shadows = empty();
  let failed = false, gone = false;
  const fails: ((why: string) => void)[] = [];
  const fail = (why: string): void => { if (failed) return; failed = true; for (const f of fails) { try { f(why); } catch { /* the caller's */ } } };
  let lastMs = 0;
  onStillsLost(() => fail('the WebGL context of the stills was lost'));
  return {
    canvas,
    get failed() { return failed; },
    onFail(cb) { fails.push(cb); },
    frame(f: Stage3Frame, towers: readonly Stage3Tower[]): Stage3Result {
      // dropped: no flat-board copies (see the head of this file)
      slots.length = towers.length;
      towers.forEach((t, i) => {
        const s = slots[i] ?? (slots[i] = { id: 0, ok: false, cell: empty(), alpha: 1, ax: 0, ay: 0, muzzles: [], grounds: [], top: 0 });
        s.id = t.id; s.ok = false; s.alpha = t.alpha;
        s.ax = (f.ox + t.x * f.S) * f.zoom + f.tx; s.ay = (f.oy + t.y * f.S) * f.zoom + f.ty;
      });
      return { slots, shadows };
    },
    prepare(kinds: readonly TowerKind[]): void { prepareTowers(kinds); },
    portrait(kind: TowerKind, px: number): Still {
      if (gone) throw new Error('the 3D stage was freed');
      const t0 = performance.now();
      try { return portrait(kind, px); } catch (e) {
        // a still that cannot be made is that still's failure only (FACES keeps the baked picture); a lost
        // context is the stage's
        const msg = e instanceof Error ? e.message : String(e);
        if (/context/i.test(msg)) fail(msg);
        throw e;
      } finally { lastMs = performance.now() - t0; }
    },
    info(): StageInfo {
      const b = buildStats();
      return { calls: 0, triangles: 0, shadowMaps: 0, ms: lastMs, towers: 0, width: 0, height: 0, scale: 1, builds: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.ms])) };
    },
    dispose(): void { if (gone) return; gone = true; disposeStills(); },
  };
}
