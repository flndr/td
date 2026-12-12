// The policies' own randomness: a small seeded generator (mulberry32). Every policy that varies anything draws from
// one of these, made from the game's seed and the policy's id, so the same seed plays the same game and two
// policies on one seed do not share a stream. Never Math.random.

export type Rng = () => number;

/** A 32-bit hash of a string (FNV-1a), to mix a policy's id into its seed. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A generator of numbers in [0, 1) from a seed and a salt (the policy's id). */
export function makeRng(seed: number, salt = ''): Rng {
  let a = (Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ hashString(salt)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The list in an order drawn from `rng` (Fisher-Yates on a copy). */
export function shuffled<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
