// Fetches, while the title is up, the images the first seconds of a run need: the board and everything on it
// that is not a tower (enemies but no boss, gate), the towers' base and the seven plain heads. The renderer loads images when
// it first draws them and shows drawn stand-ins until they are in; with these already in the browser's cache a
// new run or a continued one starts on the real art (playtest 2: flat stand-in art for 1 to 5 s on Play).
// Specialized heads and second-weapon hardware still load when a tower first shows them.
import { RPG_ART } from '../art/manifest';
import { WORLD_ART } from '../art/world';
import { WEAPON_IDS } from '../contract';

const kept: HTMLImageElement[] = [];
let started = false;

function images(v: unknown, out: Set<string>): void {
  if (typeof v === 'string') { if (/\.(webp|png|jpg)$/.test(v)) out.add(v); return; }
  if (v && typeof v === 'object') for (const x of Object.values(v as Record<string, unknown>)) images(x, out);
}

/** Starts the fetches once (later calls do nothing). URLs are relative to the page, as the renderer's are. */
export function preloadFirstArt(): void {
  if (started || typeof Image === 'undefined') return;
  started = true;
  const urls = new Set<string>();
  // everything of the world art but the bosses (one boss atlas decoded at a time: the renderer loads the coming boss
  // with the wave's preview and releases it after) and the old Walker (a Champion is a tier now: units.champion is
  // drawn no more)
  if (WORLD_ART) {
    const { bosses: _b, boss: _o, units, ...rest } = WORLD_ART as unknown as Record<string, unknown> & { units: Record<string, unknown> };
    void _b; void _o;
    const { champion: _c, ...kept } = units;
    void _c;
    images(rest, urls);
    images(kept, urls);
  }
  const board = RPG_ART.board as { base?: unknown; heads?: Record<string, unknown> } | undefined;
  images(board?.base, urls);
  for (const w of WEAPON_IDS) images(board?.heads?.[`${w}/plain`], urls);
  for (const url of urls) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    kept.push(img);
  }
}
