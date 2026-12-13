// The 28 Gunner combinations of the trial, and the baked side of every comparison: the game's own manifest and
// drawing code (src/rpg/art.ts, src/rpg/view/atlas.ts), so the baked pictures are drawn exactly as the board draws
// them. Owner: PAGE (concept/docs/next/LIVE_TOWERS_BUILD.md).
import { towerBoardArt, towerPortrait, type TowerBoardArt, type PortraitLayers } from '../../art';
import type { WeaponId } from '../../contract';

export const SPECS = ['plain', 'rapid', 'heavy', 'precision'] as const;
export type Spec = (typeof SPECS)[number];
export const SECONDARIES = ['cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const;
export type Secondary = (typeof SECONDARIES)[number];

export interface Combo { spec: Spec; secondary: Secondary | null }

export const SPEC_NAME: Record<Spec, string> = { plain: 'Plain', rapid: 'Rapid Fire', heavy: 'Heavy Fire', precision: 'Precision' };
export const SEC_NAME: Record<Secondary, string> = { cannon: 'Cannon', missile: 'Missile', railgun: 'Railgun', arc: 'Arc', beam: 'Beam', plasma: 'Plasma' };

/** All 28: each head alone, then with each second weapon. */
export const COMBOS: Combo[] = SPECS.flatMap((spec) => [{ spec, secondary: null }, ...SECONDARIES.map((secondary) => ({ spec, secondary }))]);

export function comboId(c: Combo): string { return c.secondary ? `${c.spec}+${c.secondary}` : c.spec; }
export function comboName(c: Combo): string { return c.secondary ? `${SPEC_NAME[c.spec]} + ${SEC_NAME[c.secondary]}` : `${SPEC_NAME[c.spec]}, no second weapon`; }
export function comboById(id: string): Combo { return COMBOS.find((c) => comboId(c) === id) ?? COMBOS[0]; }

export function bakedBoard(c: Combo): TowerBoardArt | null { return towerBoardArt('gunner', c.spec, c.secondary as WeaponId | null); }
export function bakedPortrait(c: Combo): PortraitLayers | null { return towerPortrait('gunner', c.spec, c.secondary as WeaponId | null); }

/* ---------------------------------------------------------------- images, loaded once per URL */

const imgs = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = imgs.get(url);
  if (!p) {
    p = new Promise((ok, no) => {
      const i = new Image();
      i.decoding = 'async';
      i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).then(() => ok(i), () => ok(i)); };
      i.onerror = () => { imgs.delete(url); no(new Error(`The picture ${url} did not load.`)); };
      i.src = url;
    });
    imgs.set(url, p);
  }
  return p;
}

export async function loadBaked(c: Combo): Promise<{ art: TowerBoardArt; images: Record<string, HTMLImageElement> } | null> {
  const art = bakedBoard(c);
  if (!art) return null;
  const list = await Promise.all(art.images.map(loadImage));
  const images: Record<string, HTMLImageElement> = {};
  art.images.forEach((u, i) => { images[u] = list[i]; });
  return { art, images };
}
