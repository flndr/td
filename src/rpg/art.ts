// Tower art for the screens. Owner: the tower artist (this file is a placeholder until the art exists).
import type { WeaponId } from './contract';

export interface PortraitLayers {
  /** Image URLs, back to front, all the same size and registered on the same canvas. */
  layers: string[];
  w: number;
  h: number;
}

/** The large picture of a tower for the tower page: its weapon, its specialization (a PATHS id) and its
 *  secondary mastery. Returns null while no art exists for that combination; the screens then draw a stand-in. */
export function towerPortrait(_weapon: WeaponId, _spec: string | null, _secondary: WeaponId | null): PortraitLayers | null {
  return null;
}
