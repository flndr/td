// The balancing configuration (CONFIG; concept/docs/balance/CONFIG.md): the registry walks the game's own data, the
// snapshot hash is stable, invalid configurations change nothing, an applied configuration changes the fight and its
// restore gives back the very same fight, the moved constants keep their values, the stored configurations and the
// targets are sound.
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import {
  ConfigError, LEFT_OUT, activeConfig, applyConfig, configHash, diffConfigs, findTunable, parseConfig, productionConfig, productionSnapshot,
  referenceGrunt, referenceGunner, registry, snapshot, tunables, validateConfig, withConfig, type BalanceConfig,
} from '../src/rpg/balance/config';
import { BRIEF_WEAPON_TABLE, GUN_COLUMNS, TARGETS, threatComparison, limitComparison, gunTable, sourceDifferences } from '../src/rpg/balance/targets';
import { WEAPONS } from '../src/rpg/data';
import { ENEMIES } from '../src/rpg/data/enemies';
import { BUDGET, ELITE_FOLD, WAVE_NUMBERS } from '../src/rpg/data/waves';
import { RULES } from '../src/rpg/data/rules';
import { createTestFight, type FightTest } from '../src/rpg/sim';
import { campaignWave } from '../src/rpg/sim/waves/index';
import * as R from '../src/rpg/sim/rules';
import { stableHash } from '../src/rpg/balance/config/hash';

const cfg = (set: { path: string; value: number }[], o: Partial<BalanceConfig> = {}): BalanceConfig =>
  ({ schema: 1, id: 'test', version: 1, description: 'a test', set, ...o });

/** A free tile next to the lane around lane distance d. */
function tileNear(f: FightTest, d: number): [number, number] {
  const i = Math.min(f.lane.px.length - 1, Math.round(d / 0.05));
  const x = f.lane.px[i], y = f.lane.py[i];
  let best: [number, number] = [0, 0], bd = Infinity;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
    const dd = Math.hypot(c + 0.5 - x, r + 0.5 - y);
    if (dd < bd) { bd = dd; best = [c, r]; }
  }
  return best;
}

/** The state of a fight as a string: ENGINE's stateHash when the fight has it, and our own comparison beside it
 *  (every enemy's health and place, every tower's damage, kills and experience, gold, gate, stats, time). */
function stateOf(f: FightTest): string {
  const own = JSON.stringify({
    t: f.time, w: f.wave, gold: f.gold, gate: f.gate, stats: f.stats,
    en: f.enemies.map((e) => [e.id, e.alive, e.hp, e.maxHp, e.x, e.y, e.shield]),
    tw: f.towers.map((t) => [t.id, t.dealt, t.kills, t.level, t.xp]),
  });
  return `${f.stateHash?.() ?? ''}|${stableHash(own)}`;
}

/** Two waves of the campaign against one Gunner and one Cannon, deterministic. */
function play(): { state: string; dealt: number; gold: number; startGold: number } {
  const f = createTestFight({ seed: 7 });
  const startGold = f.gold;
  const [c, r] = tileNear(f, 8);
  const a = f.place('gunner', c, r);
  if (!a.ok) throw new Error(a.reason);
  const [c2, r2] = tileNear(f, 14);
  const b = f.place('cannon', c2, r2);
  if (!b.ok) throw new Error(b.reason);
  f.callWave();
  f.run(900);
  f.callWave();
  f.run(900);
  return { state: stateOf(f), dealt: f.towers.reduce((s, t) => s + t.dealt, 0), gold: f.gold, startGold };
}

describe('the registry of tunables', () => {
  test('walks the live data: every tunable reads the game\'s own value', () => {
    const r = registry();
    expect(r.list.length).toBeGreaterThan(3000);
    expect(new Set(r.list.map((t) => t.path)).size).toBe(r.list.length);
    expect(findTunable('weapon.gunner.base.damage')!.value).toBe(WEAPONS.gunner.base.damage);
    expect(findTunable('enemy.bulwark.armour')!.value).toBe(ENEMIES.bulwark.armour);
    expect(findTunable('rules.gateway.level')!.value).toBe(RULES.gateway.level);
    expect(findTunable('waves.budget.endless')!.value).toBe(BUDGET.endless);
    expect(findTunable('sim.economy.startGold')!.value).toBe(R.START_GOLD);
    for (const t of tunables()) {
      expect(Number.isFinite(t.value)).toBe(true);
      expect(t.value).toBe(t.production);
      if (t.min !== undefined) expect(t.value).toBeGreaterThanOrEqual(t.min);
      if (t.max !== undefined) expect(t.value).toBeLessThanOrEqual(t.max);
      if (t.type === 'integer') expect(Number.isInteger(t.value)).toBe(true);
    }
    for (const l of LEFT_OUT) expect(findTunable(l.path)).toBeUndefined();
  });

  test('every part of the owner\'s section 4 has tunables', () => {
    const sections = new Set(tunables().map((t) => t.section));
    for (const s of ['4.1 towers', '4.2 forms and upgrades', '4.3 elements', '4.4 enemies', '4.5 waves and economy', 'limits', 'progression']) expect(sections.has(s as never)).toBe(true);
    for (const p of ['node.p:gunner/', 'pair.gunner+arc.', 'element.fire.', 'enemy.colossus.phases.', 'modifier.reinforced.', 'waves.formation.flood.', 'waves.boss.aegis.', 'sim.elementLimits.zones.', 'sim.statusRule.boss.']) {
      expect(tunables(p).length).toBeGreaterThan(0);
    }
  });
});

describe('snapshot and hash', () => {
  test('the production snapshot: stable, the same as the live data, every value a number', () => {
    const a = snapshot(), b = snapshot(), p = productionSnapshot();
    expect(a.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(a.hash).toBe(b.hash);
    expect(a.hash).toBe(p.hash);
    expect(a.count).toBe(registry().list.length);
    expect(configHash(productionConfig())).toBe(p.hash);
    // the hash depends on values only, not on the order a JSON copy lists them in
    const back = JSON.parse(JSON.stringify(a));
    expect(stableHash(Object.keys(back.values).sort().map((k) => `${k}=${back.values[k]}`).join('\n'))).toBe(a.hash);
  });

  test('a hash is the same on every machine: fixed text, fixed digits', () => {
    expect(stableHash('')).toBe(stableHash(''));
    expect(stableHash('a=1')).not.toBe(stableHash('a=2'));
    expect(stableHash('weapon.gunner.base.damage=40')).toBe('c224a52cb0e2b91b');
  });
});

describe('validation: refused with the path and a reason, nothing changed', () => {
  const cases: [string, BalanceConfig, RegExp][] = [
    ['an unknown path', cfg([{ path: 'weapon.gunner.base.nonsense', value: 1 }]), /no such tunable/],
    ['a fraction where a whole number is needed', cfg([{ path: 'rules.gateway.level', value: 8.5 }]), /whole number/],
    ['a value below its bounds', cfg([{ path: 'enemy.grunt.speed', value: 0 }]), /below/],
    ['a value above its bounds', cfg([{ path: 'enemy.grunt.repair', value: 0.5 }]), /above/],
    ['not a finite number', cfg([{ path: 'weapon.gunner.base.damage', value: Number.NaN }]), /finite/],
    ['the same number twice', cfg([{ path: 'weapon.gunner.base.damage', value: 41 }, { path: 'weapon.gunner.base.damage', value: 42 }]), /already set/],
    ['a basedOn of other data', cfg([{ path: 'weapon.gunner.base.damage', value: 41 }], { basedOn: '0123456789abcdef' }), /written against data/],
  ];
  for (const [name, c, why] of cases) test(name, () => {
    const before = snapshot().hash;
    const v = validateConfig(c);
    expect(v.ok).toBe(false);
    expect(v.errors.some((e) => why.test(e.reason) && typeof e.path === 'string')).toBe(true);
    let err: unknown = null;
    try { applyConfig(c); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(ConfigError);
    expect(snapshot().hash).toBe(before);
    expect(activeConfig()).toBeNull();
  });

  test('a file with an unknown field or a wrong shape is refused by parseConfig', () => {
    expect(() => parseConfig({ schema: 1, id: 'x', version: 1, description: '', set: [], colour: 'red' })).toThrow(/unknown field/);
    expect(() => parseConfig({ schema: 1, id: 'Bad Id', version: 1, description: '', set: [] })).toThrow(/id/);
    expect(() => parseConfig({ schema: 1, id: 'x', version: 1, description: '', set: [{ path: 'weapon.gunner.base.damage', value: '41' }] })).toThrow(/value must be a number/);
    expect(parseConfig({ schema: 1, id: 'x', version: 1, description: '', set: [{ path: 'weapon.gunner.base.damage', value: 41 }] }).set.length).toBe(1);
  });
});

describe('apply and restore', () => {
  test('a changed number changes the fight; after restore the fight is identical to before, by state', () => {
    const before = play();
    expect(before.dealt).toBeGreaterThan(0);
    const h = applyConfig(cfg([{ path: 'weapon.gunner.base.damage', value: WEAPONS.gunner.base.damage * 2 }, { path: 'enemy.grunt.speed', value: 1.2 }], { basedOn: productionSnapshot().hash }));
    expect(h.changed.length).toBe(2);
    expect(snapshot().hash).toBe(h.hash);
    expect(activeConfig()).toBe('test');
    const changed = play();
    expect(changed.state).not.toBe(before.state);
    expect(changed.dealt).not.toBe(before.dealt);
    h.restore();
    expect(h.active).toBe(false);
    expect(activeConfig()).toBeNull();
    expect(snapshot().hash).toBe(productionSnapshot().hash);
    expect(play().state).toBe(before.state);
  });

  test('the caches follow: composed enemies, campaign waves, the moved constants', () => {
    const w30 = campaignWave(30).gruntHp;
    const budget = campaignWave(25).budget;
    withConfig(cfg([
      { path: 'waves.numbers.eliteFold', value: 2 },
      { path: 'waves.budget.knots.1.1', value: 300 },
      { path: 'sim.economy.startGold', value: 999 },
      { path: 'sim.curves.waveGold.base', value: 120 },
    ]), () => {
      expect(ELITE_FOLD).toBe(2);
      expect(WAVE_NUMBERS.eliteFold).toBe(2);
      expect(campaignWave(30).gruntHp).not.toBe(w30);
      expect(campaignWave(25).budget).toBeGreaterThan(budget);
      expect(R.START_GOLD).toBe(999);
      expect(R.waveGold(1)).toBe(120);
      expect(createTestFight({ seed: 1 }).gold).toBe(999);
    });
    expect(ELITE_FOLD).toBe(1.12);
    expect(R.START_GOLD).toBe(250);
    expect(R.waveGold(1)).toBe(60);
    expect(campaignWave(30).gruntHp).toBe(w30);
    expect(campaignWave(25).budget).toBe(budget);
  });

  test('projectiles (rules.ts PROJECTILES) are reachable and change the fight', () => {
    expect(findTunable('sim.projectiles.bulletSpeed')!.value).toBe(R.PROJECTILES.bulletSpeed);
    expect(tunables('sim.projectiles').map((t) => t.path)).toEqual(['sim.projectiles.bulletSpeed', 'sim.projectiles.missileTurn', 'sim.projectiles.missileTurnGrowth', 'sim.projectiles.shellBase', 'sim.projectiles.shellSpeed']);
    expect(validateConfig(cfg([{ path: 'sim.projectiles.shellSpeed', value: 0 }])).ok).toBe(false);
    const before = play();
    const changed = withConfig(cfg([{ path: 'sim.projectiles.shellSpeed', value: 2 }, { path: 'sim.projectiles.bulletSpeed', value: 6 }]), () => {
      expect(R.PROJECTILES.shellSpeed).toBe(2);
      return play();
    });
    expect(changed.state).not.toBe(before.state);
    expect(R.PROJECTILES.shellSpeed).toBe(9);
    expect(play().state).toBe(before.state);
  });

  test('a second configuration is refused while one is applied; withConfig restores after a throw', () => {
    const h = applyConfig(cfg([{ path: 'weapon.cannon.base.damage', value: 1 }]));
    expect(() => applyConfig(cfg([{ path: 'weapon.arc.base.damage', value: 1 }]))).toThrow(/still applied/);
    h.restore();
    h.restore();
    expect(() => withConfig(cfg([{ path: 'enemy.grunt.gate', value: 3 }]), () => { throw new Error('boom'); })).toThrow('boom');
    expect(ENEMIES.grunt.gate).toBe(1);
    expect(snapshot().hash).toBe(productionSnapshot().hash);
  });

  test('diff of two configurations, and of a configuration against production', () => {
    const a = cfg([{ path: 'weapon.gunner.base.damage', value: 41 }, { path: 'sim.price.base', value: 90 }]);
    const b = cfg([{ path: 'weapon.gunner.base.damage', value: 41 }, { path: 'sim.price.growth', value: 1.3 }]);
    const d = diffConfigs(a, b);
    expect(d.changed.map((c) => c.path)).toEqual(['sim.price.base', 'sim.price.growth']);
    expect(diffConfigs(productionConfig(), a).changed.length).toBe(2);
    expect(diffConfigs(a, a).same).toBe(true);
  });
});

describe('the constants moved into tunable objects keep their values', () => {
  test('old exports and curves', () => {
    expect([R.START_GOLD, R.GATE, R.GATE_REGEN, R.MAX_TOWERS, R.RESPEC_COST, R.KILL_XP, R.SHARED, R.CALL_BONUS, R.TRAIN_RATE]).toEqual([250, 100, 2, 30, 0, 0.2, 0.3, 0.25, 1]);
    expect([R.ARMOR_FLOOR, R.GRUNT_SPEED, R.REPAIR_CAP, R.PROTECT_CAP, R.STATUS_FLOOR, R.TOUGH, R.HP_SECONDS, R.LATE]).toEqual([0.25, 0.8, 0.1, 0.5, 0.5, 4, 20, 1.05]);
    for (const w of [1, 2, 7, 20, 33, 70, 100, 130]) {
      expect(R.waveGold(w)).toBe(60 * Math.pow(1.04, Math.max(0, w - 1)));
      expect(R.waveBudget(w)).toBe(8 + 4.6 * w + 0.03 * w * w);
      expect(R.expectedTowers(w)).toBe(Math.min(24, 2 + w / 6));
    }
    expect(RULES.xpToNext(1)).toBe(100);
    expect(RULES.xpToNext(10)).toBe(Math.round(100 * Math.pow(1.12, 9)));
    expect(WAVE_NUMBERS).toEqual({ speedExp: 0.7, volatileSparks: 3, reinforcedHp: 1.6, modifierDebutShare: 0.3, eliteFold: 1.12, bossGold: 0.3, bossAt: 0.35 });
  });
});

describe('stored configurations', () => {
  const dir = `${import.meta.dir}/../balance/configs`;
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  test('production.json has no changes and the production hash; every file parses', () => {
    expect(files).toContain('production.json');
    const prod = parseConfig(JSON.parse(readFileSync(`${dir}/production.json`, 'utf8')));
    expect(prod.set).toEqual([]);
    expect(prod.basedOn).toBe(productionSnapshot().hash);
    for (const f of files) {
      const c = parseConfig(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
      expect(`${c.id}.json`).toBe(f);
      if (c.id !== 'production') expect(c.example).toBe(true);
    }
  });
});

describe('reference entities and targets', () => {
  test('the standard Grunt and the unspecialised Gunner come from the data', () => {
    const g = referenceGrunt(1);
    expect(g.values.health).toBe(campaignWave(1).gruntHp);
    expect(g.values.threat).toBe(1);
    const gun = referenceGunner(1);
    expect(gun.values.damage).toBe(WEAPONS.gunner.base.damage);
    expect(gun.values.rate).toBe(WEAPONS.gunner.base.rate);
    expect(referenceGunner(20).values.damage).toBeGreaterThan(gun.values.damage);
  });

  test('targets: the owner\'s gun table, the brief\'s tables, threat and limits beside the game\'s', () => {
    const t = gunTable();
    expect(t.rows.length).toBe(13);
    expect(t.weapons).toEqual(['gunner', 'cannon', 'missile', 'arc', 'beam', 'railgun', 'plasma']);
    // the owner's Plasma column (section 6.1), back since the owner's decision of 13 December 2026
    expect(GUN_COLUMNS).toEqual(['gunner', 'cannon', 'missile', 'arc/beam', 'railgun', 'plasma']);
    expect(t.rows.map((r) => r.grades.plasma).join(' ')).toBe('+ + + + ~ ++ + + + + + + +');
    expect(TARGETS.find((x) => x.id === 'owner-gun-table')!.note).toMatch(/13 December 2026/);
    // the brief's Plasma row (section 13) agrees with the owner's column on its five enemies: no difference listed
    expect(BRIEF_WEAPON_TABLE.plasma).toEqual(['+', '+', '+', '~', '++']);
    expect(sourceDifferences().some((d) => d.topic.startsWith('plasma '))).toBe(false);
    expect(TARGETS.every((x) => x.source.length > 0 && (x.kind === 'target' || x.kind === 'hypothesis'))).toBe(true);
    const th = threatComparison();
    expect(th.find((r) => r.enemy === 'grunt')!.game).toBe(1);
    expect(th.length).toBe(13);
    expect(limitComparison().length).toBeGreaterThan(8);
    expect(sourceDifferences().length).toBeGreaterThan(5);
  });
});
