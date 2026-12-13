// The previews of the site: pages that show something that is not in the game yet (a possible gun, an enemy, a
// feature), each built from a folder src/site/preview/<id>/ into preview/<id>/ (build.ts, at site assembly).
// This list is what the landing page's workshop and the menu show, and what the build builds, in this order.
// Browser-safe: the landing page imports it (only the named fields of each data file go into its bundle).
// How to add one: concept/docs/PREVIEWS.md.
import { name as plasmaName, tagline as plasmaLine, status as plasmaStatus } from '../../../concept/docs/next/data/plasma.json';

export interface PreviewCard {
  /** The folder (src/site/preview/<id>/) and the address (preview/<id>/). */
  id: string;
  name: string;
  /** One line over the name: what kind of thing it is. */
  kicker: string;
  /** What it does, in one sentence (from its data file). */
  line: string;
  /** Where it stands (its data file's `status`). */
  status: string;
  /** Its picture on the landing page, inside its folder (img/...), and the words for it. */
  picture: string;
  alt: string;
}

export const PREVIEWS: PreviewCard[] = [
  {
    id: 'plasma', name: plasmaName, kicker: 'The preview behind the seventh gun', line: plasmaLine, status: plasmaStatus,
    picture: 'img/look-plain.webp', alt: 'The Plasma tower: a gunmetal base and head with two pink-lit barrels',
  },
];
