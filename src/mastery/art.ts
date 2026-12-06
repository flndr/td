// Layered machine pictures for the preview. Owner: the machine art.
// Sources: art/machine/ (chassis.js, modules.js); rendered by
//   bun art/bake.ts run /art/machine/lab.js layers '{"frame":"industrial"}' --out public/art/machine
// Every layer is a 640 x 640 transparent WebP with the same camera and anchor (pad centre at 320, 462).
// Draw chassis.webp, then the owned masteries' modules in `order` (back to front). Modules are cut where the
// chassis hides them and carry their own shadows on the chassis and the ground, so plain layering is correct.
import type { MachineArt } from './contract';

export const MACHINE_ART: MachineArt = {
  available: true, size: 640, frames: ['industrial', 'modern', 'future'],
  order: ['rally', 'bombard', 'storm', 'snare', 'plague', 'marksman', 'treasury', 'shooter'],
  base: './art/machine',
};
