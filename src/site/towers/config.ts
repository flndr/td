// Settings of the Towers page that depend on where it is served.

/**
 * Where the game's art lives, relative to the towers page (one constant, ends in "/"). On the finished site the
 * page is ./towers/ and the game ./play/, so the atlases are at ../play/art/. In development (Vite serves
 * public/ at the root) they are at /art/.
 */
export const ART_BASE: string = import.meta.env?.DEV ? '/art/' : '../play/art/';

/** Relative path from the towers page to the site root (for the shared menu). */
export const SITE_ROOT = '../';

export interface BuildInfo { commit: string; time: string; sim?: string }

declare const __SITE_BUILD__: BuildInfo | undefined;
declare const __LAB_BUILD__: BuildInfo | undefined;

/** The build the page was made from, when the site build injects it (as vite.lab.config.ts does for the lab). */
export function buildInfo(): BuildInfo | null {
  if (typeof __SITE_BUILD__ !== 'undefined' && __SITE_BUILD__) return __SITE_BUILD__;
  if (typeof __LAB_BUILD__ !== 'undefined' && __LAB_BUILD__) return __LAB_BUILD__;
  return null;
}
