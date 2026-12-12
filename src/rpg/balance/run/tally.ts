// The runner's own count of enemies and threat from what the fight already shows (owner: RUNNER): new enemies on
// the lane, kill, leak and offspring events. It stands in for ENGINE's telemetry where that is not there, and gives
// the outcome's counts either way. Threat is the game's own (src/rpg/sim/waves/generate.ts unitThreat and the wave's
// spec): every enemy carries the threat it was bought for, offspring and a boss's guard carry none (their threat is
// inside their parent's or boss's), so introduced = eliminated + escaped + remaining.
import { MODIFIER_IDS, type ArchetypeId, type BossId, type ModifierId, type OffspringId, type TierId } from '../../contract';
import { ARCHETYPE_IDS, BOSSES, FORMATIONS, OFFSPRING, SPEED_EXP } from '../../data/waves';
import type { EnemyView, FightEvent } from '../../sim/contract';
import { budget, unitThreat } from '../../sim/waves/generate';
import { campaignWave } from '../../sim/waves/index';

interface Seen { arch: string; threat: number; child: boolean; gone: boolean }
export interface EnemyLine { spawned: number; killed: number; escaped: number; threat: number }

const modList = (mask: number): ModifierId[] => MODIFIER_IDS.filter((_, i) => (mask & (1 << i)) !== 0);

/** Threat of one hand-made enemy (no wave spec behind it). */
export function threatOfEnemy(id: string, tier: TierId = 'normal', mods: readonly ModifierId[] = [], wave = 1): number {
  if ((ARCHETYPE_IDS as readonly string[]).includes(id)) return unitThreat(id as ArchetypeId, mods, tier);
  if (id in OFFSPRING) { const y = OFFSPRING[id as OffspringId]; return y.hp * Math.pow(y.speed, SPEED_EXP); }
  const b = BOSSES[id as BossId];
  if (b) {
    const ws = Object.keys(b.waves).map(Number);
    const w = ws.includes(wave) ? wave : ws[0];
    return w ? b.waves[w] * budget(w) : 0;
  }
  return 0;
}

export class Tally {
  private readonly seen = new Map<number, Seen>();
  private readonly waveThreat = new Map<number, { byKey: Map<string, number>; boss: number }>();
  readonly byEnemy: Record<string, EnemyLine> = {};
  introduced = 0; eliminated = 0; escaped = 0; offspring = 0;
  threatIn = 0; threatOut = 0; threatEscaped = 0;
  peak = 0;
  /** Gate strength lost (leak events), also while the gate is held. */
  gateLost = 0;
  wavesCleared: number[] = [];

  private line(arch: string): EnemyLine { return (this.byEnemy[arch] ??= { spawned: 0, killed: 0, escaped: 0, threat: 0 }); }

  private add(id: number, arch: string, threat: number, child: boolean): Seen {
    const s: Seen = { arch, threat, child, gone: false };
    this.seen.set(id, s);
    this.introduced++;
    if (child) this.offspring++;
    this.threatIn += threat;
    const L = this.line(arch);
    L.spawned++; L.threat += threat;
    return s;
  }

  /** A hand-made enemy just spawned by the runner. */
  spawned(e: EnemyView, threat: number): void {
    if (!this.seen.has(e.id)) this.add(e.id, e.arch ?? e.kind, threat, !!e.child);
  }

  /** The threat a campaign wave's enemy was bought for. */
  private campaignThreat(e: EnemyView): number {
    if (e.child || (e.guardOf ?? -1) >= 0) return 0;
    let w = this.waveThreat.get(e.wave);
    if (!w) {
      const spec = campaignWave(e.wave);
      const syn = FORMATIONS[spec.formation]?.synergy ?? 1;
      const byKey = new Map<string, number>();
      let groups = 0;
      for (const g of spec.groups) {
        byKey.set(`${g.archetype}|${g.tier}|${[...g.modifiers].sort().join('+')}`, g.threat * syn);
        groups += g.threat * syn * g.count;
      }
      w = { byKey, boss: spec.boss ? Math.max(0, spec.threat - groups) : 0 };
      this.waveThreat.set(e.wave, w);
    }
    if (e.family === 'boss' || e.rank === 'boss') return w.boss;
    const k = `${e.arch}|${e.tier ?? 'normal'}|${modList(e.mods ?? 0).sort().join('+')}`;
    return w.byKey.get(k) ?? threatOfEnemy(e.arch ?? 'grunt', e.tier ?? 'normal', modList(e.mods ?? 0), e.wave);
  }

  /** After each tick: new enemies on the lane (a campaign wave's, or offspring). */
  scan(enemies: readonly EnemyView[]): void {
    let alive = 0;
    for (const e of enemies) {
      if (!e.alive) continue;
      alive++;
      if (!this.seen.has(e.id)) this.add(e.id, e.arch ?? e.kind, this.campaignThreat(e), !!e.child);
    }
    if (alive > this.peak) this.peak = alive;
  }

  /** The tick's events (drained once per tick). */
  events(list: readonly FightEvent[]): void {
    for (const ev of list) {
      if (ev.type === 'offspring') {
        if (!this.seen.has(ev.enemy)) this.add(ev.enemy, ev.name || 'offspring', 0, true);
      } else if (ev.type === 'kill' || ev.type === 'leak') {
        const s = this.seen.get(ev.enemy) ?? this.add(ev.enemy, 'unknown', 0, false);
        if (s.gone) continue;
        s.gone = true;
        const L = this.line(s.arch);
        if (ev.type === 'kill') { this.eliminated++; this.threatOut += s.threat; L.killed++; }
        else { this.escaped++; this.threatEscaped += s.threat; L.escaped++; this.gateLost += ev.amount; }
      } else if (ev.type === 'waveClear') this.wavesCleared.push(ev.amount);
    }
  }
}
