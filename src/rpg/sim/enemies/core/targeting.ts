// The nine targeting modes as one score (ENEMIES_BUILD.md). Owner: ENGINE. The fight's pick uses it, and mechanics
// that choose among enemies by the tower's mode may too (scoreFor(ctx.tower.targeting, e, ctx.tower)). Higher wins.
// The specialised modes (support, shielded, armoured) score a matching enemy above every other and fall back to
// First otherwise. Hidden enemies are never candidates (the caller skips them: `e.hidden`).
import type { Foe, TargetMode } from '../../contract';

const BIG = 1e9;

/** Its walking speed now (after slows and stuns), tiles a second. */
export function speedNow(e: Foe): number {
  const v = (e as unknown as { vNow?: number }).vNow;
  return v ?? e.speed ?? 0;
}

/** Whether e is hidden (a cloaked Phantom): nothing aims at it. */
export const isHidden = (e: Foe): boolean => (e.hidden ?? 0) > 0;

export function scoreFor(mode: TargetMode, e: Foe, from: { x: number; y: number }): number {
  switch (mode) {
    case 'last': return -e.d;
    case 'strong': return e.hp + e.shield;
    case 'weak': return -(e.hp + e.shield);
    case 'fast': return speedNow(e) + e.d * 1e-6;
    case 'support': return (e.protectGives ?? 0) > 0 || isSupport(e) ? BIG + e.d : e.d;
    case 'shielded': return e.shield > 0 ? BIG + e.shield : e.d;
    case 'armoured': return (e.armourHits ?? 0) > 0 ? BIG + (e.armourHits ?? 0) * 1e3 + e.d * 1e-3 : e.d;
    case 'near': return e.d;   // gone: loads as First
    default: return e.d;       // 'first' (and 'thickest', which the fight judges by crowding)
  }
  void from;
}

function isSupport(e: Foe): boolean { return !!(e as unknown as { edef?: { support?: boolean } }).edef?.support; }
