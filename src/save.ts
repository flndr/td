// Persistence in localStorage. Every access is wrapped: in sandboxed viewers storage can be
// missing or throw on access, and the game must keep working (in memory) without it.
import type { MetaId, MetaLevels, Quality } from './types';

export type Speed = 1 | 2 | 3;

export interface SaveData {
  best: number;     // best wave reached
  shards: number;   // currency for permanent upgrades
  meta: MetaLevels; // permanent upgrade levels
  sound: boolean;
  quality: Quality;
  speed: Speed;
  runs: number;
}

const KEY = 'neon-swarm.save.v1';
const META_IDS: MetaId[] = ['dmg', 'gold', 'start', 'xp', 'lives', 'crit'];

export function defaults(): SaveData {
  return { best: 0, shards: 0, meta: {}, sound: true, quality: 'high', speed: 1, runs: 0 };
}

function storage(): Storage | null {
  try {
    const s = typeof window !== 'undefined' ? window.localStorage : null;
    return s ?? null;
  } catch {
    return null;
  }
}

const num = (v: unknown, d: number): number =>
  typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : d;

export function load(): SaveData {
  const d = defaults();
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return d;
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object') return d;
    const meta: MetaLevels = {};
    const m = (o.meta ?? {}) as Record<string, unknown>;
    for (const id of META_IDS) {
      const lv = num(m[id], 0);
      if (lv > 0) meta[id] = lv;
    }
    const sp = o.speed;
    return {
      best: num(o.best, 0),
      shards: num(o.shards, 0),
      meta,
      sound: o.sound !== false,
      quality: o.quality === 'low' ? 'low' : 'high',
      speed: sp === 2 || sp === 3 ? sp : 1,
      runs: num(o.runs, 0),
    };
  } catch {
    return d;
  }
}

export function save(data: SaveData): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full, blocked or missing: keep going in memory */
  }
}
