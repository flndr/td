// What each campaign wave is (owner: PROGRESS), read from the game's own wave specs (campaignWave), beside the
// seven kinds of the owner's brief 15.2. The game names its own kinds (normal, debut, combine, modifier, tier, boss,
// breather); the brief's kinds are mapped from them by the rules below (derived, written out in PROGRESS.md):
//
//   boss      the game's 'boss' (the Harvester on 10, 30, 50, 70, 90; a boss of its own on 20, 40, 60, 80, 100)
//   newcomer  'debut' (an archetype's first wave) or 'modifier' (a modifier's first wave)
//   elite     'tier' (a tier's first wave) or an Invasion (every body Enhanced or better)
//   recovery  'breather' (the wave after a boss, budget x 0.85)
//   mixed     'combine' (an archetype's first combination), or any other wave with three archetypes or more
//   pressure  a remaining wave whose threat per second of spawning is in the top quarter of the remaining waves of
//             its block of ten (the game has no pressure kind: this is the measure's own rule)
//   normal    the rest
//
// Browser-safe.
import { campaignWave } from '../../sim/waves/index';
import type { WaveKind } from '../../sim/waves/spec';

export const BRIEF_KINDS = ['normal', 'newcomer', 'pressure', 'recovery', 'mixed', 'elite', 'boss'] as const;
export type BriefKind = (typeof BRIEF_KINDS)[number];

export interface WaveFacts {
  wave: number;
  /** The game's kind and the brief's kind (derived by the rules above). */
  gameKind: WaveKind;
  kind: BriefKind;
  phase: string;
  formation: string;
  boss: string | null;
  /** What is new this wave (an archetype, a modifier or a tier), or ''. */
  newcomer: string;
  /** The threat the wave spent and its budget, its kill gold, bodies, seconds of spawning, threat per second. */
  threat: number;
  budget: number;
  gold: number;
  bodies: number;
  duration: number;
  density: number;
  archetypes: number;
}

/** The facts of waves `from` to `to` (campaign seed), each with its brief kind. */
export function waveFacts(from = 1, to = 100): WaveFacts[] {
  const rows: WaveFacts[] = [];
  // the pressure rule needs the whole block of ten around each wave
  const lo = Math.floor((from - 1) / 10) * 10 + 1, hi = Math.min(100, Math.ceil(to / 10) * 10);
  for (let w = Math.max(1, lo); w <= Math.max(hi, to); w++) {
    const s = campaignWave(w);
    const archetypes = new Set(s.groups.map((g) => g.archetype)).size;
    let kind: BriefKind;
    switch (s.kind) {
      case 'boss': kind = 'boss'; break;
      case 'debut': case 'modifier': kind = 'newcomer'; break;
      case 'tier': kind = 'elite'; break;
      case 'breather': kind = 'recovery'; break;
      case 'combine': kind = 'mixed'; break;
      default: kind = s.formation === 'invasion' ? 'elite' : archetypes >= 3 ? 'mixed' : 'normal';
    }
    const duration = Math.max(1, s.duration);
    rows.push({
      wave: w, gameKind: s.kind, kind, phase: s.phase, formation: s.formation, boss: s.boss?.id ?? null,
      newcomer: s.preview.isNew ?? (s.preview.newKind ? s.preview.newRule.split(':')[0] : ''),
      threat: s.threat, budget: s.budget, gold: s.gold, bodies: s.bodies, duration, density: s.threat / duration, archetypes,
    });
  }
  for (let b = 0; b < rows.length; b += 10) {
    const block = rows.slice(b, b + 10).filter((r) => r.kind === 'normal');
    if (block.length < 2) continue;
    const sorted = block.map((r) => r.density).sort((x, y) => y - x);
    const cut = sorted[Math.max(0, Math.ceil(block.length / 4) - 1)];
    for (const r of block) if (r.density >= cut) r.kind = 'pressure';
  }
  return rows.filter((r) => r.wave >= from && r.wave <= to);
}
