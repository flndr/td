// Test harness for ability modules: a small stand-alone AbilityCtx (no game.ts), so a family module can be
// written and unit-tested against the hook signatures before the simulation core has put the call sites in.
//
//   const h = harness();
//   const t = h.tower('shooter', { paths: [2, 0, 0], at: [3, 4] });   // stats from config + the tower's stats hooks
//   const e = h.enemy('brute', { x: 3.5, y: 2.5 });                     // or { d: 4.2 } along the lane
//   h.hit(t, e, 10);                                                     // ctx.hurt with t's preHit/hit/kill hooks
//   h.step(1);                                                           // runs t.hk.step hooks for 1 s (60 steps)
//   expect(h.fx.count('ability_shooter.volley.5')).toBe(1);
//
// What it does NOT do: move enemies, fire towers by itself (call h.fire(t) to run the family fire or the
// minimal base fire below), waves, economy beyond counters. Semantics follow FINAL.md and BUILD_PLAN.md; the
// real numbers come from game.ts once the simulation core is done, so assert behaviour and ratios, not exact
// balance. Owner: architect; the simulation-core agent keeps it in step with game.ts (same hurt() order).
import { buildPath } from '../src/path';
import { baseMods, COLS, ROWS, MAX_SLOW, SPLASH_SOFTCAP, TOWERS, TRACK_STEP, ENEMIES, mulberry32 } from '../src/config';
import type { EnemyId, FxSink, Mods, PathIx, TargetMode, Tower, TowerId, TowerStats, Zone } from '../src/types';
import {
  AB_SLOTS, EMPTY_HOOKS, PCT_HIT_MUL, F_CRIT, F_DOT, F_FORCECRIT, F_HALFARMOR, F_NOHOOK, F_PIERCE,
  type AbilityCtx, type HitMod, type SimEnemy, type SimShell, type SimTower, type SimZone, type TowerHooks,
} from '../src/abilities/api';
import { buildHooks, FAMILY_MODULES } from '../src/abilities/registry';
import { armorNow, exposedMul, resetStatuses } from '../src/abilities/statuses';
import { enemyAgeFields, towerAgeFields } from '../src/data/entity';
import { formId, SHOT_LOOK } from '../src/data/ages';
import type { AgeIx } from '../src/types';

export interface FxLog extends FxSink { calls: Record<string, number>; count(k: string): number; abilities: string[] }

function fxLog(): FxLog {
  const calls: Record<string, number> = {};
  const inc = (k: string) => { calls[k] = (calls[k] ?? 0) + 1; };
  const abilities: string[] = [];
  return {
    calls, abilities, count: (k) => calls[k] ?? 0,
    tracer() { inc('tracer'); }, beam() { inc('beam'); }, bolt() { inc('bolt'); }, ring() { inc('ring'); },
    blast() { inc('blast'); }, hit() { inc('hit'); }, death() { inc('death'); }, spawn() { inc('spawn'); },
    leak() { inc('leak'); }, text() { inc('text'); }, shake() { inc('shake'); }, towerEvent(_t, k) { inc('ev_' + k); },
    worldAge() { inc('worldAge'); }, ability(tier) { inc('ability'); inc('ability_' + tier); abilities.push(tier); },
  };
}

export interface Harness {
  ctx: AbilityCtx & { time: number; wave: number; waveActive: boolean; full: boolean; worldAge: AgeIx };
  fx: FxLog;
  sounds: string[];
  towers: SimTower[];
  enemies: SimEnemy[];
  zones: SimZone[];
  shells: SimShell[];
  gold: number; xp: number; epics: number; deferred: SimEnemy[];
  /** A tower of `family` at tile `at` with ability `paths`; stats = config base + levels + its stats hooks. */
  tower(family: TowerId, o?: { paths?: [number, number, number]; at?: [number, number]; lv?: [number, number, number]; age?: AgeIx; mode?: TargetMode }): SimTower;
  /** Recomputes stats and hook tables of every tower (stats hooks, then aura hooks). */
  recompute(): void;
  enemy(type: EnemyId, o?: { x?: number; y?: number; d?: number; off?: number; hp?: number; armor?: number }): SimEnemy;
  hit(t: SimTower, e: SimEnemy, dmg: number, flags?: number): number;
  fire(t: SimTower): boolean;
  /** Advances time by `seconds` in 1/60 steps, running every tower's step hooks and family stepFamily. */
  step(seconds: number): void;
  /** Runs the death queue: family onDeath listeners for deferred deaths. */
  flushDeaths(): void;
  /** Removes dead enemies. */
  sweep(): void;
}

export function harness(seed = 7): Harness {
  const path = buildPath();
  const fx = fxLog();
  const sounds: string[] = [];
  const rnd = mulberry32(seed);
  const towers: SimTower[] = [];
  const enemies: SimEnemy[] = [];
  const zones: SimZone[] = [];
  const shells: SimShell[] = [];
  const famStates = new Map<string, unknown>();
  let nextId = 1;
  let shotMark = 0;
  let shotHits = 0;
  const mods: Mods = baseMods();
  const hm: HitMod = { dmg: 0, critAdd: 0, flags: 0 };
  const near = { d: 0, dist: 0 };
  const toll = new Float32Array(COLS * ROWS).fill(1);
  let hitFlags = 0;

  const H = {} as Harness;
  const ctx = {
    time: 0, wave: 1, worldAge: 0 as AgeIx, waveActive: true, full: false, mods, path,
    towers, enemies, fx, sfx: (n: string) => { sounds.push(n); },
    rnd,
    near,
    get shotMark() { return shotMark; },
    get hitFlags() { return hitFlags; },
    toll,
    hpPerGold: 1, xpPerGold: 1, waveGold: 100, waveProgress: 0.5,
    query(x: number, y: number, r: number, pad: boolean, out: SimEnemy[]): number {
      let n = 0;
      for (const e of enemies) {
        if (!e.alive) continue;
        const rr = pad ? r + e.r : r;
        if ((e.x - x) ** 2 + (e.y - y) ** 2 <= rr * rr) out[n++] = e;
      }
      return n;
    },
    inRange(t: SimTower, out: SimEnemy[]): number {
      const min = t.s.minRange ?? 0;
      let n = 0;
      for (const e of enemies) {
        if (!e.alive) continue;
        const d2 = (e.x - t.x) ** 2 + (e.y - t.y) ** 2;
        if (d2 <= t.s.range * t.s.range && d2 >= min * min) out[n++] = e;
      }
      return n;
    },
    targets(t: SimTower, k: number, out: SimEnemy[], mode?: TargetMode): number {
      const m = mode ?? t.mode;
      const buf: SimEnemy[] = [];
      const n = ctx.inRange(t, buf);
      const score = (e: SimEnemy) => {
        const big = t.s.bigFirst ? (e.boss ? 2e12 : e.r >= 0.2 ? 1e12 : 0) : 0;
        return big + (m === 'first' ? e.d : m === 'last' ? -e.d : m === 'thickest' ? tileCountAt(e.x, e.y) * 1e6 + e.d : e.hp + e.shield);
      };
      buf.length = n;
      buf.sort((a, b) => score(b) - score(a));
      const c = Math.min(k, n);
      for (let i = 0; i < c; i++) out[i] = buf[i];
      return c;
    },
    line(x0: number, y0: number, x1: number, y1: number, w: number, out: SimEnemy[]): number {
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const hits: { e: SimEnemy; a: number }[] = [];
      for (const e of enemies) {
        if (!e.alive) continue;
        const ox = e.x - x0, oy = e.y - y0, a = ox * ux + oy * uy;
        if (a < 0 || a > L + e.r) continue;
        if (Math.abs(ox * uy - oy * ux) <= w + e.r) hits.push({ e, a });
      }
      hits.sort((p, q) => p.a - q.a);
      hits.forEach((h, i) => { out[i] = h.e; });
      return hits.length;
    },
    tileCount(ti: number): number { return tileCountAt((ti % COLS) + 0.5, Math.floor(ti / COLS) + 0.5); },
    claimStrike(): number {
      let best = -1, bn = 0;
      for (let ti = 0; ti < COLS * ROWS; ti++) {
        if (!path.blocked[ti]) continue;
        const n = ctx.tileCount(ti);
        if (n > bn) { bn = n; best = ti; }
      }
      return best;
    },
    nearestLane(x: number, y: number): number {
      let best = 0, bd = Infinity;
      for (let i = 0; i < path.n; i++) {
        const d = (path.px[i] - x) ** 2 + (path.py[i] - y) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      near.d = best * 0.05; near.dist = Math.sqrt(bd);
      return near.d;
    },
    hurt(e: SimEnemy, dmg: number, src: SimTower | null, flags: number): number {
      if (!e.alive || !(dmg > 0)) return 0;
      if (!(flags & F_DOT)) shotHits++;
      hm.dmg = dmg; hm.critAdd = 0; hm.flags = flags;
      hitFlags = flags;
      if (src && src.hk.preHit && !(flags & F_NOHOOK)) for (const f of src.hk.preHit) f(src, e, hm, ctx);
      dmg = hm.dmg; flags = hm.flags;
      if (src) dmg *= src.dynDmg * (src.dynDmgIn ?? 1);
      let crit = false;
      if (flags & F_FORCECRIT || (flags & F_CRIT && src && rnd() < Math.min(1, src.s.crit + hm.critAdd))) { dmg *= mods.critMul; crit = true; }
      dmg *= exposedMul(e, ctx.time);
      if (!(flags & F_PIERCE)) {
        let a = armorNow(e, ctx.time);
        if (flags & F_HALFARMOR) a *= 0.5;
        if (a > 0) dmg = Math.max(dmg - a, dmg * 0.3);
      }
      let taken = 0;
      if (e.shield > 0) { const a = Math.min(e.shield, dmg); e.shield -= a; dmg -= a; taken += a; }
      const h = Math.min(e.hp, dmg);
      e.hp -= dmg; taken += h;
      if (src) { src.dealt += taken; e.lastSrc = src; }
      hitFlags = flags;
      if (src && src.hk.hit && !(flags & F_NOHOOK)) for (const f of src.hk.hit) f(src, e, taken, crit, ctx);
      // NOTE: game.ts also calls stormChargeArc (Static Charge) and sharedChillHit (Shared Chill) here; the
      // harness leaves them out because the family tests add those call sites themselves.
      if (e.hp <= 0 && e.alive) {
        e.alive = false; e.hp = 0;
        if (src) { src.kills++; if (src.hk.kill) for (const f of src.hk.kill) f(src, e, ctx); }
        H.deferred.push(e);
      }
      return taken;
    },
    pctHurt(e: SimEnemy, share: number, src: SimTower, flags: number): number {
      return ctx.hurt(e, Math.min(share * e.maxHp, PCT_HIT_MUL * src.s.dmg * src.dynDmg * (src.dynDmgIn ?? 1)), src, flags);
    },
    beginShot(_t: SimTower): number { shotHits = 0; return ++shotMark; },
    canHit(): boolean { return shotHits < 48; },
    defer(e: SimEnemy): void { H.deferred.push(e); },
    baseFire(t: SimTower): boolean { return baseFire(t); },
    freeShot(t: SimTower): boolean { return fireOnce(t, true); },
    tracer(t: SimTower, _slot: number, x1: number, y1: number): void { fx.tracer(t.x, t.y, x1, y1, t.def.color, SHOT_LOOK[t.type][t.age], t.age); },
    towerSound(_t: SimTower, n: string, _o?: unknown): void { sounds.push(n); },
    payout(t: SimTower, amount: number): number {
      let g = amount;
      if (t.hk.payout) for (const f of t.hk.payout) g = f(t, g, ctx);
      if (g > 0) H.gold += g;
      return g > 0 ? g : 0;
    },
    lob(t: SimTower, x1: number, y1: number, dmg: number, radius: number, flight: number): SimShell | null {
      const s = {
        kind: t.type === 'plague' ? 'plague' : 'bombard', x0: t.x, y0: t.y, x1, y1, t0: ctx.time, dur: flight, radius,
        look: 'shell', age: t.age, size: 1, high: 1, src: t, dmg, dur2: t.s.dur, gen: 0, aim: null, tag: 0, sub: 12,
        falloff: t.s.falloff ?? SPLASH_SOFTCAP,
      } as SimShell;
      shells.push(s);
      return s;
    },
    zone(t: SimTower, kind: Exclude<Zone['kind'], 'pool'>): SimZone {
      const z = {
        x: t.x, y: t.y, r: 1, born: ctx.time, until: Infinity, kind, x1: t.x, y1: t.y, fam: t.type,
        src: t, dps: 0, base: 0, tick: 0, d: -1, r0: 1, follow: null, inside: 0,
      } as SimZone;
      zones.push(z);
      return z;
    },
    removeZone(z: SimZone): void { const i = zones.indexOf(z); if (i >= 0) zones.splice(i, 1); },
    addGold(v: number): void { H.gold += v; },
    addXp(v: number): void { H.xp += v; },
    queueEpic(): void { H.epics++; },
    markDirty(): void { H.recompute(); },
    famState<T>(family: TowerId, init: () => T): T {
      if (!famStates.has(family)) famStates.set(family, init());
      return famStates.get(family) as T;
    },
    towerById(id: number): SimTower | null { return towers.find((t) => t.id === id) ?? null; },
  } as unknown as Harness['ctx'];

  /** One shot of t (family fire when it owns a tier, else the minimal base fire), then its shot hooks once. */
  function fireOnce(t: SimTower, free: boolean): boolean {
    const fam = FAMILY_MODULES[t.type];
    const owns = t.paths[0] + t.paths[1] + t.paths[2] > 0;
    const ok = owns && fam.fire ? fam.fire(t, ctx) : baseFire(t);
    if (ok && t.hk.shot) for (const f of t.hk.shot) f(t, free, ctx);
    return ok;
  }

  function tileCountAt(x: number, y: number): number {
    const c = Math.floor(x), r = Math.floor(y);
    let n = 0;
    for (const e of enemies) if (e.alive && Math.floor(e.x) === c && Math.floor(e.y) === r) n++;
    return n;
  }

  function baseStats(t: SimTower): void {
    const b = t.def.base, st = TRACK_STEP[t.type];
    const v = (i: 0 | 1 | 2) => (st[i].mode === 'mul' ? Math.pow(1 + st[i].step, t.lv[i]) : st[i].step * t.lv[i]);
    const s = t.s;
    Object.assign(s, {
      dmg: b.dmg, rate: b.rate, range: b.range, crit: 0, radius: b.radius, slow: b.slow, dur: b.dur, chain: b.chain,
      width: b.width, multi: 0, buffDmg: 0, buffRate: 0, income: 0, bounty: 0,
      minRange: 0, bigFirst: 0, falloff: SPLASH_SOFTCAP, linger: 2, jump: 1.6,
    } satisfies TowerStats);
    switch (t.type) {
      case 'shooter': s.dmg *= v(0); s.rate *= v(1); s.crit += v(2); break;
      case 'bombard': case 'plague': s.dmg *= v(0); s.rate *= v(1); s.radius *= v(2); break;
      case 'snare': s.dmg *= v(0); s.rate *= v(1); s.slow = Math.min(MAX_SLOW, s.slow + v(2)); break;
      case 'storm': s.dmg *= v(0); s.rate *= v(1); s.chain += v(2); break;
      case 'marksman': s.dmg *= v(0); s.rate *= v(1); s.width *= v(2); break;
      case 'rally': s.dmg = 0; s.rate = 0; s.buffDmg = b.buffDmg + v(0); s.buffRate = b.buffRate + v(1); s.range *= v(2); break;
      case 'treasury': s.dmg = 0; s.range = 0; s.income = b.income * v(0); s.rate = b.rate * v(1); s.bounty = v(2); break;
    }
  }

  /** Minimal base fire (single target hit, or every enemy in range for snare): enough to drive hit/kill hooks. */
  function baseFire(t: SimTower): boolean {
    const buf: SimEnemy[] = [];
    ctx.beginShot(t);
    if (t.type === 'snare') {
      const n = ctx.inRange(t, buf);
      if (!n) return false;
      for (let i = 0; i < n; i++) ctx.hurt(buf[i], t.s.dmg, t, F_CRIT);
      if (t.hk.pulse) for (const f of t.hk.pulse) f(t, t.x, t.y, t.s.range, buf, n, ctx);
      return true;
    }
    const n = ctx.targets(t, 1 + (t.s.multi || 0), buf);
    if (!n) return false;
    t.aim = buf[0];
    for (let i = 0; i < n; i++) ctx.hurt(buf[i], t.s.dmg, t, F_CRIT);
    return true;
  }

  Object.assign(H, {
    ctx, fx, sounds, towers, enemies, zones, shells, gold: 0, xp: 0, epics: 0, deferred: [] as SimEnemy[],
    tower(family: TowerId, o: { paths?: [number, number, number]; at?: [number, number]; lv?: [number, number, number]; age?: AgeIx; mode?: TargetMode } = {}): SimTower {
      const [c, r] = o.at ?? [3, 4];
      const t = {
        id: nextId++, type: family, def: TOWERS[family], c, r, x: c + 0.5, y: r + 0.5, lv: o.lv ?? [0, 0, 0], tier: 0,
        spent: 0, mode: o.mode ?? 'first', s: {} as TowerStats, angle: 0, cd: 0, charge: 1, recoil: 0, buffed: false,
        kills: 0, dealt: 0, born: ctx.time, tierAt: -1, ...towerAgeFields(family, o.age ?? 0),
        tiles: new Int32Array(0), aim: null, bd: 0, br: 0, boostSrc: 0, coolRate: 1, payRate: 1, rangeAdd: 0, ascend: 1,
        patron: 1, chillSrc: null, borrow: 0, dynDmg: 1, dynRate: 1, dynDmgIn: 1, dynRateIn: 1, ab: new Float64Array(AB_SLOTS), hk: EMPTY_HOOKS as TowerHooks,
      } as SimTower;
      if (o.paths) t.paths = [...o.paths];
      t.form = formId(family, t.age);
      towers.push(t);
      H.recompute();
      if (t.hk.built) for (const f of t.hk.built) f(t, ctx);
      return t;
    },
    recompute(): void {
      for (const t of towers) { t.hk = buildHooks(t); baseStats(t); if (t.hk.stats) for (const f of t.hk.stats) f(t, t.s, ctx); }
      toll.fill(1);
      for (const t of towers) { t.coolRate = 1; t.payRate = 1; t.rangeAdd = 0; t.ascend = 1; t.patron = 1; t.chillSrc = null; t.borrow = 0; }
      for (const t of towers) if (t.hk.aura) for (const f of t.hk.aura) f(t, ctx);
    },
    enemy(type: EnemyId, o: { x?: number; y?: number; d?: number; off?: number; hp?: number; armor?: number } = {}): SimEnemy {
      const def = ENEMIES[type];
      const d = o.d ?? (o.x !== undefined && o.y !== undefined ? ctx.nearestLane(o.x, o.y) : 1);
      const hp = o.hp ?? def.hp * 10;
      const e = {
        id: nextId++, type, def, wave: 1, d, off: o.off ?? 0, x: 0, y: 0, hx: 0, hy: 1, r: def.r, hp, maxHp: hp,
        shield: def.shield * hp, maxShield: def.shield * hp, armor: o.armor ?? def.armor, speed: 0, slow: 0, slowUntil: 0,
        frozenUntil: 0, poison: 0, poisonUntil: 0, flash: 0, alive: true, boss: def.boss, gold: def.gold, xp: def.xp,
        ...enemyAgeFields(0, d, hp), run: { def: { w: 1 }, i: 0, t: 0, left: 1, cleared: true }, shieldAt: -99, healT: 0,
        healN: 0, poisonSrc: null, burnSrc: null, lastSrc: null, mark: 0, ti: -1,
      } as unknown as SimEnemy;
      resetStatuses(e);
      const p = path.at(d, e.off, { x: 0, y: 0, hx: 0, hy: 1 });
      e.x = p.x; e.y = p.y; e.hx = p.hx; e.hy = p.hy;
      enemies.push(e);
      return e;
    },
    hit(t: SimTower, e: SimEnemy, dmg: number, flags = 0): number { ctx.beginShot(t); return ctx.hurt(e, dmg, t, flags); },
    fire(t: SimTower): boolean { return fireOnce(t, false); },
    step(seconds: number): void {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) {
        ctx.time += 1 / 60;
        for (const t of towers) if (t.hk.step) for (const f of t.hk.step) f(t, 1 / 60, ctx);
        const fams = new Set(towers.map((t) => t.type));
        for (const f of fams) FAMILY_MODULES[f].stepFamily?.(1 / 60, ctx);
      }
    },
    flushDeaths(): void {
      const q = H.deferred.splice(0);
      for (const e of q) for (const m of Object.values(FAMILY_MODULES)) {
        if (m.onDeath && towers.some((t) => t.type === m.family && t.hk.listensDeaths)) m.onDeath(e, e.lastSrc, ctx);
      }
    },
    sweep(): void { for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].alive) enemies.splice(i, 1); },
  });
  return H;
}

export type { PathIx, Tower };
