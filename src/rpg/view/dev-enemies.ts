// Dev scenes of the enemy layer (./enemies.ts), before the fight delivers the new enemies: synthetic fields are put on
// the fight's own enemies (own properties over the class's, re-asserted after every step) and the enemy events are
// injected. No proxy (the swarm scene measures the real drawing path).
//   en-arch      the 13 archetypes and the 4 offspring standing in rows (stand-ins until their atlases exist)
//   en-tiers     normal, enhanced, elite, champion (Grunts and Bulwarks) with their modifier marks
//   en-defences  shields breaking and returning, repair (Revenant, Regenerative, a Medic's heals), the cloak's cycle,
//                a Guardian's protection
//   en-spawn     a Splitter, a Carrier, a Broodmother laying and a Volatile enemy releasing their offspring, in turn
//   en-<boss>    each boss (harvester, leviathan, aegis, hive, overlord, colossus) cycling its phases
//   en-swarm     400 enemies with mixed defences walking (&plain=1: the same 400 without any of it)
import { BOSS_IDS, MODIFIER_IDS, type EnemyId, type ModifierId, type TierId } from '../contract';
import {
  ST_HIDDEN, ST_PROTECTED, ST_REPAIRING, ST_SHIELDED, ST_STAGGERED, ST_WARN,
  type EnemyKind, type EnemyView, type FightEvent, type FightEventType, type FightTest, type TowerView,
} from '../sim';

export interface EnScene {
  name: string;
  setup(f: FightTest, inj: EnInject, s: EnState): void;
  tick?(f: FightTest, inj: EnInject, s: EnState, dt: number): void;
  post?(f: FightTest, inj: EnInject, s: EnState): void;
}
export interface EnState { t: number; acc: Record<string, number>; sel: number | null; ids: number[]; tapped: number | null }
export interface EnInject { ev(type: FightEventType, o: Partial<FightEvent>): void }
export interface EnHelpers {
  place(f: FightTest, w: 'gunner' | 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam', c: number, r: number, level?: number, build?: boolean): TowerView | null;
  every(s: EnState, key: string, period: number, dt: number): boolean;
  params: URLSearchParams;
}

/** What a synthetic enemy is (the fields the enemy framework will give). */
interface Is {
  arch: EnemyId; tier?: TierId; mods?: ModifierId[]; child?: boolean; status?: number; hidden?: number; cloakIn?: number;
  offspringLeft?: number; protectGives?: number; protectRadius?: number; protectGets?: number; phase?: number;
  shield?: number; maxShield?: number; hp?: number; rank?: string; repair?: number; guardOf?: number; cycle?: number;
  /** Stands here facing this way (x, y in tiles, heading angle). */
  at?: [number, number, number];
}
const synth = new Map<number, Is>();
const ART: Record<string, EnemyKind> = {
  grunt: 'mite', swarm: 'swarmling', runner: 'runner', juggernaut: 'brute', bulwark: 'brute', sentinel: 'shield', revenant: 'shield',
  phantom: 'runner', splitter: 'splitter', carrier: 'splitter', broodmother: 'brute', medic: 'healer', guardian: 'shield',
  splitling: 'mite', drone: 'swarmling', hatchling: 'swarmling', spark: 'swarmling',
};
const BOSS = new Set<string>(BOSS_IDS);
const MOD_BIT = (m: readonly ModifierId[] | undefined): number => { let b = 0; for (const x of m ?? []) b |= 1 << MODIFIER_IDS.indexOf(x); return b; };

function put(e: EnemyView, k: string, v: unknown): void { Object.defineProperty(e, k, { value: v, configurable: true, writable: true }); }

/** Spawns an enemy (standing still unless speed) that is `is`. */
function spawnAs(f: FightTest, is: Is, d: number, off = 0, speed = 0): EnemyView {
  // the fight spawns the real archetype (its own art key, radius and defences); the synthetic fields go over it
  let e: EnemyView;
  try { e = f.spawn(is.arch, { d, off, hp: 1e9, speed, noAbilities: true }); } catch { e = f.spawn(BOSS.has(is.arch) ? 'boss' : ART[is.arch] ?? 'mite', { d, off, hp: 1e9, speed }); }
  synth.set(e.id, is);
  return e;
}

/** After every step: the synthetic fields over the fight's own (status bits are refreshed by the fight each tick). */
function assert(f: FightTest): void {
  for (const e of f.enemies) {
    if (!e.alive) continue;
    const is = synth.get(e.id);
    if (!is) continue;
    put(e, 'arch', is.arch); put(e, 'tier', is.tier ?? 'normal'); put(e, 'mods', MOD_BIT(is.mods)); put(e, 'child', !!is.child);
    put(e, 'hidden', is.hidden ?? 0); put(e, 'cloakIn', is.cloakIn ?? Infinity); put(e, 'offspringLeft', is.offspringLeft ?? -1);
    put(e, 'protectGives', is.protectGives ?? 0); put(e, 'protectRadius', is.protectRadius ?? 0); put(e, 'protectGets', is.protectGets ?? 0);
    put(e, 'phase', is.phase ?? 0); put(e, 'repair', is.repair ?? 0); put(e, 'guardOf', is.guardOf ?? -1);
    const tierRank = is.tier === 'champion' ? 'champion' : is.tier === 'elite' ? 'elite' : 'normal';
    put(e, 'rank', is.rank ?? (BOSS.has(is.arch) ? 'boss' : tierRank));
    if (is.maxShield !== undefined) { put(e, 'maxShield', is.maxShield); put(e, 'shield', is.shield ?? is.maxShield); }
    if (is.hp !== undefined) put(e, 'hp', e.maxHp * is.hp);
    put(e, 'status', (is.status ?? 0) | ((is.shield ?? 0) > 0 ? ST_SHIELDED : 0));
    if (is.at) { put(e, 'x', is.at[0]); put(e, 'y', is.at[1]); put(e, 'hx', Math.cos(is.at[2])); put(e, 'hy', Math.sin(is.at[2])); }
  }
}

const ROW: EnemyId[] = ['grunt', 'swarm', 'runner', 'juggernaut', 'bulwark', 'sentinel', 'revenant', 'phantom', 'splitter', 'carrier', 'broodmother', 'medic', 'guardian', 'splitling', 'drone', 'hatchling', 'spark'];

export function enemyScenes(H: EnHelpers): EnScene[] {
  const scenes: EnScene[] = [];
  const base = (name: string, setup: EnScene['setup'], tick?: EnScene['tick']): EnScene => ({
    name, setup: (f, i, s) => { synth.clear(); setup(f, i, s); }, tick, post: (f) => assert(f),
  });

  scenes.push(base('en-arch', (f) => {
    ROW.forEach((id, i) => spawnAs(f, { arch: id, hp: 0.7 }, 3 + i * 2.05, ((i % 2) - 0.5) * 0.3));
  }));

  // every archetype and offspring in its 8 facings (one row each; &part=1 the second half), bosses 4 by 2
  scenes.push(base('en-facings', (f) => {
    const part = Number(H.params.get('part') ?? 0), ids = part ? ROW.slice(9) : ROW.slice(0, 9);
    ids.forEach((id, row) => {
      for (let k = 0; k < 8; k++) spawnAs(f, { arch: id, hp: 1, offspringLeft: id === 'broodmother' ? 12 - row % 3 * 4 : undefined, at: [0.75 + k * 1.2, 1.2 + row * 1.5, (k * Math.PI) / 4] }, 5);
    });
  }));
  scenes.push(base('en-boss-facings', (f) => {
    const id = (H.params.get('boss') ?? 'leviathan') as EnemyId;
    for (let k = 0; k < 8; k++) spawnAs(f, { arch: id, hp: 0.9, offspringLeft: 80, maxShield: id === 'aegis' ? 400 : undefined, shield: 400, at: [1.6 + (k % 4) * 2.3, 3 + Math.floor(k / 4) * 5, (k * Math.PI) / 4] }, 10);
  }));

  scenes.push(base('en-tiers', (f) => {
    const tiers: [TierId, ModifierId[]][] = [['normal', []], ['enhanced', ['hardened']], ['elite', ['reinforced', 'energized']], ['champion', ['regenerative', 'accelerated', 'volatile']],
      ['enhanced', ['resistant']], ['elite', ['unstoppable', 'hardened']], ['champion', ['reinforced', 'resistant', 'energized']]];
    tiers.forEach(([t, m], i) => {
      spawnAs(f, { arch: 'grunt', tier: t, mods: m, hp: 0.8, maxShield: m.includes('energized') ? 100 : undefined, shield: 60 }, 4 + i * 2.6, -0.15);
      spawnAs(f, { arch: 'bulwark', tier: t, mods: m, hp: 0.8 }, 5.2 + i * 2.6, 0.2);
    });
  }));

  scenes.push(base('en-defences', (f, _i, s) => {
    const a = spawnAs(f, { arch: 'sentinel', maxShield: 100, shield: 100, hp: 0.9 }, 4);
    const b = spawnAs(f, { arch: 'sentinel', maxShield: 100, shield: 0, hp: 0.8 }, 6.3);
    spawnAs(f, { arch: 'revenant', hp: 0.5, status: ST_REPAIRING, repair: 0.08 }, 8.6);
    spawnAs(f, { arch: 'grunt', tier: 'enhanced', mods: ['regenerative'], hp: 0.6, status: ST_REPAIRING, repair: 0.015 }, 10.6);
    const m = spawnAs(f, { arch: 'medic', hp: 0.9 }, 13);
    spawnAs(f, { arch: 'bulwark', hp: 0.4 }, 13.9, 0.3); spawnAs(f, { arch: 'grunt', hp: 0.3 }, 12.2, -0.3);
    spawnAs(f, { arch: 'phantom', cloakIn: 3, hp: 0.9 }, 16.5); spawnAs(f, { arch: 'phantom', cloakIn: 3, hp: 0.9 }, 17.4, 0.3);
    const g = spawnAs(f, { arch: 'guardian', protectGives: 0.3, protectRadius: 1.5, maxShield: 60, shield: 60, hp: 0.9 }, 21);
    for (let k = 0; k < 4; k++) spawnAs(f, { arch: k % 2 ? 'grunt' : 'runner', status: ST_PROTECTED, protectGets: 0.3, hp: 0.7 }, 20 + k * 0.7, (k % 2 - 0.5) * 0.5);
    s.ids = [a.id, b.id, m.id, g.id];
  }, (f, inj, s, dt) => {
    const [a, b, m] = s.ids;
    // the two Sentinels: one breaks every 2.4 s and returns, the other returns as the first breaks
    if (H.every(s, 'sh', 2.4, dt)) {
      const up = Math.floor(s.t / 2.4) % 2 === 0;
      const ia = synth.get(a)!, ib = synth.get(b)!;
      ia.shield = up ? 0 : 20; ib.shield = up ? 20 : 0;
      const ea = f.enemies.find((e) => e.id === (up ? a : b)), eb = f.enemies.find((e) => e.id === (up ? b : a));
      if (ea) inj.ev('shieldDown', { enemy: ea.id, x: ea.x, y: ea.y, name: 'sentinel' });
      if (eb) inj.ev('shieldUp', { enemy: eb.id, x: eb.x, y: eb.y, name: 'sentinel' });
    }
    for (const id of [a, b]) { const is = synth.get(id)!; if ((is.shield ?? 0) > 0 && (is.shield ?? 0) < 100) is.shield = Math.min(100, (is.shield ?? 0) + 50 * dt); }
    // the Medic heals the two hurt ones each second
    if (H.every(s, 'heal', 1, dt)) {
      const me = f.enemies.find((e) => e.id === m);
      if (me) for (const e of f.enemies) if (e.alive && e.id !== m && Math.hypot(e.x - me.x, e.y - me.y) < 1.5) inj.ev('heal', { enemy: e.id, x: e.x, y: e.y, x1: me.x, y1: me.y, amount: 30, name: 'heal' });
    }
    // the Phantoms' cycle: 3 s seen (the last 0.6 s a warning), 2 s hidden, both in one rhythm
    const T = s.t % 5;
    for (const e of f.enemies) {
      const is = synth.get(e.id);
      if (!is || is.arch !== 'phantom') continue;
      const hid = T >= 3;
      is.hidden = hid ? 1 : 0; is.cloakIn = hid ? 5 - T : 3 - T;
      is.status = hid ? ST_HIDDEN : T > 2.4 ? ST_WARN : 0;
    }
    if (Math.abs(T - 3) < dt || Math.abs(T) < dt) for (const e of f.enemies) { const is = synth.get(e.id); if (is?.arch === 'phantom') inj.ev(T < 1 ? 'cloakOut' : 'cloakIn', { enemy: e.id, x: e.x, y: e.y, amount: T < 1 ? 3 : 2 }); }
  }));

  scenes.push(base('en-spawn', (f, _i, s) => {
    const sp = spawnAs(f, { arch: 'splitter', offspringLeft: 3, hp: 0.6 }, 5);
    const ca = spawnAs(f, { arch: 'carrier', offspringLeft: 10, hp: 0.6 }, 10);
    const br = spawnAs(f, { arch: 'broodmother', offspringLeft: 12, hp: 0.9 }, 16);
    const vo = spawnAs(f, { arch: 'grunt', tier: 'enhanced', mods: ['volatile'], hp: 0.4 }, 22);
    s.ids = [sp.id, ca.id, br.id, vo.id];
  }, (f, inj, s, dt) => {
    // every 1.5 s the next spawner releases (Splitter and Carrier and the Volatile one die and come back)
    if (!H.every(s, 'sp', 1.5, dt)) return;
    const k = Math.floor(s.t / 1.5) % 4;
    const pe = f.enemies.find((e) => e.id === s.ids[k] && e.alive);
    if (!pe) return;
    const what: EnemyId = (['splitling', 'drone', 'hatchling', 'spark'] as const)[k];
    const n = k === 0 ? 3 : k === 1 ? 6 : k === 2 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const c = spawnAs(f, { arch: what, child: true, hp: 1 }, pe.d - 0.25 - i * 0.18, ((i % 3) - 1) * 0.25, 0.3);
      inj.ev('offspring', { enemy: c.id, x: c.x, y: c.y, x1: pe.x, y1: pe.y, amount: pe.id, name: what });
    }
    const is = synth.get(pe.id)!;
    if (k === 2) is.offspringLeft = Math.max(0, (is.offspringLeft ?? 12) - 2) || 12;
  }));

  for (const boss of BOSS_IDS) scenes.push(base('en-' + boss, (f, _i, s) => {
    const is: Is = { arch: boss, hp: 0.9, phase: 0 };
    if (boss === 'aegis') { is.maxShield = 400; is.shield = 400; }
    if (boss === 'hive') is.offspringLeft = 80;
    if (boss === 'overlord') { is.protectGives = 0.3; is.protectRadius = 2.5; }
    if (boss === 'colossus') { is.maxShield = 300; is.shield = 0; }
    const b = spawnAs(f, is, 12);
    s.ids = [b.id];
    if (boss === 'overlord') for (let k = 0; k < 5; k++) spawnAs(f, { arch: k % 2 ? 'grunt' : 'bulwark', status: ST_PROTECTED, protectGets: 0.3, hp: 0.8, guardOf: b.id }, 10.4 + k * 0.8, ((k % 3) - 1) * 0.4);
    if (boss === 'harvester') for (let k = 0; k < 3; k++) spawnAs(f, { arch: 'grunt', hp: 0.8 }, 8 + k, 0);
  }, (f, inj, s, dt) => {
    const b = f.enemies.find((e) => e.id === s.ids[0] && e.alive);
    if (!b) return;
    const is = synth.get(b.id)!;
    const n = boss === 'leviathan' ? 4 : boss === 'colossus' ? 3 : boss === 'aegis' ? 2 : 2;
    // a phase every 3.5 s: 1 s of warning before, 0.8 s of stagger after
    const T = s.t % 3.5;
    is.status = (T > 2.5 ? ST_WARN : 0) | (T < 0.8 && s.t > 3.5 ? ST_STAGGERED : 0) | (boss === 'colossus' && is.phase === 2 ? ST_REPAIRING : 0);
    is.cloakIn = T > 2.5 ? 3.5 - T : Infinity;
    if (H.every(s, 'ph', 3.5, dt)) {
      is.phase = ((is.phase ?? 0) + 1) % n;
      if (boss === 'aegis') { is.shield = is.phase === 0 ? 400 : 0; is.cycle = is.phase; }
      if (boss === 'overlord') { const gs = f.enemies.filter((x) => x.alive && synth.get(x.id)?.guardOf === b.id); const n2 = is.phase ? 2 : 5; gs.forEach((x, i) => { synth.get(x.id)!.guardOf = i < n2 ? b.id : -1; }); }
      if (boss === 'colossus') is.shield = is.phase === 1 ? 300 : 0;
      if (boss === 'aegis') inj.ev(is.phase === 0 ? 'shieldUp' : 'shieldDown', { enemy: b.id, x: b.x, y: b.y });
      else inj.ev('phase', { enemy: b.id, x: b.x, y: b.y, amount: is.phase, name: 'phase ' + is.phase });
    }
    is.hp = 1 - ((is.phase ?? 0) + T / 3.5) / (n + 0.5);
    if (boss === 'hive' && H.every(s, 'lay', 0.7, dt)) {
      for (let i = 0; i < 2; i++) { const c = spawnAs(f, { arch: 'hatchling', child: true, hp: 1 }, b.d - 0.7 - i * 0.2, (i - 0.5) * 0.4, 0.4); inj.ev('offspring', { enemy: c.id, x: c.x, y: c.y, x1: b.x, y1: b.y, amount: b.id, name: 'hatchling' }); }
      is.offspringLeft = Math.max(0, (is.offspringLeft ?? 80) - 2);
    }
  }));

  scenes.push({
    name: 'en-swarm',
    setup(f, _i, s) {
      synth.clear();
      const plain = !!H.params.get('plain');
      const spots: [number, number][] = [];
      for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) spots.push([c, r]);
      const W6 = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam'] as const;
      for (let i = 0; i < 12; i++) { const [c, r] = spots[Math.floor((i * spots.length) / 12)]; const t = H.place(f, W6[i % 6], c, r, 20 + i); if (t) s.ids.push(t.id); }
      const L = Math.min(31, f.lane.len - 6);
      for (let i = 0; i < 400; i++) {
        const d = 0.5 + (i * L) / 400, off = ((i * 7) % 5 - 2) * 0.12, sp = 0.25 + 0.15 * ((i * 13) % 7) / 7;
        const id = ROW[i % 13];
        if (plain) { const e = f.spawn(ART[id], { d, off, hp: 1e9, speed: sp }); void e; continue; }
        const mods: ModifierId[] = i % 9 === 0 ? ['hardened'] : i % 13 === 0 ? ['reinforced', 'regenerative'] : [];
        const is: Is = { arch: id, tier: mods.length === 2 ? 'elite' : mods.length ? 'enhanced' : 'normal', mods, hp: 0.6 + 0.4 * ((i * 17) % 10) / 10 };
        if (id === 'sentinel' || id === 'guardian' || mods.includes('energized')) { is.maxShield = 100; is.shield = i % 3 ? 100 : 0; }
        if (id === 'guardian') { is.protectGives = 0.3; is.protectRadius = 1.5; }
        if (id === 'revenant' || mods.includes('regenerative')) { is.status = ST_REPAIRING; is.repair = 0.05; }
        if (id === 'phantom') is.cloakIn = 3;
        if (id === 'broodmother') is.offspringLeft = 12;
        if (i % 6 === 1) { is.status = (is.status ?? 0) | ST_PROTECTED; is.protectGets = 0.3; }
        const e = spawnAs(f, is, d, off, sp);
        void e;
      }
    },
    tick(f, inj, s, dt) {
      (f as unknown as { gate: number }).gate = 100;
      if (H.params.get('plain')) return;
      const T = s.t % 5;
      for (const e of f.enemies) {
        const is = synth.get(e.id);
        if (!is || is.arch !== 'phantom') continue;
        const hid = T >= 3;
        is.hidden = hid ? 1 : 0; is.cloakIn = hid ? 5 - T : 3 - T; is.status = hid ? ST_HIDDEN : T > 2.4 ? ST_WARN : 0;
      }
      // a few heals and shield breaks a second
      if (H.every(s, 'ev', 0.1, dt)) {
        const es = f.enemies, a = es[Math.floor(Math.random() * es.length)], b = es[Math.floor(Math.random() * es.length)];
        if (a?.alive && b?.alive && synth.get(b.id)?.arch === 'medic') inj.ev('heal', { enemy: a.id, x: a.x, y: a.y, x1: b.x, y1: b.y, amount: 20 });
        if (a?.alive && (synth.get(a.id)?.maxShield ?? 0) > 0) inj.ev('shieldDown', { enemy: a.id, x: a.x, y: a.y });
      }
    },
    post(f) { if (!H.params.get('plain')) assert(f); },
  });
  return scenes;
}
