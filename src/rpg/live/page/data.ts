// The others' data for the page: SIZES' count (sizes.json) and LOOK's findings (look.json), read through one typed
// loader. Until a file exists (or while it does not have the expected shape) the page says "not counted yet"
// instead of failing: import.meta.glob finds no file and gives nothing. Owner: PAGE.

/* ---------------------------------------------------------------- SIZES (scripts/live-sizes.ts) */

/** One row of the download count: minified, gzip and brotli bytes. */
export interface SizeRow { name: string; min?: number; gzip?: number; brotli?: number; bytes?: number; note?: string }

export type Loaded<T> = { ok: true; data: T } | { ok: false; why: string };

const sizesFiles = import.meta.glob('./sizes.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const lookFiles = import.meta.glob('./look.json', { eager: true, import: 'default' }) as Record<string, unknown>;
/** LOOK's pictures beside look.json, by their path relative to this folder (the build copies them beside the page
 *  at the same path; they load as plain pictures, which a frame without its own origin allows). */
declare const __LIVE_LOOK_PICS__: string[];
const lookPics = new Set<string>(typeof __LIVE_LOOK_PICS__ !== 'undefined' ? __LIVE_LOOK_PICS__ : []);

function isObj(x: unknown): x is Record<string, unknown> { return !!x && typeof x === 'object' && !Array.isArray(x); }

/** sizes.json as written by SIZES. The page reads it loosely: it shows what is there and never guesses the rest. */
export function loadSizes(): Loaded<Record<string, unknown>> {
  const d = Object.values(sizesFiles)[0];
  if (d === undefined) return { ok: false, why: 'Not counted yet: the download count (sizes.json) has not been written.' };
  if (!isObj(d)) return { ok: false, why: 'Not counted yet: sizes.json is not in the expected shape.' };
  return { ok: true, data: d };
}

/** look.json as written by LOOK. */
export function loadLook(): Loaded<Record<string, unknown>> {
  const d = Object.values(lookFiles)[0];
  if (d === undefined) return { ok: false, why: 'Not compared yet: the comparison of the look (look.json) has not been written.' };
  if (!isObj(d)) return { ok: false, why: 'Not compared yet: look.json is not in the expected shape.' };
  return { ok: true, data: d };
}

/** The URL of one of LOOK's pictures, given as look.json names it (relative to src/rpg/live/page/), or null. */
export function lookPicture(rel: string): string | null {
  const k = rel.replace(/^\.\//, '');
  if (!lookPics.has(k)) return null;
  return import.meta.env.DEV ? `/src/rpg/live/page/${k}` : k;
}
