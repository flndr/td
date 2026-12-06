// Layered machine pictures for the preview. Owner: the machine art. PLACEHOLDER until the pictures exist.
import type { MachineArt } from './contract';

export const MACHINE_ART: MachineArt = {
  available: false, size: 640, frames: ['industrial', 'modern', 'future'],
  order: ['treasury', 'rally', 'snare', 'plague', 'bombard', 'storm', 'marksman', 'shooter'],
  base: './art/machine',
};
