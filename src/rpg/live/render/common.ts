// Plain data and helpers shared by the entry file and the renderer chunk. No three.js, no art module.
import type { LiveErrorCode, LiveQuality, LiveQualityName } from './types';

/** Bump when the pictures change (KEEP files sets under it). */
export const LIVE_RENDER_VERSION = 1;

/** The one list of what the device may render. Converting another gun later means adding it here (its model
 *  module is already registered in models.ts, as in art/rpg/tower.js). */
export const LIVE_SCOPE: Record<string, { specs: readonly string[]; secondaries: readonly string[] }> = {
  gunner: { specs: ['plain', 'rapid', 'heavy', 'precision'], secondaries: ['cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] },
};

export function liveCovers(weapon: string, spec: string | null, secondary: string | null): boolean {
  const s = LIVE_SCOPE[weapon];
  if (!s) return false;
  if (!s.specs.includes(spec ?? 'plain')) return false;
  return secondary === null || secondary === weapon || s.secondaries.includes(secondary);
}

/** Quality presets. bake: as art/rpg/board.js (2 x 2 samples, 36 light passes, glow, layer shadows, rim, detail).
 *  phone: the default (20 light passes, otherwise as the bake). fast: the least (1 sample, no glow, no layer
 *  shadows, smaller shadow maps), for the "any angle" way. quick: as phone, with every light in one render and the
 *  finishing on the graphics chip (lighting 'single', art/kit/engine-quick.js): a few passes a picture, not ~120. */
export const LIVE_QUALITY: Record<LiveQualityName, LiveQuality> = {
  bake: { samples: 2, lights: 1, glow: true, layerShadows: true, rim: true, detail: true, shadowMap: 1024, lighting: 'passes' },
  phone: { samples: 2, lights: 0, glow: true, layerShadows: true, rim: true, detail: true, shadowMap: 1024, lighting: 'passes' },
  fast: { samples: 1, lights: 0, glow: false, layerShadows: false, rim: true, detail: true, shadowMap: 512, lighting: 'passes' },
  quick: { samples: 2, lights: 0, glow: true, layerShadows: true, rim: true, detail: true, shadowMap: 1024, lighting: 'single' },
};

export function liveQuality(q?: LiveQualityName | Partial<LiveQuality>): LiveQuality {
  if (typeof q === 'string') return { ...LIVE_QUALITY[q] };
  return { ...LIVE_QUALITY.phone, ...(q ?? {}) };
}

/** The quality as a flat record (KeepKey.quality). */
export function liveQualityKey(q: LiveQuality): Record<string, string | number | boolean> {
  const k: Record<string, string | number | boolean> = { samples: q.samples, lights: q.lights, glow: q.glow, layerShadows: q.layerShadows, rim: q.rim, detail: q.detail, shadowMap: q.shadowMap };
  // only quick sets carry the lighting, so the keys of sets kept before it existed stay the same
  if (q.lighting === 'single') k.lighting = 'single';
  return k;
}

/** Pixels a tile to ask for: the tile's device pixels at this zoom, rounded up to a step of 12, at least 24. */
export function liveBoardPpt(tileCssPx: number, dpr: number, zoom = 1): number {
  const px = tileCssPx * dpr * zoom;
  return Math.max(24, Math.ceil(px / 12 - 1e-9) * 12);
}

export class LiveRenderError extends Error {
  readonly code: LiveErrorCode;
  constructor(code: LiveErrorCode, message: string) { super(message); this.code = code; this.name = 'LiveRenderError'; }
}

/** The set's frame index for a screen angle (radians, 0 = east, clockwise). */
export function liveFacing(angle: number, facings: number): number {
  return ((Math.round((angle / (Math.PI * 2)) * facings) % facings) + facings) % facings;
}
