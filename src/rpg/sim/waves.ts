// Wave recipes. Adapted from the old game's makeWaveFor (src/config.ts): the same themes, kinds, packs and
// unlock waves; champions every 10 waves and a boss every 30; health, gold and experience come from the
// fight's own curves (./rules.ts) instead of the old ages. Deterministic per wave number, so the preview is
// exactly what arrives.
import type { EnemyKind, EnemyRank, WavePreview } from './contract';
import { Rng } from './board';
import { BOSS, CHAMPION, KINDS, WAVE_DUR, bossShare, maxCount, waveBudget, waveGold, waveHp, waveXp } from './rules';

export interface Spawn {
  t: number;
  kind: EnemyKind;
  rank: EnemyRank;
  /** Health, gold and experience worth before the per-enemy spread. */
  hp: number;
  gold: number;
  xp: number;
}

export interface WaveDef extends WavePreview {
  readonly spawns: readonly Spawn[];
  readonly dur: number;
  /** Total health (ordinary enemies and champions) and experience. */
  readonly hp: number;
  readonly xp: number;
}

const ORDINARY: readonly EnemyKind[] = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer'];

export function makeWave(w: number): WaveDef {
  const rng = new Rng(w * 7919 + 13);
  const rnd = () => rng.next();
  const open = ORDINARY.filter((k) => KINDS[k].from <= w);
  const champion = w % CHAMPION.every === 0;
  const boss = w % BOSS.every === 0;
  let budget = waveBudget(w);
  const parts: Partial<Record<EnemyKind, number>> = {};
  let theme: WavePreview['theme'] = 'mixed';
  if (champion) {
    theme = 'boss';
    const pick = open[Math.floor(rnd() * open.length)];
    parts.mite = 0.3; parts[pick] = (parts[pick] ?? 0) + 0.3;
    budget *= 0.6;
  } else if (w <= 2) {
    parts.mite = 1;
  } else if (w % 5 === 0 && w >= 15) {
    theme = 'horde'; parts.swarmling = 0.85; parts.mite = 0.15;
  } else {
    const roll = rnd();
    if (roll < 0.2 && w >= 18) { theme = 'rush'; parts.runner = 0.7; parts.mite = 0.3; }
    else if (roll < 0.4 && open.includes('brute')) {
      theme = 'heavy'; parts.brute = 0.45; parts.mite = 0.3;
      if (open.includes('shield')) parts.shield = 0.25; else parts.mite += 0.25;
    } else {
      const extra = open.filter((k) => k !== 'mite');
      parts.mite = 0.5;
      if (extra.length) {
        const a = extra[Math.floor(rnd() * extra.length)];
        const b = extra[Math.floor(rnd() * extra.length)];
        parts[a] = (parts[a] ?? 0) + 0.3;
        parts[b] = (parts[b] ?? 0) + 0.2;
      } else parts.mite = 1;
    }
  }
  let groups: { kind: EnemyKind; count: number }[] = [];
  let total = 0;
  for (const kind of Object.keys(parts) as EnemyKind[]) {
    const count = Math.max(1, Math.round((budget * (parts[kind] ?? 0)) / KINDS[kind].w));
    groups.push({ kind, count });
    total += count;
  }
  const cap = maxCount(w);
  if (total > cap) {
    const k = cap / total;
    groups = groups.map((g) => ({ kind: g.kind, count: Math.max(1, Math.round(g.count * k)) }));
  }
  const dur = Math.min(WAVE_DUR.max, WAVE_DUR.base + w * WAVE_DUR.perWave);

  // Health, gold and experience: the wave's totals spread by weight (a splitter's riders carry half its health
  // on top). Champions and the boss take their share on top of the ordinary enemies.
  const hpAll = waveHp(w);
  const goldAll = waveGold(w);
  const nChamp = champion ? 1 + Math.floor(w / 40) : 0;
  const special = nChamp * CHAMPION.gold + (boss ? BOSS.gold : 0);
  let hpW = 0, goldW = 0;
  for (const g of groups) {
    const d = KINDS[g.kind];
    hpW += g.count * d.hp * (1 + (d.split > 0 ? 0.5 : 0));
    goldW += g.count * d.gold;
  }
  const hpUnit = hpAll / hpW;
  const goldUnit = (goldAll * Math.max(0.3, 1 - special)) / goldW;
  const champHp = hpAll * CHAMPION.hp;
  const bossHp = hpAll * bossShare(w);
  const hpTotal = hpAll + nChamp * champHp + (boss ? bossHp : 0);
  const xpAll = waveXp(w);
  const xpOf = (hp: number) => (xpAll * hp) / hpTotal;

  const spawns: Spawn[] = [];
  for (const g of groups) {
    const d = KINDS[g.kind];
    const burst = Math.min(g.count, d.pack);
    const steps = Math.ceil(g.count / burst);
    const phase = rnd() * (dur / steps);
    let left = g.count;
    const hp = d.hp * hpUnit;
    for (let i = 0; i < steps; i++) {
      const t = phase + (i * dur) / steps;
      for (let j = 0; j < burst && left > 0; j++, left--) {
        spawns.push({ t: t + j * 0.04, kind: g.kind, rank: 'normal', hp, gold: d.gold * goldUnit, xp: xpOf(hp * (1 + (d.split > 0 ? 0.5 : 0))) });
      }
    }
  }
  if (champion) {
    for (let i = 0; i < nChamp; i++) {
      spawns.push({ t: dur * 0.35 + i * 2.5, kind: 'champion', rank: 'champion', hp: champHp, gold: goldAll * CHAMPION.gold, xp: xpOf(champHp) });
    }
    groups.unshift({ kind: 'champion', count: nChamp });
  }
  if (boss) {
    spawns.push({ t: dur * 0.35 + nChamp * 2.5 + 1.5, kind: 'boss', rank: 'boss', hp: bossHp, gold: goldAll * BOSS.gold, xp: xpOf(bossHp) });
    groups.unshift({ kind: 'boss', count: 1 });
  }
  spawns.sort((a, b) => a.t - b.t);
  let gold = 0;
  for (const s of spawns) gold += s.gold;
  return { wave: w, kind: boss ? 'boss' : champion ? 'champion' : 'normal', theme, groups, gold, spawns, dur, hp: hpTotal, xp: xpAll };
}

// The campaign generator (src/rpg/sim/waves/): `import { campaignWave } from './waves'` reaches it from here, since
// this file shadows the folder for the path './waves'. makeWave above stays the fight's source until ENGINE switches.
export { campaignWave, campaignWaves, isEndless, CAMPAIGN_WAVES } from './waves/index';
export type { WaveSpec } from './waves/spec';
