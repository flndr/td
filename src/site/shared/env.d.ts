// Build-time values of the website build (vite.site.config.ts).

declare const __SITE_BUILD__: { commit: string; date: string; built: string };

declare module 'virtual:site-rpg' {
  /** One weapon of the Tower RPG as the landing page shows it (vite.site.config.ts, siteRpg). */
  export interface SiteWeapon {
    id: string; name: string; line: string; nodes: number;
    /** What it fires ("Rounds"), the second half of a pairing's name. */
    noun: string;
    /** As a second weapon: the one word it adds ("Homing") and what that does in a sentence. */
    adds: string; addsLine: string;
    /** What the Spread lane does on this weapon (the first step's text), or null for a weapon not converted yet. */
    spread: string | null;
    /** Its three forms: the path's id and name, the keystone's name, what it is best against, its sentence, its
     *  price, and the names of its three upgrades (null or empty for a weapon not converted yet). */
    specs: { id: string; path: string; name: string; best: string | null; line: string | null; price: string | null; upgrades: string[] }[];
  }
  type Box = { x: number; y: number; w: number; h: number };
  /** A tower's portrait: images to stack back to front (relative to the game's page), their canvas, the drawn box. */
  export interface SitePortrait { layers: string[]; w: number; h: number; box: Box }
  export const RPG: {
    weapons: SiteWeapon[];
    /** '<weapon>/<plain or path id>' and, where the hardware is baked, '<weapon>/<path id>+<second weapon>'. */
    portraits: Record<string, SitePortrait>;
    /** The base ring's box in the portrait canvas (the same size for every tower), or null. */
    ring: Box | null;
    pairings: number;
    nodes: number;
    rules: { levelCap: number; pointsPerLevel: number; keystoneLevel: number; hybridKeystoneLevel: number; gatewayLevel: number; gatewayCost: number };
    boss: { every: number; gate: number };
    /** The four lanes in screen order, and the trees' shape (steps, costs). */
    lanes: string[];
    shape: { laneSteps: number; formCost: number; upgrades: number; upgradeRanks: number; secondLaneSteps: number; synergies: number; synergyCost: number; barSteps: number };
    /** '<primary>+<secondary>' -> the pairing's name ("Homing Rounds"). */
    pairNames: Record<string, string>;
    gate: number;
  };
}
