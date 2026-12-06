// Build-time values of the website build (vite.site.config.ts).

declare const __SITE_BUILD__: { commit: string; date: string; built: string };

declare module 'virtual:site-art' {
  /** [x, y, w, h, ax, ay] in atlas pixels (see src/art/manifest.ts). */
  type Frame = readonly [number, number, number, number, number, number];
  export interface SiteTowerArt {
    name: string;
    /** Relative to the game's page: 'art/medieval/tower-shooter.webp' (the site prefixes '<root>play/'). */
    image: string;
    base: Frame;
    turret: Frame | null;
    top: number;
  }
  export const TOWER_ART: Record<string, Record<string, SiteTowerArt>>;
  export const BOARDS: Record<string, { image: string; bytes: number }>;
}
