// Settings of the Towers page that depend on where it is served.

/**
 * Where the game's art lives, relative to the towers page (one constant, ends in "/"). On the site the page is
 * ./towers/ and the game ./play/, so the atlases are at ../play/art/ (the site's dev server maps /play/art/ to
 * public/art/, so the same path works in development).
 */
export const ART_BASE = '../play/art/';

/** Relative path from the towers page to the site root (for the shared menu and links to other pages). */
export const SITE_ROOT = '../';

export interface BuildInfo { commit: string; date: string }

/** The build the numbers come from (vite.site.config.ts injects __SITE_BUILD__); null outside the site build. */
export function buildInfo(): BuildInfo | null {
  if (typeof __SITE_BUILD__ !== 'undefined' && __SITE_BUILD__) return { commit: __SITE_BUILD__.commit, date: __SITE_BUILD__.date };
  return null;
}
