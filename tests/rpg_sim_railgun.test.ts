// The Railgun's mechanics (src/rpg/sim/mechanics/railgun): the primary tree p:railgun, the Railgun mastery s:railgun
// on other primaries, and the five pairings railgun+arc, railgun+missile, railgun+gunner, railgun+cannon,
// railgun+beam. Every tower is built through the model (buy, pickSecondary); every expected number is read from its
// sheet.
//
// The board: a test lane that runs straight down column 1 and turns at row 12; the tower stands on tile (1, 13)
// below the turn, so the enemies of the column stand in one line with it (enemy at (x, y): lane distance y + 0.8,
// offset 1.5 - x). Targeting 'first' picks the enemy nearest the tower (furthest along the lane).
//
// Stand-ins: mechanics of other weapons that a pairing builds on (the Gunner's Hit Counter and Wind-Up, the
// Missile's Second Wind, the Cannon's Chain Reaction) are installed here as tiny local stand-ins with the same ids,
// so these tests do not depend on another folder's progress; the real ones replace them in the game.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, shotFlag, units, ST_SHREDDED, type EnemyKind, type FightEvent, type FightTest,
  type MechanicImpl, type TowerView,
} from '../src/rpg/sim';
import type { WeaponId } from '../src/rpg/contract';
import { MECHANICS as RAILGUN } from '../src/rpg/sim/mechanics/railgun';
import { exampleCount } from '../src/rpg/sim/mechanics/examples';
import { LIMITS } from '../src/rpg/sim/rules';

/* ---------------------------------------------------------------- helpers */

const WAY: [number, number][] = [[1, -1.3], [1, 12], [8, 12], [8, 14.3]];
const TX = 1.5, TY = 13.5;

interface Setup { f: FightTest; t: TowerView }
function build(weapon: WeaponId, o: { level?: number; secondary?: WeaponId; nodes?: string[]; extra?: MechanicImpl<any>[]; seed?: number } = {}): Setup {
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

/* builds that reach the hybrid keystones (at least 8 points in p:railgun, 4 in the secondary, 3 in the pairing tree):
 * 10 in p:railgun (4 in Velocity, 4 in Mass), 6 in the secondary, 4 in the pairing tree, at level 25 */
const P10 = [...times(3, 'p:railgun/coil-cycling'), 'p:railgun/long-rails', ...times(3, 'p:railgun/dense-slugs'), 'p:railgun/tungsten-core', ...times(2, 'p:railgun/split-capacitors')];
const S6: Record<Exclude<WeaponId, 'railgun'>, string[]> = {
  arc: [...times(3, 's:arc/static-build-up'), 's:arc/heavy-discharge'],
  missile: [...times(2, 's:missile/redirect'), ...times(2, 's:missile/guided-impact')],
  gunner: [...times(3, 's:gunner/quick-cycle'), 's:gunner/hit-counter'],
  cannon: [...times(3, 's:cannon/payload'), 's:cannon/wide-charges'],
  beam: [...times(2, 's:beam/quick-lock'), ...times(2, 's:beam/residual-lock')],
};
const X4: Record<Exclude<WeaponId, 'railgun'>, string[]> = {
  arc: times(2, 'x:railgun+arc/live-wire'),
  missile: times(2, 'x:railgun+missile/sharp-turns'),
  gunner: ['x:railgun+gunner/quick-coils', 'x:railgun+gunner/same-track'],
  cannon: times(2, 'x:railgun+cannon/heavier-charges'),
  beam: ['x:railgun+beam/long-exposure', 'x:railgun+beam/focal-depth'],
};
/** A Railgun at level 25 with everything a hybrid keystone of railgun+<other> needs, then `key`. */
function keystone(other: Exclude<WeaponId, 'railgun'>, key: string, o: { extra?: MechanicImpl<any>[]; nodes?: string[] } = {}): Setup {
  return build('railgun', { level: 25, secondary: other, nodes: [...P10, ...(o.nodes ?? S6[other]), ...X4[other], key], extra: o.extra });
}

/* ---------------------------------------------------------------- p:railgun */

describe('p:railgun: the slug', () => {
  test('Piercing Slug: a shot hits railgun.pierce enemies in a line, losing railgun.falloff each, ignoring railgun.armorPen of armour', () => {
    const { f, t } = build('railgun', { level: 1 });
    const s = t.sheet.stats;
    const col = column(f, 5, { armor: 40 });
    const shot = firstShot(collect(f, 60));
    const hit = col.map((e) => anyHits(shot, e.id));
    const n = s['railgun.pierce'];
    expect(n).toBeLessThan(5);
    for (let k = 0; k < 5; k++) expect(hit[k].length).toBe(k < n ? 1 : 0);
    const armour = 40 * (1 - s['railgun.armorPen'] / 100);
    for (let k = 0; k < n; k++) {
      const raw = s.damage * Math.pow(1 - s['railgun.falloff'] / 100, k);
      const h = hit[k][0];
      expect(near(h.amount, (h.type === 'crit' ? raw * s.critMult : raw) - armour)).toBe(true);
    }
    expect(shot.filter((e) => e.type === 'pierce').length).toBe(n - 1);
  });

  test('Overpenetration: more enemies (railgun.pierce), less loss (railgun.falloff)', () => {
    const base = build('railgun', { level: 1 }).t.sheet.stats;
    const { f, t } = build('railgun', { level: 4, nodes: ['p:railgun/coil-cycling', ...times(2, 'p:railgun/overpenetration')] });
    const s = t.sheet.stats;
    const n = s['railgun.pierce'];
    expect(n).toBeGreaterThan(base['railgun.pierce']);
    expect(s['railgun.falloff']).toBeLessThan(base['railgun.falloff']);
    const col = column(f, n + 1, { gap: 0.35 });
    const shot = firstShot(collect(f, 60));
    for (let k = 0; k <= n; k++) {
      const h = anyHits(shot, col[k].id);
      expect(h.length).toBe(k < n ? 1 : 0);
      if (h[0]?.type === 'hit') expect(near(h[0].amount, s.damage * Math.pow(1 - s['railgun.falloff'] / 100, k))).toBe(true);
    }
  });

  test('Lead Solution: the shot is aimed along the line through the most enemies, not at the first enemy', () => {
    const scene = (f: FightTest) => {
      const lone = foe(f, TX, 11.8);                         // nearest the tower: 'first' picks it
      const dir = [0.6, -1];                                 // a line of three from the tower, up and to the right
      const group = [2.5, 2.9, 3.3].map((s) => foe(f, TX + dir[0] * s, TY + dir[1] * s));
      return { lone, group };
    };
    const plainT = build('railgun', { level: 6 });
    const a = scene(plainT.f);
    collect(plainT.f, 30);
    expect(plainT.t.target).toBe(a.lone.id);

    const { f, t } = build('railgun', { level: 6, nodes: ['p:railgun/coil-cycling', 'p:railgun/long-rails', 'p:railgun/lead-solution'] });
    expect(t.sheet.has['railgun.lineAim']).toBe(true);
    const b = scene(f);
    const evs = collect(f, 60);
    expect(b.group.map((e) => e.id)).toContain(t.target);
    for (const e of b.group) expect(anyHits(evs, e.id).length).toBeGreaterThan(0);
    expect(anyHits(evs, b.lone.id).length).toBe(0);
  });

  test('Sonic Wake: every enemy a shot pierces is slowed by railgun.wakeSlow for railgun.wakeTime', () => {
    const { f, t } = build('railgun', { level: 4, nodes: ['p:railgun/coil-cycling', 'p:railgun/overpenetration', ...times(2, 'p:railgun/sonic-wake')] });
    const s = t.sheet.stats;
    const col = column(f, s['railgun.pierce']);
    const shot = firstShot(collect(f, 60));
    const slows = shot.filter((e) => e.type === 'slow');
    expect(slows.length).toBe(col.length);                  // every enemy the slug hits is slowed
    for (const sl of slows) expect(near(sl.amount, s['railgun.wakeSlow'] / 100)).toBe(true);
    expect(new Set(slows.map((e) => e.enemy))).toEqual(new Set(col.map((e) => e.id)));
    expect(f.enemy(col[0].id)!.status & 2).toBe(2);          // ST_SLOWED
  });

  test('Momentum Transfer: every enemy a shot pierces is pushed back railgun.knockback range units', () => {
    const { f, t } = build('railgun', { level: 3, nodes: ['p:railgun/dense-slugs', ...times(2, 'p:railgun/momentum-transfer')] });
    const col = column(f, 3);
    const d0 = col.map((e) => e.d);
    const shot = firstShot(collect(f, 60));
    const pushes = shot.filter((e) => e.type === 'push');
    expect(pushes.length).toBe(3);
    for (const p of pushes) expect(near(p.amount, units(t.sheet.stats['railgun.knockback']))).toBe(true);
    expect(col[0].d).toBeLessThan(d0[0]);
  });

  test('Shatter: each hit strips railgun.shred of the armour and adds railgun.shatterAmp damage taken, up to railgun.shredStacks stacks', () => {
    const { f, t } = build('railgun', { level: 4, nodes: ['p:railgun/dense-slugs', 'p:railgun/tungsten-core', 'p:railgun/shatter'] });
    const s = t.sheet.stats;
    const e = foe(f, TX, 11, { armor: 100 });
    const evs = collect(f, 60 * 3);
    const most = s['railgun.shredStacks'];
    const hs = anyHits(evs, e.id).slice(0, most + 3);
    expect(hs.length).toBe(most + 3);
    const ignore = s['railgun.armorPen'] / 100;
    hs.forEach((h, k) => {
      const st = Math.min(most, k);
      const raw = (h.type === 'crit' ? s.damage * s.critMult : s.damage) * (1 + st * s['railgun.shatterAmp'] / 100);
      expect(near(h.amount, raw - 100 * (1 - st * s['railgun.shred'] / 100) * (1 - ignore))).toBe(true);
    });
    expect(f.enemy(e.id)!.status & ST_SHREDDED).toBe(ST_SHREDDED);
  });

  test('Impact Stun: only the first enemy of each shot is stunned, for railgun.stagger', () => {
    const { f, t } = build('railgun', { level: 5, nodes: ['p:railgun/dense-slugs', 'p:railgun/momentum-transfer', 'p:railgun/shock-stop'] });
    const col = column(f, 3);
    const shot = firstShot(collect(f, 60));
    const stuns = shot.filter((e) => e.type === 'stun');
    expect(stuns.length).toBe(1);
    expect(stuns[0].enemy).toBe(col[0].id);
    expect(near(stuns[0].amount, t.sheet.stats['railgun.stagger'])).toBe(true);
  });
});

describe('p:railgun: the rails', () => {
  /** The side rails start railgun.railGap beside the tower (right: sign +1, left: -1, for a shot straight up the
   *  column) and cross the main rail at the target: the x of a side rail at height y, for a crossing at (TX, cy). */
  const railX = (t: TowerView, sign: number, cy: number, y: number) =>
    TX + sign * units(t.sheet.stats['railgun.railGap']) * (1 - (TY - y) / (TY - cy));
  /** The target where the rails cross, close to the tower so the rails part fast behind it. */
  const CY = 12.3;
  /** Heights up the board where a side rail is clear of the main rail (more than 0.28 tiles beside it). */
  const BEYOND = [11.1, 10.8, 10.5, 10.2, 9.9];

  test('Twin Rail: every railgun.twinEvery-th shot fires a side rail that crosses the main rail at the target, alternating sides', () => {
    const { f, t } = build('railgun', { level: 3, nodes: ['p:railgun/split-capacitors', 'p:railgun/twin-rail'] });
    const s = t.sheet.stats;
    const every = s['railgun.twinEvery'];
    expect(every).toBeGreaterThan(1);
    const T = foe(f, TX, CY);
    const right = foe(f, railX(t, 1, CY, 10.5), 10.5), left = foe(f, railX(t, -1, CY, 10.5), 10.5);
    const evs = collect(f, 60 * 6);
    const shots = fires(evs).length;
    const twins = Math.floor(shots / every);
    expect(twins).toBeGreaterThan(1);
    // the target is hit by the main rail of every shot and by every twin rail (they cross on it)
    expect(anyHits(evs, T.id).length).toBe(shots + twins);
    const side = [...anyHits(evs, right.id), ...anyHits(evs, left.id)];
    expect(side.length).toBe(twins);
    expect(anyHits(evs, right.id).length).toBeGreaterThan(0);
    expect(anyHits(evs, left.id).length).toBeGreaterThan(0);
    // behind the target: the twin rail's second enemy, after one loss
    for (const h of side.filter((e) => e.type === 'hit')) expect(near(h.amount, s.damage * s['railgun.sideDamage'] / 100 * (1 - s['railgun.falloff'] / 100))).toBe(true);
  });

  test('Wide Gauge: side rails hit railgun.sidePierce more enemies than the main rail', () => {
    const { f, t } = build('railgun', { level: 6, nodes: ['p:railgun/split-capacitors', ...times(2, 'p:railgun/twin-rail'), ...times(2, 'p:railgun/wide-gauge')] });
    const s = t.sheet.stats;
    const extra = s['railgun.sidePierce'];
    expect(extra).toBeGreaterThan(0);
    foe(f, TX, CY);
    // a row of enemies on the right side rail behind the target (the first twin rail goes right)
    const row = BEYOND.map((y) => foe(f, railX(t, 1, CY, y), y));
    const evs = collect(f, 60 * 3);
    const hitRow = row.filter((e) => anyHits(evs, e.id).length > 0).length;
    expect(hitRow).toBe(Math.min(row.length, s['railgun.pierce'] + extra - 1));   // the target is the rail's first
    expect(hitRow).toBeGreaterThan(s['railgun.pierce'] - 1);                     // more than a main rail would
  });

  test('Lattice Lines: the target, where the rails cross, takes railgun.latticeBonus more from each rail', () => {
    const { f, t } = build('railgun', { level: 7, nodes: [...times(3, 'p:railgun/split-capacitors'), ...times(2, 'p:railgun/twin-rail'), 'p:railgun/lattice-lines'] });
    const s = t.sheet.stats;
    const T = foe(f, TX, 11);                                // an ordinary small enemy: the rails cross on it
    const evs = collect(f, 60 * 4);
    const amounts = plain(evs, T.id).map((h) => h.amount);
    const bonus = 1 + s['railgun.latticeBonus'] / 100;
    expect(amounts.some((v) => near(v, s.damage * bonus))).toBe(true);
    expect(amounts.some((v) => near(v, s.damage * s['railgun.sideDamage'] / 100 * bonus))).toBe(true);
    expect(amounts.some((v) => near(v, s.damage))).toBe(true);   // shots without a twin rail: no bonus
  });

  const MULTI = [...times(3, 'p:railgun/split-capacitors'), ...times(3, 'p:railgun/charged-rails'), 'p:railgun/lattice-lines'];

  test('Multi-Rail: railgun.lines rails cross at the target; behind it each side rail hits its own enemies', () => {
    const { f, t } = build('railgun', { level: 13, nodes: [...MULTI, 'p:railgun/multi-rail'] });
    const s = t.sheet.stats;
    const lines = s['railgun.lines'];
    expect(lines).toBeGreaterThan(1);
    const share = (s['railgun.volley'] - 1) / (lines - 1);
    expect(near(share, s['railgun.sideDamage'] / 100)).toBe(true);   // the two rows of the sheet agree
    const T = foe(f, TX, CY);
    const sides = [1, -1].map((sg) => foe(f, railX(t, sg, CY, 10.5), 10.5));
    const shot = firstShot(collect(f, 60));
    expect(anyHits(shot, T.id).length).toBe(lines);         // every rail goes through the target
    const bonus = 1 + s['railgun.latticeBonus'] / 100;
    const onT = plain(shot, T.id).map((h) => h.amount);
    // the target took the main rail and every side rail, each with the crossed-rail bonus
    expect(near(onT.reduce((a, b) => a + b, 0), s.damage * bonus * (1 + share * (lines - 1)), 1e-4) || onT.length < lines).toBe(true);
    for (const e of sides.slice(0, lines - 1)) {
      const h = anyHits(shot, e.id);
      expect(h.length).toBe(1);
      if (h[0].type === 'hit') expect(near(h[0].amount, s.damage * share * (1 - s['railgun.falloff'] / 100))).toBe(true);
    }
  });

  test('Multi-Rail: each side rail\'s fire event starts beside the tower and ends at the rail\'s real end, through the target', () => {
    const { f, t } = build('railgun', { level: 13, nodes: [...MULTI, 'p:railgun/multi-rail'] });
    const T = foe(f, TX, 11);
    const shot = firstShot(collect(f, 60));
    const side = shot.filter((e) => e.type === 'fire' && e.name === 'railgun.side');
    expect(side.length).toBe(t.sheet.stats['railgun.lines'] - 1);
    const R = units(t.sheet.stats.range);
    for (const e of side) {
      expect(e.r).toBe(1);
      expect(near(Math.hypot(e.x - TX, e.y - TY), units(t.sheet.stats['railgun.railGap']), 1e-3)).toBe(true);
      expect(near(Math.hypot(e.x1 - e.x, e.y1 - e.y), R, 1e-3)).toBe(true);
      // the target lies on the segment
      const ux = (e.x1 - e.x) / R, uy = (e.y1 - e.y) / R;
      const along = (T.x - e.x) * ux + (T.y - e.y) * uy, across = Math.abs((T.x - e.x) * uy - (T.y - e.y) * ux);
      expect(along > 0 && along < R).toBe(true);
      expect(across).toBeLessThan(1e-3);
    }
  });

  test('Multi-Rail on the sheet: direct DPS does not fall; the rails, the damage per rail and the total on the target are rows', () => {
    const before = build('railgun', { level: 13, nodes: MULTI }).t.sheet;
    const after = build('railgun', { level: 13, nodes: [...MULTI, 'p:railgun/multi-rail'] }).t.sheet;
    expect(after.stats.dps).toBeGreaterThanOrEqual(before.stats.dps);
    const m = after.mechanics.find((x) => x.def.id === 'railgun.multiRail')!;
    const ids = m.lines.map((l) => l.id);
    for (const id of ['railgun.lines', 'railgun.volley', 'railgun.sideDamage']) expect(ids).toContain(id);
    for (const l of m.lines) expect(l.conditional).toBe(true);
    const s = after.stats;
    expect(near(s['railgun.volley'], 1 + (s['railgun.lines'] - 1) * s['railgun.sideDamage'] / 100)).toBe(true);
    expect(m.text).not.toMatch(/\{/);
    // Rail Sync keeps the total in step with the side rails
    const sync = build('railgun', { level: 17, nodes: [...MULTI, 'p:railgun/multi-rail', 'p:railgun/twin-rail', ...times(3, 'p:railgun/rail-sync')] }).t.sheet.stats;
    expect(near(sync['railgun.volley'], 1 + (sync['railgun.lines'] - 1) * sync['railgun.sideDamage'] / 100)).toBe(true);
  });
});

describe('p:railgun: the keystones of the paths', () => {
  test('Hypervelocity: up to railgun.pierce enemies (capped by the core) take the full hit', () => {
    const { f, t } = build('railgun', { level: 13, nodes: [...times(3, 'p:railgun/coil-cycling'), ...times(3, 'p:railgun/long-rails'), ...times(2, 'p:railgun/overpenetration'), 'p:railgun/hypervelocity'] });
    const s = t.sheet.stats;
    expect(s['railgun.falloff']).toBe(0);
    const col = column(f, 14, { y0: 11.4, gap: 0.27 });
    const shot = firstShot(collect(f, 60));
    const hit = col.filter((e) => anyHits(shot, e.id).length > 0);
    expect(hit.length).toBe(Math.min(col.length, s['railgun.pierce'], 1 + LIMITS.pierce));
    for (const h of plain(shot)) expect(near(h.amount, s.damage)).toBe(true);
  });

  test('Mass Driver: ignores all armour and gains railgun.momentum per enemy it passes', () => {
    const { f, t } = build('railgun', { level: 13, nodes: [...times(3, 'p:railgun/dense-slugs'), ...times(3, 'p:railgun/tungsten-core'), ...times(2, 'p:railgun/momentum-transfer'), 'p:railgun/mass-driver'] });
    const s = t.sheet.stats;
    expect(s['railgun.armorPen']).toBe(100);
    const col = column(f, 4, { armor: 60 });
    const shot = firstShot(collect(f, 60));
    for (let k = 0; k < 3; k++) {
      const h = anyHits(shot, col[k].id)[0];
      const raw = s.damage * Math.pow(1 + s['railgun.momentum'] / 100, k);
      expect(near(h.amount, h.type === 'crit' ? raw * s.critMult : raw)).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------- s:railgun on other primaries */

const OTHERS: WeaponId[] = ['gunner', 'beam', 'missile'];

describe('s:railgun: the lent piercing on other primaries', () => {
  for (const w of OTHERS) {
    test(`${w}: attacks pierce railgun.passes more enemies losing railgun.passLoss, and ignore railgun.armorIgnore`, () => {
      const { f, t } = build(w, { secondary: 'railgun' });
      const s = t.sheet.stats;
      const n = s['railgun.passes'];
      expect(n).toBeGreaterThanOrEqual(1);                   // 1 from the gateway (+1 from some pairings' gateways)
      const col = column(f, n + 2, { armor: 10, gap: 0.3 });
      const evs = collect(f, 60 * 2);
      const armour = 10 * (1 - s['railgun.armorIgnore'] / 100);
      const top = (k: number) => Math.max(...plain(evs, col[k].id).filter((h) => h.cause === 'attack').map((h) => h.amount));
      const raw = top(0) + armour;                           // the attack's damage before armour
      for (let k = 1; k <= n; k++) {
        const v = raw * Math.pow(1 - s['railgun.passLoss'] / 100, k);
        expect(near(top(k), Math.max(v - armour, v * 0.25), 1e-4)).toBe(true);
      }
      expect(anyHits(evs, col[n + 1].id).length).toBe(0);
    });
  }

  test('Hardened Tips and Deep Penetration: more enemies, less loss (gunner)', () => {
    const { f, t } = build('gunner', { level: 12, secondary: 'railgun', nodes: [...times(3, 's:railgun/hardened-tips'), ...times(2, 's:railgun/deep-penetration')] });
    const s = t.sheet.stats;
    const plainS = build('gunner', { secondary: 'railgun' }).t.sheet.stats;
    expect(s['railgun.passes']).toBeGreaterThan(plainS['railgun.passes']);
    expect(s['railgun.passLoss']).toBeLessThan(plainS['railgun.passLoss']);
    const n = s['railgun.passes'];
    const col = column(f, n + 2, { gap: 0.3 });
    const evs = collect(f, 60);
    for (let k = 0; k < n + 2; k++) expect(anyHits(evs, col[k].id).length > 0).toBe(k <= n);
  });

  for (const w of ['gunner', 'beam'] as WeaponId[]) {
    test(`Line Up (${w}): the tower picks the enemy with the most enemies lined up behind it`, () => {
      const { f, t } = build(w, { level: 9, secondary: 'railgun', nodes: ['s:railgun/hardened-tips', 's:railgun/line-up'] });
      const lone = foe(f, TX, 11.8);
      const dir = [0.6, -1];
      const group = [1.6, 2.0, 2.4].map((k) => foe(f, TX + dir[0] * k, TY + dir[1] * k));
      collect(f, 30);
      expect(t.target).toBe(group[0].id);
      expect(t.target).not.toBe(lone.id);
    });

    test(`Exit Wound (${w}): an enemy the attack goes through takes railgun.exposed more from this tower`, () => {
      const { f, t } = build(w, { level: 10, secondary: 'railgun', nodes: ['s:railgun/penetrator-core', ...times(2, 's:railgun/exit-wound')] });
      const s = t.sheet.stats;
      const [a] = column(f, 1);
      const evs = collect(f, 60);
      const hs = anyHits(evs, a.id).filter((h) => h.cause === 'attack');
      const base = w === 'beam' ? s.damage / s.rate : s.damage;
      expect(hs.length).toBeGreaterThan(2);
      expect(near(hs[0].amount, base * (hs[0].type === 'crit' ? s.critMult : 1))).toBe(true);     // before the first exit
      const last = hs[hs.length - 1];
      expect(near(last.amount, base * (last.type === 'crit' ? s.critMult : 1) * (1 + s['railgun.exposed'] / 100))).toBe(true);
      expect(f.enemy(a.id)!.status & 8).toBe(8);             // ST_MARKED
    });

    test(`Spall (${w}): an attack that pierces an enemy throws a fragment at one enemy beside it for railgun.spall`, () => {
      const { f, t } = build(w, { level: 9, secondary: 'railgun', nodes: ['s:railgun/penetrator-core', 's:railgun/spall'] });
      const s = t.sheet.stats;
      const [a] = column(f, 1);
      const side = foe(f, TX + 0.6, 11);
      const evs = collect(f, 60);
      const frags = plain(evs, side.id).filter((h) => h.cause === 'projectile');
      expect(frags.length).toBeGreaterThan(0);
      const main = plain(evs, a.id).filter((h) => h.cause === 'attack');
      for (const fr of frags) expect(main.some((m) => near(fr.amount, m.amount * s['railgun.spall'] / 100))).toBe(true);
    });
  }

  test('Lancing Line (keystone, gunner): railgun.passes more enemies with no loss; Hardened Tips then add railgun.tipBonus damage', () => {
    const { f, t } = build('gunner', { level: 12, secondary: 'railgun', nodes: [...times(3, 's:railgun/hardened-tips'), 's:railgun/deep-penetration', 's:railgun/lancing-line'] });
    const s = t.sheet.stats;
    expect(s['railgun.passLoss']).toBe(0);
    expect(s['railgun.tipBonus']).toBeGreaterThan(0);
    const col = column(f, 6, { y0: 11, gap: 0.3 });
    const evs = collect(f, 30);
    for (const e of col) {
      const h = plain(evs, e.id);
      expect(h.length).toBeGreaterThan(0);
      expect(near(h[0].amount, s.damage * (1 + s['railgun.tipBonus'] / 100))).toBe(true);
    }
  });

  test('Armour Breaker (keystone, beam): all armour ignored; pierced enemies lose railgun.sunder armour for every tower', () => {
    const { f, t } = build('beam', { level: 12, secondary: 'railgun', nodes: [...times(3, 's:railgun/penetrator-core'), 's:railgun/spall', 's:railgun/armour-breaker'] });
    const s = t.sheet.stats;
    expect(s['railgun.armorIgnore']).toBe(100);
    const [a] = column(f, 1, { armor: 50 });
    const evs = collect(f, 30);
    const tick = s.damage / s.rate;
    for (const h of plain(evs, a.id).filter((e) => e.cause === 'attack')) expect(near(h.amount, tick)).toBe(true);
    const marks = evs.filter((e) => e.type === 'mark' && e.name === 'railgun.sunder');
    expect(marks.length).toBeGreaterThan(0);
    expect(near(marks[0].amount, s['railgun.sunder'] / 100)).toBe(true);
    expect(f.enemy(a.id)!.status & ST_SHREDDED).toBe(ST_SHREDDED);
  });
});

/* ---------------------------------------------------------------- railgun+arc: Conductive Spine */

describe('railgun+arc: Conductive Spine', () => {
  const spineHits = (evs: FightEvent[], id?: number) => plain(evs, id).filter((e) => e.cause === 'chain' && e.name === 'railgun+arc.spine');

  test('the spine: every enemy of a shot of two or more takes arc.jumpShare of the shot again; it jumps on arc.jumps times, never back into the spine', () => {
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
    const segs = shot.filter((e) => e.type === 'chain' && e.name === 'railgun+arc.spine');
    expect(segs.length).toBe(3 + jumps);                     // a stroke per enemy, then the jumps on
  });

  test('no spine from a shot that hit one enemy', () => {
    const { f } = build('railgun', { secondary: 'arc' });
    column(f, 1);
    expect(spineHits(collect(f, 60)).length).toBe(0);
  });

  test('Closed Circuit: the spine deals railgun+arc.linkBonus more per enemy in it', () => {
    const { f, t } = build('railgun', { level: 10, secondary: 'arc', nodes: [...times(3, 'p:railgun/coil-cycling'), 'p:railgun/long-rails', 's:arc/static-build-up', 'x:railgun+arc/closed-circuit'] });
    const s = t.sheet.stats;
    const col = column(f, 3);
    const shot = firstShot(collect(f, 60));
    const amount = s.damage * s['arc.jumpShare'] / 100 * (1 + s['railgun+arc.linkBonus'] / 100 * 3);
    for (const e of col) for (const h of spineHits(shot, e.id)) expect(near(h.amount, amount)).toBe(true);
  });

  test('Live Line (keystone): an enemy that crosses the line takes arc.jumpShare of the shot once per line', () => {
    const { f, t } = keystone('arc', 'x:railgun+arc/live-line');
    const s = t.sheet.stats;
    expect(s['railgun+arc.liveTime']).toBe(2);
    column(f, 3);
    collect(f, 30);
    const crosser = foe(f, TX, 9.6);                         // beyond the 3 a shot pierces, on the line
    const seen = new Set<number>();
    const evs: FightEvent[] = [];
    for (let i = 0; i < 90; i++) { collect(f, 1, evs); for (const z of f.fields) if (z.look === 'railgun+arc.liveLine') seen.add(z.id); }
    const lh = plain(evs, crosser.id).filter((e) => e.cause === 'zone' && e.name === 'railgun+arc.liveLine');
    expect(lh.length).toBe(seen.size);
    const shot = s.damage;                                   // no live modifier on this tower
    for (const h of lh) expect(near(h.amount, shot * s['arc.jumpShare'] / 100)).toBe(true);
  });

  test('Return Stroke (keystone): each linked enemy takes the spine railgun+arc.strokes times; one pierce fewer', () => {
    const { f, t } = keystone('arc', 'x:railgun+arc/return-stroke');
    const s = t.sheet.stats;
    expect(s['railgun+arc.strokes']).toBe(2);
    expect(s['railgun.pierce']).toBe(2);
    const col = column(f, 2);
    const evs = collect(f, 60 * 3);
    const shots = fires(evs).length;
    expect(spineHits(evs, col[1].id).length).toBe(shots * 2);  // the last: two strokes (the jumps on go back to the first)
  });

  test('Ground Fault (keystone): an explosion at the last enemy, railgun+arc.groundBurst x linked enemies, within arc.jumpRange', () => {
    const { f, t } = keystone('arc', 'x:railgun+arc/ground-fault');
    const s = t.sheet.stats;
    const col = column(f, 3);
    const shot = firstShot(collect(f, 60));
    const ex = shot.filter((e) => e.type === 'explosion' && e.name === 'railgun+arc.groundFault');
    expect(ex.length).toBe(1);
    expect(near(ex[0].amount, s.damage * s['railgun+arc.groundBurst'] / 100 * 3)).toBe(true);
    expect(near(ex[0].r, units(s['arc.jumpRange']))).toBe(true);
    expect(near(ex[0].x, col[2].x) && near(ex[0].y, col[2].y)).toBe(true);
  });
});

/* ---------------------------------------------------------------- railgun+missile: Seeking Slug */

describe('railgun+missile: Seeking Slug', () => {
  /** A target in the column, A beside it within reach, C straight on beyond A, D up the column (further than A). */
  const scatter = (f: FightTest) => {
    const T = foe(f, TX, 11);
    const A = foe(f, 2.6, 10.6);
    const dx = 1.1, dy = -0.4, L = Math.hypot(dx, dy);
    const C = foe(f, 2.6 + dx / L, 10.6 + dy / L);
    const D = foe(f, TX, 9.6);
    return { T, A, C, D };
  };
  const SECOND_WIND_STANDIN = defineMechanic({
    id: 'missile.secondWind',
    hooks: { preHit(ctx, hit) { if (ctx.flagged(hit.shot, shotFlag('missile.turned'))) hit.amount *= 1 + ctx.stat('missile.redirectBonus') / 100; } },
  });

  test('the slug turns once toward the nearest enemy it has not hit within missile.seekReach, then flies straight', () => {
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
      expect(near(h[0].amount, h[0].type === 'crit' ? v * s.critMult : v)).toBe(true);
    }
    expect(anyHits(evs, D.id).length).toBe(0);
  });

  test('Target Picking: turns go to the enemy with the most health in reach; +missile.redirectBonus after a turn (Second Wind)', () => {
    const { f, t } = build('railgun', { level: 10, secondary: 'missile', extra: [SECOND_WIND_STANDIN], nodes: [...times(3, 'p:railgun/dense-slugs'), 'p:railgun/tungsten-core', 's:missile/redirect', 'x:railgun+missile/target-picking'] });
    const s = t.sheet.stats;
    expect(t.sheet.has['missile.secondWind']).toBe(true);
    const T = foe(f, TX, 11);
    const weak = foe(f, 0.9, 10.7, { hp: 1e7 });         // nearer, off the slug's paths
    const tough = foe(f, 2.9, 10.4, { hp: 1e9 });
    const evs = collect(f, 30);
    const h = plain(evs, tough.id);
    expect(h.length).toBeGreaterThan(0);
    const armour = 0;
    expect(near(h[0].amount, s.damage * (1 - s['railgun.falloff'] / 100) * (1 + s['missile.redirectBonus'] / 100) - armour)).toBe(true);
    expect(anyHits(evs, T.id).length).toBeGreaterThan(0);
    // the weak one is hit only after the tough one (a second turn) or not at all, never first
    const first = evs.find((e) => (e.type === 'hit' || e.type === 'crit') && (e.enemy === weak.id || e.enemy === tough.id));
    expect(first!.enemy).toBe(tough.id);
  });

  /** Nine enemies, each nearest the one before (the first in the column): the path a seeking slug follows. */
  const ZIG: [number, number][] = [[TX, 11], [2.2, 10.9], [2.4, 10.2], [1.7, 9.9], [1.2, 9.4], [1.9, 9.0], [2.5, 8.6], [1.9, 8.1], [1.3, 7.7]];

  test('Hunting Slug (keystone): the slug hits railgun.pierce enemies, turning after every one', () => {
    const { f, t } = keystone('missile', 'x:railgun+missile/hunting-slug');
    const s = t.sheet.stats;
    expect(s['missile.redirects']).toBeGreaterThanOrEqual(s['railgun.pierce'] - 1);   // a turn after every enemy
    const zig = ZIG.map(([x, y]) => foe(f, x, y));
    const shot = firstShot(collect(f, 30));
    const order = shot.filter((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'attack').map((e) => e.enemy);
    const n = Math.min(zig.length, s['railgun.pierce']);
    expect(n).toBeGreaterThan(3);
    expect(order).toEqual(zig.slice(0, n).map((e) => e.id));
  });

  test('Kill Chain (keystone): a kill gives the slug railgun+missile.killPierce more enemies and its lost damage back', () => {
    const { f, t } = keystone('missile', 'x:railgun+missile/kill-chain');
    const s = t.sheet.stats;
    const more = s['railgun+missile.killPierce'];
    expect(more).toBeGreaterThan(0);
    const zig = ZIG.map(([x, y], k) => foe(f, x, y, { hp: k === 0 ? 1 : 1e9 }));   // the first dies at once
    const shot = firstShot(collect(f, 30));
    const hits = shot.filter((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'attack');
    const n = Math.min(zig.length, s['railgun.pierce'] + more);
    expect(hits.map((e) => e.enemy)).toEqual(zig.slice(0, n).map((e) => e.id));
    const a = hits[1];
    expect(near(a.amount, a.type === 'crit' ? s.damage * s.critMult : s.damage)).toBe(true);   // damage back
    expect(f.enemy(zig[0].id)).toBe(null);
  });

  test('Return Run (keystone): at the end the slug flies its path back and hits everything on it again', () => {
    const { f, t } = keystone('missile', 'x:railgun+missile/return-run');
    const { T, A, C } = scatter(f);
    const evs = collect(f, 20);
    for (const e of [T, A, C]) {
      expect(anyHits(evs, e.id).some((h) => h.cause === 'attack')).toBe(true);
      expect(anyHits(evs, e.id).some((h) => h.cause === 'repeat')).toBe(true);
    }
    expect(t.sheet.has['railgun+missile.returnRun']).toBe(true);
  });
});

/* ---------------------------------------------------------------- railgun+gunner: Rail Burst */

describe('railgun+gunner: Rail Burst', () => {
  test('bursts of railgun+gunner.burst light slugs; every slug counts for the Gunner mastery\'s Hit Counter', () => {
    const { f, t } = build('railgun', { level: 9, secondary: 'gunner', extra: [exampleCount], nodes: ['s:gunner/hit-counter'] });
    const s = t.sheet.stats;
    expect(s['railgun+gunner.burst']).toBe(3);
    column(f, 1, { kind: 'brute' });
    const evs = collect(f, 60 * 4);
    const attacks = fires(evs);
    expect(attacks.length).toBeGreaterThan(3 * s['gunner.nth']);
    expect(attacks.every((e) => e.name.startsWith('railgun+gunner'))).toBe(true);
    const repeats = evs.filter((e) => e.type === 'fire' && e.cause === 'repeat').length;
    expect(repeats).toBe(Math.floor(attacks.length / s['gunner.nth']));
  });

  test('Same Track: each slug of a burst through the same enemy deals railgun+gunner.trackBonus more than the one before', () => {
    const { f, t } = build('railgun', { level: 9, secondary: 'gunner', nodes: [...times(3, 'p:railgun/dense-slugs'), 'p:railgun/tungsten-core', 's:gunner/quick-cycle', 'x:railgun+gunner/same-track'] });
    const s = t.sheet.stats;
    const [e] = column(f, 1, { kind: 'brute' });
    const evs = collect(f, 60 * 2);
    const all = anyHits(evs, e.id);
    const g = 1 + s['railgun+gunner.trackBonus'] / 100;
    all.slice(0, 9).forEach((h, k) => {
      const v = s.damage * Math.pow(g, k % 3) * (h.type === 'crit' ? s.critMult : 1);
      expect(near(h.amount, v)).toBe(true);
    });
  });

  test('Tracer Slug: every gunner.nth-th slug pierces every enemy on its line with no loss', () => {
    const { f, t } = build('railgun', { level: 10, secondary: 'gunner', nodes: [...times(3, 'p:railgun/split-capacitors'), 'p:railgun/charged-rails', 's:gunner/quick-cycle', 'x:railgun+gunner/tracer-slug'] });
    const s = t.sheet.stats;
    const col = column(f, 6, { y0: 11.4, gap: 0.3 });
    const evs = collect(f, 60 * 3);
    const nth = s['gunner.nth'];
    const tracers = evs.filter((e) => e.type === 'fire' && e.name === 'railgun+gunner.tracer');
    expect(tracers.length).toBe(Math.floor(fires(evs).length / nth));
    const k = evs.indexOf(evs.find((e) => e.type === 'fire' && e.name === 'railgun+gunner.tracer')!);
    const shot = firstShot(evs.slice(k));
    for (const e of col) {
      const h = anyHits(shot, e.id);
      expect(h.length).toBe(1);
      expect(near(h[0].amount, s.damage * (h[0].type === 'crit' ? s.critMult : 1))).toBe(true);
    }
  });

  test('Stitch Line (keystone): the slugs of a burst step across a band railgun+gunner.stitchBand wide; a lone enemy takes one slug a burst', () => {
    const { f, t } = keystone('gunner', 'x:railgun+gunner/stitch-line');
    const half = units(t.sheet.stats['railgun+gunner.stitchBand']) / 2;
    const [e] = column(f, 1, { y0: 11 });
    const right = foe(f, TX + half, 11), left = foe(f, TX - half, 11);
    const evs = collect(f, 60 * 3);
    const n = fires(evs).length;
    expect(Math.abs(anyHits(evs, e.id).length - n / 3)).toBeLessThanOrEqual(1);
    expect(anyHits(evs, right.id).length + anyHits(evs, left.id).length).toBeGreaterThan(n / 3);
    expect(t.sheet.has['railgun+gunner.stitch']).toBe(true);
  });

  test('Drumfire (keystone): after gunner.nth slugs the next burst is one slug with the whole burst\'s damage, twice the pierces, no loss', () => {
    const { f, t } = keystone('gunner', 'x:railgun+gunner/drumfire');
    const s = t.sheet.stats;
    const col = column(f, 8, { gap: 0.3 });
    const evs = collect(f, 60 * 3);
    const k = evs.findIndex((e) => e.type === 'fire' && e.name === 'railgun+gunner.drumfire');
    expect(k).toBeGreaterThan(0);
    const before = evs.slice(0, k).filter((e) => e.type === 'fire' && e.cause === 'attack').length;
    expect(before).toBeGreaterThanOrEqual(s['gunner.nth']);
    const shot = firstShot(evs.slice(k));
    const heavy = s.damage * s['railgun+gunner.burst'];
    const n = Math.min(2 * s['railgun.pierce'], 8);
    for (let i = 0; i < 8; i++) {
      const h = anyHits(shot, col[i].id);
      expect(h.length).toBe(i < n ? 1 : 0);
      if (h[0]) expect(near(h[0].amount, heavy * (h[0].type === 'crit' ? s.critMult : 1))).toBe(true);
    }
  });

  test('Rail Gatling (keystone): the Gunner mastery\'s Wind-Up on the burst; one pierce fewer', () => {
    const WIND = defineMechanic<{ v: number }>({
      id: 'gunner.windUp', state: () => ({ v: 0 }),
      hooks: {
        tick(ctx) { if (ctx.target) ctx.state.v = Math.min(1, ctx.state.v + ctx.dt / ctx.stat('gunner.windTime')); },
        modify(ctx, live) { live.rate *= 1 + ctx.stat('gunner.windUp') / 100 * ctx.state.v; },
      },
    });
    const { f, t } = keystone('gunner', 'x:railgun+gunner/rail-gatling', { extra: [WIND] });
    const s = t.sheet.stats;
    expect(s['railgun.pierce']).toBe(2);
    column(f, 1, { kind: 'brute' });
    const early = fires(collect(f, 60)).length;
    collect(f, 60 * 4);
    const late = fires(collect(f, 60)).length;
    expect(late).toBeGreaterThan(early * 1.5);
  });
});

/* ---------------------------------------------------------------- railgun+cannon: Detonator Slug */

describe('railgun+cannon: Detonator Slug', () => {
  const blasts = (evs: FightEvent[], name: string) => evs.filter((e) => e.type === 'explosion' && e.name === name);

  test('every enemy the shot pierces explodes: cannon.payload of the shot within cannon.radius, not hitting itself', () => {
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

  test('Sympathetic Charge: the Cannon mastery\'s Chain Reaction sees the kills of these explosions', () => {
    let kills = 0;
    const CHAIN_STANDIN = defineMechanic({ id: 'cannon.chainReaction', listens: ['explosion'], hooks: { kill(_ctx, hit) { if (hit.name === 'railgun+cannon.detonate') kills++; } } });
    const { f, t } = build('railgun', { level: 10, secondary: 'cannon', extra: [CHAIN_STANDIN], nodes: [...times(3, 'p:railgun/coil-cycling'), 'p:railgun/long-rails', 's:cannon/payload', 'x:railgun+cannon/sympathetic'] });
    expect(t.sheet.has['cannon.chainReaction']).toBe(true);
    column(f, 2, { gap: 0.6 });
    foe(f, TX + 0.35, 10.7, { hp: 1 });
    collect(f, 60);
    expect(kills).toBe(1);
  });

  test('Rolling Charge (keystone): each explosion along the line railgun+cannon.growth bigger and stronger', () => {
    const { f, t } = keystone('cannon', 'x:railgun+cannon/rolling-charge');
    const s = t.sheet.stats;
    column(f, 3, { gap: 0.6 });
    const ex = blasts(firstShot(collect(f, 60)), 'railgun+cannon.detonate');
    expect(ex.length).toBe(3);
    const g = 1 + s['railgun+cannon.growth'] / 100;
    ex.forEach((e, k) => {
      expect(near(e.amount, s.damage * s['cannon.payload'] / 100 * Math.pow(g, k))).toBe(true);
      expect(near(e.r, units(s['cannon.radius']) * Math.pow(g, k))).toBe(true);
    });
  });

  test('Terminal Charge (keystone): no row of explosions; one at the last enemy for railgun+cannon.terminal of its damage', () => {
    const { f, t } = keystone('cannon', 'x:railgun+cannon/terminal-charge');
    const s = t.sheet.stats;
    expect(t.sheet.has['railgun+cannon.detonate']).toBeFalsy();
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

  test('Concussion Line (keystone): every explosion stuns for cannon.concussion, with the cut cannon.payload', () => {
    // the stun is the Cannon mastery's Concussion (stand-in: it stuns in every explosion of a '<weapon>+cannon.' name)
    const CONCUSSION_STANDIN = defineMechanic({ id: 'cannon.concussion', listens: ['explosion'], hooks: { hit(ctx, hit) { if (/^[a-z]+\+cannon\./.test(hit.name)) ctx.stun(hit.enemy, ctx.stat('cannon.concussion')); } } });
    const { f, t } = keystone('cannon', 'x:railgun+cannon/concussion-line', { extra: [CONCUSSION_STANDIN] });
    const s = t.sheet.stats;
    expect(s['cannon.concussion']).toBeGreaterThan(0);
    column(f, 2, { gap: 0.6 });
    const beside = foe(f, TX + 0.35, 10.7);
    const shot = firstShot(collect(f, 60));
    const stuns = shot.filter((e) => e.type === 'stun' && e.enemy === beside.id);
    expect(stuns.length).toBe(1);
    expect(near(stuns[0].amount, s['cannon.concussion'])).toBe(true);
    for (const e of blasts(shot, 'railgun+cannon.detonate')) expect(near(e.amount, s.damage * s['cannon.payload'] / 100)).toBe(true);
  });
});

/* ---------------------------------------------------------------- railgun+beam: Focal Line */

describe('railgun+beam: Focal Line', () => {
  test('each pierce adds 1 s of Lock; at beam.lockTime the enemy takes +lockDamage x lockPower from this tower; Lock fades', () => {
    const { f, t } = build('railgun', { secondary: 'beam' });
    const s = t.sheet.stats;
    const [a] = column(f, 1);
    const evs = collect(f, 60 * 4);
    const hs = anyHits(evs, a.id).filter((h) => h.cause === 'attack');
    const pierces = Math.ceil(s['beam.lockTime']);
    const bonus = 1 + s['railgun+beam.lockDamage'] / 100 * s['beam.lockPower'] / 100;
    hs.forEach((h, k) => {
      const raw = s.damage * (h.type === 'crit' ? s.critMult : 1);
      expect(near(h.amount, k < pierces ? raw : raw * bonus)).toBe(true);
    });
    expect(hs.length).toBeGreaterThan(pierces);
    expect(f.enemy(a.id)!.lock).toBe(1);
    // the Lock fades railgun+beam.lockFade after the last pierce: an enemy further along the lane, off a's line,
    // becomes the target
    const b = f.spawn('mite', { d: 15.5, hp: 1e9, speed: 0, armor: 0 });
    collect(f, 2);
    expect(t.target).toBe(b.id);
    collect(f, Math.floor(60 * (s['railgun+beam.lockFade'] - 0.6)));      // the last pierce was at most 0.4 s before the switch
    expect(f.enemy(a.id)!.lock).toBe(1);
    collect(f, 60);
    expect(f.enemy(a.id)!.lock).toBe(0);
  });

  test('Refraction: a shot that pierces a fully Locked enemy gives 1 s of Lock to every enemy within 2 of the line', () => {
    const { f } = build('railgun', { level: 10, secondary: 'beam', nodes: [...times(3, 'p:railgun/split-capacitors'), 'p:railgun/charged-rails', 's:beam/quick-lock', 'x:railgun+beam/refraction'] });
    column(f, 1);
    const side = foe(f, TX + 0.4, 10.6);
    collect(f, 60);
    expect(f.enemy(side.id)!.lock).toBe(0);
    collect(f, 60 * 3);
    expect(f.enemy(side.id)!.lock).toBeGreaterThan(0);
  });

  test('Held Line (keystone): the rails hold a beam for 0.6 s: railgun+beam.holdDamage of the shot per second to all on it', () => {
    const { f, t } = keystone('beam', 'x:railgun+beam/held-line');
    const s = t.sheet.stats;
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

  test('Burn-Through (keystone): a fully Locked enemy costs the shot no pierce and no damage, and its armour is ignored', () => {
    const { f, t } = keystone('beam', 'x:railgun+beam/burn-through');
    const s = t.sheet.stats;
    const col = column(f, 5, { gap: 0.3, armor: 30 });
    collect(f, 60 * 6);
    const late = firstShot(collect(f, 60));
    const bonus = 1 + s['railgun+beam.lockDamage'] / 100 * s['beam.lockPower'] / 100;
    for (const e of col) {
      const h = anyHits(late, e.id);
      expect(h.length).toBe(1);
      expect(near(h[0].amount, s.damage * bonus * (h[0].type === 'crit' ? s.critMult : 1))).toBe(true);
    }
  });

  test('Focal Point (keystone): every shot goes through the same lead enemy until it dies', () => {
    const { f, t } = keystone('beam', 'x:railgun+beam/focal-point');
    const [lead] = column(f, 1, { y0: 10.6, hp: 3000 });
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

/* ---------------------------------------------------------------- coverage and loop safety */

describe('registry', () => {
  test('every railgun.* and railgun+* mechanic is implemented and every Railgun stat is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics/railgun');
    const sources = readdirSync(dir).filter((n) => n.endsWith('.ts')).map((n) => readFileSync(join(dir, n), 'utf8'));
    const cov = coverage(RAILGUN, sources);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('railgun.') || m.id.startsWith('railgun+'));
    expect(mine.length).toBe(43);
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(cov.unknown).toEqual([]);
    expect(cov.unreadStats.filter((id) => id.startsWith('railgun.') || id.startsWith('railgun+'))).toEqual([]);
  });

  test('a crowded lane with every rail at once stays within the loop guards', () => {
    const { f } = build('railgun', { level: 25, secondary: 'arc', nodes: [...P10, ...S6.arc, ...X4.arc, 'x:railgun+arc/live-line'] });
    for (let k = 0; k < 60; k++) foe(f, TX + ((k % 5) - 2) * 0.2, 11.6 - Math.floor(k / 5) * 0.3);
    const t0 = performance.now();
    collect(f, 60 * 3);
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(f.stats.dealt).toBeGreaterThan(0);
  });
});
