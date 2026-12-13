// The tower RPG's rules engine against a small fixture (not the designers' data).
import { describe, expect, test } from 'bun:test';
import type { NodeDef, PairDef, RpgRules, TowerBuild, WeaponDef } from '../src/rpg/contract';
import { createModel } from '../src/rpg/model';

/* ---------- fixture ---------- */

const RULES: RpgRules = {
  levelCap: 40,
  pointsPerLevel: 1,
  xpToNext: (level) => level * 100,
  perLevel: [{ stat: 'damage', op: 'pct', value: 3 }],
  gateway: { cost: 2, level: 8 },
  keystoneLevel: 12,
  hybridKeystoneLevel: 20,
};

const n = (d: Partial<NodeDef> & Pick<NodeDef, 'id' | 'ranks' | 'cost'>): NodeDef =>
  ({ kind: 'attribute', name: d.id.split('/')[1], glyph: 'damage', col: 0, row: 1, ...d });

const GUNNER: WeaponDef = {
  id: 'gunner', name: 'Gunner', line: 'Test gun.', noun: 'Shots', delivery: 'projectile',
  base: { damage: 48, rate: 10, range: 12, crit: 5, critMult: 2 },
  stats: [
    { id: 'gunner.spinMax', label: 'Spin-up', unit: '%', conditional: true },
    { id: 'gunner.pierce', label: 'Pierce' },
    { id: 'gunner.cooldown', label: 'Overheat pause', unit: 's', digits: 1, base: 2, lowerIsBetter: true },
  ],
  mechanics: [{ id: 'gunner.spinUp', name: 'Spin-up', text: 'Fire rate climbs by up to {gunner.spinMax} while firing.', stats: ['gunner.spinMax'] }],
  primary: [
    n({ id: 'p:gunner/root', name: 'Gunner', row: 0, ranks: [{ text: 'Gunner.' }], cost: [1] }),
    n({ id: 'p:gunner/fire-rate', name: 'Fire Rate', path: 'rapid', requires: [{ node: 'p:gunner/root' }],
      ranks: [15, 30, 45].map((v) => ({ text: `Fire rate +${v}%`, mods: [{ stat: 'rate', op: 'pct' as const, value: v }] })), cost: [1, 1, 1] }),
    n({ id: 'p:gunner/spin-up', name: 'Spin-Up', kind: 'mechanic', path: 'rapid', requires: [{ node: 'p:gunner/fire-rate', rank: 2 }],
      grants: ['gunner.spinUp'],
      ranks: [20, 40].map((v) => ({ text: `Spin-up to +${v}%`, mods: [{ stat: 'gunner.spinMax', op: 'add' as const, value: v }] })), cost: [2, 2] }),
    n({ id: 'p:gunner/cooling', name: 'Cooling', path: 'rapid',
      ranks: [{ text: 'Pause -0.5 s', mods: [{ stat: 'gunner.cooldown', op: 'add', value: -0.5 }] }], cost: [1] }),
    n({ id: 'p:gunner/damage', name: 'Damage', path: 'heavy',
      ranks: [12, 24, 36].map((v) => ({ text: `Damage +${v}%`, mods: [{ stat: 'damage', op: 'pct' as const, value: v }] })), cost: [1, 1, 1] }),
    n({ id: 'p:gunner/heavy-rounds', name: 'Heavy Rounds', kind: 'mechanic', path: 'heavy',
      ranks: [{ text: 'Pierce +2', mods: [{ stat: 'gunner.pierce', op: 'add', value: 2 }] }], cost: [2] }),
    n({ id: 'p:gunner/range', name: 'Range', path: 'precision',
      ranks: [8, 16, 24].map((v) => ({ text: `Range +${v}%`, mods: [{ stat: 'range', op: 'pct' as const, value: v }] })), cost: [1, 1, 1] }),
    n({ id: 'p:gunner/crit', name: 'Crit', path: 'precision',
      ranks: [4, 8, 12].map((v) => ({ text: `Crit +${v}%`, mods: [{ stat: 'crit', op: 'add' as const, value: v }] })), cost: [1, 1, 1] }),
    n({ id: 'p:gunner/gatling', name: 'Gatling', kind: 'keystone', path: 'rapid', exclusive: 'p:gunner/spec', row: 5,
      requires: [{ tree: 'p:gunner', path: 'rapid', points: 5 }, { level: 12 }], tradeoff: 'Damage x0.7',
      ranks: [{ text: 'Fire rate +50%, damage x0.7', mods: [{ stat: 'rate', op: 'pct', value: 50 }, { stat: 'damage', op: 'mul', value: 0.7 }] }], cost: [5] }),
    // No level requirement in the data: the rules' keystone level applies anyway.
    n({ id: 'p:gunner/sniper', name: 'Sniper', kind: 'keystone', path: 'precision', exclusive: 'p:gunner/spec', row: 5,
      requires: [{ tree: 'p:gunner', path: 'precision', points: 2 }],
      ranks: [{ text: 'Range +50%, fire rate x0.5, crit damage +1', mods: [{ stat: 'range', op: 'pct', value: 50 }, { stat: 'rate', op: 'mul', value: 0.5 }, { stat: 'critMult', op: 'add', value: 1 }] }], cost: [5] }),
  ],
  secondary: { adds: 'Extra', signature: 'Repetition', paths: [], stats: [], mechanics: [], nodes: [
    n({ id: 's:gunner/gateway', kind: 'gateway', ranks: [{ text: 'Gunner mastery' }], cost: [2], requires: [{ level: 8 }] }),
  ] },
};

const ARC: WeaponDef = {
  id: 'arc', name: 'Arc', line: 'Test arc.', noun: 'Shots', delivery: 'chain',
  base: { damage: 30, rate: 2, range: 10, crit: 0, critMult: 2 },
  stats: [], mechanics: [],
  primary: [n({ id: 'p:arc/root', row: 0, ranks: [{ text: 'Arc.' }], cost: [1] })],
  secondary: {
    adds: 'Extra', signature: 'Chaining', paths: [{ id: 'reach', name: 'Reach' }, { id: 'power', name: 'Power' }],
    stats: [
      { id: 'arc.jumps', label: 'Jumps', base: 2, conditional: true },
      { id: 'arc.share', label: 'Chain damage', unit: '%', base: 30, conditional: true },
    ],
    mechanics: [{ id: 'arc.chain', name: 'Chaining', text: 'Hits jump to {arc.jumps} more enemies for {arc.share} of the damage.', stats: ['arc.jumps', 'arc.share'] }],
    nodes: [
      // Data says 2 points and level 8, as the rules do; the model uses RULES.gateway either way.
      n({ id: 's:arc/gateway', kind: 'gateway', ranks: [{ text: 'Arc mastery' }], cost: [2], requires: [{ level: 8 }] }),
      n({ id: 's:arc/jumps', name: 'More Jumps', path: 'reach',
        ranks: [1, 2].map((v) => ({ text: `+${v} jumps`, mods: [{ stat: 'arc.jumps', op: 'add' as const, value: v }] })), cost: [1, 1] }),
      n({ id: 's:arc/voltage', name: 'Voltage', path: 'power',
        ranks: [{ text: 'Chain damage +20%', mods: [{ stat: 'arc.share', op: 'add', value: 20 }] }], cost: [2] }),
    ],
  },
};

const BEAM: WeaponDef = {
  id: 'beam', name: 'Beam', line: 'Test beam.', noun: 'Shots', delivery: 'beam',
  base: { damage: 400, rate: 5, range: 10, crit: 10, critMult: 1.5 },
  stats: [], mechanics: [],
  directDps: { formula: 'continuous', note: 'Damage is per second of contact.' },
  primary: [n({ id: 'p:beam/root', row: 0, ranks: [{ text: 'Beam.' }], cost: [1] })],
  secondary: { adds: 'Extra', signature: 'Focusing', paths: [], stats: [], mechanics: [], nodes: [
    n({ id: 's:beam/gateway', kind: 'gateway', ranks: [{ text: 'Beam mastery' }], cost: [2], requires: [{ level: 8 }] }),
  ] },
};

const GUNNER_ARC: PairDef = {
  id: 'gunner+arc', primary: 'gunner', secondary: 'arc', name: 'Conductive Ammunition',
  text: 'Hits build charge.', role: 'Crowds.', bullets: ['Chains'],
  gateway: { text: 'Every hit chains to nearby enemies.', mods: [{ stat: 'damage', op: 'pct', value: 5 }, { stat: 'gunner+arc.charge', op: 'add', value: 10 }], grants: ['arc.chain'] },
  stats: [{ id: 'gunner+arc.charge', label: 'Charge per hit', conditional: true }],
  mechanics: [],
  nodes: [
    n({ id: 'x:gunner+arc/static', name: 'Static', kind: 'hybrid',
      requires: [{ tree: 'p:gunner', path: 'rapid', points: 3 }, { tree: 's:arc', points: 3 }],
      ranks: [{ text: 'Charge +5', mods: [{ stat: 'gunner+arc.charge', op: 'add', value: 5 }] }], cost: [2] }),
    n({ id: 'x:gunner+arc/thunderstorm', name: 'Thunderstorm', kind: 'hybridKeystone', exclusive: 'x:gunner+arc/keystone',
      requires: [{ node: 'x:gunner+arc/static' }, { level: 20 }], ranks: [{ text: 'Storm.' }], cost: [5] }),
    n({ id: 'x:gunner+arc/overload', name: 'Boosted Rounds', kind: 'hybridKeystone', exclusive: 'x:gunner+arc/keystone',
      requires: [{ node: 'x:gunner+arc/static' }, { level: 20 }], ranks: [{ text: 'Boosted.' }], cost: [5] }),
  ],
};

const M = createModel({ weapons: { gunner: GUNNER, arc: ARC, beam: BEAM }, pairs: { 'gunner+arc': GUNNER_ARC }, rules: RULES });

/** Buys every id in order, failing loudly if one is refused. */
function buyAll(b: TowerBuild, ...ids: string[]): TowerBuild {
  for (const id of ids) {
    const next = M.buy(b, id);
    if (!next) throw new Error(`could not buy ${id}: ${M.offer(b, id).blockers.join(' ')}`);
    b = next;
  }
  return b;
}
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

/* ---------- tests ---------- */

describe('builds and points', () => {
  test('a new tower owns its root for free and has level x points', () => {
    const b = M.newBuild('gunner', 5);
    expect(b).toEqual({ weapon: 'gunner', level: 5, xp: 0, ranks: { 'p:gunner/root': 1 }, secondary: null });
    const s = M.sheet(b);
    expect([s.pointsTotal, s.pointsSpent, s.pointsFree]).toEqual([5, 0, 5]);
    expect(M.nodeState(b, 'p:gunner/root')).toBe('maxed');
  });

  test('buying never changes the build it was given', () => {
    const b = M.newBuild('gunner', 5);
    const copy = JSON.parse(JSON.stringify(b));
    buyAll(b, 'p:gunner/fire-rate');
    expect(b).toEqual(copy);
  });

  test('trees of a build', () => {
    let b = M.newBuild('gunner', 10);
    expect(M.treesOf(b)).toEqual(['p:gunner']);
    b = M.pickSecondary(b, 'arc')!;
    expect(M.treesOf(b)).toEqual(['p:gunner', 's:arc', 'x:gunner+arc']);
  });

  test('tree lookup and links', () => {
    expect(M.treeNodes('p:gunner').length).toBe(10);
    expect(M.node('s:arc/jumps')?.name).toBe('More Jumps');
    expect(M.node('p:gunner/nope')).toBeUndefined();
    expect(M.treeOf('x:gunner+arc/static')).toBe('x:gunner+arc');
    expect(M.links('p:gunner')).toEqual([
      { from: 'p:gunner/root', to: 'p:gunner/fire-rate' },
      { from: 'p:gunner/fire-rate', to: 'p:gunner/spin-up' },
    ]);
    expect(M.links('x:gunner+arc').map((l) => l.to)).toEqual(['x:gunner+arc/thunderstorm', 'x:gunner+arc/overload']);
  });
});

describe('stat math', () => {
  test('level 1: base values and dps with expected crit', () => {
    const s = M.sheet(M.newBuild('gunner'));
    expect(s.stats.damage).toBe(48);
    close(s.stats.dps, 48 * 10 * (1 + 0.05 * (2 - 1)));
    expect(s.lines.map((l) => l.id)).toEqual(['dps', 'damage', 'rate', 'range', 'crit', 'critMult', 'gunner.pierce', 'gunner.cooldown']);
    expect(s.lines.find((l) => l.id === 'rate')?.text).toBe('10/s');
    expect(s.lines.find((l) => l.id === 'critMult')?.text).toBe('2x');
  });

  test('every level adds RULES.perLevel', () => {
    close(M.sheet(M.newBuild('gunner', 11)).stats.damage, 48 * 1.3);
  });

  test('ranks hold the whole effect; add, pct and mul combine', () => {
    let b = M.newBuild('gunner', 20);
    b = buyAll(b, 'p:gunner/fire-rate', 'p:gunner/fire-rate');
    close(M.sheet(b).stats.rate, 10 * 1.3);
    b = buyAll(b, 'p:gunner/fire-rate', 'p:gunner/spin-up', 'p:gunner/damage', 'p:gunner/gatling');
    const s = M.sheet(b);
    close(s.stats.rate, 10 * (1 + 0.45 + 0.5));
    close(s.stats.damage, 48 * (1 + 0.57 + 0.12) * 0.7);
    close(s.stats.dps, s.stats.damage * s.stats.rate * 1.05);
    expect(s.spec).toEqual({ id: 'rapid', name: 'Rapid Fire', keystoneName: 'Gatling' });
    b = buyAll(b, 'p:gunner/crit', 'p:gunner/crit');
    close(M.sheet(b).stats.crit, 13);
  });

  test('crit expectation is capped at 100%', () => {
    const big: WeaponDef = { ...GUNNER, id: 'cannon', base: { ...GUNNER.base, crit: 150 }, primary: [], secondary: { ...GUNNER.secondary, nodes: [] } };
    const m = createModel({ weapons: { cannon: big }, pairs: {}, rules: RULES });
    close(m.sheet(m.newBuild('cannon')).stats.dps, 48 * 10 * 2);
  });

  test("'continuous' weapons: damage is per second, rate does not change dps", () => {
    close(M.sheet(M.newBuild('beam')).stats.dps, 400 * (1 + 0.1 * 0.5));
  });

  test('mechanics switch on with their node and print their stats', () => {
    let b = buyAll(M.newBuild('gunner', 10), 'p:gunner/fire-rate', 'p:gunner/fire-rate');
    expect(M.sheet(b).has['gunner.spinUp']).toBeUndefined();
    expect(M.sheet(b).mechanics).toEqual([]);
    b = buyAll(b, 'p:gunner/spin-up', 'p:gunner/spin-up');
    const s = M.sheet(b);
    expect(s.has['gunner.spinUp']).toBe(true);
    expect(s.mechanics[0].text).toBe('Fire rate climbs by up to 40% while firing.');
    expect(s.mechanics[0].lines[0]).toMatchObject({ id: 'gunner.spinMax', text: '40%', conditional: true });
    // Conditional stats stay out of the direct lines and out of dps.
    expect(s.lines.some((l) => l.id === 'gunner.spinMax')).toBe(false);
    close(s.stats.dps, s.stats.damage * s.stats.rate * 1.05);
  });

  test('statDef and formatStat', () => {
    expect(M.statDef('rate')?.unit).toBe('/s');
    expect(M.statDef('arc.jumps')?.label).toBe('Jumps');
    expect(M.statDef('dps')?.label).toBe('Direct DPS');
    expect(M.formatStat({ id: 'x', label: 'x', unit: '/s', digits: 1 }, 11.5)).toBe('11.5/s');
    expect(M.formatStat({ id: 'x', label: 'x', unit: '/s', digits: 1 }, 10)).toBe('10/s');
    expect(M.formatStat({ id: 'x', label: 'x', unit: 's', digits: 1 }, 1.5)).toBe('1.5 s');
    expect(M.formatStat({ id: 'x', label: 'x' }, 12345.6)).toBe('12,346');
    expect(M.formatStat({ id: 'x', label: 'x', unit: '%' }, 5)).toBe('5%');
  });
});

describe('requirements, exclusivity, points', () => {
  test('a node requirement with a rank', () => {
    let b = buyAll(M.newBuild('gunner', 10), 'p:gunner/fire-rate');
    expect(M.nodeState(b, 'p:gunner/spin-up')).toBe('locked');
    expect(M.offer(b, 'p:gunner/spin-up').blockers).toEqual(['Needs Fire Rate at rank 2 (it is 1).']);
    expect(M.buy(b, 'p:gunner/spin-up')).toBeNull();
    b = buyAll(b, 'p:gunner/fire-rate');
    expect(M.nodeState(b, 'p:gunner/spin-up')).toBe('available');
  });

  test('path points and level', () => {
    let b = buyAll(M.newBuild('gunner', 9), 'p:gunner/fire-rate', 'p:gunner/fire-rate');
    expect(M.pointsIn(b, 'p:gunner')).toBe(2);
    expect(M.pointsIn(b, 'p:gunner', 'rapid')).toBe(2);
    expect(M.pointsIn(b, 'p:gunner', 'heavy')).toBe(0);
    expect(M.offer(b, 'p:gunner/gatling').blockers).toEqual([
      'Needs 5 points in Rapid Fire (you have 2).',
      'Needs tower level 12 (it is 9).',
    ]);
    b = buyAll(b, 'p:gunner/fire-rate', 'p:gunner/spin-up');
    b = buyAll(M.setLevel(b, 12), 'p:gunner/damage', 'p:gunner/damage', 'p:gunner/damage', 'p:gunner/range', 'p:gunner/range', 'p:gunner/range');
    expect(M.pointsIn(b, 'p:gunner', 'rapid')).toBe(5);
    expect(M.nodeState(b, 'p:gunner/gatling')).toBe('unaffordable');
    expect(M.offer(b, 'p:gunner/gatling').blockers).toEqual(['Costs 5 points (you have 1).']);
    b = M.setLevel(b, 16);
    expect(M.nodeState(b, 'p:gunner/gatling')).toBe('available');
  });

  test('the rules gate keystones by level even when the data does not', () => {
    const b = buyAll(M.newBuild('gunner', 11), 'p:gunner/range', 'p:gunner/crit');
    expect(M.offer(b, 'p:gunner/sniper').blockers).toEqual(['Needs tower level 12 (it is 11).']);
  });

  test('keystones exclude each other', () => {
    let b = buyAll(M.newBuild('gunner', 30), 'p:gunner/fire-rate', 'p:gunner/fire-rate', 'p:gunner/fire-rate', 'p:gunner/spin-up', 'p:gunner/gatling', 'p:gunner/range', 'p:gunner/crit');
    expect(M.nodeState(b, 'p:gunner/sniper')).toBe('excluded');
    expect(M.offer(b, 'p:gunner/sniper').blockers).toEqual(['You already chose Gatling.']);
    expect(M.buy(b, 'p:gunner/sniper')).toBeNull();
  });

  test('ranks: owned, maxed, affordability of the next rank', () => {
    let b = M.newBuild('gunner', 2);
    b = buyAll(b, 'p:gunner/fire-rate');
    expect(M.nodeState(b, 'p:gunner/fire-rate')).toBe('owned');
    b = buyAll(b, 'p:gunner/fire-rate');
    expect(M.sheet(b).pointsFree).toBe(0);
    expect(M.nodeState(b, 'p:gunner/fire-rate')).toBe('owned');
    expect(M.offer(b, 'p:gunner/fire-rate')).toMatchObject({ can: false, blockers: ['Costs 1 point (you have 0).'] });
    expect(M.buy(b, 'p:gunner/fire-rate')).toBeNull();
    b = buyAll(M.setLevel(b, 3), 'p:gunner/fire-rate');
    expect(M.nodeState(b, 'p:gunner/fire-rate')).toBe('maxed');
    expect(M.buy(M.setLevel(b, 10), 'p:gunner/fire-rate')).toBeNull();
    expect(M.nodeState(M.newBuild('gunner', 1), 'p:gunner/damage')).toBe('available');
    expect(M.nodeState(M.newBuild('gunner', 1), 'p:gunner/heavy-rounds')).toBe('unaffordable');
  });
});

describe('secondary mastery and pairing', () => {
  test('options, level gate and cost', () => {
    const low = M.newBuild('gunner', 7);
    const opts = M.secondaryOptions(low);
    expect(opts.map((o) => o.weapon)).toEqual(['cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma']);
    const arc = opts.find((o) => o.weapon === 'arc')!;
    expect(arc.pair?.name).toBe('Conductive Ammunition');
    expect(arc.can).toBe(false);
    expect(arc.blockers).toEqual(['Needs tower level 8 (it is 7).']);
    expect(opts.find((o) => o.weapon === 'beam')!.pair).toBeNull();
    expect(M.pickSecondary(low, 'arc')).toBeNull();
    const poor = buyAll(M.newBuild('gunner', 8), 'p:gunner/damage', 'p:gunner/damage', 'p:gunner/damage', 'p:gunner/range', 'p:gunner/range', 'p:gunner/range', 'p:gunner/crit');
    expect(M.secondaryOptions(poor).find((o) => o.weapon === 'arc')!.blockers).toEqual(['Costs 2 points (you have 1).']);
    expect(M.secondaryOptions(M.newBuild('gunner', 8)).find((o) => o.weapon === 'arc')!.can).toBe(true);
  });

  test('the gateway is never bought through buy()', () => {
    const b = M.newBuild('gunner', 10);
    expect(M.buy(b, 's:arc/gateway')).toBeNull();
    const o = M.offer(b, 's:arc/gateway');
    expect(o.can).toBe(true);
    expect(o.cost).toBe(2);
    expect(o.text).toBe('Every hit chains to nearby enemies.');
    expect(o.gains.map((g) => g.id)).toEqual(['arc.chain']);
  });

  test('picking a secondary buys its gateway and applies the pairing', () => {
    const b0 = M.newBuild('gunner', 10);
    expect(M.nodeState(b0, 's:arc/jumps')).toBe('locked');
    expect(M.offer(b0, 's:arc/jumps').blockers).toEqual(['Needs Arc as the secondary mastery.']);
    const b = M.pickSecondary(b0, 'arc')!;
    expect(b.secondary).toBe('arc');
    expect(b.ranks['s:arc/gateway']).toBe(1);
    const s = M.sheet(b);
    expect(s.pointsSpent).toBe(2);
    expect(M.pointsIn(b, 's:arc')).toBe(2);
    expect(s.pair?.id).toBe('gunner+arc');
    close(s.stats.damage, 48 * (1 + 0.27 + 0.05));
    expect(s.has['arc.chain']).toBe(true);
    expect(s.mechanics.map((m) => m.text)).toEqual(['Hits jump to 2 more enemies for 30% of the damage.']);
    expect(M.nodeState(b, 's:arc/gateway')).toBe('maxed');
    expect(M.nodeState(b, 's:arc/jumps')).toBe('available');
    expect(M.nodeState(b, 's:beam/gateway')).toBe('excluded');
    expect(M.offer(b, 's:beam/gateway').blockers).toEqual(['You already chose Arc as the secondary mastery.']);
    expect(M.pickSecondary(b, 'beam')).toBeNull();
    expect(M.pickSecondary(b0, 'gunner')).toBeNull();
    expect(M.secondaryOptions(b).every((o) => !o.can)).toBe(true);
  });

  test('hybrid nodes need points in both trees; hybrid keystones exclude each other', () => {
    let b = M.pickSecondary(M.newBuild('gunner', 10), 'arc')!;
    expect(M.offer(b, 'x:gunner+arc/static').blockers).toEqual([
      'Needs 3 points in Rapid Fire (you have 0).',
      'Needs 3 points in Arc mastery (you have 2).',
    ]);
    b = buyAll(b, 'p:gunner/fire-rate', 'p:gunner/fire-rate', 'p:gunner/fire-rate', 's:arc/jumps', 'x:gunner+arc/static');
    close(M.sheet(b).stats['gunner+arc.charge'], 15);
    expect(M.offer(b, 'x:gunner+arc/thunderstorm').blockers[0]).toBe('Needs tower level 20 (it is 10).');
    b = buyAll(M.setLevel(b, 25), 'x:gunner+arc/thunderstorm');
    expect(M.sheet(b).synergy?.name).toBe('Thunderstorm');
    expect(M.nodeState(b, 'x:gunner+arc/overload')).toBe('excluded');
    expect(M.offer(b, 'x:gunner+arc/overload').blockers).toEqual(['You already chose Thunderstorm.']);
  });

  test('a pairing tree of a secondary not chosen stays shut', () => {
    const b = M.newBuild('gunner', 30);
    expect(M.nodeState(b, 'x:gunner+arc/static')).toBe('locked');
    expect(M.offer(b, 'x:gunner+arc/static').blockers[0]).toBe('Needs Arc as the secondary mastery.');
  });
});

describe('reset, levels, experience', () => {
  test('reset keeps weapon, level and xp; clears ranks and secondary; root stays', () => {
    let b = M.addXp(M.newBuild('gunner', 10), 50);
    b = buyAll(M.pickSecondary(b, 'arc')!, 'p:gunner/damage', 's:arc/jumps');
    const r = M.reset(b);
    expect(r).toEqual({ weapon: 'gunner', level: 10, xp: 50, ranks: { 'p:gunner/root': 1 }, secondary: null });
    expect(M.sheet(r).pointsFree).toBe(10);
  });

  test('setLevel clamps and refuses to drop below what is owned', () => {
    expect(M.setLevel(M.newBuild('gunner'), 99).level).toBe(40);
    expect(M.setLevel(M.newBuild('gunner', 5), 0).level).toBe(1);
    const b = buyAll(M.newBuild('gunner', 5), 'p:gunner/damage', 'p:gunner/damage', 'p:gunner/damage');
    expect(M.setLevel(b, 3).level).toBe(3);
    expect(M.setLevel(b, 2)).toBe(b);
    const g = M.pickSecondary(M.newBuild('gunner', 8), 'arc')!;
    expect(M.setLevel(g, 7)).toBe(g); // the gateway needs level 8
  });

  test('addXp levels up through xpToNext and stops at the cap', () => {
    const b = M.newBuild('gunner');
    expect(M.addXp(b, 99)).toMatchObject({ level: 1, xp: 99 });
    expect(M.addXp(b, 100)).toMatchObject({ level: 2, xp: 0 });
    expect(M.addXp(b, 100 + 200 + 50)).toMatchObject({ level: 3, xp: 50 });
    expect(M.addXp(b, 1e9)).toMatchObject({ level: 40, xp: 0 });
    expect(M.addXp(b, -5)).toBe(b);
  });
});

describe('offers', () => {
  test('lines: dps and core stats always, other stats when they change, with deltas', () => {
    const b = M.newBuild('gunner', 3);
    const o = M.offer(b, 'p:gunner/fire-rate');
    expect(o).toMatchObject({ state: 'available', rankNow: 0, rankMax: 3, cost: 1, can: true, blockers: [], text: 'Fire rate +15%', pointsFree: 3, pointsAfter: 2 });
    expect(o.lines.map((l) => l.id)).toEqual(['dps', 'damage', 'rate', 'range', 'crit', 'critMult']);
    expect(o.lines.find((l) => l.id === 'rate')).toMatchObject({ before: '10/s', after: '11.5/s', delta: '+15%', dir: 'up' });
    expect(o.lines.find((l) => l.id === 'dps')).toMatchObject({ delta: '+15%', dir: 'up' });
    expect(o.lines.find((l) => l.id === 'range')).toMatchObject({ before: '12', after: '12', delta: '', dir: 'same' });
    expect(o.ranks).toEqual([
      { rank: 1, text: 'Fire rate +15%', cost: 1, owned: false },
      { rank: 2, text: 'Fire rate +30%', cost: 1, owned: false },
      { rank: 3, text: 'Fire rate +45%', cost: 1, owned: false },
    ]);
    const o2 = M.offer(buyAll(b, 'p:gunner/fire-rate'), 'p:gunner/fire-rate');
    expect(o2.text).toBe('Fire rate +30%');
    expect(o2.lines.find((l) => l.id === 'rate')).toMatchObject({ before: '11.5/s', after: '13/s', delta: '+13%' });
  });

  test('absolute deltas, lowerIsBetter and trade-offs', () => {
    const b = M.newBuild('gunner', 20);
    expect(M.offer(b, 'p:gunner/crit').lines.find((l) => l.id === 'crit')).toMatchObject({ before: '5%', after: '9%', delta: '+4%', dir: 'up' });
    expect(M.offer(b, 'p:gunner/heavy-rounds').lines.find((l) => l.id === 'gunner.pierce')).toMatchObject({ before: '0', after: '2', delta: '+2', dir: 'up' });
    const cool = M.offer(b, 'p:gunner/cooling').lines.find((l) => l.id === 'gunner.cooldown');
    expect(cool).toMatchObject({ before: '2 s', after: '1.5 s', delta: '-0.5 s', dir: 'up' });
    const g = buyAll(b, 'p:gunner/fire-rate', 'p:gunner/fire-rate', 'p:gunner/fire-rate', 'p:gunner/spin-up');
    const o = M.offer(g, 'p:gunner/gatling');
    expect(o.tradeoff).toBe('Damage x0.7');
    expect(o.lines.find((l) => l.id === 'damage')).toMatchObject({ delta: '-30%', dir: 'down' });
    // Conditional stats that change are listed and flagged.
    const spin = M.offer(buyAll(b, 'p:gunner/fire-rate', 'p:gunner/fire-rate'), 'p:gunner/spin-up');
    expect(spin.lines.find((l) => l.id === 'gunner.spinMax')).toMatchObject({ after: '20%', delta: '+20%', conditional: true });
    expect(spin.gains.map((m) => m.id)).toEqual(['gunner.spinUp']);
  });

  test('a maxed node shows its current rank and no change', () => {
    const b = buyAll(M.newBuild('gunner', 10), 'p:gunner/cooling');
    const o = M.offer(b, 'p:gunner/cooling');
    expect(o).toMatchObject({ state: 'maxed', cost: 0, can: false, text: 'Pause -0.5 s', pointsAfter: o.pointsFree });
    expect(o.lines.every((l) => l.delta === '' && l.dir === 'same')).toBe(true);
  });

  test("an offer's after equals the sheet after buying", () => {
    let b = M.pickSecondary(M.newBuild('gunner', 30), 'arc')!;
    const path = ['p:gunner/fire-rate', 'p:gunner/fire-rate', 'p:gunner/damage', 'p:gunner/fire-rate', 'p:gunner/spin-up', 's:arc/jumps',
      'p:gunner/gatling', 'x:gunner+arc/static', 's:arc/voltage', 'p:gunner/crit', 'x:gunner+arc/overload'];
    for (const id of path) {
      const o = M.offer(b, id);
      expect(o.can).toBe(true);
      const after = M.buy(b, id)!;
      const s = M.sheet(after);
      for (const l of o.lines) {
        const def = M.statDef(l.id, after)!;
        expect(l.after).toBe(M.formatStat(def, s.stats[l.id] ?? def.base ?? 0));
      }
      expect(s.pointsFree).toBe(o.pointsAfter);
      b = after;
    }
  });

  test('the gateway offer previews the pairing', () => {
    const o = M.offer(M.newBuild('gunner', 10), 's:arc/gateway');
    expect(o.lines.find((l) => l.id === 'damage')?.delta).toBe('+3.9%');
    expect(o.lines.find((l) => l.id === 'gunner+arc.charge')).toMatchObject({ after: '10', conditional: true });
    expect(o.pointsAfter).toBe(8);
  });
});

describe('rulings of 2026-12-06', () => {
  test("the gateway node's own grants and mods apply with the pairing's, and only the secondary's own stats show", () => {
    const arc: WeaponDef = {
      ...ARC,
      stats: [{ id: 'arc.primaryOnly', label: 'Arc primary stat', base: 7 }],
      secondary: { ...ARC.secondary, nodes: [
        { ...ARC.secondary.nodes[0], grants: ['arc.chain'], ranks: [{ text: 'Chaining', mods: [{ stat: 'arc.jumps', op: 'add', value: 1 }] }] },
        ...ARC.secondary.nodes.slice(1),
      ] },
    };
    const m = createModel({ weapons: { gunner: GUNNER, arc, beam: BEAM }, pairs: {}, rules: RULES });
    const o = m.offer(m.newBuild('gunner', 10), 's:arc/gateway');
    expect(o.gains.map((g) => g.id)).toEqual(['arc.chain']);
    const s = m.sheet(m.pickSecondary(m.newBuild('gunner', 10), 'arc')!);
    expect(s.pair).toBeNull();
    expect(s.has['arc.chain']).toBe(true);
    expect(s.stats['arc.jumps']).toBe(3);
    expect(s.mechanics[0].text).toBe('Hits jump to 3 more enemies for 30% of the damage.');
    expect('arc.primaryOnly' in s.stats).toBe(false);
  });
});

describe('stat limits', () => {
  test('integer rounds down, then min and max clamp', () => {
    const arc: WeaponDef = { ...ARC, secondary: { ...ARC.secondary, stats: [
      { id: 'arc.jumps', label: 'Jumps', base: 2.9, integer: true, conditional: true },
      { id: 'arc.share', label: 'Chain damage', unit: '%', base: 30, max: 40, conditional: true },
    ] } };
    const m = createModel({ weapons: { gunner: GUNNER, arc, beam: BEAM }, pairs: {}, rules: RULES });
    let b = m.pickSecondary(m.newBuild('gunner', 20), 'arc')!;
    expect(m.sheet(b).stats['arc.jumps']).toBe(2);
    b = m.buy(m.buy(b, 's:arc/voltage')!, 's:arc/jumps')!;
    const s = m.sheet(b);
    expect(s.stats['arc.share']).toBe(40);
    expect(s.stats['arc.jumps']).toBe(3);
  });

  test("mechanic text does not double a unit the text already writes", () => {
    const arc: WeaponDef = { ...ARC, secondary: { ...ARC.secondary, mechanics: [{ ...ARC.secondary.mechanics[0], text: 'Jumps {arc.jumps} times for {arc.share}% damage.' }] } };
    const m = createModel({ weapons: { gunner: GUNNER, arc, beam: BEAM }, pairs: { 'gunner+arc': GUNNER_ARC }, rules: RULES });
    expect(m.sheet(m.pickSecondary(m.newBuild('gunner', 10), 'arc')!).mechanics[0].text).toBe('Jumps 2 times for 30% damage.');
  });
});

describe('revoked mechanics', () => {
  // Variant: Heavy Rounds switches on 'gunner.heavy' (parameter: pierce); Sniper switches it off.
  const gunner: WeaponDef = {
    ...GUNNER,
    mechanics: [...GUNNER.mechanics, { id: 'gunner.heavy', name: 'Heavy Rounds', text: 'Shots pierce {gunner.pierce} enemies.', stats: ['gunner.pierce'] }],
    primary: GUNNER.primary.map((p) =>
      p.id === 'p:gunner/heavy-rounds' ? { ...p, grants: ['gunner.heavy'] }
      : p.id === 'p:gunner/sniper' ? { ...p, revokes: ['gunner.heavy'] } : p),
  };
  const m = createModel({ weapons: { gunner, arc: ARC, beam: BEAM }, pairs: { 'gunner+arc': GUNNER_ARC }, rules: RULES });
  const buyIn = (b: TowerBuild, ...ids: string[]) => ids.reduce((x, id) => m.buy(x, id) ?? (() => { throw new Error(id); })(), b);

  test('a revoking node bought after the grant switches the mechanic off and shows it as lost', () => {
    const b = buyIn(m.newBuild('gunner', 20), 'p:gunner/heavy-rounds', 'p:gunner/range', 'p:gunner/crit');
    expect(m.sheet(b).has['gunner.heavy']).toBe(true);
    expect(m.sheet(b).lines.some((l) => l.id === 'gunner.pierce')).toBe(true);
    const o = m.offer(b, 'p:gunner/sniper');
    expect(o.loses?.map((x) => x.id)).toEqual(['gunner.heavy']);
    expect(o.gains).toEqual([]);
    expect(o.lines.some((l) => l.id === 'gunner.pierce')).toBe(false);
    const s = m.sheet(buyIn(b, 'p:gunner/sniper'));
    expect(s.has['gunner.heavy']).toBeUndefined();
    expect(s.mechanics.map((x) => x.def.id)).toEqual([]);
    expect(s.lines.some((l) => l.id === 'gunner.pierce')).toBe(false);
  });

  test('revokes win when the grant is bought afterwards', () => {
    const b = buyIn(m.newBuild('gunner', 20), 'p:gunner/range', 'p:gunner/crit', 'p:gunner/sniper');
    const o = m.offer(b, 'p:gunner/heavy-rounds');
    expect(o.gains).toEqual([]);
    expect(o.loses).toEqual([]);
    expect(o.lines.some((l) => l.id === 'gunner.pierce')).toBe(false);
    const s = m.sheet(buyIn(b, 'p:gunner/heavy-rounds'));
    expect(s.has['gunner.heavy']).toBeUndefined();
    expect(s.lines.some((l) => l.id === 'gunner.pierce')).toBe(false);
  });

  test('an ordinary purchase loses nothing', () => {
    expect(m.offer(m.newBuild('gunner', 5), 'p:gunner/heavy-rounds')).toMatchObject({ loses: [], gains: [{ id: 'gunner.heavy' }] });
  });
});

describe('core stat limits from the contract', () => {
  test('crit is capped at 100 and fire rate at 40', () => {
    const big: WeaponDef = { ...GUNNER, id: 'cannon', base: { ...GUNNER.base, crit: 150, rate: 90 }, primary: [], secondary: { ...GUNNER.secondary, nodes: [] } };
    const s = createModel({ weapons: { cannon: big }, pairs: {}, rules: RULES }).sheet(createModel({ weapons: { cannon: big }, pairs: {}, rules: RULES }).newBuild('cannon'));
    expect(s.stats.crit).toBe(100);
    expect(s.stats.rate).toBe(40);
  });
});

/* ---------- the lanes shape (concept/docs/TOWER_RPG_LANES.md): 10-rank lanes, forms on level alone, upgrades and
 * bars that require their node, synergies on level alone, revokes, the offer of every kind, a reset ---------- */

describe('the lanes shape', () => {
  const ln = (w: string, lane: 'speed' | 'power', stat: string, step: number): NodeDef => n({
    id: `p:${w}/${lane}`, role: 'lane', lane, requires: [{ node: `p:${w}/root` }], cost: Array(10).fill(1),
    ranks: Array.from({ length: 10 }, (_, i) => ({ text: `+${step * (i + 1)}%`, mods: [{ stat, op: 'pct' as const, value: step * (i + 1) }] })),
  });
  const G: WeaponDef = {
    ...GUNNER,
    stats: [{ id: 'gunner.spinMax', label: 'Spin-up', unit: '%', conditional: true }],
    mechanics: [
      { id: 'gunner.spinUp', name: 'Spin-up', text: 'Up to {gunner.spinMax}.', stats: ['gunner.spinMax'] },
      { id: 'gunner.glance', name: 'Glance', text: 'Glances.', stats: [] },
    ],
    primary: [
      n({ id: 'p:gunner/root', row: 0, ranks: [{ text: 'Gunner.' }], cost: [1] }),
      ln('gunner', 'speed', 'rate', 6), ln('gunner', 'power', 'damage', 8),
      n({ id: 'p:gunner/gatling', kind: 'keystone', path: 'rapid', exclusive: 'p:gunner/spec', requires: [{ level: 12 }], cost: [3], best: 'Crowds', tradeoff: 'Damage x0.5',
        grants: ['gunner.spinUp', 'gunner.glance'], ranks: [{ text: 'Spins', mods: [{ stat: 'gunner.spinMax', op: 'add', value: 50 }, { stat: 'damage', op: 'mul', value: 0.5 }] }] }),
      n({ id: 'p:gunner/sniper', kind: 'keystone', path: 'precision', exclusive: 'p:gunner/spec', requires: [{ level: 12 }], cost: [3], best: 'Bosses',
        revokes: ['gunner.glance'], ranks: [{ text: 'Aims', mods: [{ stat: 'range', op: 'mul', value: 1.6 }] }] }),
      n({ id: 'p:gunner/spin-up', role: 'upgrade', path: 'rapid', requires: [{ node: 'p:gunner/gatling' }], cost: [1, 1, 1],
        ranks: [15, 30, 45].map((v) => ({ text: `Spin +${v}`, mods: [{ stat: 'gunner.spinMax', op: 'add' as const, value: v }] })) }),
      n({ id: 'p:gunner/glancer', role: 'upgrade', path: 'precision', requires: [{ node: 'p:gunner/sniper' }], cost: [1, 1, 1], grants: ['gunner.glance'],
        ranks: [1, 2, 3].map((v) => ({ text: `Glance ${v}` })) }),
    ],
  };
  const X: PairDef = {
    ...GUNNER_ARC,
    nodes: [
      n({ id: 'x:gunner+arc/lane', kind: 'hybrid', role: 'lane', cost: [1, 1, 1, 1, 1],
        ranks: [1, 2, 3, 4, 5].map((v) => ({ text: `Charge +${v}`, mods: [{ stat: 'gunner+arc.charge', op: 'add' as const, value: v }] })) }),
      n({ id: 'x:gunner+arc/storm', kind: 'hybridKeystone', exclusive: 'x:gunner+arc/keystone', requires: [{ level: 20 }], cost: [3], ranks: [{ text: 'Storm' }] }),
      n({ id: 'x:gunner+arc/over', kind: 'hybridKeystone', exclusive: 'x:gunner+arc/keystone', requires: [{ level: 20 }], cost: [3], ranks: [{ text: 'Over' }] }),
      n({ id: 'x:gunner+arc/storm-bar', kind: 'hybrid', role: 'bar', requires: [{ node: 'x:gunner+arc/storm' }], cost: [1, 1, 1, 1, 1],
        ranks: [1, 2, 3, 4, 5].map((v) => ({ text: `Storm +${v}`, mods: [{ stat: 'damage', op: 'pct' as const, value: v }] })) }),
    ],
  };
  const L = createModel({ weapons: { gunner: G, arc: ARC, beam: BEAM }, pairs: { 'gunner+arc': X }, rules: RULES });
  const buyN = (b: TowerBuild, id: string, k: number) => { for (let i = 0; i < k; i++) { const nb = L.buy(b, id); if (!nb) throw new Error(`${id}: ${L.offer(b, id).blockers.join(' ')}`); b = nb; } return b; };

  test('a lane has 10 ranks of 1 point; each rank is its whole effect', () => {
    let b = L.newBuild('gunner', 12);
    const o = L.offer(b, 'p:gunner/speed');
    expect([o.state, o.rankMax, o.cost, o.ranks.length]).toEqual(['available', 10, 1, 10]);
    b = buyN(b, 'p:gunner/speed', 10);
    expect(L.nodeState(b, 'p:gunner/speed')).toBe('maxed');
    close(L.sheet(b).stats.rate, GUNNER.base.rate * 1.6);
    expect(L.buy(b, 'p:gunner/speed')).toBe(null);
    expect(L.sheet(b).pointsFree).toBe(2);
  });

  test('a form needs only the level (no points in a path) and costs 3; one form per tower', () => {
    const b11 = L.newBuild('gunner', 11);
    const o = L.offer(b11, 'p:gunner/gatling');
    expect(o.state).toBe('locked');
    expect(o.blockers).toEqual(['Needs tower level 12 (it is 11).']);
    const b = L.buy(L.newBuild('gunner', 12), 'p:gunner/gatling')!;
    expect(b).not.toBe(null);
    expect(L.sheet(b).pointsSpent).toBe(3);
    expect(L.sheet(b).spec?.keystoneName).toBe('Gatling');
    expect(L.sheet(b).has['gunner.spinUp']).toBe(true);
    expect(L.nodeState(b, 'p:gunner/sniper')).toBe('excluded');
  });

  test('an upgrade opens with its form; the offer shows before and after for lanes, forms, upgrades', () => {
    let b = L.newBuild('gunner', 20);
    const up = L.offer(b, 'p:gunner/spin-up');
    expect(up.state).toBe('locked');
    expect(up.blockers).toEqual(['Needs gatling.']);
    const form = L.offer(b, 'p:gunner/gatling');
    expect(form.gains.map((m) => m.id)).toEqual(['gunner.spinUp', 'gunner.glance']);
    expect(form.lines.find((x) => x.id === 'damage')!.dir).toBe('down');
    expect(form.tradeoff).toBe('Damage x0.5');
    b = L.buy(b, 'p:gunner/gatling')!;
    const o = L.offer(b, 'p:gunner/spin-up');
    expect([o.state, o.cost]).toEqual(['available', 1]);
    expect(o.lines.find((x) => x.id === 'gunner.spinMax')).toMatchObject({ before: '50%', after: '65%', dir: 'up' });
    b = buyN(b, 'p:gunner/spin-up', 3);
    expect(L.sheet(b).stats['gunner.spinMax']).toBe(95);
    expect(L.offer(b, 'p:gunner/speed').lines.find((x) => x.id === 'rate')!.dir).toBe('up');
  });

  test('revokes win over grants in any order; the offer lists what a form switches off', () => {
    let b = L.newBuild('gunner', 20);
    const o = L.offer(b, 'p:gunner/sniper');
    expect(o.loses).toEqual([]);
    b = L.buy(b, 'p:gunner/sniper')!;
    const g = L.offer(b, 'p:gunner/glancer');
    expect(g.gains).toEqual([]);                              // revoked by the form it belongs to
    b = L.buy(b, 'p:gunner/glancer')!;
    expect(L.sheet(b).has['gunner.glance']).toBeUndefined();
  });

  test('second weapon: the pairing lane opens with the gateway; a synergy needs level 20 only; its bar needs it', () => {
    let b = L.newBuild('gunner', 19);
    expect(L.offer(b, 'x:gunner+arc/lane').state).toBe('locked');
    b = L.pickSecondary(b, 'arc')!;
    expect(L.offer(b, 'x:gunner+arc/lane').state).toBe('available');
    expect(L.offer(b, 'x:gunner+arc/storm').blockers).toEqual(['Needs tower level 20 (it is 19).']);
    expect(L.offer(b, 'x:gunner+arc/storm-bar').blockers).toEqual(['Needs storm.']);
    b = L.setLevel(b, 20);
    b = L.buy(b, 'x:gunner+arc/storm')!;
    expect(L.sheet(b).synergy?.id).toBe('x:gunner+arc/storm');
    expect(L.nodeState(b, 'x:gunner+arc/over')).toBe('excluded');
    b = buyN(b, 'x:gunner+arc/storm-bar', 5);
    b = buyN(b, 'x:gunner+arc/lane', 5);
    expect(L.sheet(b).stats['gunner+arc.charge']).toBe(15);    // gateway 10 + lane 5
    expect(L.sheet(b).pointsSpent).toBe(2 + 3 + 5 + 5);
  });

  test('a reset gives every point back and keeps level and root; then any form can be taken', () => {
    let b = L.newBuild('gunner', 30);
    b = buyN(L.buy(b, 'p:gunner/gatling')!, 'p:gunner/power', 4);
    b = L.pickSecondary(b, 'arc')!;
    const r = L.reset(b);
    expect(r).toEqual({ ...b, ranks: { 'p:gunner/root': 1 }, secondary: null });
    expect(L.sheet(r).pointsFree).toBe(30);
    expect(L.buy(r, 'p:gunner/sniper')).not.toBe(null);
  });
});

/* ---------- the rhythm bands (src/rpg/model/band.ts; ENEMIES_BUILD.md "The six guns"), on the real data ---------- */

import { PATHS as REAL_PATHS, WEAPON_IDS as REAL_IDS, type WeaponId as RealId } from '../src/rpg/contract';
import { ELEMENTS as REAL_ELEMENTS, PAIRS as REAL_PAIRS, RULES as REAL_RULES, WEAPONS as REAL_WEAPONS } from '../src/rpg/data';
import { BAND_KEYS, inBand } from '../src/rpg/model/band';
import { createTestFight } from '../src/rpg/sim';

const REAL = createModel({ weapons: REAL_WEAPONS, pairs: REAL_PAIRS, rules: REAL_RULES, elements: REAL_ELEMENTS });
/** The same catalogue with no bands at all: what each build would fire and hit without the clamp. */
const UNBANDED = createModel({
  weapons: Object.fromEntries(Object.entries(REAL_WEAPONS).map(([k, w]) => [k, w && {
    ...w, band: undefined, primary: w.primary.map((nd) => ({ ...nd, band: undefined })),
  }])) as typeof REAL_WEAPONS,
  pairs: REAL_PAIRS, rules: REAL_RULES, elements: REAL_ELEMENTS,
});
const BANDED = REAL_IDS.filter((w) => !!REAL_WEAPONS[w]?.band);

/** Every build a player can make of one gun at level 40 with the Speed lane full: each form with its three
 *  upgrades, alone and with every second weapon, each of its synergies with its bar and the pairing's lane full. */
function everyBuild(M: typeof REAL, w: RealId): { name: string; b: TowerBuild; form: string }[] {
  const out: { name: string; b: TowerBuild; form: string }[] = [];
  const all = (b: TowerBuild | null, ids: string[]): TowerBuild | null => { for (const id of ids) { if (!b) return null; b = M.buy(b, id); } return b; };
  const rep = (n: number, id: string) => Array.from({ length: n }, () => id);
  for (const p of REAL_PATHS[w]) {
    const form = `p:${w}/${p.keystone}`;
    const ups = REAL_WEAPONS[w]!.primary.filter((nd) => nd.role === 'upgrade' && nd.path === p.id).flatMap((nd) => rep(nd.ranks.length, nd.id));
    const base = all(M.setLevel(M.newBuild(w), 40), [...rep(10, `p:${w}/speed`), form, ...ups]);
    if (!base) throw new Error(`${w}: cannot build ${form}`);
    out.push({ name: `${w} ${p.id}`, b: base, form });
    for (const s of REAL_IDS) {
      if (s === w) continue;
      const pair = REAL_PAIRS[`${w}+${s}` as keyof typeof REAL_PAIRS];
      const withS = M.pickSecondary(base, s);
      if (!pair || !withS) continue;
      const lane = all(withS, rep(5, `x:${w}+${s}/lane`))!;
      out.push({ name: `${w} ${p.id} + ${s}`, b: lane, form });
      for (const syn of pair.nodes.filter((nd) => nd.kind === 'hybridKeystone')) {
        const bar = pair.nodes.find((nd) => nd.role === 'bar' && JSON.stringify(nd.requires) === JSON.stringify([{ node: syn.id }]))!;
        const full = all(lane, [syn.id, ...rep(bar.ranks.length, bar.id)]);
        if (!full) throw new Error(`${w}: cannot build ${syn.id} with its bar`);
        out.push({ name: `${w} ${p.id} + ${s} ${syn.name}`, b: full, form });
      }
    }
  }
  return out;
}

describe('rhythm bands', () => {
  test('inBand: clamps, keeps rate x damage, leaves a rate inside the band alone', () => {
    const band = { min: 0.8, max: 1.2 };
    expect(inBand(1, band)).toEqual({ rate: 1, damage: 1 });
    const hi = inBand(3, band);
    expect(hi.rate).toBe(1.2);
    expect(hi.rate * hi.damage).toBeCloseTo(3, 9);
    const lo = inBand(0.5, band);
    expect(lo.rate).toBe(0.8);
    expect(lo.rate * lo.damage).toBeCloseTo(0.5, 9);
    expect(inBand(7, null)).toEqual({ rate: 7, damage: 1 });
  });

  test('the Beam has no band; the Cannon has 0.8 to 1.2 and its Heavy Artillery 0.5 to 0.75', () => {
    expect(REAL_WEAPONS.beam?.band).toBeUndefined();
    expect(REAL_WEAPONS.cannon?.band).toEqual({ min: 0.8, max: 1.2 });
    expect(REAL_WEAPONS.cannon?.primary.find((nd) => nd.id === 'p:cannon/heavy-artillery')?.band).toEqual({ min: 0.5, max: 0.75 });
  });

  for (const w of BANDED) {
    test(`${w}: no build at level 40 leaves its band on the sheet, and rate x damage is what was bought`, () => {
      const builds = everyBuild(REAL, w);
      expect(builds.length).toBeGreaterThan(3);
      for (const { name, b, form } of builds) {
        const s = REAL.sheet(b).stats, u = UNBANDED.sheet(b).stats;
        const band = REAL_WEAPONS[w]!.primary.find((nd) => nd.id === form)?.band ?? REAL_WEAPONS[w]!.band!;
        if (s.rate < band.min - 1e-9 || s.rate > band.max + 1e-9) throw new Error(`${name}: ${s.rate}/s outside ${band.min}..${band.max}`);
        expect(s[BAND_KEYS.min]).toBe(band.min);
        expect(s[BAND_KEYS.max]).toBe(band.max);
        expect(s[BAND_KEYS.bought]).toBeCloseTo(u.rate, 9);
        expect(s.rate * s.damage).toBeCloseTo(u.rate * u.damage, 6);
        expect(s.dps).toBeCloseTo(u.dps, 6);
      }
    });

    test(`${w}: the sheet says in words when the band turned fire rate into damage`, () => {
      const top = everyBuild(REAL, w).map((x) => REAL.sheet(x.b)).find((sh) => sh.stats[BAND_KEYS.bought] > sh.stats[BAND_KEYS.max] + 1e-9);
      // a gun none of whose builds buys past its band has nothing to say (the Railgun and the Arc may be like that)
      if (top) expect(top.lines.find((l) => l.id === 'rate')!.text).toMatch(/fastest; the fire rate bought beyond it adds \d+% damage per shot/);
      const plain = REAL.sheet(REAL.newBuild(w));
      expect(plain.lines.find((l) => l.id === 'rate')!.text).not.toMatch(/fastest|slowest/);
    });

    test(`${w}: in the fight, no build fires its main weapon outside its band (live wind-ups included)`, () => {
      for (const { name, b, form } of everyBuild(REAL, w)) {
        const band = REAL_WEAPONS[w]!.primary.find((nd) => nd.id === form)?.band ?? REAL_WEAPONS[w]!.band!;
        const f = createTestFight({ seed: 3, waypoints: [[4, 0], [4, 13]], startGold: 1e9 });
        const p = f.place(w, 2, 8);
        if (!p.ok) throw new Error(p.reason);
        f.setLevel(p.tower.id, 40);
        if (b.secondary && !f.pickSecondary(p.tower.id, b.secondary).ok) throw new Error(`${name}: second weapon`);
        for (const [id, r] of Object.entries(b.ranks)) {
          if (id.startsWith('s:') || id === `p:${w}/root`) continue;
          for (let k = (p.tower.build.ranks[id] ?? 0); k < r; k++) { const res = f.buy(p.tower.id, id); if (!res.ok) throw new Error(`${name}: ${id}: ${res.reason}`); }
        }
        const got = f.tower(p.tower.id)!;
        expect(got.sheet.stats.rate).toBeCloseTo(REAL.sheet(b).stats.rate, 9);
        expect(got.sheet.stats.damage).toBeCloseTo(REAL.sheet(b).stats.damage, 6);
        // a dense line of enemies that never dies: the tower fires all the time, every wind-up fills
        for (let i = 0; i < 12; i++) f.spawn('mite', { d: 5 + i * 0.4, off: 0, hp: 1e12, speed: 0, armor: 0 });
        const T = 12;
        const attacks: number[] = [];
        for (let k = 0; k < T * 60; k++) { f.step(); for (const e of f.drainEvents()) if (e.type === 'fire' && e.tower === p.tower.id && e.cause === 'attack') attacks.push(e.time); }
        // after the first 4 s (wind-ups full), count the main weapon's attacks
        const late = attacks.filter((x) => x >= 4);
        const per = late.length / (T - 4);
        if (per > band.max * 1.05 + 0.15 || per < band.min * 0.95 - 0.15) throw new Error(`${name}: ${per.toFixed(2)} attacks a second, band ${band.min}..${band.max}`);
      }
    }, 120000);
  }
});
