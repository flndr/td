// Settings of the Masteries page that depend on where it is served.
import { MACHINE_ART } from '../../mastery/art';

/** Relative path from this page (./masteries/) to the site root, ending in "/". */
export const SITE_ROOT = '../';

/**
 * The machine's layered pictures, relative to this page. MACHINE_ART.base is written for the game's page
 * ("./art/machine" next to play/index.html); the site loads the game's art from ../play/art/ (the site's dev
 * server maps /play/art/ to public/art/), so the same folder seen from ./masteries/ is ../play/art/machine.
 */
export const MACHINE_BASE = SITE_ROOT + 'play/' + MACHINE_ART.base.replace(/^\.\//, '').replace(/\/$/, '');

export interface BuildInfo { commit: string; date: string }

/** The build the page reflects (vite.site.config.ts injects __SITE_BUILD__); null outside the site build. */
export function buildInfo(): BuildInfo | null {
  if (typeof __SITE_BUILD__ !== 'undefined' && __SITE_BUILD__) return { commit: __SITE_BUILD__.commit, date: __SITE_BUILD__.date };
  return null;
}
