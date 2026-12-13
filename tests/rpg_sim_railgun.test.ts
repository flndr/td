// The Railgun's mechanics (src/rpg/sim/mechanics/railgun): the primary tree p:railgun (lanes, forms, upgrades), the
// Railgun mastery's gateway on other primaries, and the five pairings railgun+arc, railgun+missile, railgun+gunner,
// railgun+cannon, railgun+beam. Every tower is built through the model (buy, pickSecondary) in the lanes shape
// (concept/docs/TOWER_RPG_LANES.md): a form alone at level 40, its upgrades, a synergy alone at level 20 and its bar.
// Every expected number is read from the tower's sheet or from the data (modOf).
//
// The board: a test lane that runs straight down column 1 and turns at row 12; the tower stands on tile (1, 13)
// below the turn, so the enemies of the column stand in one line with it (enemy at (x, y): lane distance y + 0.8,
// offset 1.5 - x). Targeting 'first' picks the enemy nearest the tower (furthest along the lane).
//
// The Gunner on the Railgun adds salvos (railgun+gunner.burst, the Railgun's own mechanic, with the Gunner's wind-up
// numbers); the other weapons' mechanics stay out of these fights (their pairings here set their own explosions,
// turns and Lock). The rhythm band, the Speed lane rule and the glow (windUp) are tested at the end.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, units, type EnemyKind, type FightEvent, type FightTest, type MechanicImpl, type TowerView,
} from '../src/rpg/sim';
import type { Mod, NodeDef, NodeId, StatDef, WeaponId } from '../src/rpg/contract';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { MECHANICS as RAILGUN } from '../src/rpg/sim/mechanics/railgun';
import { MECHANICS as PLASMA_MECHS } from '../src/rpg/sim/mechanics/plasma';
import { FIELD_TICK } from '../src/rpg/sim/mechanics/plasma/shared';
import { LIMITS } from '../src/rpg/sim/rules';

/* ---------------------------------------------------------------- the data (tests read balance numbers here) */

const ALL_NODES: NodeDef[] = [
  ...Object.values(WEAPONS).flatMap((w) => [...w.primary, ...w.secondary.nodes]),
  ...Object.values(PAIRS).flatMap((p) => p?.nodes ?? []),
];
const ALL_STATS: StatDef[] = [
  ...Object.values(WEAPONS).flatMap((w) => [...w.stats, ...w.secondary.stats]),
  ...Object.values(PAIRS).flatMap((p) => p?.stats ?? []),
];
/** The value of `stat`'s modifier of `op` that `node` carries at `rank` (default its last rank). */
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = ALL_NODES.find((x) => x.id === node);
  if (!n) throw new Error(`no node ${node}`);
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods?.find((x) => x.stat === stat && x.op === op);
  if (!m) throw new Error(`${node} rank ${rank ?? n.ranks.length} has no ${op} ${stat}`);
  return m.value;
}
/** A stat's own base (StatDef.base), or the Railgun's base value. */
function baseOf(stat: string): number {
  const d = ALL_STATS.find((x) => x.id === stat);
  if (d?.base !== undefined) return d.base;
  const b = WEAPONS.railgun.base[stat];
  if (b === undefined) throw new Error(`no base for ${stat}`);
  return b;
}

/* ---------------------------------------------------------------- the bench */

const WAY: [number, number][] = [[1, -1.3], [1, 12], [8, 12], [8, 14.3]];
const TX = 1.5, TY = 13.5;

interface Setup { f: FightTest; t: TowerView }
function build(weapon: WeaponId, o: { level?: number; secondary?: WeaponId; nodes?: string[]; extra?: readonly MechanicImpl<any>[]; seed?: number } = {}): Setup {
  const f = createTestFight({ seed: o.seed ?? 7, mechanics: [...RAILGUN, ...(o.extra ?? [])], waypoints: WAY, startGold: 1e6 });
  const p = f.place(weapon, 1, 13);
  if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, o.level ?? 8);
  if (o.secondary) { const s = f.pickSecondary(p.tower.id, o.secondary); if (!s.ok) throw new Error(s.reason); }
  for (const n of o.nodes ?? []) { const b = f.buy(p.tower.id, n); if (!b.ok) throw new Error(`${n}: ${b.reason}`); }
  return { f, t: p.tower };
}
const times = (n: number, id: string): string[] => Array.from({ length: n }, () => id);
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

/* The forms (each works on a tower that bought nothing else). */
const HYPER = 'p:railgun/hypervelocity';
const MASS = 'p:railgun/mass-driver';
const MULTI = 'p:railgun/multi-rail';
/** A Railgun at level 40 with one form and the given upgrades. */
const form = (key: string, nodes: string[] = [], extra?: readonly MechanicImpl<any>[]) => build('railgun', { level: 40, nodes: [key, ...nodes], extra });
/** A Railgun at level 20 with a second weapon and one synergy (and its bar). */
const synergy = (other: Exclude<WeaponId, 'railgun'>, key: string, nodes: string[] = [], extra?: readonly MechanicImpl<any>[]) =>
  build('railgun', { level: 20, secondary: other, nodes: [`x:railgun+${other}/${key}`, ...nodes], extra });

/** A still enemy at (x, y) on the test board. */
function foe(f: FightTest, x: number, y: number, o: { kind?: EnemyKind; hp?: number; armor?: number } = {}) {
  return f.spawn(o.kind ?? 'mite', { d: y + 0.8, off: TX - x, hp: o.hp ?? 1e9, speed: 0, armor: o.armor ?? 0 });
}
/** n still enemies up the column from y0, `gap` apart (the first is the tower's target). */
function column(f: FightTest, n: number, o: { y0?: number; gap?: number; kind?: EnemyKind; hp?: number; armor?: number; x?: number } = {}) {
  return Array.from({ length: n }, (_, k) => foe(f, o.x ?? TX, (o.y0 ?? 11) - k * (o.gap ?? 0.4), o));
}
function collect(f: FightTest, ticks: number, out: FightEvent[] = []): FightEvent[] {
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}
/** Non-critical hits (crits double the amount and would blur the numbers). */
const plain = (evs: FightEvent[], enemy?: number) => evs.filter((e) => e.type === 'hit' && (enemy === undefined || e.enemy === enemy));
const anyHits = (evs: FightEvent[], enemy: number) => evs.filter((e) => (e.type === 'hit' || e.type === 'crit') && e.enemy === enemy);
/** A 'fire' event of one of the tower's attacks (the core also announces launched side rails: not attacks). */
const isAttack = (e: FightEvent) => e.type === 'fire' && e.cause === 'attack' && e.name !== 'railgun.side';
const fires = (evs: FightEvent[]) => evs.filter(isAttack);
/** Events between the first two 'fire' events of the tower's own attacks: one shot and what it set off. */
function firstShot(evs: FightEvent[]): FightEvent[] {
  const i = evs.findIndex(isAttack);
  const j = evs.findIndex((e, k) => k > i && isAttack(e));
  return evs.slice(i, j < 0 ? evs.length : j);
}
const crit = (h: FightEvent, v: number, s: Record<string, number>) => (h.type === 'crit' ? v * s.critMult : v);

/* ---------------------------------------------------------------- p:railgun: the slug and the lanes */

describe('p:railgun: the slug and the lanes', () => {
  test('Piercing Slug: a shot hits railgun.pierce enemies in a line, losing railgun.falloff each, ignoring armourPen of armour', () => {
    const { f, t } = build('railgun', { level: 1 });
    const s = t.sheet.stats;
    const col = column(f, 5, { armor: 40 });
    const shot = firstShot(collect(f, 60));
    const hit = col.map((e) => anyHits(shot, e.id));
    const n = s['railgun.pierce'];
    expect(n).toBeLessThan(5);
    for (let k = 0; k < 5; k++) expect(hit[k].length).toBe(k < n ? 1 : 0);
    expect(s.armourPen).toBe(baseOf('armourPen'));
    const armour = 40 * (1 - s.armourPen);
    for (let k = 0; k < n; k++) {
      const raw = s.damage * Math.pow(1 - s['railgun.falloff'] / 100, k);
      const h = hit[k][0];
      expect(near(h.amount, crit(h, raw, s) - armour)).toBe(true);
    }
    expect(shot.filter((e) => e.type === 'pierce').length).toBe(n - 1);
  });

  test('Speed, Power, Reach: fire rate, damage and range by their steps; Speed is half fire rate, half damage', () => {
    const b = build('railgun', { level: 40 }).t.sheet.stats;           // the level's growth: a percent beside the lanes'
    const { t } = build('railgun', { level: 40, nodes: [...times(10, 'p:railgun/speed'), ...times(10, 'p:railgun/power'), ...times(10, 'p:railgun/reach')] });
    const s = t.sheet.stats;
    expect(modOf('p:railgun/speed', 'rate', 'pct')).toBe(modOf('p:railgun/speed', 'damage', 'pct'));
    expect(near(s.rate, b.rate + baseOf('rate') * modOf('p:railgun/speed', 'rate', 'pct') / 100)).toBe(true);
    expect(near(s.damage, b.damage + baseOf('damage') * (modOf('p:railgun/power', 'damage', 'pct') + modOf('p:railgun/speed', 'damage', 'pct')) / 100)).toBe(true);
    expect(near(s.range, b.range + baseOf('range') * modOf('p:railgun/reach', 'range', 'pct') / 100)).toBe(true);
  });

  test('Spread: every step pierces more enemies or gains more per enemy pierced; a full lane in the fight', () => {
    let prev = build('railgun', { level: 1 }).t.sheet.stats;
    for (let r = 1; r <= 10; r++) {
      const s = build('railgun', { level: 40, nodes: times(r, 'p:railgun/spread') }).t.sheet.stats;
      expect(s['railgun.pierce']).toBe(baseOf('railgun.pierce') + modOf('p:railgun/spread', 'railgun.pierce', 'add', r));
      expect(s['railgun.momentum']).toBe(modOf('p:railgun/spread', 'railgun.momentum', 'add', r));
      expect(s['railgun.pierce'] > prev['railgun.pierce'] || s['railgun.momentum'] > (prev['railgun.momentum'] ?? 0)).toBe(true);
      prev = s;
    }
    const { f, t } = build('railgun', { level: 40, nodes: times(10, 'p:railgun/spread') });
    const s = t.sheet.stats;
    const n = s['railgun.pierce'];
    const col = column(f, n + 1, { y0: 11.6, gap: 0.24 });              // all within range
    const shot = firstShot(collect(f, 60));
    // per enemy pierced the slug loses its falloff and gains the lane's share (the two multiply)
    const step = (1 - s['railgun.falloff'] / 100) * (1 + s['railgun.momentum'] / 100);
    for (let k = 0; k <= n; k++) {
      const h = anyHits(shot, col[k].id);
      expect(h.length).toBe(k < n ? 1 : 0);
      if (h[0]?.type === 'hit') expect(near(h[0].amount, s.damage * Math.pow(step, k))).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------- p:railgun: Hypervelocity and its upgrades */

describe('p:railgun: Hypervelocity', () => {
  test('alone: up to railgun.pierce enemies (capped by the core) take the full hit', () => {
    const { f, t } = form(HYPER);
    const s = t.sheet.stats;
    expect(s['railgun.falloff']).toBe(0);
    const col = column(f, 14, { y0: 11.6, gap: 0.22 });               // all within range
    const shot = firstShot(collect(f, 60));
    const hit = col.filter((e) => anyHits(shot, e.id).length > 0);
    expect(hit.length).toBe(Math.min(col.length, s['railgun.pierce'], 1 + LIMITS.pierce));
    for (const h of plain(shot)) expect(near(h.amount, s.damage)).toBe(true);
  });

  test('Overpenetration: armour ignored +armourPen', () => {
    const { f, t } = form(HYPER, times(3, 'p:railgun/overpenetration'));
    const s = t.sheet.stats;
    expect(near(s.armourPen, baseOf('armourPen') + modOf('p:railgun/overpenetration', 'armourPen'))).toBe(true);
    const [a] = column(f, 1, { armor: 40 });
    const h = anyHits(firstShot(collect(f, 60)), a.id)[0];
    expect(near(h.amount, crit(h, s.damage, s) - 40 * (1 - s.armourPen))).toBe(true);
  });

  test('Sonic Wake: every enemy a shot pierces is slowed by railgun.wakeSlow for railgun.wakeTime', () => {
    const { f, t } = form(HYPER, times(2, 'p:railgun/sonic-wake'));
    const s = t.sheet.stats;
    expect(s['railgun.wakeSlow']).toBe(modOf('p:railgun/sonic-wake', 'railgun.wakeSlow', 'add', 2));
    const col = column(f, 5);
    const shot = firstShot(collect(f, 60));
    const slows = shot.filter((e) => e.type === 'slow');
    expect(slows.length).toBe(col.length);                  // every enemy the slug hits is slowed
    for (const sl of slows) expect(near(sl.amount, s['railgun.wakeSlow'] / 100)).toBe(true);
    expect(new Set(slows.map((e) => e.enemy))).toEqual(new Set(col.map((e) => e.id)));
    expect(f.enemy(col[0].id)!.status & 2).toBe(2);          // ST_SLOWED
  });

  test('Lead Solution: the shot is aimed along the line through the most enemies, not at the first enemy; range by rank', () => {
    const scene = (f: FightTest) => {
      const lone = foe(f, TX, 11.8);                         // nearest the tower: 'first' picks it
      const dir = [0.6, -1];                                 // a line of three from the tower, up and to the right
      const group = [2.5, 2.9, 3.3].map((s) => foe(f, TX + dir[0] * s, TY + dir[1] * s));
      return { lone, group };
    };
    const alone = form(HYPER);
    const a = scene(alone.f);
    collect(alone.f, 30);
    expect(alone.t.target).toBe(a.lone.id);

    const { f, t } = form(HYPER, times(3, 'p:railgun/lead-solution'));
    expect(t.sheet.has['railgun.lineAim']).toBe(true);
    expect(near(t.sheet.stats.range, alone.t.sheet.stats.range * (1 + (25 + modOf('p:railgun/lead-solution', 'range', 'pct')) / 100) / 1.25)).toBe(true);
    const b = scene(f);
    const evs = collect(f, 60);
    expect(b.group.map((e) => e.id)).toContain(t.target);
    for (const e of b.group) expect(anyHits(evs, e.id).length).toBeGreaterThan(0);
    expect(anyHits(evs, b.lone.id).length).toBe(0);
  });
});

/* ---------------------------------------------------------------- p:railgun: Mass Driver and its upgrades */

describe('p:railgun: Mass Driver', () => {
  test('alone: ignores all armour and gains railgun.momentum per enemy it pierces', () => {
    const { f, t } = form(MASS);
    const s = t.sheet.stats;
    expect(s.armourPen).toBe(1);
    expect(s['railgun.momentum']).toBe(modOf(MASS, 'railgun.momentum'));
    const col = column(f, 4, { armor: 60 });
    const shot = firstShot(collect(f, 60));
    for (let k = 0; k < 3; k++) {
      const h = anyHits(shot, col[k].id)[0];
      expect(near(h.amount, crit(h, s.damage * Math.pow(1 + s['railgun.momentum'] / 100, k), s))).toBe(true);
    }
  });

  test('Tungsten Core: more damage gained per enemy pierced', () => {
    const { f, t } = form(MASS, times(3, 'p:railgun/tungsten-core'));
    const s = t.sheet.stats;
    expect(s['railgun.momentum']).toBe(modOf(MASS, 'railgun.momentum') + modOf('p:railgun/tungsten-core', 'railgun.momentum'));
    const col = column(f, 3);
    const shot = firstShot(collect(f, 60));
    const h = anyHits(shot, col[2].id)[0];
    expect(near(h.amount, crit(h, s.damage * Math.pow(1 + s['railgun.momentum'] / 100, 2), s))).toBe(true);
  });

  test('Momentum: every enemy a shot pierces is pushed back railgun.knockback range units', () => {
    const { f, t } = form(MASS, times(2, 'p:railgun/momentum-transfer'));
    expect(t.sheet.stats['railgun.knockback']).toBe(modOf('p:railgun/momentum-transfer', 'railgun.knockback', 'add', 2));
    const col = column(f, 3);
    const d0 = col.map((e) => e.d);
    const shot = firstShot(collect(f, 60));
    const pushes = shot.filter((e) => e.type === 'push');
    expect(pushes.length).toBe(3);
    for (const p of pushes) expect(near(p.amount, units(t.sheet.stats['railgun.knockback']))).toBe(true);
    expect(col[0].d).toBeLessThan(d0[0]);
  });

  test('Impact Stun: only the first enemy of each shot is stunned, for railgun.stagger', () => {
    const { f, t } = form(MASS, ['p:railgun/shock-stop']);
    expect(t.sheet.stats['railgun.stagger']).toBe(modOf('p:railgun/shock-stop', 'railgun.stagger', 'add', 1));
    const col = column(f, 3);
    const shot = firstShot(collect(f, 60));
    const stuns = shot.filter((e) => e.type === 'stun');
    expect(stuns.length).toBe(1);
    expect(stuns[0].enemy).toBe(col[0].id);
    expect(near(stuns[0].amount, t.sheet.stats['railgun.stagger'])).toBe(true);
  });
});

/* ---------------------------------------------------------------- p:railgun: Multi-Rail and its upgrades */

describe('p:railgun: Multi-Rail', () => {
  /** The side rails start railgun.railGap beside the tower (right: sign +1, left: -1, for a shot straight up the
   *  column) and cross the main rail at the target: the x of a side rail at height y, for a crossing at (TX, cy). */
  const railX = (t: TowerView, sign: number, cy: number, y: number) =>
    TX + sign * units(t.sheet.stats['railgun.railGap']) * (1 - (TY - y) / (TY - cy));
  /** The target where the rails cross, close to the tower so the rails part fast behind it. */
  const CY = 12.3;
  /** Heights up the board where a side rail is clear of the main rail (more than 0.28 tiles beside it). */
  const BEYOND = [11.1, 10.8, 10.5, 10.2, 9.9];

  for (const lattice of [false, true]) {
    test(`railgun.lines rails cross at the target; behind it each side rail hits its own enemies${lattice ? '; Lattice: +railgun.latticeBonus from each rail where they cross' : ''}`, () => {
      const { f, t } = form(MULTI, lattice ? times(2, 'p:railgun/lattice-lines') : []);
      const s = t.sheet.stats;
      const lines = s['railgun.lines'];
      expect(lines).toBe(1 + modOf(MULTI, 'railgun.lines'));
      const share = (s['railgun.volley'] - 1) / (lines - 1);
      expect(near(share, s['railgun.sideDamage'] / 100)).toBe(true);   // the two rows of the sheet agree
      const bonus = 1 + (lattice ? modOf('p:railgun/lattice-lines', 'railgun.latticeBonus', 'add', 2) : 0) / 100;
      expect(s['railgun.latticeBonus'] ?? 0).toBe(lattice ? modOf('p:railgun/lattice-lines', 'railgun.latticeBonus', 'add', 2) : 0);
      const T = foe(f, TX, CY);
      const sides = [1, -1].map((sg) => foe(f, railX(t, sg, CY, 10.5), 10.5));
      const shot = firstShot(collect(f, 60));
      expect(anyHits(shot, T.id).length).toBe(lines);         // every rail goes through the target
      for (const h of plain(shot, T.id)) expect(near(h.amount, s.damage * bonus) || near(h.amount, s.damage * share * bonus)).toBe(true);
      for (const e of sides.slice(0, lines - 1)) {
        const h = anyHits(shot, e.id);
        expect(h.length).toBe(1);
        if (h[0].type === 'hit') expect(near(h[0].amount, s.damage * share * (1 - s['railgun.falloff'] / 100))).toBe(true);
      }
    });
  }

  test('each side rail\'s fire event starts beside the tower and ends at the rail\'s real end, through the target', () => {
    const { f, t } = form(MULTI);
    const T = foe(f, TX, 11);
    const shot = firstShot(collect(f, 60));
    const side = shot.filter((e) => e.type === 'fire' && e.name === 'railgun.side');
    expect(side.length).toBe(t.sheet.stats['railgun.lines'] - 1);
    const R = units(t.sheet.stats.range);
    for (const e of side) {
      expect(e.r).toBe(1);
      expect(near(Math.hypot(e.x - TX, e.y - TY), units(t.sheet.stats['railgun.railGap']), 1e-3)).toBe(true);
      expect(near(Math.hypot(e.x1 - e.x, e.y1 - e.y), R, 1e-3)).toBe(true);
      const ux = (e.x1 - e.x) / R, uy = (e.y1 - e.y) / R;
      const along = (T.x - e.x) * ux + (T.y - e.y) * uy, across = Math.abs((T.x - e.x) * uy - (T.y - e.y) * ux);
      expect(along > 0 && along < R).toBe(true);
      expect(across).toBeLessThan(1e-3);
    }
  });

  test('on the sheet: direct DPS counts every rail; Rail Sync keeps the total in step with the side rails', () => {
    const before = build('railgun', { level: 40 }).t.sheet;
    const after = form(MULTI).t.sheet;
    // the form's own rate and damage per rail (COMBAT 2.3: 0.8 a second of 530 a rail), every rail on the target
    const shape = modOf(MULTI, 'rate', 'mul') * modOf(MULTI, 'damage', 'mul');
    expect(near(after.stats.dps, before.stats.dps * shape * after.stats['railgun.volley'], 1e-3)).toBe(true);
    const m = after.mechanics.find((x) => x.def.id === 'railgun.multiRail')!;
    const ids = m.lines.map((l) => l.id);
    for (const id of ['railgun.lines', 'railgun.volley', 'railgun.sideDamage']) expect(ids).toContain(id);
    expect(m.text).not.toMatch(/\{/);
    const sync = form(MULTI, times(3, 'p:railgun/rail-sync')).t.sheet.stats;
    expect(sync['railgun.sideDamage']).toBe(baseOf('railgun.sideDamage') + modOf('p:railgun/rail-sync', 'railgun.sideDamage'));
    expect(near(sync['railgun.volley'], 1 + (sync['railgun.lines'] - 1) * sync['railgun.sideDamage'] / 100)).toBe(true);
  });

  test('Wide Gauge: side rails hit railgun.sidePierce more enemies than the main rail', () => {
    const { f, t } = form(MULTI, times(2, 'p:railgun/wide-gauge'));
    const s = t.sheet.stats;
    const extra = s['railgun.sidePierce'];
    expect(extra).toBe(modOf('p:railgun/wide-gauge', 'railgun.sidePierce', 'add', 2));
    foe(f, TX, CY);
    const row = BEYOND.map((y) => foe(f, railX(t, 1, CY, y), y));   // on the right side rail, behind the target
    const evs = firstShot(collect(f, 60));
    const hitRow = row.filter((e) => anyHits(evs, e.id).length > 0).length;
    expect(hitRow).toBe(Math.min(row.length, s['railgun.pierce'] + extra - 1));   // the target is the rail's first
    expect(hitRow).toBeGreaterThan(s['railgun.pierce'] - 1);                     // more than a main rail would
  });
});

/* ---------------------------------------------------------------- s:railgun on other primaries */

describe('s:railgun: the gateway on other primaries', () => {
  for (const w of ['gunner', 'beam', 'missile'] as WeaponId[]) {
    test(`${w}: attacks pierce railgun.passes more enemies losing railgun.passLoss, and ignore railgun.armorIgnore`, () => {
      const { f, t } = build(w, { secondary: 'railgun' });
      const s = t.sheet.stats;
      const n = s['railgun.passes'];
      expect(n).toBeGreaterThanOrEqual(1);                   // 1 from the gateway (+1 from some pairings' gateways)
      const col = column(f, n + 2, { armor: 10, gap: 0.3 });
      const evs = collect(f, 60 * 2);
      const armour = 10 * (1 - Math.min(1, s['railgun.armorIgnore'] / 100 + (s.armourPen ?? 0)));
      // a beam meets armour once per quarter second on that quarter second's damage (ENEMIES_BUILD.md, settled
      // numbers): its tick of 1 / rate s loses armour x (ticks a second / 4) of a tick's worth; a shot loses it whole
      const per = w === 'beam' ? Math.max(1, s.rate / 4) : 1;
      const top = (k: number) => Math.max(...plain(evs, col[k].id).filter((h) => h.cause === 'attack').map((h) => h.amount));
      const raw = top(0) + armour / per;                     // the attack's damage before armour
      for (let k = 1; k <= n; k++) {
        const v = raw * Math.pow(1 - s['railgun.passLoss'] / 100, k);
        expect(near(top(k), Math.max(v - armour / per, v * 0.25), 1e-4)).toBe(true);
      }
      expect(anyHits(evs, col[n + 1].id).length).toBe(0);
    });
  }
});

/* ---------------------------------------------------------------- railgun+arc: Charged Slugs */

describe('railgun+arc: Charged Slugs', () => {
  const spineHits = (evs: FightEvent[], id?: number) => plain(evs, id).filter((e) => e.cause === 'chain' && e.name === 'railgun+arc.spine');

  test('the gateway: every enemy of a shot of two or more takes arc.jumpShare of the shot again; it jumps on arc.jumps times, never back into the line', () => {
    const { f, t } = build('railgun', { secondary: 'arc' });
    const s = t.sheet.stats;
    expect(s['arc.jumpShare']).toBe(25);
    const col = column(f, 3);
    const off = [foe(f, TX + 0.9, 10.2), foe(f, TX + 1.6, 10.0), foe(f, TX + 2.3, 9.8)];   // beside the last, a jump apart
    const shot = firstShot(collect(f, 60));
    const amount = s.damage * s['arc.jumpShare'] / 100;
    for (const e of col) {
      const h = spineHits(shot, e.id);
      expect(h.length).toBe(1);                              // its stroke only: no jump comes back to it
      for (const x of h) expect(near(x.amount, amount)).toBe(true);
    }
    const jumps = Math.min(off.length, s['arc.jumps']);
    for (let k = 0; k < off.length; k++) expect(spineHits(shot, off[k].id).length).toBe(k < jumps ? 1 : 0);
    expect(shot.filter((e) => e.type === 'chain' && e.name === 'railgun+arc.spine').length).toBe(3 + jumps);
  });

  test('no lightning from a shot that hit one enemy', () => {
    const { f } = build('railgun', { secondary: 'arc' });
    column(f, 1);
    expect(spineHits(collect(f, 60)).length).toBe(0);
  });

  test('the lane: charge per pierced enemy +arc.chargePerHit', () => {
    const gate = build('railgun', { secondary: 'arc' }).t.sheet.stats;
    const s = build('railgun', { level: 13, secondary: 'arc', nodes: times(5, 'x:railgun+arc/lane') }).t.sheet.stats;
    expect(near(s['arc.chargePerHit'], gate['arc.chargePerHit'] * (1 + modOf('x:railgun+arc/lane', 'arc.chargePerHit', 'pct') / 100))).toBe(true);
  });

  test('Return Stroke: each linked enemy takes the lightning railgun+arc.strokes times; one pierce fewer; its bar adds arc.jumpShare', () => {
    const { f, t } = synergy('arc', 'return-stroke');
    const s = t.sheet.stats;
    expect(s['railgun+arc.strokes']).toBe(2);
    expect(s['railgun.pierce']).toBe(baseOf('railgun.pierce') - 1);
    const col = column(f, 2);
    const evs = collect(f, 60 * 3);
    expect(spineHits(evs, col[1].id).length).toBe(fires(evs).length * 2);  // the last: two strokes
    const barred = synergy('arc', 'return-stroke', times(5, 'x:railgun+arc/strong-current')).t.sheet.stats;
    expect(barred['arc.jumpShare']).toBe(s['arc.jumpShare'] + modOf('x:railgun+arc/strong-current', 'arc.jumpShare'));
  });

  test('Ground Fault: an explosion at the last enemy, railgun+arc.groundBurst x linked enemies, within arc.jumpRange; its bar adds to it', () => {
    const { f, t } = synergy('arc', 'ground-fault', times(5, 'x:railgun+arc/ground-power'));
    const s = t.sheet.stats;
    expect(s['railgun+arc.groundBurst']).toBe(modOf('x:railgun+arc/ground-fault', 'railgun+arc.groundBurst') + modOf('x:railgun+arc/ground-power', 'railgun+arc.groundBurst'));
    const col = column(f, 3);
    const shot = firstShot(collect(f, 60));
    const ex = shot.filter((e) => e.type === 'explosion' && e.name === 'railgun+arc.groundFault');
    expect(ex.length).toBe(1);
    expect(near(ex[0].amount, s.damage * s['railgun+arc.groundBurst'] / 100 * 3)).toBe(true);
    expect(near(ex[0].r, units(s['arc.jumpRange']))).toBe(true);
    expect(near(ex[0].x, col[2].x) && near(ex[0].y, col[2].y)).toBe(true);
  });
});

/* ---------------------------------------------------------------- railgun+missile: Homing Slugs */

describe('railgun+missile: Homing Slugs', () => {
  /** A target in the column, A beside it within reach, C straight on beyond A, D up the column (further than A). */
  const scatter = (f: FightTest) => {
    const T = foe(f, TX, 11);
    const A = foe(f, 2.6, 10.6);
    const dx = 1.1, dy = -0.4, L = Math.hypot(dx, dy);
    const C = foe(f, 2.6 + dx / L, 10.6 + dy / L);
    const D = foe(f, TX, 9.6);
    return { T, A, C, D };
  };

  test('the gateway: the slug turns once toward the nearest enemy it has not hit within missile.seekReach, then flies straight', () => {
    const { f, t } = build('railgun', { secondary: 'missile' });
    const s = t.sheet.stats;
    expect(s['missile.redirects']).toBe(1);
    const { T, A, C, D } = scatter(f);
    const evs = collect(f, 30);
    expect(t.target).toBe(T.id);
    const loss = 1 - s['railgun.falloff'] / 100;
    const want: [number, number][] = [[T.id, s.damage], [A.id, s.damage * loss], [C.id, s.damage * loss * loss]];
    for (const [id, v] of want) {
      const h = anyHits(evs, id);
      expect(h.length).toBeGreaterThan(0);
      expect(near(h[0].amount, crit(h[0], v, s))).toBe(true);
    }
    expect(anyHits(evs, D.id).length).toBe(0);
  });

  test('the lane: more turns (missile.redirects)', () => {
    const s = build('railgun', { level: 13, secondary: 'missile', nodes: times(5, 'x:railgun+missile/lane') }).t.sheet.stats;
    expect(s['missile.redirects']).toBe(baseOf('missile.redirects') + modOf('x:railgun+missile/lane', 'missile.redirects'));
  });

  /** Nine enemies, each nearest the one before (the first in the column): the path a seeking slug follows. */
  const ZIG: [number, number][] = [[TX, 11], [2.2, 10.9], [2.4, 10.2], [1.7, 9.9], [1.2, 9.4], [1.9, 9.0], [2.5, 8.6], [1.9, 8.1], [1.3, 7.7]];

  test('Hunting Slug: the slug hits railgun.pierce enemies, turning after every one; its bar adds enemies', () => {
    const { f, t } = synergy('missile', 'hunting-slug');
    const s = t.sheet.stats;
    expect(s['missile.redirects']).toBeGreaterThanOrEqual(s['railgun.pierce'] - 1);   // a turn after every enemy
    const zig = ZIG.map(([x, y]) => foe(f, x, y));
    const shot = firstShot(collect(f, 30));
    const order = shot.filter((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'attack').map((e) => e.enemy);
    const n = Math.min(zig.length, s['railgun.pierce']);
    expect(n).toBeGreaterThan(3);
    expect(order).toEqual(zig.slice(0, n).map((e) => e.id));
    const barred = synergy('missile', 'hunting-slug', times(5, 'x:railgun+missile/longer-hunt')).t.sheet.stats;
    expect(barred['railgun.pierce']).toBe(s['railgun.pierce'] + modOf('x:railgun+missile/longer-hunt', 'railgun.pierce'));
  });

  test('Return Run: at the end the slug flies its path back and hits everything on it again; its bar raises the damage back', () => {
    const run = (bars: number) => {
      const { f, t } = synergy('missile', 'return-run', times(bars, 'x:railgun+missile/heavy-return'));
      const { T, A, C } = scatter(f);
      const evs = collect(f, 20);
      for (const e of [T, A, C]) {
        expect(anyHits(evs, e.id).some((h) => h.cause === 'attack')).toBe(true);
        expect(anyHits(evs, e.id).some((h) => h.cause === 'repeat')).toBe(true);
      }
      return { s: t.sheet.stats, back: Math.max(...plain(evs).filter((h) => h.cause === 'repeat').map((h) => h.amount)) };
    };
    const a = run(0), b = run(5);
    expect(a.s['railgun+missile.returnDamage']).toBe(baseOf('railgun+missile.returnDamage'));
    expect(b.s['railgun+missile.returnDamage']).toBe(a.s['railgun+missile.returnDamage'] + modOf('x:railgun+missile/heavy-return', 'railgun+missile.returnDamage'));
    // a step of a bar also raises the tower's damage (data/pairstep.ts): the sheets' damage carries it
    expect(near(b.back, a.back * b.s['railgun+missile.returnDamage'] / a.s['railgun+missile.returnDamage'] * b.s.damage / a.s.damage, 1e-4)).toBe(true);
  });
});

/* ---------------------------------------------------------------- railgun+gunner: Rapid Slugs */

describe('railgun+gunner: Rapid Slugs', () => {
  const GATE = PAIRS['railgun+gunner']!.gateway.mods!;
  const gate = (stat: string) => GATE.find((m) => m.stat === stat)!.value;
  const repeats = (evs: FightEvent[]) => evs.filter((e) => e.type === 'fire' && e.cause === 'repeat');
  /** A slug's amount is base x (1 + windUp x spin) for some spin in [0, 1], plain or crit. */
  const grown = (s: Record<string, number>, amount: number, base: number) => {
    const w = s['gunner.windUp'] / 100;
    const ok = (b: number) => amount >= b * (1 - 1e-6) && amount <= b * (1 + w) * (1 + 1e-6);
    return ok(base) || ok(base * s.critMult);
  };

  test('the gateway: salvos of railgun+gunner.burst slugs down one line at the gun\'s own rate, never a faster stream; the lane raises the growth', () => {
    const { f, t } = build('railgun', { secondary: 'gunner' });
    const s = t.sheet.stats;
    expect(t.sheet.has['railgun+gunner.burst']).toBe(true);
    expect(t.sheet.has['gunner.windUp']).toBeUndefined();               // the Gunner's wind-up would raise the fire rate
    expect(s['railgun+gunner.burst']).toBe(baseOf('railgun+gunner.burst') + gate('railgun+gunner.burst'));
    expect(s['railgun+gunner.burst']).toBe(2);
    expect(near(s['railgun+gunner.slugDamage'], baseOf('railgun+gunner.slugDamage') * gate('railgun+gunner.slugDamage'))).toBe(true);
    expect(s.rate).toBe(build('railgun').t.sheet.stats.rate);
    const [e] = column(f, 1);
    const T = 10;
    const evs = collect(f, 60 * T);
    const att = fires(evs), rep = repeats(evs);
    expect(Math.abs(att.length - s.rate * T)).toBeLessThanOrEqual(1.5);
    expect(rep.length).toBeGreaterThanOrEqual((s['railgun+gunner.burst'] - 1) * (att.length - 1));
    expect(rep.length).toBeLessThanOrEqual((s['railgun+gunner.burst'] - 1) * att.length);
    // every slug of a salvo goes down the same line, through the target, a moment after the first
    expect(anyHits(evs, e.id).length).toBe(att.length + rep.length);
    expect(rep[0].time - att[0].time).toBeCloseTo(0.12, 1);
    const lane = build('railgun', { level: 13, secondary: 'gunner', nodes: times(5, 'x:railgun+gunner/lane') }).t.sheet.stats;
    expect(lane['gunner.windUp']).toBe(baseOf('gunner.windUp') + modOf('x:railgun+gunner/lane', 'gunner.windUp'));
    expect(lane.rate).toBe(s.rate);
  });

  test('the gateway: every slug carries railgun+gunner.slugDamage of the damage, growing with the wind-up to +gunner.windUp, not the rate', () => {
    const { f, t } = build('railgun', { secondary: 'gunner' });
    const s = t.sheet.stats;
    const [e] = column(f, 1);
    const hits = anyHits(collect(f, 60 * 10), e.id);
    const base = s.damage * s['railgun+gunner.slugDamage'] / 100;
    expect(hits.length).toBeGreaterThan(6);
    for (const h of hits) expect(grown(s, h.amount, base)).toBe(true);
    const p = hits.filter((h) => h.type === 'hit');
    // the last slugs are at full wind-up (after gunner.windTime of firing)
    expect(p[p.length - 1].amount).toBeCloseTo(base * (1 + s['gunner.windUp'] / 100), 4);
    expect(p[0].amount).toBeLessThan(p[p.length - 1].amount);
  });

  test('Rail Gatling: slugs grow to +gunner.windUp at full wind-up, at the same attack rate; one pierce fewer; its bar shortens gunner.windTime', () => {
    const { f, t } = synergy('gunner', 'rail-gatling', times(5, 'x:railgun+gunner/quick-wind-up'));
    const s = t.sheet.stats;
    expect(s['gunner.windUp']).toBe(baseOf('gunner.windUp') + modOf('x:railgun+gunner/rail-gatling', 'gunner.windUp'));
    expect(near(s['gunner.windTime'], baseOf('gunner.windTime') + modOf('x:railgun+gunner/quick-wind-up', 'gunner.windTime'))).toBe(true);
    expect(s['railgun.pierce']).toBe(baseOf('railgun.pierce') - 1);
    expect(s.rate).toBe(build('railgun', { level: 20, secondary: 'gunner' }).t.sheet.stats.rate);
    const [e] = column(f, 1);
    const T = 8;
    const evs = collect(f, 60 * T);
    expect(Math.abs(fires(evs).length - s.rate * T)).toBeLessThanOrEqual(1.5);
    const p = plain(evs, e.id);
    expect(p[p.length - 1].amount).toBeCloseTo(s.damage * s['railgun+gunner.slugDamage'] / 100 * (1 + s['gunner.windUp'] / 100), 4);
  });

  test('Stitch Line: salvos of railgun+gunner.burst slugs across a band railgun+gunner.stitchBand wide at the gun\'s rate (worth kept); a lone enemy takes one slug a salvo', () => {
    const { f, t } = synergy('gunner', 'stitch-line');
    const s = t.sheet.stats;
    const g = build('railgun', { level: 20, secondary: 'gunner' }).t.sheet.stats;
    expect(t.sheet.has['railgun+gunner.burst'] && t.sheet.has['railgun+gunner.stitch']).toBe(true);
    expect(s['railgun.pierce']).toBe(baseOf('railgun.pierce') + modOf('x:railgun+gunner/stitch-line', 'railgun.pierce'));
    expect(s['railgun+gunner.burst']).toBe(g['railgun+gunner.burst'] + modOf('x:railgun+gunner/stitch-line', 'railgun+gunner.burst'));
    expect(s.rate).toBe(g.rate);
    // worth: it was fire rate x3 with slugs of x0.3 in bursts of 3; now 3 slugs of 30% at the gun's rate
    expect(near(s['railgun+gunner.burst'] * s['railgun+gunner.slugDamage'] / 100, 3 * 0.3)).toBe(true);
    const half = units(s['railgun+gunner.stitchBand']) / 2;
    const [e] = column(f, 1, { y0: 11 });
    const right = foe(f, TX + half, 11), left = foe(f, TX - half, 11);
    const evs = collect(f, 60 * 6);
    const n = fires(evs).length;                                         // salvos
    expect(repeats(evs).length).toBeGreaterThanOrEqual((s['railgun+gunner.burst'] - 1) * (n - 1));
    expect(Math.abs(anyHits(evs, e.id).length - n)).toBeLessThanOrEqual(1);
    expect(anyHits(evs, right.id).length + anyHits(evs, left.id).length).toBeGreaterThan(n);
    const barred = synergy('gunner', 'stitch-line', times(5, 'x:railgun+gunner/deep-stitch')).t.sheet.stats;
    expect(barred['railgun.pierce']).toBe(s['railgun.pierce'] + modOf('x:railgun+gunner/deep-stitch', 'railgun.pierce'));
  });
});

/* ---------------------------------------------------------------- railgun+cannon: Explosive Slugs */

describe('railgun+cannon: Explosive Slugs', () => {
  const blasts = (evs: FightEvent[], name: string) => evs.filter((e) => e.type === 'explosion' && e.name === name);

  test('the gateway: every enemy the shot pierces explodes, cannon.payload of the shot within cannon.radius, not hitting itself', () => {
    const { f, t } = build('railgun', { secondary: 'cannon' });
    const s = t.sheet.stats;
    expect(s['cannon.payload']).toBe(20);
    expect(s['cannon.radius']).toBe(2);
    const col = column(f, 3, { y0: 11.4, gap: 0.75 });
    const beside = foe(f, TX + 0.35, 10.65);
    const shot = firstShot(collect(f, 60));
    const ex = blasts(shot, 'railgun+cannon.detonate');
    expect(ex.length).toBe(3);
    for (const e of ex) { expect(near(e.amount, s.damage * 0.2)).toBe(true); expect(near(e.r, units(2))).toBe(true); }
    expect(plain(shot, beside.id).some((h) => h.cause === 'explosion' && near(h.amount, s.damage * 0.2))).toBe(true);
    expect(plain(shot, col[0].id).filter((h) => h.cause === 'explosion').length).toBe(0);
  });

  test('the lane: explosion damage +cannon.payload', () => {
    const { f, t } = build('railgun', { level: 13, secondary: 'cannon', nodes: times(5, 'x:railgun+cannon/lane') });
    const s = t.sheet.stats;
    expect(s['cannon.payload']).toBe(20 + modOf('x:railgun+cannon/lane', 'cannon.payload'));
    column(f, 2, { gap: 0.75 });
    for (const e of blasts(firstShot(collect(f, 60)), 'railgun+cannon.detonate')) expect(near(e.amount, s.damage * s['cannon.payload'] / 100)).toBe(true);
  });

  test('Rolling Charge: each explosion along the line railgun+cannon.growth bigger and stronger; its bar adds to it', () => {
    const { f, t } = synergy('cannon', 'rolling-charge', times(5, 'x:railgun+cannon/growing-blasts'));
    const s = t.sheet.stats;
    expect(s['railgun+cannon.growth']).toBe(modOf('x:railgun+cannon/rolling-charge', 'railgun+cannon.growth') + modOf('x:railgun+cannon/growing-blasts', 'railgun+cannon.growth'));
    column(f, 3, { gap: 0.6 });
    const ex = blasts(firstShot(collect(f, 60)), 'railgun+cannon.detonate');
    expect(ex.length).toBe(3);
    const g = 1 + s['railgun+cannon.growth'] / 100;
    ex.forEach((e, k) => {
      expect(near(e.amount, s.damage * s['cannon.payload'] / 100 * Math.pow(g, k))).toBe(true);
      expect(near(e.r, units(s['cannon.radius']) * Math.pow(g, k))).toBe(true);
    });
  });

  test('Terminal Charge: no row of explosions; one in the last enemy for railgun+cannon.terminal of its damage; its bar adds to it', () => {
    const { f, t } = synergy('cannon', 'terminal-charge', times(5, 'x:railgun+cannon/bigger-charge'));
    const s = t.sheet.stats;
    expect(t.sheet.has['railgun+cannon.detonate']).toBeFalsy();
    expect(s['railgun+cannon.terminal']).toBe(modOf('x:railgun+cannon/terminal-charge', 'railgun+cannon.terminal') + modOf('x:railgun+cannon/bigger-charge', 'railgun+cannon.terminal'));
    const col = column(f, 3, { gap: 0.6 });
    const shot = firstShot(collect(f, 60));
    const ex = blasts(shot, 'railgun+cannon.terminal');
    expect(blasts(shot, 'railgun+cannon.detonate').length).toBe(0);
    expect(ex.length).toBe(1);
    const carried = s.damage * Math.pow(1 - s['railgun.falloff'] / 100, 2);
    expect(near(ex[0].amount, carried * s['railgun+cannon.terminal'] / 100)).toBe(true);
    expect(near(ex[0].x, col[2].x) && near(ex[0].y, col[2].y)).toBe(true);
    expect(plain(shot, col[2].id).some((h) => h.cause === 'explosion')).toBe(true);   // the charge is inside it
  });
});

/* ---------------------------------------------------------------- railgun+beam: Lock-on Slugs */

describe('railgun+beam: Lock-on Slugs', () => {
  test('the gateway: each pierce adds Lock; at beam.lockTime the enemy takes +lockDamage x lockPower from this tower; Lock fades', () => {
    const { f, t } = build('railgun', { secondary: 'beam' });
    const s = t.sheet.stats;
    const [a] = column(f, 1);
    const pierces = Math.ceil(s['beam.lockTime'] / s['railgun+beam.lockPerPierce']);
    // one slug every 1 / rate s: enough time for the Lock to fill and a few slugs after it
    const ticks = Math.ceil(60 * (pierces + 2) / s.rate);
    const evs = collect(f, ticks);
    const hs = anyHits(evs, a.id).filter((h) => h.cause === 'attack');
    const bonus = 1 + s['railgun+beam.lockDamage'] / 100 * s['beam.lockPower'] / 100;
    hs.forEach((h, k) => expect(near(h.amount, crit(h, k < pierces ? s.damage : s.damage * bonus, s))).toBe(true));
    expect(hs.length).toBeGreaterThan(pierces);
    expect(f.enemy(a.id)!.lock).toBe(1);
    // the Lock fades railgun+beam.lockFade after the last pierce: an enemy further along the lane, off a's line,
    // becomes the target
    const b = f.spawn('mite', { d: 15.5, hp: 1e9, speed: 0, armor: 0 });
    collect(f, 2, evs);
    expect(t.target).toBe(b.id);
    const now = (ticks + 2) / 60;
    const last = Math.max(...anyHits(evs, a.id).filter((h) => h.cause === 'attack').map((h) => h.time));
    const fade = last + s['railgun+beam.lockFade'];
    collect(f, Math.max(0, Math.floor(60 * (fade - 0.2 - now))));
    expect(f.enemy(a.id)!.lock).toBe(1);
    collect(f, 30);
    expect(f.enemy(a.id)!.lock).toBe(0);
  });

  test('the lane: damage taken at full Lock +railgun+beam.lockDamage', () => {
    const s = build('railgun', { level: 13, secondary: 'beam', nodes: times(5, 'x:railgun+beam/lane') }).t.sheet.stats;
    expect(s['railgun+beam.lockDamage']).toBe(baseOf('railgun+beam.lockDamage') + modOf('x:railgun+beam/lane', 'railgun+beam.lockDamage'));
  });

  test('Held Line: the rails hold a beam for railgun+beam.holdTime: railgun+beam.holdDamage of the shot per second to all on it; its bar adds to it', () => {
    const { f, t } = synergy('beam', 'held-line', times(5, 'x:railgun+beam/hotter-line'));
    const s = t.sheet.stats;
    expect(s['railgun+beam.holdDamage']).toBe(modOf('x:railgun+beam/held-line', 'railgun+beam.holdDamage') + modOf('x:railgun+beam/hotter-line', 'railgun+beam.holdDamage'));
    column(f, 1);
    const beyond = foe(f, TX, 9.8);                          // on the line (also pierced by the shots: pierce 3)
    const evs = collect(f, 60);
    const zh = plain(evs, beyond.id).filter((h) => h.cause === 'zone' && h.name === 'railgun+beam.held');
    expect(zh.length).toBeGreaterThan(3);
    const tick = s.damage * s['railgun+beam.holdDamage'] / 100 * 0.1;      // per zone tick of 0.1 s
    const bonus = 1 + s['railgun+beam.lockDamage'] / 100 * s['beam.lockPower'] / 100;
    for (const h of zh) expect(near(h.amount, tick, 1e-4) || near(h.amount, tick * bonus, 1e-4)).toBe(true);
    expect(near(zh[0].amount, tick, 1e-4)).toBe(true);
  });

  test('Focal Point: every shot goes through the same lead enemy until it dies; its bar raises beam.lockPower', () => {
    const { f, t } = synergy('beam', 'focal-point', times(5, 'x:railgun+beam/strong-lock'));
    expect(t.sheet.stats['beam.lockPower']).toBe(baseOf('beam.lockPower') + modOf('x:railgun+beam/focal-point', 'beam.lockPower') + modOf('x:railgun+beam/strong-lock', 'beam.lockPower'));
    // three slugs to kill it (two if both crit), so it lives through the first
    const [lead] = column(f, 1, { y0: 10.6, hp: 2.5 * t.sheet.stats.damage });
    collect(f, 20);
    expect(t.target).toBe(lead.id);
    const ahead = foe(f, TX, 11.6);                          // further along: 'first' would switch to it
    collect(f, 30);
    expect(t.target).toBe(lead.id);
    collect(f, 60 * 6);
    expect(f.enemy(lead.id)).toBe(null);
    expect(t.target).toBe(ahead.id);
  });
});

/* ---------------------------------------------------------------- the rhythm (ENEMIES_BUILD.md "The six guns") */

describe('p:railgun: the rhythm band and the glow', () => {
  const W = WEAPONS.railgun;
  const band = W.band!;
  const formBand = (id: string) => W.primary.find((n) => n.id === id)!.band ?? band;
  const S = (t: TowerView, id: string): number => t.sheet.stats[id] ?? 0;

  test('level 1: one slug every two seconds of 1430, range 5.5 tiles, 40% of armour ignored, half damage to shields, a 0.5 s glow', () => {
    const { t } = build('railgun', { level: 1 });
    expect(S(t, 'rate')).toBeCloseTo(0.5, 9);
    expect(S(t, 'damage')).toBeCloseTo(1430, 9);
    expect(units(S(t, 'range'))).toBeCloseTo(5.5, 9);
    expect(S(t, 'armourPen')).toBeCloseTo(0.4, 9);
    expect(S(t, 'shieldMult')).toBeCloseTo(0.5, 9);
    expect(S(t, 'windUp')).toBeCloseTo(0.5, 9);
    expect(band).toEqual({ min: 0.5, max: 0.75 });
    // the sheet shows the three pipeline numbers (they differ from their defaults)
    for (const id of ['armourPen', 'shieldMult', 'windUp']) expect(t.sheet.lines.some((l) => l.id === id)).toBe(true);
  });

  test('the Speed lane full takes the plain Railgun to the top of its band, and no further', () => {
    const { t } = build('railgun', { level: 40, nodes: times(10, 'p:railgun/speed') });
    expect(S(t, 'rate')).toBeCloseTo(band.max, 9);
    expect(t.sheet.lines.find((l) => l.id === 'rate')!.text).not.toMatch(/fastest/);
  });

  test('each form fires in its band (COMBAT 2.3), from its level-1 rate to the top with Speed full', () => {
    const plain = build('railgun', { level: 40 }).t.sheet.stats;
    const want: [string, number, number, number][] = [
      // form, fire rate, damage per slug (level 1 equivalent), range in tiles
      [HYPER, 1, 530, 6.9], [MASS, 0.5, 3600, 5.5], [MULTI, 0.8, 530, 5.5],
    ];
    for (const [id, rate, damage, range] of want) {
      const b = formBand(id);
      const { t } = form(id);
      expect(S(t, 'rate')).toBeCloseTo(rate, 9);
      expect(b.min).toBeCloseTo(rate, 9);
      expect(Math.abs(S(t, 'damage') / plain.damage * W.base.damage - damage) / damage).toBeLessThan(0.01);
      expect(Math.abs(units(S(t, 'range')) - range)).toBeLessThan(0.05);
      const full = form(id, times(10, 'p:railgun/speed')).t;
      expect(S(full, 'rate')).toBeCloseTo(b.max, 9);
      expect(S(full, 'rate.max')).toBe(b.max);
    }
    expect(formBand(HYPER)).toEqual({ min: 1, max: 1.5 });
    expect(formBand(MASS)).toEqual(band);
    expect(formBand(MULTI)).toEqual({ min: 0.8, max: 1.2 });
    const mass = form(MASS).t;
    expect(S(mass, 'armourPen')).toBe(1);
    expect(S(mass, 'windUp')).toBeCloseTo(0.8, 9);
  });

  test('in the fight a live fire-rate boost cannot break the band: five times the rate fires at the top of the band, the rest is damage per slug', () => {
    const slug = RAILGUN.find((m) => m.id === 'railgun.pierce')!;
    const fast = { ...slug, hooks: { ...slug.hooks, modify(_ctx: unknown, lv: { rate: number }) { lv.rate *= 5; } } } as MechanicImpl<any>;
    const f = createTestFight({ seed: 7, mechanics: [fast, ...RAILGUN.filter((m) => m.id !== 'railgun.pierce')], waypoints: WAY, startGold: 1e6 });
    const p = f.place('railgun', 1, 13);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    const t = p.tower;
    const [e] = column(f, 1);
    const T = 12;
    const evs = collect(f, 60 * T);
    const n = fires(evs).length;
    expect(n / T).toBeLessThanOrEqual(band.max + 0.1);
    expect(n / T).toBeGreaterThanOrEqual(band.max - 0.1);
    const want = S(t, 'damage') * (S(t, 'rate') * 5) / band.max;
    for (const h of anyHits(evs, e.id)) expect(near(crit(h, want, t.sheet.stats), h.amount)).toBe(true);
  });

  /** Times of the tower's own attacks, after `idle` s with no enemy; the enemies come at that moment. */
  function rhythm(nodes: string[], idle: number, place: (f: FightTest) => void, seconds: number) {
    const { f, t } = build('railgun', { level: 40, nodes });
    collect(f, Math.round(60 * idle));
    place(f);
    const at = fires(collect(f, Math.round(60 * seconds))).map((e) => e.time);
    return { t, at, f };
  }

  for (const [name, nodes] of [['the plain Railgun', []], ['the Mass Driver', [MASS]]] as [string, string[]][]) {
    test(`${name}: after a pause the first slug is late by the glow (windUp); the next ones keep the rhythm`, () => {
      const idle = 1;
      const { t, at } = rhythm(nodes, idle, (f) => column(f, 1), 7);
      const wu = S(t, 'windUp');
      expect(wu).toBeGreaterThan(0);
      expect(at.length).toBeGreaterThanOrEqual(3);
      const late = at[0] - idle;
      expect(late).toBeGreaterThanOrEqual(wu - 1.5 / 60);
      expect(late).toBeLessThanOrEqual(wu + 2.5 / 60);
      for (let k = 1; k < at.length; k++) expect(Math.abs(at[k] - at[k - 1] - 1 / S(t, 'rate'))).toBeLessThan(1.5 / 60);
    });
  }

  test('a Railgun that keeps finding targets never glows again: a new target after a kill is shot on the rhythm', () => {
    const { t, at, f } = rhythm([], 1, () => undefined, 0);
    const hp = 1.5 * S(t, 'damage');
    const a = foe(f, TX, 11, { hp });                                     // dies to the second slug (or a crit)
    const b = foe(f, TX + 1.5, 10.5);                                     // in range, off a's line, behind a on the lane
    const evs = collect(f, 60 * 8);
    const times2 = fires(evs).map((e) => e.time);
    expect(f.enemy(a.id)).toBe(null);
    expect(anyHits(evs, b.id).length).toBeGreaterThan(0);
    expect(at.length).toBe(0);
    for (let k = 1; k < times2.length; k++) expect(Math.abs(times2[k] - times2[k - 1] - 1 / S(t, 'rate'))).toBeLessThan(1.5 / 60);
  });
});

/* ---------------------------------------------------------------- coverage and loop safety */

describe('registry', () => {
  test('every railgun.* and railgun+* mechanic is implemented and every Railgun stat is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics/railgun');
    const sources = readdirSync(dir).filter((n) => n.endsWith('.ts')).map((n) => readFileSync(join(dir, n), 'utf8'));
    const cov = coverage(RAILGUN, sources);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('railgun.') || m.id.startsWith('railgun+'));
    const declared = new Set([...WEAPONS.railgun.mechanics, ...WEAPONS.railgun.secondary.mechanics,
      ...Object.values(PAIRS).filter((p) => p?.primary === 'railgun').flatMap((p) => p!.mechanics)].map((m) => m.id));
    expect(new Set(mine.map((m) => m.id))).toEqual(declared);
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(RAILGUN.map((m) => m.id).filter((id) => !declared.has(id))).toEqual([]);
    expect(cov.unknown).toEqual([]);
    expect(cov.unreadStats.filter((id) => id.startsWith('railgun.') || id.startsWith('railgun+'))).toEqual([]);
  });

  test('a crowded lane with every rail at once stays within the loop guards', () => {
    const { f } = build('railgun', { level: 40, secondary: 'arc', nodes: [MULTI, ...times(3, 'p:railgun/lattice-lines'), ...times(3, 'p:railgun/wide-gauge'), 'x:railgun+arc/ground-fault'] });
    for (let k = 0; k < 60; k++) foe(f, TX + ((k % 5) - 2) * 0.2, 11.6 - Math.floor(k / 5) * 0.3);
    const t0 = performance.now();
    collect(f, 60 * 3);
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(f.stats.dealt).toBeGreaterThan(0);
  });
});

/* ---------------------------------------------------------------- railgun+plasma: Plasma Slugs */
// Plasma's lent fields are laid by this pairing (mechanics/railgun/plasma.ts) with lendField and paid by plasma.lend
// (the Plasma folder's, mechanics/plasma): the fights here register both.

describe('railgun+plasma: Plasma Slugs', () => {
  const pl = PLASMA_MECHS;
  const gate = PAIRS['railgun+plasma']!.gateway;
  const gateMod = (stat: string, op: Mod['op'] = 'add') => gate.mods!.find((m) => m.stat === stat && m.op === op)!.value;
  /** Field damage an enemy takes in one payment of a field of `share` % of the slug. */
  const tick = (s: Record<string, number>, share: number) => s.damage * share / 100 * FIELD_TICK;
  const zoneHits = (evs: FightEvent[], id: number, name: string) => plain(evs, id).filter((h) => h.cause === 'zone' && h.name === name);
  const plasmaZones = (f: FightTest, look: string) => f.fields.filter((z) => z.look === look);

  test('the gateway: slugs take shields at x1 (not x0.5); every enemy pierced stands in a lent field of plasma.lendShare of the slug a second, x plasma.lendShield to shields, for plasma.lendTime', () => {
    const { f, t } = build('railgun', { secondary: 'plasma', extra: pl });
    const s = t.sheet.stats;
    expect(t.sheet.has['railgun+plasma.sheath']).toBe(true);
    expect(t.sheet.has['plasma.lend']).toBe(true);
    expect(s.shieldMult).toBe(baseOf('shieldMult') + gateMod('shieldMult'));
    expect(s.shieldMult).toBe(1);
    expect(s['plasma.lendShare']).toBe(baseOf('plasma.lendShare') + gateMod('plasma.lendShare'));
    const col = column(f, 3, { gap: 0.75 });                 // further apart than a field's radius: a field each
    const bare = foe(f, TX - 0.35, 10.6);                    // beside the line, inside the first two fields
    const sh = f.spawn('mite', { d: 10.6 + 0.8, off: -0.35, hp: 1e9, speed: 0, armor: 0, shield: 1e7 });   // the other side
    const evs = collect(f, 30);
    const fields = plasmaZones(f, 'railgun+plasma.sheath');
    expect(fields.length).toBe(3);
    for (let k = 0; k < 3; k++) {
      expect(fields.some((z) => near(z.x, col[k].x) && near(z.y, col[k].y) && near(z.r, units(s['plasma.lendRadius'])))).toBe(true);
    }
    const born = fields[0].born;
    for (const z of fields) expect(near(z.until - born, s['plasma.lendTime'])).toBe(true);
    const hb = zoneHits(evs, bare.id, 'railgun+plasma.sheath');
    expect(hb.length).toBeGreaterThan(0);
    for (const h of hb) expect(near(h.amount, tick(s, s['plasma.lendShare']))).toBe(true);
    expect(hb.every((h) => h.source === 'secondary')).toBe(true);
    // one tower's fields do not add up: the bare enemy stands in two, and takes one payment a time
    expect(new Set(hb.map((h) => h.time)).size).toBe(hb.length);
    const hs = zoneHits(evs, sh.id, 'railgun+plasma.sheath');
    expect(hs.length).toBeGreaterThan(0);
    for (const h of hs) expect(near(h.amount, tick(s, s['plasma.lendShare']) * s['plasma.lendShield'])).toBe(true);
  });

  test('the gateway: a shield takes the slug at full damage, not half', () => {
    const { f, t } = build('railgun', { secondary: 'plasma', extra: pl });
    const s = t.sheet.stats;
    const e = f.spawn('mite', { d: 11.8, off: 0, hp: 1e9, speed: 0, armor: 0, shield: 1e7 });
    const hs = anyHits(collect(f, 30), e.id).filter((h) => h.cause === 'attack');
    expect(hs.length).toBe(1);
    expect(near(hs[0].amount, crit(hs[0], s.damage, s))).toBe(true);
  });

  test('the gateway: a packed column is not paved field by field: every enemy pierced stands within a field\'s radius of one', () => {
    const { f, t } = build('railgun', { secondary: 'plasma', extra: pl });
    const r = units(t.sheet.stats['plasma.lendRadius']);
    const col = column(f, 3, { gap: 0.3 });
    collect(f, 5);
    const fields = plasmaZones(f, 'railgun+plasma.sheath');
    expect(fields.length).toBeLessThan(col.length);
    for (const e of col) expect(fields.some((z) => Math.hypot(z.x - e.x, z.y - e.y) <= r + 1e-9)).toBe(true);
  });

  test('the lane: pierced fields +plasma.lendShare a step', () => {
    const s = build('railgun', { level: 13, secondary: 'plasma', extra: pl, nodes: times(5, 'x:railgun+plasma/lane') }).t.sheet.stats;
    expect(s['plasma.lendShare']).toBe(baseOf('plasma.lendShare') + gateMod('plasma.lendShare') + modOf('x:railgun+plasma/lane', 'plasma.lendShare'));
  });

  test('Plasma Wake: the slug\'s whole line holds a field of railgun+plasma.wake of the slug a second for railgun+plasma.wakeTime, x plasma.lendShield to shields; damage x0.7; its bar adds to it', () => {
    const { f, t } = synergy('plasma', 'plasma-wake', times(5, 'x:railgun+plasma/hot-wake'), pl);
    const s = t.sheet.stats;
    expect(s['railgun+plasma.wake']).toBe(modOf('x:railgun+plasma/plasma-wake', 'railgun+plasma.wake') + modOf('x:railgun+plasma/hot-wake', 'railgun+plasma.wake'));
    expect(modOf('x:railgun+plasma/plasma-wake', 'damage', 'mul')).toBe(0.7);
    const col = column(f, 1);
    const beyond = foe(f, TX, 9);                            // on the line, far beyond the target (the slug pierces it too)
    const evs = collect(f, 40);
    const wake = plasmaZones(f, 'railgun+plasma.wake');
    expect(wake.length).toBe(1);
    const z = wake[0];
    expect(z.line).toBe(true);
    expect(near(z.x, t.x) && near(z.y, t.y)).toBe(true);                         // from the tower ...
    const R = units(s.range);
    expect(near(Math.hypot(z.x1 - t.x, z.y1 - t.y), R, 1e-4)).toBe(true);      // ... to the end of range
    expect(near(z.until - z.born, s['railgun+plasma.wakeTime'])).toBe(true);
    const hb = zoneHits(evs, beyond.id, 'railgun+plasma.wake');
    expect(hb.length).toBeGreaterThan(0);
    for (const h of hb) expect(near(h.amount, tick(s, s['railgun+plasma.wake']))).toBe(true);
    // on the target the stronger of its two fields counts: the wake (40 and more) over the pierced field
    const ht = plain(evs, col[0].id).filter((h) => h.cause === 'zone');
    expect(ht.length).toBeGreaterThan(0);
    expect(ht.every((h) => h.name === 'railgun+plasma.wake')).toBe(true);
  });

  test('Disruptor Slug: shields take x2 from slugs and a shield a slug breaks stays down railgun+plasma.disrupt; one pierce fewer; its bar adds to it', () => {
    const { f, t } = synergy('plasma', 'disruptor-slug', times(5, 'x:railgun+plasma/deep-disruption'), pl);
    const s = t.sheet.stats;
    expect(s.shieldMult).toBe((baseOf('shieldMult') + gateMod('shieldMult')) * modOf('x:railgun+plasma/disruptor-slug', 'shieldMult', 'mul'));
    expect(s.shieldMult).toBe(2);
    expect(s['railgun.pierce']).toBe(baseOf('railgun.pierce') - 1);
    expect(near(s['railgun+plasma.disrupt'], modOf('x:railgun+plasma/disruptor-slug', 'railgun+plasma.disrupt') + modOf('x:railgun+plasma/deep-disruption', 'railgun+plasma.disrupt'))).toBe(true);
    const weak = f.spawn('mite', { d: 11.8, off: 0, hp: 1e9, speed: 0, armor: 0, shield: 100 });     // broken by the first slug
    const hard = f.spawn('mite', { d: 11.4, off: 0, hp: 1e9, speed: 0, armor: 0, shield: 1e9 });     // never broken
    const evs = collect(f, 2);
    const h = anyHits(evs, weak.id).filter((x) => x.cause === 'attack');
    expect(h.length).toBe(1);
    const w = f.enemy(weak.id)!;
    expect(w.shield).toBe(0);
    expect(w.disrupted ?? 0).toBeGreaterThan(s['railgun+plasma.disrupt'] - 0.1);
    expect(w.disrupted ?? 0).toBeLessThanOrEqual(s['railgun+plasma.disrupt']);
    expect(f.enemy(hard.id)!.disrupted ?? 0).toBe(0);
  });

  test('without Plasma as its second weapon the Railgun is the same gun: same sheet, same fight, whether Plasma\'s mechanics are registered or not', () => {
    for (const secondary of [undefined, 'cannon'] as (WeaponId | undefined)[]) {
      const a = build('railgun', { secondary, level: 20 });
      const b = build('railgun', { secondary, level: 20, extra: pl });
      expect(b.t.sheet.stats).toEqual(a.t.sheet.stats);
      expect(b.t.sheet.stats.shieldMult).toBe(baseOf('shieldMult'));
      expect(Object.keys(b.t.sheet.has).some((k) => k.startsWith('plasma') || k.startsWith('railgun+plasma'))).toBe(false);
      const run = (x: Setup) => { column(x.f, 3, { gap: 0.6, hp: 2e4 }); x.f.spawn('mite', { d: 11, off: 0.3, hp: 1e9, speed: 0, armor: 0, shield: 500 }); return collect(x.f, 60 * 4); };
      const ea = run(a), eb = run(b);
      expect(eb).toEqual(ea);
      expect(b.f.fields.length).toBe(0);
      expect(b.f.stateHash?.()).toBe(a.f.stateHash?.());
    }
  });
});
