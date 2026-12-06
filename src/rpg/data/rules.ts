// The tower RPG's rules and numbers that are not part of a weapon. Owner: the lead. Provisional.
import type { RpgRules } from '../contract';

export const RULES: RpgRules = {
  levelCap: 40,
  pointsPerLevel: 1,
  // 100 experience for level 2, growing 12% per level: about 77,000 in all for level 40.
  xpToNext: (level) => Math.round(100 * Math.pow(1.12, level - 1)),
  // A level is worth something by itself, so an unspent point is never a dead level.
  perLevel: [{ stat: 'damage', op: 'pct', value: 3 }],
  gateway: { cost: 2, level: 8 },
  keystoneLevel: 12,
  hybridKeystoneLevel: 20,
};
