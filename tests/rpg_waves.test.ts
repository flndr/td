// The campaign's waves (src/rpg/sim/waves): rules, not strength. Every wave of the 100 obeys its formation and the
// limits; newcomers come alone first; modifiers never before their debut and never where they are forbidden;
// nothing fast is released near the base; bosses on their waves; the generator is deterministic; endless goes on.
import { describe, expect, test } from 'bun:test';
import { ARCHETYPE_IDS, MODIFIER_IDS } from '../src/rpg/contract';
import {
  ARCHETYPES, BOSSES, CAMPAIGN_WAVES, ENDLESS_BOSSES, FIRST_SEEN, FORMATIONS, LIMITS, MODIFIERS, OFFSPRING, TIERS,
} from '../src/rpg/data/waves';
import { buildLane } from '../src/rpg/sim/board';
import { campaignWave, campaignWaves } from '../src/rpg/sim/waves';
import { LANE_TILES, maxBodies, modsValid, offspringOf } from '../src/rpg/sim/waves/generate';
import type { WaveSpec } from '../src/rpg/sim/waves/spec';

const ALL = campaignWaves(CAMPAIGN_WAVES);
const ENDLESS = campaignWaves(160).slice(CAMPAIGN_WAVES);
const BOTH = [...ALL, ...ENDLESS];
const archOf = (w: WaveSpec) => new Set(w.groups.map((g) => g.archetype));
const modsOf = (w: WaveSpec) => new Set([...w.groups, ...(w.boss?.guards ?? [])].flatMap((g) => g.modifiers));

describe('the campaign', () => {
  test('100 waves, numbered 1 to 100, every one with enemies', () => {
    expect(ALL.length).toBe(100);
    ALL.forEach((w, i) => {
      expect(w.wave).toBe(i + 1);
      expect(w.groups.length).toBeGreaterThan(0);
      expect(w.spawns.length).toBe(w.groups.reduce((s, g) => s + g.count, 0));
      for (const g of w.groups) { expect(g.count).toBeGreaterThan(0); expect(g.hp).toBeGreaterThan(0); }
    });
  });

  test('the same seed gives the same waves; another seed differs', () => {
    expect(JSON.stringify(campaignWaves(100, 777))).toBe(JSON.stringify(campaignWaves(100, 777)));
    expect(JSON.stringify(campaignWave(37))).toBe(JSON.stringify(ALL[36]));
    const other = campaignWaves(100, 778);
    expect(other.filter((w, i) => JSON.stringify(w.groups) !== JSON.stringify(ALL[i].groups)).length).toBeGreaterThan(10);
  });

  test('the lane length the peak uses is the board\'s', () => {
    expect(Math.abs(buildLane().len - LANE_TILES)).toBeLessThan(0.01);
  });
});

describe('limits', () => {
  test('bodies with every possible offspring stay under the wave cap', () => {
    for (const w of BOTH) expect(w.worstBodies, `wave ${w.wave}`).toBeLessThanOrEqual(maxBodies(w.wave));
  });
  test('the worst-case alive peak stays at 420 (450 alive, 30 kept for offspring)', () => {
    expect(LIMITS.alive - LIMITS.offspringReserve).toBe(LIMITS.peak);
    for (const w of BOTH) expect(w.peak, `wave ${w.wave}`).toBeLessThanOrEqual(LIMITS.peak);
  });
  test('at most 40 spawns in any second, spawns in time order', () => {
    for (const w of BOTH) {
      for (let i = 1; i < w.spawns.length; i++) expect(w.spawns[i].t).toBeGreaterThanOrEqual(w.spawns[i - 1].t);
      for (let i = 0, j = 0; i < w.spawns.length; i++) {
        while (w.spawns[i].t - w.spawns[j].t >= 1 - 1e-9) j++;
        expect(i - j + 1, `wave ${w.wave}`).toBeLessThanOrEqual(LIMITS.spawnsPerSecond);
      }
    }
  });
});

describe('formations', () => {
  test('every wave holds only its formation\'s archetypes (debuts: only the newcomer)', () => {
    for (const w of ALL) {
      const F = FORMATIONS[w.formation];
      const fixed = F.parts.filter((p) => p.archetype !== '*').map((p) => p.archetype);
      const wild = F.parts.some((p) => p.archetype === '*');
      for (const a of archOf(w)) if (!wild) expect(fixed, `wave ${w.wave} ${w.formation}`).toContain(a);
      if (w.kind === 'debut') expect(archOf(w).size).toBe(1);
    }
  });
  test('every modifier in a wave is one its formation allows', () => {
    for (const w of BOTH) {
      const F = FORMATIONS[w.formation];
      if (F.modifiers === 'any') continue;
      for (const g of w.groups) for (const m of g.modifiers) expect(F.modifiers, `wave ${w.wave}`).toContain(m);
    }
  });
  test('rhythm and preview name the formation', () => {
    for (const w of ALL) {
      expect(w.rhythm.groupSize).toBe(FORMATIONS[w.formation].groupSize);
      expect(w.preview.formationId).toBe(w.formation);
      expect(w.preview.formation).toBe(FORMATIONS[w.formation].name);
      expect(w.preview.question).toBe(FORMATIONS[w.formation].question);
    }
  });
  test('no wave repeats the one before it', () => {
    const sig = (w: WaveSpec) => (w.boss?.id ?? '') + w.formation + w.groups.map((g) => `${g.archetype}:${g.tier}:${g.modifiers.join('+')}`).sort().join(',');
    for (let i = 1; i < BOTH.length; i++) expect(sig(BOTH[i]), `wave ${i + 1}`).not.toBe(sig(BOTH[i - 1]));
  });
});

describe('newcomers', () => {
  test('every archetype first appears on its debut wave, alone, and the next wave is its first combination', () => {
    for (const a of ARCHETYPE_IDS) {
      const first = ALL.find((w) => archOf(w).has(a))!;
      expect(first.wave, a).toBe(FIRST_SEEN[a]);
      if (a === 'grunt') continue;
      expect([...archOf(first)], a).toEqual([a]);
      expect(first.kind).toBe('debut');
      expect(first.preview.isNew).toBe(a);
      expect(first.preview.newRule).toBe(ARCHETYPES[a].rule);
      // nothing else besides Grunts until the wave after the combination
      const next = ALL[first.wave];
      if (!next.boss) expect([...archOf(next)].every((x) => x === a || x === 'grunt'), `${a} wave ${next.wave}`).toBe(true);
    }
  });
  test('no modifier before its debut; its debut wave carries it alone, on Grunts', () => {
    for (const m of MODIFIER_IDS) {
      const first = ALL.find((w) => modsOf(w).has(m) || w.boss?.modifiers.includes(m))!;
      expect(first.wave, m).toBe(MODIFIERS[m].debut);
      expect([...modsOf(first)]).toEqual([m]);
      expect([...archOf(first)]).toEqual(['grunt']);
      expect(first.preview.newKind).toBe('modifier');
    }
    expect(MODIFIERS.reinforced.debut).toBe(19);
    for (const m of MODIFIER_IDS) if (m !== 'reinforced') expect(MODIFIERS[m].debut).toBeGreaterThanOrEqual(52);
  });
  test('tiers: Enhanced from 19, Elite from 71, Champion from 90, each with its number of modifiers', () => {
    for (const w of BOTH) {
      for (const g of [...w.groups, ...(w.boss?.guards ?? [])]) {
        expect(g.modifiers.length, `wave ${w.wave}`).toBe(TIERS[g.tier].modifiers);
        if (!w.boss) expect(w.wave, `${g.tier} on wave ${w.wave}`).toBeGreaterThanOrEqual(TIERS[g.tier].from);
      }
    }
    expect(ALL.find((w) => w.groups.some((g) => g.tier === 'elite'))!.wave).toBe(71);
    expect(ALL.find((w) => w.groups.some((g) => g.tier === 'champion') || w.boss?.tier === 'champion')!.wave).toBe(90);
  });
  test('at most two modifier kinds a wave to 70, three after', () => {
    for (const w of BOTH) if (!w.boss) expect(modsOf(w).size, `wave ${w.wave}`).toBeLessThanOrEqual(w.wave <= 70 ? 2 : 3);
  });
});

describe('fairness', () => {
  test('modifiers obey the compatibility rules (Accelerated never on Runners, Phantoms, spawners or supports)', () => {
    for (const a of ['runner', 'phantom', 'splitter', 'carrier', 'broodmother', 'medic', 'guardian'] as const) expect(modsValid(a, ['accelerated'])).toBe(false);
    for (const w of BOTH) for (const g of [...w.groups, ...(w.boss?.guards ?? [])]) expect(modsValid(g.archetype, g.modifiers), `wave ${w.wave} ${g.archetype}`).toBe(true);
  });
  test('Volatile never on a spawner, so nothing spawned spawns and no spawner adds Sparks', () => {
    for (const w of BOTH) for (const g of w.groups) if (ARCHETYPES[g.archetype].offspring) expect(g.modifiers).not.toContain('volatile');
  });
  test('nothing fast is released: every offspring walks at or below a Grunt\'s speed and no wave carries modified young', () => {
    for (const o of Object.values(OFFSPRING)) expect(o.speed).toBeLessThanOrEqual(1);
    for (const w of BOTH) for (const g of w.groups) expect(g.offspring).toBe(offspringOf(g.archetype, g.modifiers));
  });
  test('every spawner has a stated maximum that the wave counts', () => {
    for (const a of ARCHETYPE_IDS) { const o = ARCHETYPES[a].offspring; if (o) expect(o.max).toBeGreaterThan(0); }
    expect(BOSSES.hive.maxOffspring).toBe(80);
  });
  test('Breakthrough\'s Runners come from the entrance after the heavies (spawned, not released)', () => {
    for (const w of BOTH.filter((x) => x.formation === 'breakthrough')) {
      const firstRunner = w.spawns.find((s) => w.groups[s.group].archetype === 'runner')!;
      const lastHeavy = [...w.spawns].reverse().find((s) => w.groups[s.group].archetype !== 'runner')!;
      expect(firstRunner.t).toBeGreaterThan(lastHeavy.t);
    }
  });
});

describe('bosses', () => {
  test('the Harvester on 10, 30, 50, 70, 90 and the five on 20, 40, 60, 80, 100; no boss elsewhere', () => {
    const plan: Record<number, string> = { 10: 'harvester', 20: 'leviathan', 30: 'harvester', 40: 'aegis', 50: 'harvester', 60: 'hive', 70: 'harvester', 80: 'overlord', 90: 'harvester', 100: 'colossus' };
    for (const w of ALL) expect<string | null>(w.boss?.id ?? null, `wave ${w.wave}`).toBe(plan[w.wave] ?? null);
  });
  test('the Harvester carries modifiers from 50: Enhanced, Elite, Champion', () => {
    expect(ALL[9].boss!.modifiers).toEqual([]);
    expect(ALL[29].boss!.modifiers).toEqual([]);
    expect(ALL[49].boss!.tier).toBe('enhanced');
    expect(ALL[69].boss!.tier).toBe('elite');
    expect(ALL[89].boss!.tier).toBe('champion');
  });
  test('the Overlord comes with 4 Guardians and 4 Medics; the boss spawns inside its wave', () => {
    const g = ALL[79].boss!.guards;
    expect(g.find((x) => x.archetype === 'guardian')!.count).toBe(4);
    expect(g.find((x) => x.archetype === 'medic')!.count).toBe(4);
    for (const w of BOTH) if (w.boss) { expect(w.boss.hp).toBeGreaterThan(0); expect(w.boss.at).toBeLessThanOrEqual(w.duration); }
  });
});

describe('endless', () => {
  test('past 100 every wave exists, numbered without a hole, a boss every tenth wave in the cycle, a rank up per round', () => {
    ENDLESS.forEach((w, i) => {
      expect(w.wave).toBe(CAMPAIGN_WAVES + 1 + i);
      expect(w.phase).toBe('Endless');
      expect(w.groups.length).toBeGreaterThan(0);
      if (w.wave % 10 === 0) {
        const k = w.wave / 10 - 11;
        expect(w.boss!.id).toBe(ENDLESS_BOSSES[k % 5]);
        expect(w.boss!.rank).toBe(2 + Math.floor(k / 5));
      } else expect(w.boss).toBeNull();
    });
  });
  test('wave health keeps growing past 100', () => {
    expect(campaignWave(150).gruntHp).toBeGreaterThan(campaignWave(110).gruntHp);
  });
});

describe('preview', () => {
  test('two short text lines, a key word, marks with counts, tier counts that add up', () => {
    for (const w of BOTH) {
      const p = w.preview;
      expect(p.text[0].length, `wave ${w.wave}`).toBeLessThanOrEqual(60);
      expect(p.text[1].length, `wave ${w.wave}`).toBeLessThanOrEqual(60);
      expect(p.word.length).toBeGreaterThan(0);
      const bodies = p.lines.reduce((s, l) => s + l.count, 0);
      expect(bodies + (w.boss ? 1 : 0)).toBe(w.bodies);
      const tiered = [...w.groups, ...(w.boss?.guards ?? [])].filter((g) => g.tier !== 'normal').reduce((s, g) => s + g.count, 0);
      expect(p.tiers.enhanced + p.tiers.elite + p.tiers.champion).toBe(tiered);
      if (w.boss) { expect(p.boss).toBe(w.boss.id); expect(p.marks[0].id).toBe(w.boss.id); }
    }
  });
  test('gold and experience: the groups and the boss pay the wave\'s total', () => {
    for (const w of ALL) {
      const paid = w.groups.reduce((s, g) => s + g.count * g.gold, 0) + (w.boss?.gold ?? 0);
      expect(Math.abs(paid - w.gold) / w.gold, `wave ${w.wave}`).toBeLessThan(0.01);
    }
  });
});
