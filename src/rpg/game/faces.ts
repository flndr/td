// The interface's tower pictures with "Towers: Live 3D" (FACES of concept/docs/next/LIVE3D_BUILD.md): connects the
// stills of src/rpg/ui/stills.ts to the setting and to the 3D stage, once, from main.tsx. Every Portrait then shows
// the still of its tower made from the 3D model once the stage has made it, and the baked picture until then, with
// "Pictures", before the stage is loaded and after it failed. Nothing here loads the stage: the board does.
import { computed } from '@preact/signals';
import { towers3d } from './store';
import { stage3 } from './stage3';
import { connectStills, type StillMaker } from '../ui/stills';

/** True while the interface shows stills: the setting on "Live 3D" and the stage loaded and working. */
export const facesOn = computed(() => towers3d.value === 'live' && stage3.value.state === 'ready' && !!stage3.value.stage);

export function connectFaces(): void {
  connectStills({
    on: facesOn,
    maker: (): StillMaker | null => {
      const s = stage3.peek();
      if (s.state !== 'ready' || !s.stage) return null;
      const stage = s.stage;
      // one draw by the stage, its own camera in the baked portraits' window; stills.ts copies the canvas at once
      return (kind, px) => stage.portrait(kind, px).canvas;
    },
  });
}
