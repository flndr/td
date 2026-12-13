// The towers of the real fight and their shots. Every tower is the kit's model (src/rpg/live3d/kit.ts makeTower);
// its head turns AND tips. Between shots it follows the fight's aim quickly; whenever a shot leaves it, the head is
// set exactly so that the line through that shot's muzzle runs through where the shot goes (the fight's target, or
// for a projectile the point the fight sent it to), and the shot is drawn from that muzzle along that line. The
// fight's projectiles start at the tower's centre: their progress is mapped onto the line from the muzzle.
import * as THREE from 'three';
import { makeTower, makeTowerBases, makeTowerHeads, type Tower3, type TowerBatches } from '../../live3d/kit';
import { headSpec } from '../../art';
import type { EnemyView, FightEvent, FightTest, ProjectileView, TowerView } from '../../sim/contract';
import { PATHS, type WeaponId } from '../../contract';
import { approach, tipFor, turnToward, wrap } from './aim';
import type { Shots } from './shots';

export interface Gun {
  id: number;
  view: TowerView;
  h: Tower3;
  name: string;
  weapon: WeaponId;
  /** The head's turn (the fight's angle convention: 0 east, positive south) and tip (positive nose down). */
  angle: number;
  tip: number;
  /** Height of the muzzles above the pivot, in the head's own frame (world units, growth included). */
  muzzleH: number;
  pivot: THREE.Vector3;
  top: number;
  barrels: number;
  /** Each barrel's muzzle in the head's frame at rest, growth included: [forward, up, side to the right]. */
  local: number[][];
  /** Ground distance from the pivot within which nothing can be on the barrel's line (the muzzles' reach). */
  near: number;
  next: number;
  /** A shot of this tower is still leaving its barrel: the head stays as it was set for it. */
  holding: boolean;
  /** Where the tower aims now (world), when it has a target. */
  aim: THREE.Vector3 | null;
}

interface Flight { gun: Gun | null; from: THREE.Vector3; dir: THREE.Vector3; len: number; body: number; thick: number; colour: number; seen: number; kind: string; tail: number }

export const COLOURS: Record<WeaponId, number> = { gunner: 0xffb347, cannon: 0xff8a1c, missile: 0xff6a2a, railgun: 0x9fe8ff, arc: 0xb9a6ff, beam: 0x2fe4ff, plasma: 0xff4fd8 };
const LOOK: Record<string, { body: number; thick: number }> = {
  bullet: { body: 0.42, thick: 0.03 }, shell: { body: 0.32, thick: 0.05 }, missile: { body: 0.45, thick: 0.06 },
  slug: { body: 0.5, thick: 0.05 }, rocket: { body: 0.4, thick: 0.06 }, fragment: { body: 0.3, thick: 0.025 },
  bomblet: { body: 0.25, thick: 0.05 }, spark: { body: 0.3, thick: 0.025 },
};
const cap = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);
/** The tower as the player knows it: its form's name, its gun, its second weapon. */
function nameOf(w: WeaponId, spec: string, sec: WeaponId | null): string {
  const form = PATHS[w]?.find((p) => p.id === spec);
  return `${form ? form.keystoneName + ' (' + cap(w) + ')' : cap(w)}${sec ? ' with ' + cap(sec) : ''}`;
}
/** The round a gun's own attack flies as (src/rpg/sim/fight.ts DELIVERY and SHOT_KIND). */
const OWN_KIND: Partial<Record<WeaponId, string>> = { gunner: 'bullet', plasma: 'bullet', cannon: 'shell', missile: 'missile' };
const FOLLOW_TURN = 18, FOLLOW_TIP = 8; // radians a second between shots

export interface AimStats { fired: number; worstAim: number; worstMiss: number; other: number; under: number; second: number; worstCase?: string }

export class Guns {
  readonly object = new THREE.Group();
  readonly guns: Gun[] = [];
  readonly bases: TowerBatches;
  readonly heads: TowerBatches;
  /** Heads drawn instanced (one draw per combination) or each by its own meshes. */
  instanced = true;
  private byId = new Map<number, Gun>();
  private flights = new Map<number, Flight>();
  private frame = 0;
  private muz: THREE.Vector3[] = [];
  private v = new THREE.Vector3();
  private w = new THREE.Vector3();
  private axis = new THREE.Vector3();
  /** Since the last read: shots measured, the worst angle (radians) between a barrel's line and the line from its
   *  muzzle to where the shot goes at the moment of firing, the worst distance (tiles) by which the barrel's line
   *  passes that point, and shots not from a tower's own barrel (a mechanic's, from a point). */
  stats: AimStats = { fired: 0, worstAim: 0, worstMiss: 0, other: 0, under: 0, second: 0 };
  /** A head turned or tipped this frame (the shadow map may want drawing). */
  moved = false;

  constructor(private fight: FightTest, private shots: Shots, private heightOf: (e: EnemyView) => number) {
    for (const t of fight.towers) {
      const spec = headSpec(t.weapon, t.sheet.spec?.id ?? null) ?? 'plain';
      let h: Tower3;
      try { h = makeTower({ weapon: t.weapon, spec, secondary: t.build.secondary }); }
      catch { h = makeTower({ weapon: t.weapon, spec, secondary: null }); }
      h.object.position.set(t.x, 0, t.y);
      h.setGrow(1 + 0.3 * Math.min(1, Math.max(0, (t.level - 1) / 29)));
      h.setAim(0);
      this.object.add(h.object);
      h.object.updateWorldMatrix(true, true);
      const pivot = h.turn.getWorldPosition(new THREE.Vector3());
      // at angle 0 the nose points east (+x) and the right-hand side south (+z)
      h.setTurn(0, 0);
      const ms = h.barrels ? h.muzzles() : [];
      const local = ms.length ? ms.map((m) => [m.x - pivot.x, m.y - pivot.y, m.z - pivot.z]) : [[0.25, 0.05, 0]];
      const muzzleH = local.reduce((a, m) => a + m[1], 0) / local.length;
      const g: Gun = { id: t.id, view: t, h, name: nameOf(t.weapon, spec, t.build.secondary), weapon: t.weapon, angle: t.angle, tip: 0, muzzleH, pivot, top: h.box().max.y, barrels: h.barrels, local, near: h.near() + 0.08, next: 0, holding: false, aim: null };
      this.guns.push(g);
      this.byId.set(t.id, g);
    }
    this.bases = makeTowerBases(64);
    this.object.add(this.bases.object);
    this.bases.update(this.guns.map((g) => g.h));
    this.handles = this.guns.map((g) => g.h);
    this.heads = makeTowerHeads(4);
    this.object.add(this.heads.object);
  }
  /** After update(): the heads' instances follow the handles (or the handles draw themselves). */
  draw(): void { this.heads.update(this.instanced ? this.handles : []); }
  private handles: Tower3[] = [];

  private apply(g: Gun): void { g.h.setTurn(g.angle, g.tip); }
  private muzzle(g: Gun, i: number, out: THREE.Vector3): THREE.Vector3 {
    if (g.barrels) { const ms = g.h.muzzles(this.muz); return out.copy(ms[i % ms.length]); }
    g.h.object.updateWorldMatrix(true, true);
    return g.h.turn.localToWorld(out.set(0, 0.05, 0.25));
  }
  /** The barrel's world direction. */
  barrel(g: Gun, out: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(g.tip);
    return out.set(Math.cos(g.angle) * c, -Math.sin(g.tip), Math.sin(g.angle) * c);
  }
  /** Where an enemy is aimed at (its body). */
  bodyOf(e: EnemyView, out: THREE.Vector3): THREE.Vector3 { return out.set(e.x, this.heightOf(e), e.y); }

  /** Sets the head so that the line through muzzle i, along the barrel, runs through P; gives the muzzle in out. */
  private laid: Gun | null = null;
  private frustum = new THREE.Frustum();
  private pm = new THREE.Matrix4();
  private lay(g: Gun, i: number, P: THREE.Vector3, out: THREE.Vector3): boolean {
    this.laid = g;
    let dx = P.x - g.pivot.x, dz = P.z - g.pivot.z;
    const phi = Math.atan2(dz, dx);
    // what stands nearer than the muzzles cannot be on the barrel's line: the shot goes to the ground just beyond
    // them, in its direction (counted apart, not measured)
    const dh0 = Math.hypot(dx, dz), under = dh0 < g.near;
    if (under) { P.set(g.pivot.x + Math.cos(phi) * g.near, Math.min(P.y, 0.15), g.pivot.z + Math.sin(phi) * g.near); dx = P.x - g.pivot.x; dz = P.z - g.pivot.z; }
    // this barrel's line lies `side` to the right of the pivot and `up` above it, in the head's frame; the tip turns
    // about the head's side axis, so the side stays: turn by the side's angle, then tip in the line's own plane
    const [, up, side] = g.local[i % g.local.length];
    const dh = Math.max(Math.hypot(dx, dz), Math.abs(side) + 1e-3);
    g.angle = wrap(phi - Math.asin(side / dh));
    g.tip = Math.max(-0.6, Math.min(1.4, tipFor(up, Math.sqrt(dh * dh - side * side), P.y - g.pivot.y)));
    this.apply(g);
    this.muzzle(g, i, out);
    this.moved = true;
    if (under) this.stats.under++;
    return under;
  }
  private measure(from: THREE.Vector3, dir: THREE.Vector3, P: THREE.Vector3): void {
    const v = this.w.copy(P).sub(from);
    const d = v.length();
    if (d < 1e-4) return;
    const along = v.dot(dir);
    const off = Math.acos(Math.max(-1, Math.min(1, along / d)));
    const miss = Math.sqrt(Math.max(0, d * d - along * along));
    this.stats.fired++;
    if (off > this.stats.worstAim) { this.stats.worstAim = off; this.stats.worstCase = `${this.laid ? this.laid.name : ''} at ${d.toFixed(2)} tiles, tip ${this.laid ? this.laid.tip.toFixed(2) : ''}, target height ${P.y.toFixed(2)}`; }
    if (miss > this.stats.worstMiss) this.stats.worstMiss = miss;
  }

  update(dt: number, events: readonly FightEvent[]): void {
    const F = this.fight;
    this.frame++;
    this.moved = false;
    // 1. between shots the heads follow the fight's aim quickly: the fight's angle, tipped onto the target's body
    for (const g of this.guns) {
      const t = g.view;
      const e = t.target >= 0 ? F.enemy(t.target) : null;
      if (e && e.alive) {
        const P = g.aim ?? (g.aim = new THREE.Vector3());
        this.bodyOf(e, P);
        if (g.holding) continue;
        const want = Math.atan2(P.z - g.pivot.z, P.x - g.pivot.x);
        const wantTip = tipFor(g.muzzleH, Math.hypot(P.x - g.pivot.x, P.z - g.pivot.z), P.y - g.pivot.y);
        const a = turnToward(g.angle, want, FOLLOW_TURN * dt), p = approach(g.tip, wantTip, FOLLOW_TIP * dt);
        if (a !== g.angle || p !== g.tip) { g.angle = a; g.tip = p; this.moved = true; }
      } else {
        g.aim = null;
        if (g.holding) continue;
        const a = turnToward(g.angle, t.angle, FOLLOW_TURN * dt), p = approach(g.tip, 0, FOLLOW_TIP * dt * 0.3);
        if (a !== g.angle || p !== g.tip) { g.angle = a; g.tip = p; this.moved = true; }
      }
      this.apply(g);
    }
    // 2. instant shots of the fight (the railgun's line, the arc's bolt; their 'fire' events): a ray from the muzzle
    //    along the barrel to the target
    const P = new THREE.Vector3(), M = new THREE.Vector3();
    for (const ev of events) {
      if (ev.type !== 'fire') continue;
      const g = ev.tower >= 0 ? this.byId.get(ev.tower) : undefined;
      const own = !!g && Math.abs(ev.x - g.view.x) < 0.05 && Math.abs(ev.y - g.view.y) < 0.05;
      const w = g ? g.weapon : ev.weapon;
      if (!w) continue;
      if (own && (w === 'railgun' || w === 'arc')) {
        const e = g!.view.target >= 0 ? F.enemy(g!.view.target) : null;
        if (e && e.alive) this.bodyOf(e, P); else P.set(ev.x1, 0.25, ev.y1);
        const under = this.lay(g!, g!.next++, P, M);
        const dir = this.barrel(g!, this.axis).clone();
        const len = Math.max(0.1, P.clone().sub(M).dot(dir));
        if (!under) this.measure(M, dir, P);
        this.shots.ray(M, dir, len, w === 'railgun' ? 0.045 : 0.035, COLOURS[w], w === 'railgun' ? 0.32 : 0.18);
        this.shots.flash(M, 0.07, COLOURS[w]);
        this.shots.flash(P, 0.1, COLOURS[w]);
      } else if (!own && ev.r === 1) {
        // a line launched by a mechanic from a point: plain, from where it starts
        M.set(ev.x, 0.25, ev.y); P.set(ev.x1, 0.25, ev.y1);
        const d = P.clone().sub(M), len = d.length();
        if (len > 0.05) { this.shots.ray(M, d.normalize(), len, 0.03, COLOURS[w], 0.2); this.stats.other++; }
      }
    }
    // 3. the fight's projectiles: a new one from a tower's own place sets that tower's head and leaves its muzzle
    for (const g of this.guns) g.holding = false;
    for (const p of F.projectiles) this.fly(p);
    for (const [id, f] of this.flights) {
      if (f.seen !== this.frame) {
        this.shots.flash(this.v.copy(f.from).addScaledVector(f.dir, f.len), f.kind === 'shell' || f.kind === 'missile' ? 0.14 : 0.06, f.colour);
        this.flights.delete(id);
      }
    }
    // 4. beams held on their targets
    for (const l of F.links) {
      if (l.tower < 0 || (l.kind !== 'beam' && l.kind !== 'held' && l.kind !== 'tracer')) continue;
      const g = this.byId.get(l.tower);
      if (!g) continue;
      const e = l.b >= 0 ? F.enemy(l.b) : null;
      if (e && e.alive) this.bodyOf(e, P); else P.set(l.x1, 0.25, l.y1);
      const under = this.lay(g, 0, P, M);
      const dir = this.barrel(g, this.axis);
      const len = Math.max(0.1, this.w.copy(P).sub(M).dot(dir));
      if (!under) this.measure(M, dir, P);
      this.shots.streak(M, dir, 0, len, 0.03 + 0.03 * Math.min(1, l.power), COLOURS[g.weapon]);
      g.holding = true;
    }
  }

  private fly(p: ProjectileView): void {
    let f = this.flights.get(p.id);
    if (!f) {
      const look = LOOK[p.kind] ?? LOOK.bullet;
      const g = p.tower >= 0 ? this.byId.get(p.tower) : undefined;
      const fromTower = !!g && Math.abs(p.x0 - g.view.x) < 0.05 && Math.abs(p.y0 - g.view.y) < 0.05;
      // the gun's own round (its plain kind, no mechanic's look) is laid along the barrel; a second weapon's or a
      // mechanic's round from the tower leaves the head from its muzzles' middle towards where it goes, without
      // turning the head away from the gun's own target
      const own = fromTower && p.kind === OWN_KIND[g!.weapon] && !p.look;
      f = { gun: own ? g! : null, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, body: look.body, thick: look.thick * Math.max(0.7, Math.min(1.4, p.size || 1)), colour: COLOURS[p.weapon] ?? 0xffffff, seen: 0, kind: p.kind, tail: 0 };
      const P = new THREE.Vector3();
      if (own) {
        // where the shot goes: the point the fight sent it to, at the height of the tower's target
        const t = g!.view, e = t.target >= 0 ? this.fight.enemy(t.target) : null;
        P.set(p.tx, e && e.alive ? this.heightOf(e) : 0.2, p.ty);
        const under = this.lay(g!, g!.next++, P, f.from);
        this.barrel(g!, f.dir);
        if (!under) this.measure(f.from, f.dir, P);
        this.shots.flash(f.from, 0.06, f.colour);
      } else if (fromTower) {
        const ms = g!.h.muzzles(this.muz);
        f.from.set(0, 0, 0); for (const m of ms) f.from.add(m); if (ms.length) f.from.multiplyScalar(1 / ms.length); else f.from.set(p.x0, 0.35, p.y0);
        const t = g!.view, e = t.target >= 0 ? this.fight.enemy(t.target) : null;
        P.set(p.tx, e && e.alive ? this.heightOf(e) : 0.2, p.ty);
        f.dir.copy(P).sub(f.from);
        if (f.dir.lengthSq() < 1e-8) f.dir.set(1, 0, 0); else f.dir.normalize();
        this.stats.second++;
      } else {
        f.from.set(p.x0, 0.25, p.y0); P.set(p.tx, 0.2, p.ty);
        f.dir.copy(P).sub(f.from);
        if (f.dir.lengthSq() < 1e-8) f.dir.set(1, 0, 0); else f.dir.normalize();
        this.stats.other++;
      }
      f.len = Math.max(0.1, this.v.copy(P).sub(f.from).dot(f.dir));
      this.flights.set(p.id, f);
    }
    f.seen = this.frame;
    // how far along: a shell by its flight time, a straight shot by the ground covered, a homing one by what is left
    const gone = Math.hypot(p.x - p.x0, p.y - p.y0), left = Math.hypot(p.tx - p.x, p.ty - p.y);
    const k = p.kind === 'shell' || p.kind === 'bomblet' ? p.t : gone / Math.max(1e-3, gone + left);
    const head = f.len * Math.max(0, Math.min(1, k));
    const a = Math.max(0, head - f.body), b = Math.max(head, Math.min(f.len, f.body * 0.6));
    f.tail = a;
    this.shots.streak(f.from, f.dir, a, b, f.thick, f.colour);
    if (f.gun && a <= 0.001) f.gun.holding = true; // still leaving its barrel: the head stays on this shot
  }

  /** For the check: every flying shot of a tower, the angle (degrees) between its line and its tower's barrel now,
   *  and whether it is still leaving the barrel. */
  flying(): { tower: string; offBarrelDegrees: number; leaving: boolean }[] {
    const out: { tower: string; offBarrelDegrees: number; leaving: boolean }[] = [];
    for (const f of this.flights.values()) {
      if (!f.gun) continue;
      const a = this.barrel(f.gun, this.axis);
      out.push({ tower: f.gun.name, offBarrelDegrees: +((Math.acos(Math.max(-1, Math.min(1, f.dir.dot(a)))) * 180) / Math.PI).toFixed(2), leaving: f.tail <= 0.001 });
    }
    return out;
  }
  /** What the towers cost a frame: draw calls and triangles of the camera's pass and of the shadow pass (layer 2,
   *  the kit's shadow meshes), counted from what is visible now. */
  cost(camera: THREE.Camera): { calls: number; triangles: number; shadowCalls: number; shadowTriangles: number } {
    const r = { calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0 };
    this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const walk = (o: THREE.Object3D): void => {
      if (!o.visible) return;
      const m = o as THREE.Mesh;
      // the camera's pass leaves out what is outside its view (the shadow pass draws its own; counted whole)
      if (m.isMesh && o.layers.mask !== 1 << 2 && m.frustumCulled && !this.frustum.intersectsObject(m)) {
        if (m.castShadow) { const im0 = o as THREE.InstancedMesh, g0 = m.geometry; r.shadowCalls++; r.shadowTriangles += (Math.min(g0.index ? g0.index.count : g0.attributes.position.count, g0.drawRange.count) / 3) * (im0.isInstancedMesh ? im0.count : 1); }
        return;
      }
      if (m.isMesh) {
        const im = o as THREE.InstancedMesh, n = im.isInstancedMesh ? im.count : 1;
        const g = m.geometry, all = g.index ? g.index.count : g.attributes.position.count;
        const tris = (Math.min(all, g.drawRange.count) / 3) * n;
        if (n > 0) { if (o.layers.mask === 1 << 2) { r.shadowCalls++; r.shadowTriangles += tris; } else { r.calls++; r.triangles += tris; if (m.castShadow) { r.shadowCalls++; r.shadowTriangles += tris; } } }
      }
      for (const c of o.children) walk(c);
    };
    walk(this.object);
    return r;
  }
  /** Shots of the fight in flight now. */
  count(): number { return this.flights.size; }
}
