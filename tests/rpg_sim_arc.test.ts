// The Arc's mechanics (src/rpg/sim/mechanics/arc): the Arc mastery's charge and discharge on the other attacks,
// the primary tree p:arc (lanes, the three forms and their upgrades), and the five pairings arc+cannon, arc+beam,
// arc+gunner, arc+missile, arc+railgun (lane, two synergies, their bars). Every tower is built through the model
// (buy, pickSecondary); every expected number is read from its sheet or from the data (modOf).
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView,
} from '../src/rpg/sim';
import type { WeaponId } from '../src/rpg/contract';
import { ELEMENTS, PAIRS, RULES, WEAPONS } from '../src/rpg/data';
import { createModel } from '../src/rpg/model';
import { BAND_KEYS } from '../src/rpg/model/band';
import { MECHANICS as ARC } from '../src/rpg/sim/mechanics/arc';
import { chargeOf } from '../src/rpg/sim/mechanics/arc/shared';
import { MECHANICS as PLASMA_MECHS } from '../src/rpg/sim/mechanics/plasma';
import { FIELD_TICK } from '../src/rpg/sim/mechanics/plasma/shared';

/* ---------------------------------------------------------------- helpers */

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

function collect(f: FightTest, ticks: number, out: FightEvent[] = []): FightEvent[] {
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}

interface Setup { f: FightTest; t: TowerView }
/** A tower of `weapon` near lane distance d, at `level`, with a secondary and nodes bought in order (each entry
 *  once per rank). */
function build(weapon: WeaponId, o: { level?: number; secondary?: WeaponId; nodes?: string[]; d?: number; seed?: number; extra?: MechanicImpl<any>[] } = {}): Setup {
  const f = createTestFight({ seed: o.seed ?? 7, mechanics: [...ARC, ...(o.extra ?? [])], startGold: 100000 });
  const [c, r] = tileNear(f, o.d ?? 12);
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, o.level ?? 8);
  if (o.secondary) { const s = f.pickSecondary(p.tower.id, o.secondary); if (!s.ok) throw new Error(s.reason); }
  for (const n of o.nodes ?? []) { const b = f.buy(p.tower.id, n); if (!b.ok) throw new Error(`${n}: ${b.reason}`); }
  return { f, t: p.tower };
}
const times = (n: number, id: string): string[] => Array.from({ length: n }, () => id);
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const hits = (evs: FightEvent[]) => evs.filter((e) => e.type === 'hit' || e.type === 'crit');

/** A target furthest along (targeting 'first' picks it) and a ring of still enemies within `gap` tiles. */
function crowd(f: FightTest, d: number, n: number, gap = 0.35, hp = 1e12) {
  const target = f.spawn('brute', { d: d + 0.6, hp, speed: 0, armor: 0 });
  const others = Array.from({ length: n }, (_, k) => f.spawn('mite', { d: d + 0.6 - (k + 1) * gap, off: k % 2 ? 0.15 : -0.15, hp, speed: 0, armor: 0 }));
  return { target, others };
}

/** A number a node's rank writes into a stat (the data's own value, so a balance pass never breaks a test). */
function modOf(nodeId: string, rank: number, stat: string): number {
  const w = WEAPONS.arc;
  const pairs = Object.values(PAIRS).filter((p) => p?.primary === 'arc').flatMap((p) => p!.nodes);
  const n = [...w.primary, ...w.secondary.nodes, ...pairs].find((x) => x.id === nodeId);
  if (!n) throw new Error(`no node ${nodeId}`);
  const m = n.ranks[rank - 1].mods?.find((x) => x.stat === stat);
  if (!m) throw new Error(`${nodeId} rank ${rank} has no mod on ${stat}`);
  return m.value;
}

/* ---------------------------------------------------------------- the Arc mastery s:arc */

describe('s:arc: charge and discharge', () => {
  test('gunner+arc: hits fill charge, a full enemy discharges (damage x arc.discharge) and jumps (x arc.jumpShare), once a second at most', () => {
    const { f, t } = build('gunner', { secondary: 'arc' });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.charge']).toBe(true);
    const { target } = crowd(f, 12, 3);
    const evs = collect(f, 60 * 5);
    expect(t.target).toBe(target.id);
    const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
    const amount = s.damage * s['arc.discharge'] / 100;
    expect(dis.length).toBeGreaterThanOrEqual(3);
    expect(dis.length).toBeLessThanOrEqual(5);                  // 10 hits/s x 10 charge of 100: full each second; guard 1 s
    for (const d of dis) expect(near(d.amount, amount)).toBe(true);
    expect(dis.every((d) => d.name === 'arc.charge')).toBe(true);
    const jumps = hits(evs).filter((e) => e.cause === 'chain' && e.name === 'arc.charge');
    expect(jumps.length).toBe(dis.length * s['arc.jumps']);
    for (const j of jumps) expect(near(j.amount, amount * s['arc.jumpShare'] / 100)).toBe(true);
    expect(evs.filter((e) => e.type === 'chain' && e.name === 'arc.charge').length).toBe(jumps.length);
    // a discharge every full charge: between two discharges of one enemy at least a second
    const times = dis.map((d) => d.time);
    for (let k = 1; k < times.length; k++) expect(times[k] - times[k - 1]).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  test('a discharge that kills its enemy still jumps', () => {
    const { f, t } = build('gunner', { secondary: 'arc' });
    const s = t.sheet.stats;
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.2, hp: 1e12, speed: 0, armor: 0 });
    // fire until one more hit fills the charge (whatever the Gunner's rate and charge per hit are)
    const pre = collect(f, 1);
    for (let k = 0; k < 600 && chargeOfView(f, t, target.id) < s['arc.chargeMax'] - s['arc.chargePerHit'] - 1e-6; k++) collect(f, 1, pre);
    expect(pre.some((e) => e.type === 'discharge')).toBe(false);
    (target as { hp: number }).hp = s.damage * 1.2;             // the next hit leaves less than the discharge
    const evs = collect(f, 30);
    expect(evs.some((e) => e.type === 'kill' && e.enemy === target.id)).toBe(true);
    expect(hits(evs).some((e) => e.cause === 'chain' && e.name === 'arc.charge')).toBe(true);
  });

  /** The Arc mastery's charge on every other primary: every gateway with the Arc as secondary grants arc.charge
   *  (charge per hit x1 Gunner, x4 Cannon, x3 Railgun, x3 Missile, x0.1 Beam). */
  for (const w of ['gunner', 'cannon', 'railgun', 'missile'] as WeaponId[]) {
    test(`charge and discharge on the ${w}'s attack`, () => {
      const { f, t } = build(w, { secondary: 'arc' });
      const s = t.sheet.stats;
      expect(t.sheet.has['arc.charge']).toBe(true);
      const { target } = crowd(f, 12, 2);
      // long enough to fill one charge at this gun's rate (the slow guns fire under one shot a second), and more
      const fill = s['arc.chargeMax'] / Math.max(1e-9, s['arc.chargePerHit']) / s.rate;
      const evs = collect(f, Math.round(60 * Math.max(8, fill + 4)));
      const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
      expect(dis.length).toBeGreaterThanOrEqual(1);
      for (const d of dis) expect(near(d.amount, s.damage * s['arc.discharge'] / 100)).toBe(true);
      expect(evs.some((e) => e.type === 'discharge' && e.enemy === target.id)).toBe(true);
      expect(hits(evs).some((e) => e.cause === 'chain' && e.name === 'arc.charge' && e.enemy !== target.id)).toBe(true);
    });
  }

  test("charge and discharge on the beam's ticks: arc.chargePerHit a tick, a discharge each time the charge fills, worth arc.discharge of the beam's damage per second", () => {
    const { f, t } = build('beam', { secondary: 'arc' });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.charge']).toBe(true);
    const { target } = crowd(f, 12, 2);
    const fill = s['arc.chargeMax'] / (s['arc.chargePerHit'] * s.rate);   // seconds of ticks to fill one charge
    expect(fill).toBeGreaterThan(1);
    const evs = collect(f, Math.round(60 * fill * 2.5));
    const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
    expect(dis.length).toBe(2);
    expect(dis[0].time).toBeGreaterThan(fill - 0.2);
    expect(dis[0].time).toBeLessThan(fill + 0.5);
    for (const d of dis) expect(near(d.amount, s.damage * s['arc.discharge'] / 100)).toBe(true);
  });

  test('one blast charges at most arc.areaCharge enemies (a missile warhead over a packed crowd)', () => {
    // Local stand-in with the id of the Missile's warhead: every missile hit blasts everything within a tile.
    const warhead = defineMechanic({
      id: 'missile.warhead', makes: 'explosion',
      hooks: { hit(ctx, hit) { ctx.explode(hit.enemy.x, hit.enemy.y, 1, 1, { cause: 'explosion', name: 'missile.warhead', exclude: hit.enemy }); } },
    });
    const { f, t } = build('missile', { secondary: 'arc', extra: [warhead] });
    const s = t.sheet.stats;
    expect(s['arc.areaCharge']).toBeGreaterThanOrEqual(1);
    const { target, others } = crowd(f, 12, 8, 0.08);
    const evs: FightEvent[] = [];
    for (let k = 0; k < 600 && !evs.some((e) => e.type === 'explosion'); k++) collect(f, 1, evs);
    const blast = evs.find((e) => e.type === 'explosion')!;
    expect(blast).toBeDefined();
    collect(f, 1, evs);
    const inBlast = hits(evs).filter((e) => e.cause === 'explosion' && e.time === blast.time).length;
    expect(inBlast).toBeGreaterThan(s['arc.areaCharge']);       // the blast hits more than it may charge
    const charged = [target, ...others].filter((e) => chargeOfView(f, t, e.id) > 0).map((e) => e.id);
    // the blast's first arc.areaCharge enemies, and the target from its own missile hit
    expect(charged.length).toBeLessThanOrEqual(s['arc.areaCharge'] + 1);
    expect(charged.length).toBeGreaterThanOrEqual(s['arc.areaCharge']);
  });
});

/* ---------------------------------------------------------------- the primary tree p:arc */

/** Events of one tick grouped: the attack hits and what followed in the same tick. */
const at = (evs: FightEvent[], time: number) => evs.filter((e) => e.time === time);
const attackHits = (evs: FightEvent[]) => hits(evs).filter((e) => e.cause === 'attack');
const boltJumps = (evs: FightEvent[], time: number) => at(evs, time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain');
/** A form (or synergy) and what follows, bought at level 40 (each entry once per rank). */
const L = 40;

describe('p:arc', () => {
  test('arc.chain: the bolt jumps arc.chainJumps times to the nearest new enemies, each with arc.chainShare of the hit', () => {
    const { f, t } = build('arc', { level: 1 });
    const s = t.sheet.stats;
    const { target, others } = crowd(f, 12, s['arc.chainJumps']);
    const evs = collect(f, 60 * 2);
    const atts = attackHits(evs).filter((e) => e.enemy === target.id);
    expect(atts.length).toBeGreaterThan(3);
    for (const a of atts) {
      const js = boltJumps(evs, a.time);
      expect(js.length).toBe(s['arc.chainJumps']);
      expect(js[0].enemy).toBe(others[0].id);                  // nearest first, then on from there
      expect(js[1].enemy).toBe(others[1].id);
      for (const j of js) expect(near(j.amount, a.amount * s['arc.chainShare'] / 100)).toBe(true);
    }
  });

  test('arc.chain: a bolt that kills its target still jumps', () => {
    const { f, t } = build('arc', { level: 1 });
    const tgt = f.spawn('mite', { d: 12.6, hp: 1, speed: 0, armor: 0 });
    const o = f.spawn('mite', { d: 12.2, hp: 1e9, speed: 0, armor: 0 });
    f.spawn('mite', { d: 11.8, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 40);
    expect(evs.some((e) => e.type === 'kill' && e.enemy === tgt.id)).toBe(true);
    const js = hits(evs).filter((e) => e.name === 'arc.chain' && e.cause === 'chain');
    const k = hits(evs).find((e) => e.enemy === tgt.id)!;
    const dmg = t.sheet.stats.damage * (k.type === 'crit' ? t.sheet.stats.critMult : 1);
    expect(js.some((j) => j.enemy === o.id && near(j.amount, dmg * t.sheet.stats['arc.chainShare'] / 100))).toBe(true);
    expect(js.length).toBeGreaterThanOrEqual(2);
  });

  test('lanes Speed and Reach: fire rate and range by their steps', () => {
    const s = build('arc', { level: L, nodes: [...times(10, 'p:arc/speed'), ...times(4, 'p:arc/reach')] }).t.sheet.stats;
    expect(near(s.rate, WEAPONS.arc.base.rate * (1 + modOf('p:arc/speed', 10, 'rate') / 100))).toBe(true);
    expect(near(s.range, WEAPONS.arc.base.range * (1 + modOf('p:arc/reach', 4, 'range') / 100))).toBe(true);
  });

  test('lane Spread: more jumps and more jump damage, every step', () => {
    const base = build('arc', { level: L }).t.sheet.stats;
    let last = { jumps: base['arc.chainJumps'], share: base['arc.chainShare'] };
    for (let r = 1; r <= 10; r++) {
      const s = build('arc', { level: L, nodes: times(r, 'p:arc/spread') }).t.sheet.stats;
      expect(s['arc.chainJumps']).toBe(base['arc.chainJumps'] + modOf('p:arc/spread', r, 'arc.chainJumps'));
      expect(s['arc.chainShare']).toBe(base['arc.chainShare'] + modOf('p:arc/spread', r, 'arc.chainShare'));
      expect(s['arc.chainJumps'] > last.jumps || s['arc.chainShare'] > last.share).toBe(true);    // every step is felt
      last = { jumps: s['arc.chainJumps'], share: s['arc.chainShare'] };
    }
    // in the fight: a bolt with Spread 4 jumps to as many enemies as the sheet says, each with the sheet's share
    const { f, t } = build('arc', { level: L, nodes: times(4, 'p:arc/spread') });
    const s = t.sheet.stats;
    const { target } = crowd(f, 12, 8, 0.3);
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const js = boltJumps(evs, a.time);
    expect(js.length).toBe(s['arc.chainJumps']);
    for (const j of js) expect(near(j.amount, a.amount * s['arc.chainShare'] / 100)).toBe(true);
  });

  test('every form works on a tower that bought nothing else', () => {
    for (const [form, mechs] of [
      ['p:arc/chain-lightning', ['arc.chainLightning']],
      ['p:arc/high-voltage', ['arc.stun', 'arc.highVoltage']],
      ['p:arc/tesla-network', ['arc.link', 'arc.teslaNetwork']],
    ] as const) {
      const { f, t } = build('arc', { level: 12, nodes: [form] });
      for (const m of mechs) expect(t.sheet.has[m]).toBe(true);
      crowd(f, 12, 4, 0.3);
      collect(f, 60 * 2);
      expect(f.towers.find((x) => x.id === t.id)!.dealt).toBeGreaterThan(0);
    }
    expect(build('arc', { level: 12, nodes: ['p:arc/tesla-network'] }).t.sheet.stats['arc.linkMax']).toBe(modOf('p:arc/tesla-network', 1, 'arc.linkMax'));
  });

  test('arc.chainLightning: Chain Lightning alone; each jump deals arc.chainGrowth of the hit more than the one before', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/chain-lightning'] });
    const s = t.sheet.stats;
    expect(s['arc.chainJumps']).toBe(WEAPONS.arc.base['arc.chainJumps'] + modOf('p:arc/chain-lightning', 1, 'arc.chainJumps'));
    const { target } = crowd(f, 12, 8, 0.3);
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const js = boltJumps(evs, a.time);
    expect(js.length).toBe(s['arc.chainJumps']);
    js.forEach((j, k) => expect(near(j.amount, a.amount * (s['arc.chainShare'] + s['arc.chainGrowth'] * k) / 100)).toBe(true));
  });

  test('Forking Bolt (arc.fork): jumps fork with arc.forkChance', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/chain-lightning', ...times(2, 'p:arc/forking-bolt')] });
    const p = t.sheet.stats['arc.forkChance'];
    expect(p).toBe(modOf('p:arc/forking-bolt', 2, 'arc.forkChance'));
    crowd(f, 12, 12, 0.25);
    const evs = collect(f, 60 * 6);
    const bolts = evs.filter((e) => e.type === 'fire').length;
    const segs = evs.filter((e) => e.type === 'chain' && e.name === 'arc.chain').length;
    const extra = segs - bolts * t.sheet.stats['arc.chainJumps'];
    expect(extra).toBeGreaterThan(bolts * t.sheet.stats['arc.chainJumps'] * p / 100 * 0.5);
    expect(extra).toBeLessThan(bolts * t.sheet.stats['arc.chainJumps'] * p / 100 * 1.5);
  });

  // a jump that comes back grows a third as fast as one that travels on (mechanics/arc/primary.ts)
  test('Rebound (arc.rebound): an enemy alone in reach takes the leftover jumps itself, each with arc.reboundShare of the jump', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/chain-lightning', ...times(3, 'p:arc/rebound')] });
    const s = t.sheet.stats;
    expect(s['arc.reboundShare']).toBe(modOf('p:arc/rebound', 3, 'arc.reboundShare'));
    const tgt = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === tgt.id)!;
    const js = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain' && e.cause === 'chain');
    expect(js.length).toBe(s['arc.chainJumps']);
    js.forEach((j, k) => {
      expect(j.enemy).toBe(tgt.id);
      expect(near(j.amount, a.amount * (s['arc.chainShare'] + s['arc.chainGrowth'] * k / 3) / 100 * s['arc.reboundShare'] / 100)).toBe(true);
    });
  });

  test('Rebound leaves the sheet with Pursuit Lock (the synergy revokes it)', () => {
    const nodes = ['p:arc/chain-lightning', 'p:arc/rebound'];
    expect(build('arc', { level: L, secondary: 'missile', nodes }).t.sheet.has['arc.rebound']).toBe(true);
    expect(build('arc', { level: L, secondary: 'missile', nodes: [...nodes, 'x:arc+missile/pursuit-lock'] }).t.sheet.has['arc.rebound']).toBeFalsy();
  });

  test('Sustained Current: jump damage by its ranks', () => {
    const s0 = build('arc', { level: L, nodes: ['p:arc/chain-lightning'] }).t.sheet.stats;
    const s = build('arc', { level: L, nodes: ['p:arc/chain-lightning', ...times(3, 'p:arc/sustained-current')] }).t.sheet.stats;
    expect(s['arc.chainShare']).toBe(s0['arc.chainShare'] + modOf('p:arc/sustained-current', 3, 'arc.chainShare'));
  });

  test('Heavy Arc alone: hits on a stunned enemy deal +arc.hvStunned', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/high-voltage'] });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.highVoltage'] && t.sheet.has['arc.stun']).toBe(true);
    const target = f.spawn('mite', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const amounts: number[] = [];
    for (let k = 0; k < 60 * 20; k++) {
      const stunned = (f.enemy(target.id)!.status & 1) !== 0;
      f.step();
      for (const e of f.drainEvents()) if (e.type === 'hit' && e.cause === 'attack' && e.enemy === target.id) amounts.push(stunned ? e.amount / (1 + s['arc.hvStunned'] / 100) : e.amount);
    }
    expect(amounts.length).toBeGreaterThan(5);
    for (const a of amounts) expect(near(a, s.damage)).toBe(true);
  });

  test('Stunning Shock (arc.stun): hits stun with arc.stunChance for arc.stunTime', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/high-voltage', ...times(2, 'p:arc/stunning-shock')] });
    const s = t.sheet.stats;
    expect(s['arc.stunChance']).toBe(modOf('p:arc/high-voltage', 1, 'arc.stunChance') + modOf('p:arc/stunning-shock', 2, 'arc.stunChance'));
    crowd(f, 12, 2);
    const evs = collect(f, 60 * 10);
    const stuns = evs.filter((e) => e.type === 'stun');
    expect(stuns.length).toBeGreaterThan(3);
    expect(stuns.every((e) => near(e.amount, s['arc.stunTime']))).toBe(true);
  });

  test('Boosted Bolt (arc.overload): every arc.overloadEvery-th bolt deals x arc.overloadMult (jumps too) and stuns its target', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/high-voltage', ...times(2, 'p:arc/overload')] });
    const s = t.sheet.stats;
    expect(s['arc.overloadMult']).toBe(modOf('p:arc/overload', 2, 'arc.overloadMult'));
    const { target } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 8);
    const fires = evs.filter((e) => e.type === 'fire');
    const over = fires.filter((e) => e.name === 'arc.overload');
    expect(over.length).toBeGreaterThan(0);
    expect(over.length).toBe(Math.floor(fires.length / s['arc.overloadEvery']));
    const hv = 1 + s['arc.hvStunned'] / 100;
    for (const o of over) {
      const a = attackHits(evs).find((e) => e.time === o.time && e.enemy === target.id)!;
      const plain = a.type === 'crit' ? a.amount / s.critMult : a.amount;
      expect(near(plain, s.damage * s['arc.overloadMult']) || near(plain, s.damage * s['arc.overloadMult'] * hv)).toBe(true);
      const js = boltJumps(evs, o.time);
      expect(js.length).toBeGreaterThan(0);
      const jump = js[0].amount / (a.amount * s['arc.chainShare'] / 100);
      expect(near(jump, 1) || near(jump, hv) || near(jump, 1 / hv)).toBe(true);
    }
    expect(evs.some((e) => e.type === 'stun' && e.enemy === target.id && over.some((o) => o.time === e.time))).toBe(true);
  });

  test('Ionize (arc.ionizeMark): the first target takes +arc.ionize damage from this tower', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/high-voltage', ...times(3, 'p:arc/ionize')] });
    const s = t.sheet.stats;
    expect(s['arc.ionize']).toBe(modOf('p:arc/ionize', 3, 'arc.ionize'));
    const { target } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 3);
    expect(evs.some((e) => e.type === 'mark' && e.name === 'arc.ionizeMark' && near(e.amount, s['arc.ionize'] / 100))).toBe(true);
    const hv = 1 + s['arc.hvStunned'] / 100, ion = 1 + s['arc.ionize'] / 100;
    const atts = attackHits(evs).filter((e) => e.enemy === target.id).map((e) => e.type === 'crit' ? e.amount / s.critMult : e.amount);
    expect(near(atts[0], s.damage)).toBe(true);                              // the first bolt: not marked yet
    expect(atts.length).toBeGreaterThan(2);
    for (const a of atts.slice(1)) expect(near(a, s.damage * ion) || near(a, s.damage * ion * hv)).toBe(true);
  });

  test('arc.link (the Arc Network): jumps leave links that hurt both ends (arc.linkDamage per second), at most arc.linkMax', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/tesla-network'] });
    const s = t.sheet.stats;
    crowd(f, 12, 10, 0.3);
    const evs = collect(f, 60 * 3);
    const links = f.links.filter((l) => l.kind === 'link');
    expect(links.length).toBeGreaterThan(0);
    expect(links.length).toBeLessThanOrEqual(s['arc.linkMax']);
    const lh = hits(evs).filter((e) => e.cause === 'link' && e.name === 'arc.link');
    expect(lh.length).toBeGreaterThan(0);
    for (const h of lh) expect(near(h.amount, s.damage * s['arc.linkDamage'] / 100 * 0.25)).toBe(true);
    f.sell(t.id);
    f.step();
    expect(f.links.filter((l) => l.kind === 'link').length).toBe(0);
  });

  test('arc.teslaNetwork: links do not fade while both ends are in range', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/tesla-network'] });
    const s = t.sheet.stats;
    crowd(f, 12, 6, 0.3);
    collect(f, 30);
    const ids = f.links.filter((l) => l.kind === 'link').map((l) => l.id);
    expect(ids.length).toBeGreaterThan(0);
    collect(f, Math.round(60 * s['arc.linkTime'] * 3));
    expect(f.links.some((l) => l.id === ids[0])).toBe(true);
  });

  test('Death Spark (arc.deathSpark): a linked enemy that dies passes its links on and a spark of arc.sparkShare strikes', () => {
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/tesla-network', 'p:arc/death-spark'] });
    const s = t.sheet.stats;
    expect(s['arc.sparkShare']).toBe(modOf('p:arc/death-spark', 1, 'arc.sparkShare'));
    const { others } = crowd(f, 12, 4, 0.3);
    collect(f, 40);
    const victim = others[0];
    expect(f.links.some((l) => l.kind === 'link' && (l.a === victim.id || l.b === victim.id))).toBe(true);
    (victim as { hp: number }).hp = 0.001;
    const evs = collect(f, 40);
    const spark = hits(evs).find((e) => e.name === 'arc.deathSpark' && e.cause === 'chain')!;    // the passed links hurt too
    expect(spark).toBeDefined();
    expect(near(spark.amount, s.damage * s['arc.sparkShare'] / 100)).toBe(true);
    expect(f.links.some((l) => l.kind === 'link' && (l.a === spark.enemy || l.b === spark.enemy))).toBe(true);
  });

  test('Lingering Charge and More Links: link numbers by their ranks', () => {
    const s0 = build('arc', { level: L, nodes: ['p:arc/tesla-network'] }).t.sheet.stats;
    const s = build('arc', { level: L, nodes: ['p:arc/tesla-network', ...times(2, 'p:arc/lingering-charge'), ...times(3, 'p:arc/more-links')] }).t.sheet.stats;
    expect(s['arc.linkTime']).toBe(s0['arc.linkTime'] + modOf('p:arc/lingering-charge', 2, 'arc.linkTime'));
    expect(s['arc.linkDamage']).toBe(s0['arc.linkDamage'] + modOf('p:arc/lingering-charge', 2, 'arc.linkDamage'));
    expect(s['arc.linkMax']).toBe(s0['arc.linkMax'] + modOf('p:arc/more-links', 3, 'arc.linkMax'));
  });
});

/* ---------------------------------------------------------------- the pairings arc+<other> */

type Other = 'cannon' | 'beam' | 'gunner' | 'missile' | 'railgun';
/** An Arc with `other`'s mastery and the synergy `key` (and its bar, ranks given), nothing else of the Arc. */
function synergy(other: Other, key: string, more: string[] = [], o: { extra?: MechanicImpl<any>[]; seed?: number } = {}) {
  return build('arc', { level: L, secondary: other, nodes: [`x:arc+${other}/${key}`, ...more], ...o });
}
/** The pairing's lane: r steps raise the stat by modOf. */
function laneTest(other: Other, stat: string, op: 'add' | 'pct' | 'mulBase' = 'add') {
  const s0 = build('arc', { level: L, secondary: other }).t.sheet.stats;
  const s = build('arc', { level: L, secondary: other, nodes: times(5, `x:arc+${other}/lane`) }).t.sheet.stats;
  const v = modOf(`x:arc+${other}/lane`, 5, stat);
  if (op === 'add') expect(near(s[stat], s0[stat] + v)).toBe(true);
  else expect(near(s[stat], s0[stat] * (1 + v / 100))).toBe(true);
}

describe('arc+cannon: Explosive Bolts', () => {
  test('gateway (arc+cannon.cascade): the last enemy of the chain explodes for cannon.payload + arc+cannon.perJump x jumps of the hit', () => {
    const { f, t } = build('arc', { secondary: 'cannon' });
    const s = t.sheet.stats;
    expect(s['cannon.payload']).toBe(40);
    const { target, others } = crowd(f, 12, s['arc.chainJumps']);
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ex = at(evs, a.time).filter((e) => e.type === 'explosion' && e.name === 'arc+cannon.cascade');
    expect(ex.length).toBe(1);
    const last = f.enemy(others[s['arc.chainJumps'] - 1].id)!;
    expect(near(ex[0].x, last.x) && near(ex[0].y, last.y)).toBe(true);
    expect(near(ex[0].r, units(s['cannon.radius']))).toBe(true);
    expect(near(ex[0].amount, a.amount * (s['cannon.payload'] + s['arc+cannon.perJump'] * s['arc.chainJumps']) / 100)).toBe(true);
  });

  test('lane: explosion damage per jump', () => laneTest('cannon', 'arc+cannon.perJump'));

  test('synergy Chain Demolition: every enemy the bolt leaves explodes; its bar raises cannon.payload', () => {
    const { f, t } = synergy('cannon', 'chain-demolition', times(2, 'x:arc+cannon/bigger-blasts'));
    const s = t.sheet.stats;
    expect(t.sheet.has['arc+cannon.demolition']).toBe(true);
    const s0 = synergy('cannon', 'chain-demolition').t.sheet.stats;
    expect(near(s['cannon.payload'] - s0['cannon.payload'], modOf('x:arc+cannon/bigger-blasts', 2, 'cannon.payload') * modOf('x:arc+cannon/chain-demolition', 1, 'cannon.payload'))
      || near(s['cannon.payload'] - s0['cannon.payload'], modOf('x:arc+cannon/bigger-blasts', 2, 'cannon.payload'))).toBe(true);
    const { target } = crowd(f, 12, s['arc.chainJumps']);
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ex = at(evs, a.time).filter((e) => e.type === 'explosion');
    expect(ex.length).toBe(s['arc.chainJumps'] + 1);
    const amounts = ex.map((e) => e.amount).sort((p, q) => p - q);
    for (let k = 0; k <= s['arc.chainJumps']; k++) expect(near(amounts[k], a.amount * (s['cannon.payload'] + s['arc+cannon.perJump'] * k) / 100)).toBe(true);
  });

  test('synergy Final Charge: weak jumps, the final explosion carries arc+cannon.perJump per jump; its bar raises it', () => {
    const { f, t } = synergy('cannon', 'final-charge', times(3, 'x:arc+cannon/stored-charge'));
    const s = t.sheet.stats;
    expect(t.sheet.has['arc+cannon.finalCharge']).toBe(true);
    expect(s['arc+cannon.perJump']).toBeGreaterThan(synergy('cannon', 'final-charge').t.sheet.stats['arc+cannon.perJump']);
    const { target } = crowd(f, 12, s['arc.chainJumps']);
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ex = at(evs, a.time).find((e) => e.type === 'explosion')!;
    expect(near(ex.amount, a.amount * (s['cannon.payload'] + s['arc+cannon.perJump'] * s['arc.chainJumps']) / 100)).toBe(true);
    expect(at(evs, a.time).some((e) => e.type === 'effect' && e.name === 'arc+cannon.finalCharge')).toBe(true);
  });
});

describe('arc+beam: Lock-on Bolts', () => {
  test('gateway (arc+beam.tether): jumps leave tethers that hurt both ends and grow with Lock over beam.lockTime', () => {
    const { f, t } = build('arc', { secondary: 'beam' });
    const s = t.sheet.stats;
    crowd(f, 12, 2);
    const evs = collect(f, 60 * 3);
    expect(f.links.some((l) => l.kind === 'tether')).toBe(true);
    const th = hits(evs).filter((e) => e.cause === 'link' && e.name === 'arc+beam.tether').map((e) => e.amount);
    const base = s.damage * s['arc+beam.tetherDamage'] / 100 * 0.25;
    const full = base * (1 + s['arc+beam.lockDamage'] / 100 * s['beam.lockPower'] / 100);
    expect(th.length).toBeGreaterThan(0);
    expect(Math.min(...th)).toBeGreaterThanOrEqual(base * (1 - 1e-9));
    expect(Math.max(...th)).toBeLessThanOrEqual(full * (1 + 1e-9));
    expect(Math.max(...th)).toBeGreaterThan(base * 1.3);      // the Lock bonus shows
  });

  test('lane: tethers lock on sooner (beam.lockTime)', () => laneTest('beam', 'beam.lockTime', 'pct'));

  test('synergy Tether Web: tethers stand while both ends are in range; its bar raises tether damage', () => {
    const { f, t } = synergy('beam', 'tether-web', times(2, 'x:arc+beam/dense-web'));
    const s = t.sheet.stats;
    expect(s['arc+beam.tetherDamage']).toBe(synergy('beam', 'tether-web').t.sheet.stats['arc+beam.tetherDamage'] + modOf('x:arc+beam/dense-web', 2, 'arc+beam.tetherDamage'));
    crowd(f, 12, 2);
    collect(f, 30);
    const first = f.links.find((l) => l.kind === 'tether')!;
    expect(first).toBeDefined();
    collect(f, Math.round(60 * s['arc+beam.tetherTime'] * 3));
    expect(f.links.some((l) => l.id === first.id)).toBe(true);
  });

  test('synergy Focal Tether: tethers spare their ends and pour their damage into the bolt\'s first target; its bar raises the Lock bonus', () => {
    const { f, t } = synergy('beam', 'focal-tether', times(2, 'x:arc+beam/focal-lock'));
    expect(t.sheet.stats['arc+beam.lockDamage']).toBe(synergy('beam', 'focal-tether').t.sheet.stats['arc+beam.lockDamage'] + modOf('x:arc+beam/focal-lock', 2, 'arc+beam.lockDamage'));
    const { target, others } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 2);
    const link = hits(evs).filter((e) => e.cause === 'link');
    expect(link.length).toBeGreaterThan(0);
    expect(link.every((e) => e.enemy === target.id && e.name === 'arc+beam.focal')).toBe(true);
    expect(link.some((e) => others.some((o) => o.id === e.enemy))).toBe(false);
  });
});

describe('arc+gunner: Rapid Bolts', () => {
  // The Gunner on a slow gun adds salvos, not a faster stream (ENEMIES_BUILD.md "The six guns").
  test('gateway: salvos of arc+gunner.salvo bolts at arc+gunner.salvoDamage each, grown by the wind-up (gunner.windUp), never fire rate; the lane raises the growth', () => {
    const { t } = build('arc', { secondary: 'gunner' });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc+gunner.salvo']).toBe(true);
    expect(t.sheet.has['gunner.windUp']).toBeFalsy();                       // the Gunner's own wind-up raises fire rate
    expect(s['arc+gunner.salvo']).toBe(2);
    expect(s['arc+gunner.salvoDamage']).toBe(50);
    expect(s.rate).toBeCloseTo(build('arc').t.sheet.stats.rate, 9);
    laneTest('gunner', 'gunner.windUp');
  });

  test('gateway in the fight: the attacks keep the Arc\'s rate, each brings the salvo\'s other bolts, and the bolts grow to +gunner.windUp at full wind-up', () => {
    const { f, t } = build('arc', { level: L, secondary: 'gunner', nodes: times(5, 'x:arc+gunner/lane') });
    const s = t.sheet.stats;
    const { target } = crowd(f, 12, 2);
    const early = collect(f, 60 * 2);
    collect(f, Math.round(60 * s['gunner.windTime']));
    const late = collect(f, 60 * 2);
    const mine = (evs: FightEvent[], cause: string) => evs.filter((e) => e.type === 'fire' && e.tower === t.id && e.cause === cause).length;
    for (const evs of [early, late]) {
      expect(Math.abs(mine(evs, 'attack') / 2 - s.rate)).toBeLessThanOrEqual(0.5 + 1e-9);
      expect(Math.abs(mine(evs, 'repeat') - mine(evs, 'attack') * (s['arc+gunner.salvo'] - 1))).toBeLessThanOrEqual(s['arc+gunner.salvo']);
    }
    expect(mine(late, 'attack')).toBeLessThanOrEqual(mine(early, 'attack') + 1);  // no faster stream
    const bolt = s.damage * s['arc+gunner.salvoDamage'] / 100 * (1 + s['gunner.windUp'] / 100);
    const on = hits(late).filter((e) => e.enemy === target.id && (e.cause === 'attack' || e.cause === 'repeat'));
    expect(on.length).toBeGreaterThan(4);
    for (const h of on) expect(near(h.type === 'crit' ? h.amount / s.critMult : h.amount, bolt)).toBe(true);
    // every bolt of the salvo jumps
    const salvoBolt = late.find((e) => e.type === 'fire' && e.tower === t.id && e.cause === 'repeat')!;
    expect(boltJumps(late, salvoBolt.time).length).toBeGreaterThan(0);
  });

  test('synergy Hammer Bolt: every gunner.nth bolt deals x arc+gunner.hammerMult x gunner.countPower and jumps arc+gunner.hammerJumps more times', () => {
    const { f, t } = synergy('gunner', 'hammer-bolt', times(2, 'x:arc+gunner/heavy-hammer'));
    const s = t.sheet.stats;
    expect(near(s['arc+gunner.hammerMult'], synergy('gunner', 'hammer-bolt').t.sheet.stats['arc+gunner.hammerMult'] + modOf('x:arc+gunner/heavy-hammer', 2, 'arc+gunner.hammerMult'))).toBe(true);
    expect(s['gunner.nth']).toBeGreaterThanOrEqual(2);
    const { target } = crowd(f, 12, 8, 0.25);
    collect(f, Math.round(60 * (s['gunner.windTime'] + 0.5)));            // full wind-up: every bolt has the same size
    const evs = collect(f, 60 * 4);
    const fires = evs.filter((e) => e.type === 'fire');
    const hammers = fires.filter((e) => e.name === 'arc+gunner.hammer');
    expect(hammers.length).toBeGreaterThan(0);
    expect(Math.abs(hammers.length - fires.length / s['gunner.nth'])).toBeLessThanOrEqual(1);
    const bolt = s.damage * s['arc+gunner.salvoDamage'] / 100 * (1 + s['gunner.windUp'] / 100);
    for (const h of hammers) {
      const a = hits(evs).find((e) => e.time === h.time && e.enemy === target.id && (e.cause === 'attack' || e.cause === 'repeat'))!;
      const plain = a.type === 'crit' ? a.amount / s.critMult : a.amount;
      expect(near(plain, bolt * s['arc+gunner.hammerMult'] * s['gunner.countPower'] / 100)).toBe(true);
      expect(at(evs, h.time).filter((e) => e.type === 'chain' && e.name === 'arc.chain').length).toBe(s['arc.chainJumps'] + s['arc+gunner.hammerJumps']);
    }
  });

  test('synergy Scatter Volley: each shot also fires arc+gunner.scatter bolts at other enemies (arc+gunner.scatterShare of the damage), each with its own chain', () => {
    const { f, t } = synergy('gunner', 'scatter-volley', times(2, 'x:arc+gunner/strong-scatter'));
    const s = t.sheet.stats;
    expect(s['arc+gunner.scatterShare']).toBe(synergy('gunner', 'scatter-volley').t.sheet.stats['arc+gunner.scatterShare'] + modOf('x:arc+gunner/strong-scatter', 2, 'arc+gunner.scatterShare'));
    expect(s['arc+gunner.scatter']).toBeGreaterThanOrEqual(1);
    const { target } = crowd(f, 12, 4);
    const evs = collect(f, 60 * 2);
    const atts = attackHits(evs).filter((e) => e.enemy === target.id);
    expect(atts.length).toBeGreaterThan(2);
    const plain = (e: FightEvent) => e.type === 'crit' ? e.amount / s.critMult : e.amount;
    for (const a of atts) {
      // the volley leaves with the attack; the salvo's other bolt follows a moment later (not in this tick)
      const reps = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'repeat');
      expect(reps.length).toBe(s['arc+gunner.scatter']);
      expect(new Set([a.enemy, ...reps.map((r) => r.enemy)]).size).toBe(1 + s['arc+gunner.scatter']);
      // the attack's bolt is a salvo bolt (arc+gunner.salvoDamage); the volley's are shares of the whole damage
      for (const r of reps) expect(near(plain(r), plain(a) / (s['arc+gunner.salvoDamage'] / 100) * s['arc+gunner.scatterShare'] / 100)).toBe(true);
      const jumps = at(evs, a.time).filter((e) => e.type === 'chain' && e.name === 'arc.chain').length;
      expect(jumps).toBeGreaterThanOrEqual(1 + s['arc+gunner.scatter']);
    }
  });

  test('synergy Scatter Volley: an enemy alone in range takes only the salvo (no volley)', () => {
    const { f } = synergy('gunner', 'scatter-volley');
    const tgt = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60);
    const atts = attackHits(evs);
    expect(atts.length).toBeGreaterThan(0);
    expect(hits(evs).some((e) => e.cause === 'repeat' && atts.some((a) => a.time === e.time))).toBe(false);
    expect(hits(evs).every((e) => e.cause !== 'repeat' || e.enemy === tgt.id)).toBe(true);
  });
});

describe('arc+missile: Homing Bolts', () => {
  test('gateway (arc+missile.seek): leftover jumps fly on as homing sparks within missile.seekReach with missile.carryDamage of a jump', () => {
    const { f, t } = build('arc', { secondary: 'missile' });
    const s = t.sheet.stats;
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const far = f.spawn('mite', { d: 9.8, hp: 1e12, speed: 0, armor: 0 });    // beyond jump range, within spark reach
    expect(units(s['arc.chainRange'])).toBeLessThan(2.8);
    expect(units(s['missile.seekReach'])).toBeGreaterThan(2.8);
    const evs = collect(f, 60 * 2);
    expect(attackHits(evs).some((e) => e.enemy === target.id)).toBe(true);
    const sp = hits(evs).filter((e) => e.cause === 'projectile' && e.enemy === far.id);
    expect(sp.length).toBeGreaterThan(0);
    const dmg = s.damage * (s['arc.chainShare'] / 100) * s['missile.carryDamage'] / 100;
    expect(sp.some((h) => near(h.amount, dmg) || near(h.amount, dmg * s.critMult))).toBe(true);
  });

  test('lane: spark reach (missile.seekReach)', () => laneTest('missile', 'missile.seekReach', 'pct'));

  test('synergy Hunter Swarm: every bolt launches arc+missile.swarm sparks at other enemies; each starts a chain; its bar raises spark damage', () => {
    const { f, t } = synergy('missile', 'hunter-swarm', times(2, 'x:arc+missile/hunter-sparks'));
    const s = t.sheet.stats;
    expect(s['arc+missile.swarm']).toBe(modOf('x:arc+missile/hunter-swarm', 1, 'arc+missile.swarm'));
    expect(s['missile.carryDamage']).toBe(synergy('missile', 'hunter-swarm').t.sheet.stats['missile.carryDamage'] + modOf('x:arc+missile/hunter-sparks', 2, 'missile.carryDamage'));
    crowd(f, 12, 6, 0.4);
    const evs = collect(f, 60 * 2);
    const fires = evs.filter((e) => e.type === 'fire').length;
    const spark = hits(evs).filter((e) => e.cause === 'projectile');
    const hunt = hits(evs).filter((e) => e.name === 'arc+missile.hunterSwarm' && e.cause === 'chain');
    expect(spark.length).toBeGreaterThanOrEqual((fires - 1) * s['arc+missile.swarm']);
    expect(hunt.length).toBeGreaterThan(0);
  });

  test('synergy Pursuit Lock: leftover jumps strike the first target with arc+missile.lockShare of the jump damage', () => {
    const { f, t } = synergy('missile', 'pursuit-lock', times(2, 'x:arc+missile/hard-pursuit'));
    const s = t.sheet.stats;
    expect(s['arc+missile.lockShare']).toBe(synergy('missile', 'pursuit-lock').t.sheet.stats['arc+missile.lockShare'] + modOf('x:arc+missile/hard-pursuit', 2, 'arc+missile.lockShare'));
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const back = at(evs, a.time).filter((e) => e.type === 'hit' && e.cause === 'chain' && e.enemy === target.id);
    expect(back.length).toBe(s['arc.chainJumps']);
    for (const b of back) expect(near(b.amount, a.amount * s['arc.chainShare'] / 100 * s['arc+missile.lockShare'] / 100)).toBe(true);
    expect(hits(evs).some((e) => e.cause === 'projectile')).toBe(false);    // no sparks: the leftovers turned back
  });
});

/** Enemies across the lane at the tower's lane distance: on one line from the tower through the lane. */
function across(f: FightTest) {
  f.spawn('brute', { d: 12.01, off: 0, hp: 1e12, speed: 0, armor: 0 });
  for (const off of [-0.6, -0.4, -0.2, 0.2, 0.4, 0.6]) f.spawn('mite', { d: 12, off, hp: 1e12, speed: 0, armor: 0 });
}

describe('arc+railgun: Piercing Bolts', () => {
  test('gateway (arc+railgun.lance): every jump pierces railgun.passes enemies on its line, losing railgun.passLoss each', () => {
    const { f, t } = build('arc', { secondary: 'railgun' });
    const s = t.sheet.stats;
    expect(s['railgun.passes']).toBe(2);
    f.setTargeting(t.id, 'strong');
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.35, hp: 1e9, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.95, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    // jump 1 to the nearer mite, jump 2 across the brute to the other: the lance pierces the brute on the way
    const lanced = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain' && e.enemy === target.id);
    const jump = a.amount * s['arc.chainShare'] / 100;
    expect(lanced.length).toBe(1);
    expect(near(lanced[0].amount, jump * (1 - s['railgun.passLoss'] / 100))).toBe(true);
  });

  test('lane: lances lose less (railgun.passLoss)', () => laneTest('railgun', 'railgun.passLoss'));

  test('synergy Lance Chain: jumps twice as far and lances lose nothing; its bar raises jump range', () => {
    const { f, t } = synergy('railgun', 'lance-chain', times(2, 'x:arc+railgun/long-lances'));
    const s = t.sheet.stats;
    expect(s['railgun.passLoss']).toBe(0);
    expect(s['arc.chainRange']).toBeGreaterThan(synergy('railgun', 'lance-chain').t.sheet.stats['arc.chainRange']);
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.0, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 11.2, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ch = boltJumps(evs, a.time);
    const jump = a.amount * s['arc.chainShare'] / 100;
    expect(ch.length).toBeGreaterThan(0);
    for (const h of ch) expect(near(h.amount, jump)).toBe(true);
  });

  test('synergy Breach Bolt: the bolt pierces every enemy on its line; the chain starts from the last; its bar raises jump damage', () => {
    const { f, t } = synergy('railgun', 'breach-bolt', times(2, 'x:arc+railgun/breach-current'));
    expect(t.sheet.stats['arc.chainShare']).toBe(synergy('railgun', 'breach-bolt').t.sheet.stats['arc.chainShare'] + modOf('x:arc+railgun/breach-current', 2, 'arc.chainShare'));
    across(f);
    const evs = collect(f, 30);
    const fire = evs.find((e) => e.type === 'fire')!;
    const atts = attackHits(at(evs, fire.time));
    expect(atts.length).toBeGreaterThanOrEqual(4);
    const firstChain = at(evs, fire.time).find((e) => e.type === 'chain' && e.name === 'arc.chain')!;
    const last = f.enemy(atts[atts.length - 1].enemy)!;
    expect(near(firstChain.x, last.x) && near(firstChain.y, last.y)).toBe(true);
  });
});

/** The charge a tower holds on an enemy, read through a throwaway probe mechanic is not possible from outside the
 *  fight; EnemyView.charge shows the fullest meter (value / max), which is enough with one tower. */
function chargeOfView(f: FightTest, t: TowerView, id: number): number {
  const e = f.enemy(id);
  return e ? e.charge * t.sheet.stats['arc.chargeMax'] : 0;
}
void chargeOf;

/* ---------------------------------------------------------------- the rhythm (ENEMIES_BUILD.md "The six guns"; src/rpg/model/band.ts) */

describe('p:arc: the rhythm band', () => {
  const W = WEAPONS.arc;
  const band = W.band!;
  const formBand = (id: string) => W.primary.find((n) => n.id === id)!.band;
  const S = (t: TowerView, k: string) => t.sheet.stats[k];

  test('level 1: 2.5 bolts a second of 130, range 2.75 tiles, 5 jumps at 50% within 1.5 tiles, shields take double', () => {
    const { t } = build('arc', { level: 1 });
    expect(S(t, 'rate')).toBeCloseTo(2.5, 9);
    expect(S(t, 'damage')).toBeCloseTo(130, 9);
    expect(units(S(t, 'range'))).toBeCloseTo(2.75, 9);
    expect(S(t, 'arc.chainJumps')).toBe(5);
    expect(S(t, 'arc.chainShare')).toBe(50);
    expect(units(S(t, 'arc.chainRange'))).toBeCloseTo(1.5, 9);
    expect(S(t, 'shieldMult')).toBe(2);
    expect(band).toEqual({ min: 2.5, max: 4 });
  });

  test('the Speed lane is half fire rate, half damage; full, it keeps the plain Arc inside its band', () => {
    const s0 = build('arc', { level: L }).t.sheet.stats;
    const { t } = build('arc', { level: L, nodes: times(10, 'p:arc/speed') });
    const k = 1 + modOf('p:arc/speed', 10, 'rate') / 100;
    expect(modOf('p:arc/speed', 10, 'damage')).toBe(modOf('p:arc/speed', 10, 'rate'));
    expect(S(t, 'rate')).toBeCloseTo(s0.rate * k, 9);
    // a 'pct' mod: it adds to the level's own damage growth (both are shares of the base damage)
    expect(S(t, 'damage') - s0.damage).toBeCloseTo(W.base.damage * modOf('p:arc/speed', 10, 'damage') / 100, 6);
    expect(S(t, 'rate')).toBeLessThanOrEqual(band.max);
    expect(t.sheet.lines.find((l) => l.id === 'rate')!.text).not.toMatch(/fastest/);
  });

  test('the forms: Chain Lightning in the gun\'s band; Heavy Arc and Arc Network slower, each in its own band', () => {
    const cases: [string, number, number][] = [['p:arc/chain-lightning', 2.5, 105], ['p:arc/high-voltage', 1.75, 600], ['p:arc/tesla-network', 1.9, 107]];
    for (const [form, rate, damage] of cases) {
      const fb = formBand(form) ?? band;
      const one = build('arc', { level: 12, nodes: [form] }).t;
      const plain = build('arc', { level: 12 }).t;
      expect(S(one, 'rate')).toBeCloseTo(rate, 9);
      expect(Math.abs(S(one, 'damage') / S(plain, 'damage') * 130 - damage)).toBeLessThan(3);   // the ladder, to a few points
      expect(fb.min).toBeCloseTo(rate, 9);
      const full = build('arc', { level: L, nodes: [form, ...times(10, 'p:arc/speed')] }).t;
      expect(S(full, 'rate')).toBeGreaterThanOrEqual(fb.min - 1e-9);
      expect(S(full, 'rate')).toBeLessThanOrEqual(fb.max + 1e-9);
      expect(S(full, BAND_KEYS.min)).toBe(fb.min);
      expect(S(full, BAND_KEYS.max)).toBe(fb.max);
    }
    expect(formBand('p:arc/high-voltage')).toEqual({ min: 1.75, max: 2.8 });
    expect(formBand('p:arc/tesla-network')).toEqual({ min: 1.9, max: 3 });
    expect(formBand('p:arc/chain-lightning')).toBeUndefined();
  });

  test('a build above the band (a stand-in Speed lane of +30% a step): fire rate stops at 4, the rest is damage per bolt, and the sheet says so', () => {
    // No Arc a player can build today buys more than 4 bolts a second; a stand-in catalogue shows what the band does.
    const fast: typeof WEAPONS = { ...WEAPONS, arc: { ...W, primary: W.primary.map((n) => n.id !== 'p:arc/speed' ? n : {
      ...n, ranks: n.ranks.map((r, i) => ({ ...r, mods: [{ stat: 'rate', op: 'pct' as const, value: 30 * (i + 1) }] })),
    }) } };
    const M = createModel({ weapons: fast, pairs: PAIRS, rules: RULES, elements: ELEMENTS });
    const U = createModel({ weapons: { ...fast, arc: { ...fast.arc!, band: undefined } }, pairs: PAIRS, rules: RULES, elements: ELEMENTS });
    let b = M.setLevel(M.newBuild('arc'), L);
    for (let k = 0; k < 10; k++) b = M.buy(b, 'p:arc/speed')!;
    const sh = M.sheet(b), u = U.sheet(b).stats;
    expect(sh.stats[BAND_KEYS.bought]).toBeGreaterThan(band.max);
    expect(sh.stats.rate).toBeCloseTo(band.max, 9);
    expect(sh.stats.rate * sh.stats.damage).toBeCloseTo(u.rate * u.damage, 6);
    expect(sh.lines.find((l) => l.id === 'rate')!.text).toContain(`${Math.round((sh.stats[BAND_KEYS.bought] / band.max - 1) * 100)}% damage per shot`);
  });

  test('in the fight a live fire-rate boost cannot break the band: five times the rate fires 4 bolts a second, the rest is damage per bolt', () => {
    const chain = ARC.find((m) => m.id === 'arc.chain')!;
    const boost = { ...chain, hooks: { ...chain.hooks, modify(_ctx: unknown, lv: { rate: number }) { lv.rate *= 5; } } } as MechanicImpl<any>;
    const f = createTestFight({ seed: 7, mechanics: [boost, ...ARC.filter((m) => m.id !== 'arc.chain')], startGold: 100000 });
    const [c, r] = tileNear(f, 12);
    const p = f.place('arc', c, r);
    if (!p.ok) throw new Error(p.reason);
    const t = p.tower;
    const tg = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const T = 10;
    const evs = collect(f, 60 * T);
    const attacks = evs.filter((e) => e.type === 'fire' && e.cause === 'attack' && e.tower === t.id);
    expect(attacks.length / T).toBeLessThanOrEqual(band.max + 0.1);
    expect(attacks.length / T).toBeGreaterThanOrEqual(band.max - 0.1);
    const want = S(t, 'damage') * S(t, 'rate') * 5 / band.max;
    const on = attackHits(evs).filter((e) => e.enemy === tg.id);
    expect(on.length).toBeGreaterThan(10);
    for (const h of on) expect(near(h.type === 'crit' ? h.amount / S(t, 'critMult') : h.amount, want)).toBe(true);
  });

  test('with the Gunner as second weapon the Arc fires salvos inside its band: attacks a second stay in it, bolts a second double', () => {
    const { f, t } = build('arc', { level: L, secondary: 'gunner', nodes: [...times(10, 'p:arc/speed'), ...times(5, 'x:arc+gunner/lane'), 'x:arc+gunner/scatter-volley'] });
    crowd(f, 12, 6);
    const T = 8;
    const evs = collect(f, 60 * T).filter((e) => e.type === 'fire' && e.tower === t.id);
    const att = evs.filter((e) => e.cause === 'attack').length / T;
    expect(att).toBeLessThanOrEqual(band.max + 0.15);
    expect(att).toBeGreaterThanOrEqual(band.min - 0.15);
    const salvo = evs.filter((e) => e.name === 'arc+gunner.salvo').length / T;
    expect(Math.abs(salvo - att * (S(t, 'arc+gunner.salvo') - 1))).toBeLessThan(0.3);
  });

  test('a cloaked enemy is never jumped to, nor sparked at: Death Spark and the homing sparks skip it', () => {
    // Death Spark: the only other enemy in jump range is hidden; no spark leaves
    const { f, t } = build('arc', { level: L, nodes: ['p:arc/tesla-network', 'p:arc/death-spark'] });
    const { others } = crowd(f, 12, 4, 0.3);
    collect(f, 40);
    void t;
    const victim = others[0];
    const hide = f.spawn('mite', { d: 12.6 - 0.3 + 0.1, hp: 1e12, speed: 0, armor: 0 });
    (hide as { hidden: number }).hidden = 1;
    for (const o of [...others.slice(1)]) (o as { hp: number }).hp = 1e12;
    (victim as { hp: number }).hp = 0.001;
    const evs = collect(f, 20);
    expect(hits(evs).some((e) => e.enemy === hide.id && (e.cause === 'chain' || e.cause === 'projectile'))).toBe(false);
    // Homing Bolts: the only enemy beyond jump range is hidden; no leftover jump flies at it as a spark
    const m = build('arc', { secondary: 'missile' });
    m.f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const far = m.f.spawn('mite', { d: 9.8, hp: 1e12, speed: 0, armor: 0 });
    (far as { hidden: number }).hidden = 1;
    const ev2 = collect(m.f, 60 * 2);
    expect(attackHits(ev2).length).toBeGreaterThan(0);
    expect(ev2.some((e) => e.enemy === far.id && e.cause === 'projectile')).toBe(false);
    // the jumps of the bolt itself (the core's chain) never reach it either
    expect(hits(evs).concat(hits(ev2)).some((e) => e.cause === 'chain' && (e.enemy === hide.id || e.enemy === far.id))).toBe(false);
  });
});

/* ---------------------------------------------------------------- with everyone's mechanics */

describe('the whole registry', () => {
  test('Arc builds and Arc mastery pairings fight real waves with every implementer\'s mechanics on', () => {
    const f = createTestFight({ seed: 21, startGold: 1e6 });
    const builds: [WeaponId, WeaponId | null, string[]][] = [
      // the lane's first towers are the weakest: every tower meets enemies
      ['gunner', 'arc', []],
      ['arc', 'railgun', ['p:arc/high-voltage', 'x:arc+railgun/breach-bolt']],
      ['arc', 'beam', ['p:arc/high-voltage', 'p:arc/overload', 'x:arc+beam/tether-web', 'x:arc+beam/dense-web']],
      ['arc', null, ['p:arc/tesla-network', 'p:arc/lingering-charge', ...times(2, 'p:arc/death-spark'), ...times(3, 'p:arc/speed')]],
      ['arc', 'missile', ['p:arc/chain-lightning', 'p:arc/rebound', 'x:arc+missile/hunter-swarm']],
      ['arc', 'cannon', ['p:arc/chain-lightning', ...times(3, 'p:arc/spread'), 'x:arc+cannon/chain-demolition', ...times(2, 'x:arc+cannon/bigger-blasts')]],
    ];
    builds.forEach(([w, sec, nodes], k) => {
      const [c, r] = tileNear(f, 6 + k * 3);
      const p = f.place(w, c, r);
      if (!p.ok) throw new Error(p.reason);
      f.setLevel(p.tower.id, 25);
      if (sec) { const q = f.pickSecondary(p.tower.id, sec); if (!q.ok) throw new Error(q.reason); }
      for (const n of nodes) { const b = f.buy(p.tower.id, n); if (!b.ok) throw new Error(`${n}: ${b.reason}`); }
    });
    f.callWave();
    const t0 = performance.now();
    for (let k = 0; k < 60 * 90 && !f.over; k++) { f.step(); f.drainEvents(); if (f.canCall && k % 600 === 0) f.callWave(); }
    expect(performance.now() - t0).toBeLessThan(20000);
    expect(f.stats.kills).toBeGreaterThan(20);
    expect(f.towers.filter((t) => t.dealt > 0).length).toBeGreaterThanOrEqual(3);
  });
});

/* ---------------------------------------------------------------- coverage */

describe('coverage', () => {
  test('every arc.* and arc+* mechanic id is implemented; every arc stat is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics');
    const files: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.ts') && n !== 'examples.ts') files.push(p); } };
    walk(join(dir, 'arc'));
    const cov = coverage(ARC, files.map((p) => readFileSync(p, 'utf8')));
    const mine = cov.mechanics.filter((m) => m.id.startsWith('arc.') || m.id.startsWith('arc+'));
    const missing = mine.filter((m) => !m.implemented).map((m) => m.id);
    console.log(`arc mechanics ${mine.length - missing.length}/${mine.length}; missing: ${missing.join(', ') || 'none'}`);
    expect(cov.unknown).toEqual([]);
    expect(missing).toEqual([]);
    expect(cov.unreadStats.filter((id) => id.startsWith('arc.') || id.startsWith('arc+'))).toEqual([]);
  });
});

/* ---------------------------------------------------------------- arc+plasma: Plasma Bolts */
// Plasma's lent fields are laid by this pairing (mechanics/arc/plasma.ts) with lendField and paid by plasma.lend
// (the Plasma folder's, mechanics/plasma): the fights here register both.

describe('arc+plasma: Plasma Bolts', () => {
  const pl = [...PLASMA_MECHS];
  const END = 'arc+plasma.end', CHAINED = 'arc+plasma.fieldChain';
  const zoneHits = (evs: FightEvent[], id: number, name: string) => hits(evs).filter((h) => h.enemy === id && h.cause === 'zone' && h.name === name);
  const syn = (key: string, more: string[] = []) => build('arc', { level: L, secondary: 'plasma', nodes: [`x:arc+plasma/${key}`, ...more], extra: pl });
  const firstPay = (hs: FightEvent[]) => hs.filter((h) => h.time === Math.min(...hs.map((x) => x.time)));

  test('gateway (arc+plasma.end): the last enemy of the chain stands in a lent field of plasma.lendShare of the hit a second, radius arc+plasma.radius + arc+plasma.radiusPerJump x jumps, for plasma.lendTime', () => {
    const { f, t } = build('arc', { secondary: 'plasma', extra: pl });
    const s = t.sheet.stats;
    expect(t.sheet.has[END]).toBe(true);
    expect(t.sheet.has['plasma.lend']).toBe(true);
    const { target, others } = crowd(f, 12, s['arc.chainJumps']);
    const evs = collect(f, 1);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const z = f.fields.filter((x) => x.look === END);
    expect(z.length).toBe(1);
    const last = f.enemy(others[s['arc.chainJumps'] - 1].id)!;
    expect(near(z[0].x, last.x) && near(z[0].y, last.y)).toBe(true);
    expect(near(z[0].r, units(s['arc+plasma.radius'] + s['arc+plasma.radiusPerJump'] * s['arc.chainJumps']))).toBe(true);
    expect(near(z[0].until - z[0].born, s['plasma.lendTime'])).toBe(true);
    collect(f, 20, evs);
    const hs = firstPay(zoneHits(evs, last.id, END));
    expect(hs.length).toBe(1);
    expect(near(hs[0].amount, a.amount * s['plasma.lendShare'] / 100 * FIELD_TICK)).toBe(true);
    expect(hs[0].source).toBe('secondary');
  });

  test('gateway: a bolt that makes no jump leaves its field on the target itself, radius arc+plasma.radius; at most one field every plasma.lendGuard', () => {
    const { f, t } = build('arc', { secondary: 'plasma', extra: pl });
    const s = t.sheet.stats;
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const born = new Map<number, number>();
    const evs: FightEvent[] = [];
    for (let k = 0; k < 60 * 3; k++) { collect(f, 1, evs); for (const z of f.fields) if (z.look === END && !born.has(z.id)) born.set(z.id, z.born); }
    const bolts = attackHits(evs).filter((e) => e.enemy === target.id).length;
    const laid = [...born.values()].sort((p, q) => p - q);
    expect(laid.length).toBeGreaterThan(1);
    expect(laid.length).toBeLessThan(bolts);                 // the Arc fires faster than one field every plasma.lendGuard
    for (let k = 1; k < laid.length; k++) expect(laid[k] - laid[k - 1]).toBeGreaterThanOrEqual(s['plasma.lendGuard'] - 1e-9);
    const z = f.fields.find((x) => x.look === END)!;
    expect(near(z.x, f.enemy(target.id)!.x) && near(z.y, f.enemy(target.id)!.y)).toBe(true);
    expect(near(z.r, units(s['arc+plasma.radius']))).toBe(true);
  });

  test('lane: end field +plasma.lendShare (Plasma\'s general lane)', () => {
    const s0 = build('arc', { level: L, secondary: 'plasma' }).t.sheet.stats;
    const s = build('arc', { level: L, secondary: 'plasma', nodes: times(5, 'x:arc+plasma/lane') }).t.sheet.stats;
    expect(s['plasma.lendShare']).toBe(s0['plasma.lendShare'] + modOf('x:arc+plasma/lane', 5, 'plasma.lendShare'));
  });

  test('synergy Field Chain: every other enemy of the chain stands in a field of radius arc+plasma.radius at arc+plasma.chainShare of the end field; its bar raises it', () => {
    const { f, t } = syn('field-chain', times(2, 'x:arc+plasma/strong-chain-fields'));
    const s = t.sheet.stats;
    expect(t.sheet.has[CHAINED]).toBe(true);
    expect(s['arc+plasma.chainShare']).toBe(modOf('x:arc+plasma/field-chain', 1, 'arc+plasma.chainShare') + modOf('x:arc+plasma/strong-chain-fields', 2, 'arc+plasma.chainShare'));
    const { target, others } = crowd(f, 12, s['arc.chainJumps']);
    const evs = collect(f, 1);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const chained = f.fields.filter((x) => x.look === CHAINED);
    expect(chained.length).toBe(s['arc.chainJumps']);       // the first target and every enemy a jump reached but the last
    expect(f.fields.filter((x) => x.look === END).length).toBe(1);
    const on = [target, ...others.slice(0, s['arc.chainJumps'] - 1)];
    for (const e of on) expect(chained.some((z) => near(z.x, f.enemy(e.id)!.x) && near(z.y, f.enemy(e.id)!.y) && near(z.r, units(s['arc+plasma.radius'])))).toBe(true);
    collect(f, 20, evs);
    const hs = firstPay(zoneHits(evs, target.id, CHAINED));
    expect(hs.length).toBe(1);
    expect(near(hs[0].amount, a.amount * s['plasma.lendShare'] / 100 * s['arc+plasma.chainShare'] / 100 * FIELD_TICK)).toBe(true);
  });

  test('synergy Disruptor Bolt: spare jumps return to the first target with arc.chainShare of the hit, keeping its shield down arc+plasma.returnDisrupt each; Rebound leaves the sheet; its bar raises it', () => {
    const { f, t } = syn('disruptor-bolt', times(2, 'x:arc+plasma/held-disruption'));
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.rebound']).toBeFalsy();
    const s0 = build('arc', { level: L, secondary: 'plasma' }).t.sheet.stats;
    expect(s['arc.chainShare']).toBe(s0['arc.chainShare'] + modOf('x:arc+plasma/disruptor-bolt', 1, 'arc.chainShare'));
    expect(near(s['arc+plasma.returnDisrupt'], modOf('x:arc+plasma/disruptor-bolt', 1, 'arc+plasma.returnDisrupt') + modOf('x:arc+plasma/held-disruption', 2, 'arc+plasma.returnDisrupt'))).toBe(true);
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0, shield: 1e12 });
    const evs = collect(f, 1);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const back = at(evs, a.time).filter((e) => e.type === 'hit' && e.cause === 'chain' && e.enemy === target.id);
    expect(back.length).toBe(s['arc.chainJumps']);
    for (const b of back) expect(near(b.amount, a.amount * s['arc.chainShare'] / 100)).toBe(true);
    collect(f, 1);                                           // EnemyView.disrupted is brought up to date each tick
    const d = f.enemy(target.id)!.disrupted ?? 0;
    const want = s['arc.chainJumps'] * s['arc+plasma.returnDisrupt'];
    expect(d).toBeGreaterThan(want - 0.1);
    expect(d).toBeLessThanOrEqual(want + 1e-9);
  });

  test('without Plasma as its second weapon the Arc is the same gun: same sheet, same fight, whether Plasma\'s mechanics are registered or not', () => {
    for (const secondary of [undefined, 'cannon'] as (WeaponId | undefined)[]) {
      const a = build('arc', { level: L, secondary });
      const b = build('arc', { level: L, secondary, extra: pl });
      expect(b.t.sheet.stats).toEqual(a.t.sheet.stats);
      expect(Object.keys(b.t.sheet.has).some((k) => k.startsWith('plasma') || k.startsWith('arc+plasma'))).toBe(false);
      const run = (x: Setup) => { crowd(x.f, 12, 4, 0.35, 3e4); x.f.spawn('mite', { d: 11, hp: 1e9, speed: 0, armor: 0, shield: 400 }); return collect(x.f, 60 * 4); };
      const ea = run(a), eb = run(b);
      expect(eb).toEqual(ea);
      expect(b.f.fields.length).toBe(0);
      expect(b.f.stateHash?.()).toBe(a.f.stateHash?.());
    }
  });
});
